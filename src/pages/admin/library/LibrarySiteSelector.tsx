import { canonicalSiteKey, isSiteKey } from '../../../domain/siteIdentity.mjs';
import { useEffect, useState } from "react";
import { readLibraryIdentities } from "../../../services/libraryCatalogService";
import type { AssociationEntity, Site } from "../../../persistence/types";
import { Alert, Autocomplete, Button, createFilterOptions, ListSubheader, Paper, TextField, Typography } from "@mui/material";
import { useSearchParams } from "react-router-dom";
import type { SiteId } from "../../../domain/sites";
import { usePortalUser } from '../../../admin/AccountContext';
import library from '../../../../requirements/global/admin/library.json';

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
  if (error) return <Alert severity="error">Site identities could not be loaded: {error}<Button onClick={() => { setError(null); setGeneration(value => value + 1); }}>Retry</Button></Alert>;
  if (!catalog) return <Typography role="status">Loading Site identities…</Typography>;
  const { sites, associationEntities } = catalog;
  const visibleSites = user?.roleKey === 'account-manager' ? sites.filter(site => user.siteKeys.includes(site.key)) : sites;
  const associations = new Map(associationEntities.map(association => [association.id, association]));
  const groupLabel = (group: string) => group === 'all' ? library.labels.globalTemplate : associations.get(group)?.acronym ?? group;
  const options = [{ id: "all", label: library.labels.globalTemplate, group: "all" }, ...visibleSites
    .map(site => ({ id: site.key, label: site.name, group: site.hostingAssociationId }))
    .sort((a, b) => groupLabel(a.group).localeCompare(groupLabel(b.group)) || a.group.localeCompare(b.group) || a.label.localeCompare(b.label))];
  const filterOptions = createFilterOptions<(typeof options)[number]>({
    stringify: option => [option.label, option.id, groupLabel(option.group), associations.get(option.group)?.name].join(' '),
  });
  const selected = options.find(option => option.id === siteId);
  if (!selected) return <Alert severity="error">The selected Site is unavailable in the stored catalog.<Button onClick={() => onChange('all')}>Show all Sites</Button></Alert>;
  return <Paper component="section" aria-label="Site scope selector" variant="outlined" sx={{ p: 2 }}>
    <Typography variant="subtitle2">Effective Site scope</Typography>
    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Browse shared definitions or choose a Site to see its effective configuration.</Typography>
    <Autocomplete options={options} value={selected} disableClearable groupBy={option => option.group} filterOptions={filterOptions} getOptionKey={option => option.id}
      renderGroup={({ key, group, children }) => <li key={key}><ListSubheader component="div">{groupLabel(group)}</ListSubheader><ul style={{ padding: 0 }}>{children}</ul></li>}
      getOptionLabel={option => option.label} isOptionEqualToValue={(a, b) => a.id === b.id} onChange={(_, option) => onChange(option.id)} sx={{ maxWidth: 640 }} renderInput={params => <TextField {...params} label="Search by Site acronym or Association" />} />
  </Paper>;
}
