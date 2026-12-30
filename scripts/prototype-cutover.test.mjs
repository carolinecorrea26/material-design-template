import { editDraftField, editDraftRates, editDraftBilling } from "../src/domain/libraryDraft.ts";
import { resolveCoverageJourneyPolicy, resolveBilling } from "../src/domain/coverageJourneyPolicy.ts";
import { resolveRatePresentation } from "../src/domain/ratePresentation.ts";
import { validatePrototypeEnvelope } from "../src/domain/prototypeLibrary.ts";
// @vitest-environment node
import { expect, it } from 'vitest';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMockPlatform, totp } from './mock-platform.mjs';
import { monthlyPremium, pricingFormulas } from '../src/domain/pricingFormulas.mjs';
import pricingDocument from '../requirements/global/coverage/formulas/pricing.json';

const liTermAnnual = monthlyPremium(pricingFormulas(pricingDocument), 'LI', 10000) * 12;
import { effectiveSiteSnapshotTables, normalizedSnapshotTables } from '../src/persistence/catalogTables';
import { activeSites, bundlePath, compiledCatalog } from './catalog-parts.mjs';

it.each(['abe', 'asce'].filter(site => activeSites.includes(site)))('%s keeps saved draft edits detached from the fresh applicant projection after restart', async siteKey => {
  const database = compiledCatalog(JSON.parse(readFileSync(bundlePath, 'utf8'))).data;
  const directory = mkdtempSync(join(tmpdir(), 'prototype-cutover-'));
  const statePath = join(directory, 'state.json');
  let server;
  const start = async () => {
    server = createMockPlatform({ database, prototypeTables: effectiveSiteSnapshotTables, libraryTables: normalizedSnapshotTables, statePath });
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  };
  let cookie = '';
  const request = async (path, body) => {
    // Synchronous projection checks can outlast an idle keep-alive socket.
    // Use independent connections across assertions and server restarts.
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/mock${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Portal-Mock': '1', Connection: 'close', Cookie: cookie }, body: JSON.stringify(body) });
    if (response.headers.get('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
    expect(response.ok).toBe(true);
    return response.json();
  };
  try {
    await start();
    const abe = await request('/prototype/library', { siteKey });
    const ama = await request('/prototype/library', { siteKey: 'ama' });
    const enrollment = await request('/auth/setup', { username: 'caroline', password: 'isolated-cutover-test-password' });
    await request('/auth/verify', { code: totp(enrollment.secret) });
    const installed = validatePrototypeEnvelope(abe, siteKey);
    const policy = resolveCoverageJourneyPolicy(installed.site, 'li-term');
    const frequency = policy.payment.methods.find(m => m.method === 'bill-me').frequencies.includes('monthly') ? 'monthly' : policy.payment.methods.find(m => m.method === 'bill-me').frequencies[0];
    const expectedAmount = resolveBilling(policy, 'bill-me', frequency, liTermAnnual).amount;
    const payload = editDraftBilling(editDraftRates(editDraftField(abe.payload, 'eligibility', 'birth-date', { label: 'Persisted cutover DOB' }), { version: 1, praseConfigured: true, quoteToolEnabled: false, coverageQuoteEnabled: true }, 'li-term', null), 'li-term', { ...policy.billing, feePerCollection: { ...policy.billing.feePerCollection, 'bill-me': 2 } });
    payload.data.pages.find(page => page.key === 'eligibility').definition.path = '/saved-eligibility';
    const membership = payload.data.sitePages.find(page => page.siteKey === siteKey && page.pageKey === 'membership');
    const eligibility = payload.data.sitePages.find(page => page.siteKey === siteKey && page.pageKey === 'eligibility');
    [membership.position, eligibility.position] = [eligibility.position, membership.position];
    payload.data.sitePages.find(page => page.siteKey === siteKey && page.pageKey === 'contact').requirement = 'none';
    const assertPages = envelope => {
      const pages = validatePrototypeEnvelope(envelope, siteKey).pages;
      expect(pages.slice(0, 3).map(page => page.key)).toEqual(siteKey === 'asce' ? ['home', 'membership', 'eligibility'] : ['home', 'eligibility', 'membership']);
      expect(pages.find(page => page.key === 'eligibility').definition.path).toBe(siteKey === 'asce' ? '/eligibility' : '/saved-eligibility');
      expect(pages.find(page => page.key === 'contact').enabled).toBe(true);
    };
    const saved = await request('/library/save', { expectedVersion: 0, payload });
    const edited = await request('/prototype/library', { siteKey });
    assertPages(edited);
    const catalog = await request('/library/catalog', { siteKey, tables: ['pages', 'sitePages'] });
    expect(catalog.data.pages.find(page => page.key === 'eligibility').definition.path).toBe('/saved-eligibility');
    const fieldTables = ['fields', 'pageFields', 'pageSectionFields', 'siteFieldConfigurations', 'validationRules'];
    const fieldCatalog = await request('/library/catalog', { siteKey, tables: fieldTables });
    for (const table of fieldTables) expect(fieldCatalog.data[table]).toEqual(edited.payload.data[table]);
    expect(resolveRatePresentation(validatePrototypeEnvelope(edited, siteKey).site, 'li-term').quoteToolEnabled).toBe(resolveRatePresentation(installed.site, 'li-term').quoteToolEnabled);
    expect(resolveBilling(resolveCoverageJourneyPolicy(validatePrototypeEnvelope(edited, siteKey).site, 'li-term'), 'bill-me', frequency, liTermAnnual).amount).toBe(expectedAmount);
    expect(validatePrototypeEnvelope(edited, siteKey).client.fields.eligibility.overrides['birth-date'].label).toBe(siteKey === 'asce' ? 'Date of Birth' : 'Persisted cutover DOB');
    expect((await request('/rates/quote', { siteKey, productKey: 'li-term', amount: 10000, frequency: 'annual' })).premiumCents).toBe(Math.round(liTermAnnual * 100));
    expect(edited.revision).not.toBe(abe.revision);
    expect((await request('/prototype/library', { siteKey: 'ama' })).revision).toBe(ama.revision);
    expect(await request('/library/read', { siteKey })).toBeNull();
    await new Promise(resolve => server.close(resolve));
    server = null;
    cookie = '';
    await start();
    const restarted = await request('/prototype/library', { siteKey });
    assertPages(restarted);
    expect(validatePrototypeEnvelope(restarted, siteKey).client.fields.eligibility.overrides['birth-date'].label).toBe(siteKey === 'asce' ? 'Date of Birth' : 'Persisted cutover DOB');
    expect((await request('/rates/quote', { siteKey, productKey: 'li-term', amount: 10000, frequency: 'annual' })).premiumCents).toBe(Math.round(liTermAnnual * 100));
    expect(restarted.revision).toBe(edited.revision);
    expect(restarted.draft.id).toBe(saved.id);
    expect(JSON.stringify(database)).not.toContain('Persisted cutover DOB');
    expect(resolveBilling(resolveCoverageJourneyPolicy(validatePrototypeEnvelope(restarted, siteKey).site, 'li-term'), 'bill-me', frequency, liTermAnnual).amount).toBe(expectedAmount);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    rmSync(directory, { recursive: true, force: true });
  }
}, 30000);
