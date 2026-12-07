import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { PGlite } from '@electric-sql/pglite';
import { createServer } from 'vite';
import { createPortalHandler } from '../netlify/functions/portal.mjs';
import { processTemplateRelease, templateSourceWrites } from './template-editor-release.mjs';
import { checkPortalCatalog, preparePortalDatabase } from './seed-portal-db.mjs';

test('the published catalog, admin scope, draft preview and submitted application round-trip through PostgreSQL', async () => {
  const db = new PGlite();
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
  try {
    const query = async (sql, params) => params === undefined ? (await db.exec(sql))[0] : db.query(sql, params);
    const pool = { query, connect: async () => ({ query, release() {} }) };
    const catalogText = await readFile(new URL('../public/catalog/portal.json', import.meta.url), 'utf8');
    const password = 'fictional-test-password';
    const { revision, siteCount } = await preparePortalDatabase(pool, { catalogText, adminPassword: password, managerPassword: password });
    assert.equal(siteCount, 11);
    assert.equal(await checkPortalCatalog(pool, catalogText), revision);
    await assert.rejects(checkPortalCatalog(pool, catalogText + '\n'), /differs from public\/catalog\/portal.json/);
    await assert.rejects(preparePortalDatabase(pool, {
      catalogText: catalogText + '\n', expectedRevision: 'unexpected-revision',
    }), /differs from both the live Portal and this release/);
    assert.equal(await checkPortalCatalog(pool, catalogText), revision);
    const handler = createPortalHandler(pool);
    const origin = 'https://portal.example.test';
    const request = (path, body, cookie) => handler(new Request(`${origin}${path}`, {
      method: body ? 'POST' : 'GET', headers: { Origin: origin, ...(body && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }) },
      body: body && JSON.stringify(body),
    }));
    async function call(path, body, cookie, expected = 200) {
      const response = await request(`/api/portal${path}`, body, cookie);
      const result = await response.json();
      assert.equal(response.status, expected, JSON.stringify([path, result]));
      return result;
    }
    async function login(email) {
      const response = await request('/api/portal/session', { action: 'login', email, password });
      assert.equal(response.status, 200);
      const cookie = response.headers.get('Set-Cookie');
      assert.ok(['HttpOnly', 'SameSite=Strict', 'Secure'].every(attribute => cookie.split('; ').includes(attribute)));
      return cookie.split(';')[0];
    }

    const { createSharedCatalogReader, prototypeCatalogData, PublishedCatalogMismatchError } = await vite.ssrLoadModule('/src/persistence/sharedCatalog.ts');
    const hash = revision.split(':').at(-1);
    const catalog = await createSharedCatalogReader(path => request(path), '/', hash)();
    const catalogResponse = await request('/api/portal/catalog');
    const etag = catalogResponse.headers.get('ETag');
    assert.equal(etag, `W/"${revision}"`);
    const cached = await handler(new Request(`${origin}/api/portal/catalog`, { headers: { 'If-None-Match': etag } }));
    assert.equal(cached.status, 304);
    assert.equal(cached.body, null);
    assert.equal(cached.headers.get('X-Portal-Catalog-Revision'), revision);
    await catalogResponse.body.cancel();
    await assert.rejects(createSharedCatalogReader(path => request(path), '/', 'f'.repeat(64))(), PublishedCatalogMismatchError);
    const incorrectPayload = () => new Response(gzipSync('{}'), { headers: { 'X-Portal-Catalog-Revision': revision } });
    await assert.rejects(createSharedCatalogReader(incorrectPayload, '/', hash)(), PublishedCatalogMismatchError);
    const staticCatalog = await createSharedCatalogReader(async () => new Response(catalogText), '/')();
    assert.equal(catalog.revision, revision);
    assert.deepEqual(catalog.data, staticCatalog.data);
    assert.deepEqual(catalog.analyticsTags, staticCatalog.analyticsTags);
    assert.equal(Object.hasOwn(catalog.data, 'clients'), false);

    await call('/sites', undefined, undefined, 401);
    const admin = await login('portal.admin@example.test');
    const manager = await login('account.manager@example.test');
    const sites = await call('/sites', undefined, admin);
    assert.deepEqual(sites.map(site => site.key).sort(), ['abe', 'ama', 'amagi', 'asce', 'avmalifetrust', 'avmalifetrustgrad', 'csea', 'isitrust', 'nso', 'waepa', 'waepagi']);
    assert.equal(sites.find(site => site.key === 'asce').migrationStage, 'Requirements');
    assert.equal(sites.find(site => site.key === 'ama').hostingAssociationId, sites.find(site => site.key === 'amagi').hostingAssociationId);
    assert.equal(sites.find(site => site.key === 'asce').organizationName, 'Pearl Insurance');
    assert.ok(sites.filter(site => site.key !== 'asce').every(site => site.migrationStatus === 'Not started'));
    assert.deepEqual((await call('/sites', undefined, manager)).map(site => site.key), ['asce']);
    assert.equal((await call('/users', undefined, admin)).length, 2);
    await call('/users', undefined, manager, 403);

    const { withFreshStartCatalog } = await vite.ssrLoadModule('/src/domain/freshStartCatalog.ts');
    const { resolveCompiledPrototypeLibrary } = await vite.ssrLoadModule('/src/domain/prototypeLibrary.ts');
    const { projectLibraryCatalog } = await vite.ssrLoadModule('/src/services/libraryCatalogService.ts');
    const { templateSourceLibraries } = await vite.ssrLoadModule('/src/dev/storybook/globalTemplate.ts');
    const publishedData = withFreshStartCatalog(prototypeCatalogData(catalog));
    const published = projectLibraryCatalog(catalog);
    const stories = new Map(templateSourceLibraries(staticCatalog).map(library => [library.site.siteKey, library]));
    for (const { key, templateType } of sites) {
      const prototype = resolveCompiledPrototypeLibrary(publishedData, key, revision);
      assert.equal(prototype.site.siteKey, key);
      assert.equal(prototype.client.features.defaultTemplate, templateType);
      assert.equal(prototype.revision, published.revision);
      assert.ok(published.data.pages.every(page => prototype.pages.some(candidate => candidate.definition.id === page.key)));
      assert.deepEqual(prototype.pages, stories.get(key).pages);
      assert.deepEqual(prototype.fields, stories.get(key).fields);
      assert.deepEqual(prototype.products, stories.get(key).products);
    }


    const editor = await call('/template-editor', { action: 'list' }, admin);
    await call('/template-editor', { action: 'list' }, manager, 403);
    assert.equal(editor.values['contact-title'].asce.assigned, null);
    const termLimit = 'term-life-adult-maximum';
    const currentLimit = editor.values[termLimit].global.effective;
    const lowerLimit = String(Number(currentLimit) - 10000);
    assert.deepEqual(editor.values[termLimit].asce, { assigned: null, effective: currentLimit });
    assert.equal(editor.values[termLimit].abe, null);
    const stage = { action: 'save', baseRevision: revision, reason: 'Test editor pilot' };
    await call('/template-editor', { ...stage, changes: [{ property: 'beneficiary-dialog', site: 'asce', value: 'Add someone' }] }, admin, 400);
    await call('/template-editor', { ...stage, changes: [{ property: termLimit, site: null, value: '900001' }] }, admin, 400);
    const edit = await call('/template-editor', { ...stage, changes: [
      { property: 'contact-title', site: 'asce', value: 'Contact preferences' },
      { property: 'contact-title', site: 'ama', value: 'Contact preferences' },
      { property: 'beneficiary-dialog', site: null, value: 'Name a beneficiary' },
    ] }, admin);
    const edited = await call('/template-editor', {
      ...stage, id: edit.id, expectedVersion: edit.version,
      changes: [
        { property: 'continue', site: null, value: 'Continue application' },
        { property: termLimit, site: null, value: lowerLimit },
      ],
    }, admin);
    assert.equal(edited.version, edit.version + 1);
    assert.equal(edited.changes.length, 5);
    assert.deepEqual(edited.impact.filter(item => item.property === termLimit).map(item => [item.site, item.after]), [['asce', lowerLimit]]);
    const scope = { id: edited.id, expectedVersion: edited.version, site: 'asce' };
    await call('/template-editor', { action: 'preview', ...scope }, manager, 403);
    await call('/template-editor', { action: 'preview', ...scope, expectedVersion: edit.version }, admin, 404);
    const staged = await call('/template-editor', { action: 'preview', ...scope }, admin);
    const { applyTemplateEdits } = await vite.ssrLoadModule('/src/domain/templateEdits.mjs');
    const { freshStartSource } = await vite.ssrLoadModule('/src/domain/freshStartCatalog.ts');
    const { compileRequirementCatalog } = await vite.ssrLoadModule('/src/domain/requirementCatalog.mjs');
    const candidateSource = applyTemplateEdits(freshStartSource(), staged.changes);
    const candidateData = compileRequirementCatalog(catalog.data, candidateSource);
    const asce = resolveCompiledPrototypeLibrary(candidateData, 'asce', revision);
    const abe = resolveCompiledPrototypeLibrary(candidateData, 'abe', revision);
    assert.equal(asce.content.pages.contact.title, 'Contact preferences');
    assert.equal(abe.content.pages.contact.title, editor.values['contact-title'].abe.effective);
    assert.equal(asce.content.dialogs.beneficiary.addTitle, 'Name a beneficiary');
    assert.equal(asce.site.configuration.products.find(product => product.productKey === 'li-term')
      .amounts.find(rule => rule.value.applicantTypeKey === 'member').amount.pattern.value.maximum, Number(lowerLimit));
    assert.deepEqual(abe.products, resolveCompiledPrototypeLibrary(publishedData, 'abe', revision).products);
    for (const key of ['home.landing-notice.continue', 'coverage.dialog.dependent.confirm', 'eligibility.verification.continue']) {
      assert.equal(candidateData.contentValues.find(row => row.contentKey === key && row.scope === 'global').value, 'Continue application');
    }
    assert.equal((await call('/template-editor', { action: 'list' }, admin)).values['contact-title'].asce.effective, editor.values['contact-title'].asce.effective);
    const files = await templateSourceWrites(staged.changes, path => readFile(new URL('../' + path, import.meta.url), 'utf8').catch(error => {
      if (error.code === 'ENOENT') return null;
      throw error;
    }));
    assert.equal(files.get('requirements/global/content/common.json').document['action.continue'], 'Continue application');
    assert.equal(files.get('requirements/parked/sites/ama/pages/contact.json').document.content['contact.title'], 'Contact preferences');
    assert.equal(files.get('requirements/global/products.json').document.products.find(product => product.id === 'li-term').amounts.adult.maximum, Number(lowerLimit));
    await assert.rejects(templateSourceWrites(staged.changes.map(change => ({ ...change, previous: 'Changed by another release' })), () => null), /changed since staging/);
    const queued = await call('/template-editor', { action: 'queue', ...scope }, admin);
    assert.equal(queued.status, 'queued');
    const competing = await call('/template-editor', { ...stage, changes: [{ property: 'continue', site: null, value: 'Go on' }] }, admin);
    await call('/template-editor', { action: 'queue', id: competing.id, expectedVersion: competing.version }, admin, 409);
    const beforePublish = await request('/api/portal/catalog');
    assert.equal(beforePublish.headers.get('X-Portal-Catalog-Revision'), revision);
    await beforePublish.body.cancel();
    const checkout = await mkdtemp(join(tmpdir(), 'portal-editor-test-'));
    try {
      for (const [path, file] of files) {
        if (file.original === null) continue;
        const destination = join(checkout, path);
        await mkdir(dirname(destination), { recursive: true });
        await writeFile(destination, file.original);
      }
      const workingCatalog = join(checkout, 'public/catalog/portal.json');
      await mkdir(dirname(workingCatalog), { recursive: true });
      await writeFile(workingCatalog, catalogText);
      const options = {
        checkout,
        refresh: () => writeFile(workingCatalog, JSON.stringify({ ...staticCatalog, revision: undefined, data: candidateData })),
        buildLocal: async () => { throw new Error('Test build failure'); },
        prepare: (catalogText, expectedRevision) => preparePortalDatabase(pool, { catalogText, expectedRevision }),
      };
      await assert.rejects(processTemplateRelease(pool, options), /Test build failure/);
      const failed = (await call('/template-editor', { action: 'list' }, admin)).drafts.find(draft => draft.id === edited.id);
      assert.equal(failed.status, 'failed');
      assert.equal(failed.releaseError, 'Test build failure');
      assert.equal(await checkPortalCatalog(pool, catalogText), revision);
      await call('/template-editor', { action: 'retry', id: failed.id, expectedVersion: failed.version }, admin);
      assert.equal(await processTemplateRelease(pool, { ...options, buildLocal: async () => {} }), true);
    } finally {
      await rm(checkout, { recursive: true, force: true });
    }
    const afterPublish = await call('/template-editor', { action: 'list' }, admin);
    assert.equal(afterPublish.values['contact-title'].asce.assigned, 'Contact preferences');
    assert.equal(afterPublish.values['contact-title'].ama.assigned, 'Contact preferences');
    assert.equal(afterPublish.values['contact-title'].abe.assigned, null);
    assert.equal(afterPublish.values[termLimit].asce.effective, lowerLimit);
    const older = await createSharedCatalogReader(path => request(path), '/', hash)();
    assert.equal(older.revision, revision);
    await call('/template-editor', { action: 'queue', id: competing.id, expectedVersion: competing.version }, admin, 409);
    const released = afterPublish.drafts.find(draft => draft.id === edited.id);
    assert.equal(released.status, 'published');
    assert.equal(released.targetRevision, afterPublish.revision);
    const revert = await call('/template-editor', { action: 'revert', id: edited.id, expectedVersion: released.version }, admin);
    assert.equal(revert.revertsId, edited.id);
    assert.equal(revert.changes.find(change => change.property === 'contact-title' && change.site === 'asce').value, null);
    assert.equal(revert.changes.find(change => change.property === 'continue').value, editor.values.continue.global.effective);
    assert.equal(revert.changes.find(change => change.property === termLimit).value, currentLimit);
    await preparePortalDatabase(pool, { catalogText, expectedRevision: released.targetRevision });

    const draft = await call('/drafts', { action: 'create', siteKey: 'asce', baseRevision: revision }, admin);
    const saveDraft = { action: 'save', id: draft.id, expectedVersion: draft.version, formTemplate: 'single' };
    await call('/drafts', saveDraft, manager, 403);
    await call('/drafts', saveDraft, admin);
    await call('/drafts', saveDraft, admin, 409);
    const reopened = await call('/drafts', { action: 'get', id: draft.id }, manager);
    assert.equal(reopened.formTemplate, 'single');
    const { resolvePortalDraft } = await vite.ssrLoadModule('/src/services/portalDrafts.ts');
    const preview = resolvePortalDraft(catalog, 'asce', reopened);
    assert.equal(preview.client.features.defaultTemplate, 'single');
    assert.equal(resolveCompiledPrototypeLibrary(publishedData, 'asce', revision).client.features.defaultTemplate, 'multi');
    const { syntheticRatingService } = await vite.ssrLoadModule('/src/domain/pricing.ts');
    const quote = await syntheticRatingService(preview.products).quote({ siteKey: 'asce', productKey: 'li-term', amount: 100000, frequency: 'annual', dimensions: {} });
    assert.ok(quote.premiumCents > 0);
    assert.match(quote.authority, /Synthetic/);
    assert.equal(Math.round(quote.components.reduce((total, item) => total + item.amount, 0) * 100), quote.premiumCents);
    assert.throws(() => resolvePortalDraft(catalog, 'abe', reopened), /Site or Library revision/);
    const other = await call('/drafts', { action: 'create', siteKey: 'abe', baseRevision: revision }, admin);
    await call('/drafts', { action: 'get', id: other.id }, manager, 404);

    const siteKey = 'asce';
    const email = 'test-applicant@example.test';
    const values = {
      email, coverageSelections: ['li-term', 'li-10yr'], productApplicants: { 'li-term': ['member', 'spouse'], 'li-10yr': ['member'] },
      coverageAmounts: { 'li-term:member': 250000, 'li-term:spouse': 100000, 'li-10yr:member': 50000 },
      ignoredAnswer: 'excluded from database snapshot',
    };
    const save = await call('/applicant/save', { siteKey, recipient: email, revision, values });
    const workflow = { siteKey, recipient: email, applicationId: save.applicationId, writeCapability: save.writeCapability };
    const { rows: [stored] } = await query('SELECT state FROM portal_applicant_workflow WHERE site_key = $1', [siteKey]);
    assert.equal(stored.state.applications[save.applicationId].values.ignoredAnswer, undefined);
    await call('/applicant/workflow', { ...workflow, event: 'complete-signing' }, undefined, 409);
    await call('/applicant/workflow', { ...workflow, event: 'start-signing' });
    const result = await call('/applicant/workflow', { ...workflow, event: 'complete-signing' });
    const retry = await call('/applicant/workflow', { ...workflow, event: 'complete-signing' });
    assert.equal(result.applicationNumber, retry.applicationNumber);
    const list = await call('/applications', { action: 'list' }, admin);
    assert.equal(list.applications.length, 1);
    assert.equal(list.applications[0].applicationNumber, result.applicationNumber);
    assert.equal(list.applications[0].coverages.length, 3);
    assert.equal(list.events.length, 1);
    await call('/applications', { action: 'approve', id: save.applicationId }, manager, 403);
    await call('/applications', { action: 'approve', id: save.applicationId }, admin);
    await call('/applications', { action: 'reject', id: save.applicationId }, admin, 409);
    assert.equal((await call('/applications', { action: 'list' }, admin)).events.length, 2);

    await preparePortalDatabase(pool, { catalogText });
    assert.equal((await call('/applications', { action: 'list' }, admin)).applications.length, 1);
    assert.equal((await call('/drafts', { action: 'get', id: draft.id }, admin)).formTemplate, 'single');
    const equivalentCatalog = catalogText + '\n';
    const republished = await preparePortalDatabase(pool, { catalogText: equivalentCatalog });
    assert.notEqual(republished.revision, revision);
    assert.equal(await checkPortalCatalog(pool, equivalentCatalog), republished.revision);
    const republishedDraft = await call('/drafts', { action: 'get', id: draft.id }, admin);
    assert.equal(republishedDraft.baseRevision, republished.revision);
    assert.equal(republishedDraft.formTemplate, 'single');
    await call('/session', { action: 'logout' }, admin);
    await call('/sites', undefined, admin, 401);
  } finally {
    await Promise.all([vite.close(), db.close()]);
  }
});

