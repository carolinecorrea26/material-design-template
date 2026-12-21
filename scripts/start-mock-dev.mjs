import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expressPortalApi } from '../portals/server/middleware.mjs';
import { createServer as createViteServer } from 'vite';
import { createMockPlatform } from './mock-platform.mjs';
import { effectiveSiteSnapshotTables, normalizedSnapshotTables } from '../src/persistence/catalogTables.ts';
import { validateIdentityCatalog } from '../src/persistence/identityCatalog.ts';
import { bundlePath, compiledCatalog } from './catalog-parts.mjs';

const portalPort = Number(process.env.PORTAL_PROTOTYPE_PORT ?? 5180);
const mockPort = Number(process.env.PORTAL_PROTOTYPE_MOCK_PORT ?? 8787);
const statePath = resolve('.mock-platform/server-state.json');

// portal.json stores uncompiled data; the mock services hold it compiled, as every consumer loads it.
const catalog = compiledCatalog(JSON.parse(readFileSync(resolve(bundlePath), 'utf8')));
validateIdentityCatalog(catalog.data);
const database = catalog.data;
const analyticsTags = catalog.analyticsTags;
const operationsDatabase = JSON.parse(readFileSync(resolve("migration-artifacts/mock/operations-data.json"), "utf8"));
const inspections = new WeakMap();
const validatePayload = async payload => {
  if (!inspections.has(payload)) {
    inspections.set(payload, (async () => {
      const { isLibraryDraft } = await vite.ssrLoadModule('/src/domain/libraryDraft.ts');
      const { resolvePrototypeLibrary } = await vite.ssrLoadModule('/src/domain/prototypeLibrary.ts');
      const { applicablePrototypePages } = await vite.ssrLoadModule('/src/domain/buildReviewPages.ts');
      const { effectiveAnalyticsTags } = await vite.ssrLoadModule('/src/analytics/effectiveTags.ts');
      if (!isLibraryDraft(payload)) throw new Error('Invalid Library snapshot');
      const library = resolvePrototypeLibrary(payload.data, payload.siteKey, payload.baseRevision);
      return {
        pages: applicablePrototypePages(library).map(page => page.key),
        analytics: effectiveAnalyticsTags(analyticsTags, library),
      };
    })().catch(error => {
      inspections.delete(payload);
      throw error;
    }));
  }
  return inspections.get(payload);
};
const mock = createMockPlatform({
  accountSignInEnabled: false, operationsDatabase, database,
  prototypeTables: effectiveSiteSnapshotTables, libraryTables: normalizedSnapshotTables,
  analyticsTags, validatePayload, statePath, additionalOrigins: [`http://localhost:${portalPort}`, `http://127.0.0.1:${portalPort}`],
});

await new Promise((resolve, reject) => { mock.once('error', reject); mock.listen(mockPort, '127.0.0.1', resolve); });
const vite = await createViteServer({ plugins: [expressPortalApi({
  statePath: resolve('.mock-platform/express-cases.json'), prototypeStatePath: `${statePath}.applicants.json`,
}), { name: 'admin-passkey-domain', configureServer(server) { server.middlewares.use((req, res, next) => {
  const host = req.headers.host;
  if (host === `127.0.0.1:${portalPort}` && /^\/admin-center(?:[/?]|$)/.test(req.url ?? '')) {
    res.writeHead(302, { Location: `http://localhost:${portalPort}${req.url}`, 'Cache-Control': 'no-store' }); res.end(); return;
  }
  next();
}); } }], define: { 'import.meta.env.VITE_MOCK_PLATFORM_ENABLED': 'true', 'import.meta.env.VITE_FUTURE_PORTALS_ENABLED': 'true' }, server: { host: '127.0.0.1', port: portalPort, strictPort: true, proxy: { '/api/mock': `http://127.0.0.1:${mockPort}` } } });
try { await vite.listen(); } catch (error) { mock.close(); await vite.close(); throw error; }
console.log('Local mock platform enabled. PRASE/payment responses are synthetic. No emails are sent.');
vite.printUrls();
console.log(`Admin Center (passkey domain): http://localhost:${portalPort}/admin-center`);
const stop = async () => { mock.close(); await vite.close(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
