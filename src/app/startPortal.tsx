import { installAnalyticsSpecifications } from '../analytics/effectiveTags';
import { freshStartSource, withFreshStartCatalog } from '../domain/freshStartCatalog';
import { compileApplicationSiteIdentities } from '../domain/requirementApplicationCatalog.mjs';
import { canonicalSiteKey } from '../domain/siteIdentity.mjs';
import React from "react";
import type { Root } from "react-dom/client";
import { resolveSiteId } from "../data/activeSite";
import { getPrototypeLibrary, installPrototypeLibrary, resolveCompiledPrototypeLibrary, resolvePrototypeLibrary, validatePrototypeEnvelope, type PrototypeLibrary } from "../domain/prototypeLibrary";
import { prototypeCatalogData, PublishedCatalogMismatchError, readSharedCatalog } from '../persistence/sharedCatalog';
import { mockRequest } from "../mock/client";
import { portalDatabaseEnabled, portalPageInspection, portalRequest } from '../services/portalClient';
import { applyTemplateEdits } from '../domain/templateEdits.mjs';
import type { TemplateDraft } from '../services/templateEditor';
import { openPortalDraft, resolvePortalDraft } from '../services/portalDrafts';
import { isTutorialPreviewLocation } from '../domain/tutorialPreviewLocation';

