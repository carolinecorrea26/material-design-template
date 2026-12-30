import { canonicalSiteKey } from '../../../../domain/siteIdentity.mjs';
import { useEffect } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { getSite, siteEntities, type SiteId } from "../../../../data";
import { usePortalUser } from '../../../../admin/AccountContext';
import { usesSharedLibraryScope } from '../libraryViewScope';
import AdminSiteSelector from "../../../../components/admin/AdminSiteSelector";

export type LibrarySelection = SiteId | "all";
export function getLibrarySelection(search: URLSearchParams): LibrarySelection {
  const value = search.get("site");
  const requested = value ? canonicalSiteKey(value) : null;
  if (search.get("scope") === "global" || !requested || requested === "all" || (!getSite(requested) && !/^[a-z][a-z0-9-]{2,79}$/.test(requested))) return "all";
  return requested;
}
export function useLibrarySelection(preserveView = false): [LibrarySelection, (selection: LibrarySelection) => void] {
  const [search, setSearch] = useSearchParams();
  const { pathname } = useLocation();
  const user = usePortalUser();
  const requestedSelection = getLibrarySelection(search);
  const selection = user?.roleKey === 'account-manager' && requestedSelection !== 'all' && !user.siteKeys.includes(requestedSelection) ? 'all' : requestedSelection;
  useEffect(() => {
    const requested = search.get('site');
    if (requested && canonicalSiteKey(requested) !== requested) setSearch(previous => {
      const next = new URLSearchParams(previous); next.set('site', canonicalSiteKey(requested)); return next;
    }, { replace: true });
  }, [search, setSearch]);
  return [selection, nextSelection => {
    const next = new URLSearchParams({ site: nextSelection });
    const libraryView = preserveView ? [
      'view', 'pageView', 'table', 'q', 'pages', 'usedInPage', 'area', 'channel', 'product', 'rider', 'flow', 'stage',
      'contentSection', 'ruleSection', 'configurationSection', 'group', 'categories', 'hierarchy', 'applicant',
      'status', 'templates', 'filter.scope', 'fromRule', 'emailPath', 'recipient', 'example', 'field',
    ] : [];
    const isSharedView = usesSharedLibraryScope(pathname.split('/').filter(Boolean).at(-1), search);
    const retained = isSharedView ? libraryView.filter(key => key !== 'templates') : ['projectState', 'libraryTemplate', ...libraryView];
    for (const key of retained) {
      const value = search.get(key);
      if (value) next.set(key, value);
    }
    setSearch(next, { replace: true });
  }];
}
/** A concrete Site is required by legacy effective inspectors; All inspectors
 * read their complete catalogs and do not use this fallback as their inventory. */
export function useLibrarySite(): [SiteId, (siteId: SiteId) => void] {
  const [selection, setSelection] = useLibrarySelection();
  return [selection === "all" ? siteEntities[0].id : selection, setSelection];
}

export default function LibrarySiteSelector(props: { siteId: LibrarySelection; onChange: (siteId: LibrarySelection) => void }) {
  return <AdminSiteSelector {...props} />;
}
