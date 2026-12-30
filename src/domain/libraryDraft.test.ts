import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { publishedCatalogRepository } from "../test/publishedCatalogRepository";
import { createLibraryDraft, editDraftField, editDraftRates, editDraftExperience, editableDraftLibraryValues, editDraftLibraryValue, editDraftPageCopy, isLibraryDraft } from "./libraryDraft";
import { resolvePrototypeLibrary } from "./prototypeLibrary";
import { resolveEffectiveSite } from "./effectiveSite";
import { resolveRatePresentation } from "./ratePresentation";
import { freshStartSource } from "./freshStartCatalog";
import { resolvePortalDraft } from "../services/portalDrafts";
import { readSharedCatalogFile } from "../test/sharedCatalogFile";

const repository = publishedCatalogRepository();
beforeEach(() => vi.stubGlobal("crypto", webcrypto));
afterEach(() => vi.unstubAllGlobals());

it('keeps a template preview out of the authored Site and the next draft', () => {
  const catalog = { ...readSharedCatalogFile(), revision: 'draft-isolation' };
  const siteKey = 'asce';
  const home = structuredClone(freshStartSource().fields.sitePages![siteKey].home);
  const draft = { id: 'preview', siteKey, baseRevision: catalog.revision, version: 1, updatedAt: '2026-12-01' };
  const preview = resolvePortalDraft(catalog, siteKey, { ...draft, formTemplate: 'single' });
  expect(preview.client.features?.defaultTemplate).toBe('single');
  expect(freshStartSource().fields.sitePages![siteKey].home).toEqual(home);
  const next = resolvePortalDraft(catalog, siteKey, { ...draft, version: 2, formTemplate: null });
  expect(next.client.features?.defaultTemplate).toBe(catalog.data.sites.find(site => site.key === siteKey)?.templateType);
});

it('keeps older Site tagline rows out of both draft content editors', async () => {
  const draft = createLibraryDraft(await repository.open(), 'ama-gi');
  const tagline = draft.data.contentValues.find(row => row.contentKey === 'home.hero.tagline' && row.scope === 'global')!;
  const id = 'saved-site-tagline';
  draft.data.contentValues.push({ ...tagline, id, key: id, siteKey: draft.siteKey, scope: 'site', value: 'AMA Insurance' });

  expect(editableDraftLibraryValues(draft, 'contentValues').some(row => row.id === id)).toBe(false);
  expect(() => editDraftLibraryValue(draft, 'contentValues', id, 'Draft tagline')).toThrow('Only configurable values scoped to this Site can be edited here.');
  expect(() => editDraftPageCopy(draft, 'home', 'home.hero.tagline', 'Draft tagline')).toThrow('This copy is owned by the shared template.');
});

it("keeps draft records detached without replacing authored shared payment options", async () => {
  const draft = createLibraryDraft(await repository.open(), "asce");
  const before = resolvePrototypeLibrary(draft.data, draft.siteKey, "before").client.applicantExperience ?? {};
  const edited = editDraftExperience(draft, { ...before, payment: { allowSharedMethod: true, allowSharedFrequency: false } });
  expect(edited.data).not.toEqual(draft.data);
  expect(resolvePrototypeLibrary(edited.data, edited.siteKey, "after").client.applicantExperience?.payment).toEqual(before.payment);
  expect(resolvePrototypeLibrary(draft.data, draft.siteKey, "before").client.applicantExperience?.payment).toEqual(before.payment);
});