export async function startPortal(root: Root, onSiteResolved?: (library: PrototypeLibrary) => void) {
  const catalog = await readSharedCatalog();
  const data = prototypeCatalogData(catalog);
  const identities = compileApplicationSiteIdentities(data, freshStartSource(), undefined, catalog.siteScope);
  const sourceSite = resolveSiteId(identities.sites.filter(site => site.status === 'active' && !site.deletedAt).map(site => site.key));
  const params = new URLSearchParams(window.location.search);
  const draftId = portalDatabaseEnabled ? params.get('portalDraft') : null;
  const templateDraftId = portalDatabaseEnabled ? params.get('templateDraft') : null;
  const pathname = import.meta.env.VITE_STANDALONE_HTML ? window.location.hash.slice(1) : window.location.pathname;
  const isAdmin = pathname.startsWith('/admin-center');
  const tutorialPreview = isTutorialPreviewLocation(window.location);
  // Advisor guide previews use the reviewed catalog that supplied the PDFs.
  const advisorGuidePreview = tutorialPreview && !params.has('record');
  const browserDraftSessionKey = 'siteBuilderBrowserPreview';
  const requestedDraft = isAdmin ? null : params.get('browserDraft');
  if (!isAdmin && !requestedDraft && (params.has('site') || params.has('client') || draftId || templateDraftId)) {
    sessionStorage.removeItem(browserDraftSessionKey);
  }
  const savedBrowserPreview = isAdmin ? null : sessionStorage.getItem(browserDraftSessionKey);
  const [savedDraftId, savedBuildSite] = savedBrowserPreview?.split(':') ?? [];
  const browserDraftId = requestedDraft ?? savedDraftId;
  if (browserDraftId) {
    try {
      const { readSiteBuilderPreview } = await import('../services/siteBuilderPreview');
      const { draft, data } = await readSiteBuilderPreview(browserDraftId, 'browser');
      const previewSite = requestedDraft ? params.get('buildSite') : savedBuildSite;
      if (canonicalSiteKey(previewSite ?? '') !== draft.siteKey) throw new Error('Choose the Site associated with this draft.');
      installPrototypeLibrary(resolveCompiledPrototypeLibrary(data, draft.siteKey, `draft:builder:${browserDraftId}:${draft.editVersion}`));
      sessionStorage.setItem(browserDraftSessionKey, `${browserDraftId}:${previewSite}`);
    } catch (error) {
      root.render(`Draft preview unavailable. ${error instanceof Error ? error.message : ''}`);
      return;
    }
  } else if (templateDraftId) {
    try {
      if (canonicalSiteKey(params.get('site') ?? '') !== sourceSite) throw new Error('Choose a Site for the preview.');
      const draft = await portalRequest<TemplateDraft & { previewRevision: string }>('/template-editor', {
        action: 'preview', id: templateDraftId, site: sourceSite, expectedVersion: Number(params.get('draftVersion')),
      });
      if (draft.previewRevision !== catalog.revision) throw new PublishedCatalogMismatchError();
      installPrototypeLibrary(resolvePrototypeLibrary(data, sourceSite, `draft:${draft.id}:${draft.version}`, applyTemplateEdits(freshStartSource(), draft.changes)));
    } catch (error) {
      root.render(`Draft preview unavailable. ${error instanceof Error ? error.message : ''}`);
      return;
    }
  } else if (draftId) {
    try {
      if (canonicalSiteKey(params.get('site') ?? '') !== sourceSite) throw new Error('Choose the Site associated with this draft.');
      installPrototypeLibrary(resolvePortalDraft(catalog, sourceSite, await openPortalDraft(draftId)));
    } catch (error) {
      root.render(`Draft preview unavailable. ${error instanceof Error ? error.message : ''}`);
      return;
    }
  } else if (!portalDatabaseEnabled && import.meta.env.VITE_MOCK_PLATFORM_ENABLED && !advisorGuidePreview) {
    // Only explicit preview links select release data; default applicant activation stays unchanged.
    const environment = params.get('environment');
    if (environment && ['uat', 'production'].includes(environment)) sessionStorage.setItem('prototypeReleaseEnvironment', environment);
    else if (params.has('site')) sessionStorage.removeItem('prototypeReleaseEnvironment');
    if (params.has('site')) sessionStorage.removeItem('previewBuildSite');
    if (params.has('buildSite')) sessionStorage.setItem('previewBuildSite', params.get('buildSite')!);
    const siteKey = isAdmin ? sourceSite : canonicalSiteKey(params.get('buildSite') ?? sessionStorage.getItem('previewBuildSite') ?? sourceSite);
    installPrototypeLibrary(validatePrototypeEnvelope(await mockRequest('/prototype/library', { siteKey }), siteKey));
  } else {
    const compiled = withFreshStartCatalog(identities, sourceSite, catalog.siteScope);
    installPrototypeLibrary(resolveCompiledPrototypeLibrary(compiled, sourceSite, catalog.revision));
  }
  const installed = getPrototypeLibrary();
  if (installed && !isAdmin) {
    onSiteResolved?.(installed);
    installAnalyticsSpecifications(installed, catalog.analyticsTags);
  }
  if (tutorialPreview) {
    const { renderTutorialPreview } = await import('../dev/preview/TutorialPreviewApp');
    renderTutorialPreview(root);
    return;
  }
  const { normalizeInitialApplicationEntry, normalizeInitialCoverageEntry } = await import('./coverageEntryNavigation');
  const incoming = new URL(window.location.href);
  const standalone = Boolean(import.meta.env.VITE_STANDALONE_HTML);
  const entry = normalizeInitialCoverageEntry(incoming, import.meta.env.BASE_URL, standalone)
    ?? normalizeInitialApplicationEntry(incoming, import.meta.env.BASE_URL, standalone);
  if (entry) window.history.replaceState(window.history.state, '', entry);
  // Applicant modules capture their configuration at import time.
  const { default: App } = await import('./App');
  const browserPreviewExit = browserDraftId ? (await import('../config/sitePrototype')).getSitePrototypeUrl(sourceSite) : null;
  const previewNotice = templateDraftId ? 'Template & Site Editor draft preview. Submissions are disabled.' : (draftId || browserDraftId) ? 'Site Builder draft preview. Submissions are disabled.'
    : portalPageInspection ? `${params.has('editorPreview') ? 'Template & Site Editor' : 'Library'} page preview. Submissions are disabled.` : null;
  root.render(<React.StrictMode>
    {previewNotice && <p role="status" style={{ margin: 0, padding: '0.5rem', textAlign: 'center', background: '#e9f3ff' }}>
      {previewNotice}{browserPreviewExit && <> <a href={browserPreviewExit}>Exit preview</a></>}
    </p>}
    <App />
  </React.StrictMode>);
}

export function startupFailureMessage(error: unknown) {
  return error instanceof PublishedCatalogMismatchError ? error.message : undefined;
}
