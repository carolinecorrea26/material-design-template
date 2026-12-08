import { canonicalSiteKey, isSiteKey } from '../../../domain/siteIdentity.mjs';
import { useEffect, useState } from "react";
import { readLibraryIdentities } from "../../../services/libraryCatalogService";
import type { AssociationEntity, Site } from "../../../persistence/types";
import { Alert, Button, Paper, Typography } from "@mui/material";
import { useSearchParams } from "react-router-dom";
import type { SiteId } from "../../../domain/sites";
import { usePortalUser } from '../../../admin/AccountContext';
import { globalTemplateChoice, siteChoices } from '../siteChoices';
import SitePicker from '../SitePicker';

export type LibrarySelection = SiteId | "all";
export function getLibrarySelection(search: URLSearchParams): LibrarySelection {
  const value = search.get("site");
  const requested = value ? canonicalSiteKey(value) : null;
  if (search.get("scope") === "global" || !requested || !isSiteKey(requested)) return "all";
  return requested;
}
export function useLibrarySelection(preserveView = false): [LibrarySelection, (selection: LibrarySelection) => void] {
  const [search, setSearch] = useSearchParams();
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
    const view = search.get("view");
    if (preserveView && view) next.set("view", view);
    setSearch(next, { replace: true });
  }];
}
export default function LibrarySiteSelector({ siteId, onChange }: { siteId: LibrarySelection; onChange: (siteId: LibrarySelection) => void }) {
  const user = usePortalUser();
  const [catalog, setCatalog] = useState<{ sites: Site[]; associationEntities: AssociationEntity[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    let active = true;
    readLibraryIdentities().then(result => { if (active) setCatalog(result); }).catch(value => { if (active) setError(value instanceof Error ? value.message : String(value)); });
    return () => { active = false; };
  }, [generation]);
  if (error) return <Alert severity="error" action={<Button onClick={() => { setError(null); setGeneration(value => value + 1); }}>Retry</Button>}>Could not load Sites. {error}</Alert>;
  if (!catalog) return <Typography role="status">Loading Sites…</Typography>;
  const { sites, associationEntities } = catalog;
  const visibleSites = user?.roleKey === 'account-manager' ? sites.filter(site => user.siteKeys.includes(site.key)) : sites;
  const options = [globalTemplateChoice, ...siteChoices(visibleSites, associationEntities)];
  if (!options.some(option => option.id === siteId)) return <Alert severity="info" action={<Button onClick={() => onChange('all')}>{globalTemplateChoice.label}</Button>}>Site unavailable.</Alert>;
  return <Paper component="section" aria-label="Site scope selector" variant="outlined" sx={{ p: 2 }}>
    <SitePicker options={options} site={siteId} onChange={onChange} sx={{ maxWidth: 640 }} />
  </Paper>;
}