it("isolates draft edits between AVMA Sites and preserves captured tables beyond 1000 records", async () => {
  const revision = await repository.open();
  const main = createLibraryDraft(revision, "avmalifetrust");
  const draft = createLibraryDraft(revision, "avmalifetrustgrad");
  const mainSite = resolveEffectiveSite(main.data, main.siteKey);
  const site = resolveEffectiveSite(draft.data, draft.siteKey);
  expect(mainSite).toMatchObject({ siteKey: "avmalifetrust", hostingAssociationKey: "avma" });
  expect(site).toMatchObject({ siteKey: "avmalifetrustgrad", hostingAssociationKey: mainSite.hostingAssociationKey });
  expect(revision.query("semanticRequirements").total).toBeGreaterThan(0);
  expect(draft.data.semanticRequirements.length).toBe(revision.query("semanticRequirements").total);
  const page = site.configuration.pages.find(p => p.fields.some(f => f.included))!, field = page.fields.find(f => f.included)!;
  const edited = editDraftField(draft, page.key, field.key, { label: "Draft label", required: true });
  expect(edited.data.siteFieldConfigurations.some(row => row.siteKey === draft.siteKey && row.fieldKey === field.key && row.values.label === "Draft label")).toBe(true);
  expect(resolveEffectiveSite(edited.data, draft.siteKey).configuration.pages.find(p => p.key === page.key)!.fields.find(f => f.key === field.key)!.definition.label).toBe(field.definition.label);
  expect(resolveEffectiveSite(draft.data, draft.siteKey).configuration.pages.find(p => p.key === page.key)!.fields.find(f => f.key === field.key)!.definition.label).not.toBe("Draft label");
  expect(resolveEffectiveSite(edited.data, main.siteKey)).toEqual(mainSite);
  expect((await repository.open()).revision).toBe(revision.revision);
  expect(isLibraryDraft(JSON.parse(JSON.stringify(edited)))).toBe(true);
  expect(() => editDraftField(draft, "unknown", field.key, { required: false })).toThrow();
});
it("applies draft PRASE controls while retaining the compiled reference table", async () => {
  const revision = await repository.open();
  const draft = createLibraryDraft(revision, "csea");
  const table = { version: 1 as const, kind: "pdf" as const, title: "Reference rates", url: "/client/csea/reference.pdf" };
  const edited = editDraftRates(draft, { version: 1, praseConfigured: false, quoteToolEnabled: true, coverageQuoteEnabled: true }, "di-ltd", table);
  const referenceTable = resolveRatePresentation(resolveEffectiveSite(draft.data, draft.siteKey), "di-ltd").referenceTable;
  expect(referenceTable).toMatchObject({ kind: "html-table", title: "CSEA Disability Income — Office / Clerical rates" });
  expect(edited.data.configurationValues).toContainEqual(expect.objectContaining({
    configurationKey: "draft.csea.di-ltd.reference-rate-table", scope: "site", siteKey: "csea", value: table,
  }));
  expect(resolveRatePresentation(resolveEffectiveSite(edited.data, edited.siteKey), "di-ltd")).toMatchObject({
    status: "resolved", quoteToolEnabled: false, hideCalculatedRates: true, referenceTable,
  });
  expect(() => editDraftRates(draft, { version: 1, praseConfigured: false, quoteToolEnabled: false, coverageQuoteEnabled: false }, "di-ltd", { ...table, url: "javascript:alert(1)" })).toThrow();
});

it('keeps captured billing edits isolated without bypassing authored Site billing', async () => {
  const { editDraftBilling } = await import('./libraryDraft');
  const { resolveCoverageJourneyPolicy, resolveBilling } = await import('./coverageJourneyPolicy');
  const draft = createLibraryDraft(await repository.open(), 'asce');
  const before = resolveEffectiveSite(draft.data, draft.siteKey);
  const policy = resolveCoverageJourneyPolicy(before, 'li-term')!;
  const edited = editDraftBilling(draft, 'li-term', { ...policy.billing, feePerCollection: { ...policy.billing.feePerCollection, 'bill-me': 2 } });
  const after = resolveEffectiveSite(edited.data, edited.siteKey);
  expect(edited.data).not.toEqual(draft.data);
  expect(resolveBilling(resolveCoverageJourneyPolicy(after, 'li-term')!, 'bill-me', 'monthly', 30)).toEqual(resolveBilling(policy, 'bill-me', 'monthly', 30));
  expect(resolveCoverageJourneyPolicy(before, 'li-term')!.billing.feePerCollection['bill-me']).toBe(0);
  expect(resolveCoverageJourneyPolicy(after, 'di-ltd')).toEqual(resolveCoverageJourneyPolicy(before, 'di-ltd'));
  expect(() => editDraftBilling(draft, 'li-term', { ...policy.billing, annualCredit: -1 })).toThrow();
});