test('backfills existing Site identities and preserves submissions, status, and equivalent drafts', async () => {
  const db = new PGlite();
  try {
    const query = async (sql, params) => params === undefined ? (await db.exec(sql))[0] : db.query(sql, params);
    const pool = { query, connect: async () => ({ query, release() {} }) };
    const catalogText = await readFile(new URL('../public/catalog/portal.json', import.meta.url), 'utf8');
    const legacy = JSON.parse(catalogText);
    legacy.data.clients = legacy.data.associationAliases.filter(alias => alias.sourceTable === 'clients').map(alias => alias.originalRecord);
    for (const row of legacy.data.sites) row.clientId = row.hostingAssociationId;
    const site = legacy.data.sites.find(row => row.key === 'asce');
    await query(await readFile(new URL('../netlify/database/migrations/0001_portal.sql', import.meta.url), 'utf8'));
    await query(await readFile(new URL('../netlify/database/migrations/0003_template_editor.sql', import.meta.url), 'utf8'));
    await query('INSERT INTO portal_catalog (id, revision, payload) VALUES (1, $1, $2)', ['legacy', JSON.stringify(legacy)]);
    await query("INSERT INTO portal_sites (site_key, identity, migration_stage, migration_status) VALUES ('asce', $1, 'QA', 'In progress')", [JSON.stringify(site)]);
    await query("INSERT INTO portal_site_drafts (id, site_key, base_revision, form_template) VALUES ('asce-draft', 'asce', 'legacy', 'single')");
    await query("INSERT INTO portal_applications (id, site_key, catalog_revision, submitted_at, record) VALUES ('existing', 'asce', 'legacy', now(), '{}')");
    const avma = legacy.data.sites.find(row => row.key === 'avmalifetrust');
    await query("INSERT INTO portal_sites (site_key, identity, migration_stage, migration_status) VALUES ('avma', $1, 'QA', 'In progress')", [JSON.stringify({ ...avma, id: 'avma', key: 'avma' })]);
    await query("INSERT INTO portal_users (id, email, display_name, role_key, password_hash) VALUES ('avma-manager', 'avma-manager@example.test', 'AVMA Manager', 'account-manager', 'unused')");
    await query("INSERT INTO portal_user_sites VALUES ('avma-manager', 'avma')");
    await query("INSERT INTO portal_site_drafts (id, site_key, base_revision) VALUES ('avma-draft', 'avma', 'legacy')");
    await query("INSERT INTO portal_applicant_workflow VALUES ('avma', '{\"applications\":{\"saved\":{\"siteKey\":\"avma\"}}}')");
    await query("INSERT INTO portal_applications (id, site_key, catalog_revision, submitted_at, record) VALUES ('avma-existing', 'avma', 'legacy', now(), '{\"siteKey\":\"avma\",\"siteId\":\"avma\"}')");
    const giRenames = [['ama-gi', 'amagi', 'ama'], ['waepa-gi', 'waepagi', 'waepa']];
    for (const [former, current] of giRenames) {
      const identity = legacy.data.sites.find(row => row.key === current);
      await query("INSERT INTO portal_sites (site_key, identity, migration_stage, migration_status) VALUES ($1, $2, 'QA', 'In progress')", [former, JSON.stringify({ ...identity, id: former, key: former })]);
      await query("INSERT INTO portal_user_sites VALUES ('avma-manager', $1)", [former]);
      await query("INSERT INTO portal_site_drafts (id, site_key, base_revision) VALUES ($1, $2, 'legacy')", [`${former}-draft`, former]);
      await query("INSERT INTO portal_template_drafts (id, base_revision, changes, reason, updated_by) VALUES ($1, 'legacy', $2, 'Site review', 'avma-manager')", [`${former}-editor-draft`, JSON.stringify([{ property: 'membership-next-label', site: former, value: 'Next' }])]);
      await query('INSERT INTO portal_applicant_workflow VALUES ($1, $2)', [former, JSON.stringify({ applications: { saved: { siteKey: former } } })]);
      await query("INSERT INTO portal_applications (id, site_key, catalog_revision, submitted_at, record) VALUES ($1, $2, 'legacy', now(), $3)", [`${former}-application`, former, JSON.stringify({ siteKey: former })]);
    }
    const { revision } = await preparePortalDatabase(pool, { catalogText });
    const { rows: [backfilled] } = await query(`SELECT s.identity, s.migration_stage, a.id AS association_id, t.name AS tpa_name
      FROM portal_sites s JOIN portal_associations a ON a.id = s.hosting_association_id JOIN portal_tpas t ON t.id = a.tpa_id
      WHERE s.site_key = 'asce'`);
    assert.equal(backfilled.migration_stage, 'QA');
    assert.equal(backfilled.association_id, site.hostingAssociationId);
    assert.equal(backfilled.tpa_name, 'Pearl Insurance');
    assert.equal(Object.hasOwn(backfilled.identity, 'clientId'), false);
    const { rows: [draft] } = await query("SELECT base_revision, form_template FROM portal_site_drafts WHERE id = 'asce-draft'");
    assert.deepEqual(draft, { base_revision: revision, form_template: 'single' });
    const { rows: [application] } = await query("SELECT site_key, catalog_revision FROM portal_applications WHERE id = 'existing'");
    assert.deepEqual(application, { site_key: 'asce', catalog_revision: 'legacy' });
    const { rows: [renamed] } = await query("SELECT migration_stage, hosting_association_id FROM portal_sites WHERE site_key = 'avmalifetrust'");
    assert.deepEqual(renamed, { migration_stage: 'QA', hosting_association_id: 'avma' });
    const { rows: [grant] } = await query("SELECT site_key FROM portal_user_sites WHERE user_id = 'avma-manager' AND site_key = 'avmalifetrust'");
    assert.equal(grant.site_key, 'avmalifetrust');
    const { rows: [avmaDraft] } = await query("SELECT site_key FROM portal_site_drafts WHERE id = 'avma-draft'");
    assert.equal(avmaDraft.site_key, 'avmalifetrust');
    const { rows: [workflow] } = await query("SELECT state FROM portal_applicant_workflow WHERE site_key = 'avmalifetrust'");
    assert.equal(workflow.state.applications.saved.siteKey, 'avmalifetrust');
    const { rows: [submission] } = await query("SELECT site_key, record, catalog_revision FROM portal_applications WHERE id = 'avma-existing'");
    assert.deepEqual(submission, { site_key: 'avmalifetrust', record: { siteKey: 'avmalifetrust', siteId: 'avmalifetrust' }, catalog_revision: 'legacy' });
    assert.equal((await query("SELECT site_key FROM portal_sites WHERE site_key = 'avma'")).rows.length, 0);
    for (const [former, current, association] of giRenames) {
      const { rows: [identity] } = await query("SELECT identity->>'name' AS name, hosting_association_id, migration_stage FROM portal_sites WHERE site_key = $1", [current]);
      assert.deepEqual(identity, { name: current, hosting_association_id: association, migration_stage: 'QA' });
      assert.equal((await query("SELECT site_key FROM portal_user_sites WHERE user_id = 'avma-manager' AND site_key = $1", [current])).rows[0].site_key, current);
      assert.equal((await query('SELECT site_key FROM portal_site_drafts WHERE id = $1', [`${former}-draft`])).rows[0].site_key, current);
      assert.deepEqual((await query('SELECT base_revision, changes FROM portal_template_drafts WHERE id = $1', [`${former}-editor-draft`])).rows[0], {
        base_revision: 'legacy', changes: [{ property: 'membership-next-label', site: current, value: 'Next' }],
      });
      assert.equal((await query('SELECT state FROM portal_applicant_workflow WHERE site_key = $1', [current])).rows[0].state.applications.saved.siteKey, current);
      assert.equal((await query('SELECT record FROM portal_applications WHERE id = $1', [`${former}-application`])).rows[0].record.siteKey, current);
      assert.equal((await query('SELECT site_key FROM portal_sites WHERE site_key = $1', [former])).rows.length, 0);
    }
    await assert.rejects(query("INSERT INTO portal_associations VALUES ('invalid', 'invalid', 'unknown', 'Invalid')"), /foreign key constraint/);
    await assert.rejects(query("UPDATE portal_sites SET hosting_association_id = NULL WHERE site_key = 'asce'"), /not-null constraint/);
  } finally {
    await db.close();
  }
});
