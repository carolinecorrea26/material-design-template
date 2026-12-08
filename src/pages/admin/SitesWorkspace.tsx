import { applicationTemplate, applicationTemplateOptions } from '../../domain/ruleTemplates.mjs';
import { useCanEdit } from '../../admin/AccountContext';
import { foundationRepositories } from "../../repositories/foundations";
import { getSitePrototypeUrl } from "../../config/sitePrototype";
import { launchLinks } from "../../data/siteEnvironmentLinks";
import type { SiteEnvironment, SiteEnvironmentLink } from "../../domain/sites";
import { canonicalSiteKey, isSiteKey } from "../../domain/siteIdentity.mjs";
import { useId, useMemo, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, InputLabel, Link, MenuItem, Select, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { siteService } from "../../services/siteService";
import type { AssociationEntity, Organization, Site } from "../../persistence/types";
import { useServiceData } from "../../hooks/useServiceData";
import { StatusChip, Workspace, WorkspaceHeader } from "../../components/admin/AdminPrimitives";
import SearchField from "../../components/docs/SearchField";
import ResponsiveTableContainer from "../../components/docs/ResponsiveTableContainer";

type Data = { sites: Site[]; associationEntities: AssociationEntity[]; organizations: Organization[]; links: SiteEnvironmentLink[] };
const load = async (): Promise<Data> => ({ sites: await siteService.getSites({ includeArchived: true }), associationEntities: await foundationRepositories.associationEntities.list(), organizations: await foundationRepositories.organizations.list(), links: await foundationRepositories.siteEnvironmentLinks.list() });
const environmentLabels = {
  test: 'Test', 'pre-production': 'Pre-production', production: 'Production', automation: 'Automation',
} satisfies Partial<Record<SiteEnvironment, string>>;
const environments = Object.keys(environmentLabels) as (keyof typeof environmentLabels)[];
const statusLabels = { active: 'Active', inactive: 'Inactive', archived: 'Archived' } as const;

export default function SitesWorkspace() {
  const canEdit = useCanEdit() && !import.meta.env.VITE_STANDALONE_HTML;
  const { data, error, loading, refresh } = useServiceData(load);
  const [organizationId, setOrganizationId] = useState("all"); const [siteFilter, setSiteFilter] = useState("all");
  const [search, setSearch] = useState(""); const [hostingAssociationId, setHostingAssociationId] = useState("all"); const [status, setStatus] = useState("all");
  const [editing, setEditing] = useState<Site | "new" | null>(null); const [form, setForm] = useState({ key: "", hostingAssociationId: "", environment: "demo", templateType: applicationTemplate.default }); const [saving, setSaving] = useState(false);
  const associations = useMemo(() => data?.associationEntities ?? [], [data?.associationEntities]); const organizations = useMemo(() => data?.organizations ?? [], [data?.organizations]);
  const associationMap = useMemo(() => new Map(associations.map((association) => [association.id, association])), [associations]); const orgMap = useMemo(() => new Map(organizations.map((org) => [org.id, org])), [organizations]);
  const sites = useMemo(() => (data?.sites ?? []).filter((site) => { const association = associationMap.get(site.hostingAssociationId); const org = association && orgMap.get(association.organizationId); const haystack = `${site.name} ${site.key} ${association?.name} ${association?.acronym} ${org?.name}`.toLowerCase(); return haystack.includes(search.toLowerCase()) && (organizationId === "all" || association?.organizationId === organizationId) && (siteFilter === "all" || site.id === siteFilter) && (hostingAssociationId === "all" || site.hostingAssociationId === hostingAssociationId) && (status === "all" || (site.deletedAt ? "archived" : site.status) === status); }), [data, search, hostingAssociationId, organizationId, siteFilter, status, associationMap, orgMap]);
  const openNew = () => { setForm({ key: "", hostingAssociationId: associations[0]?.id ?? "", environment: "demo", templateType: applicationTemplate.default }); setEditing("new"); };
  const openEdit = (site: Site) => { setForm({ key: site.key, hostingAssociationId: site.hostingAssociationId, environment: site.environment, templateType: site.templateType }); setEditing(site); };
  const acronym = form.key.trim().toLowerCase();
  const acronymTaken = editing === "new" && (canonicalSiteKey(acronym) !== acronym || data?.sites.some(site => site.key === acronym));
  const save = async () => {
    setSaving(true);
    try {
      if (editing === "new") await siteService.createSite({
        ...form, key: acronym, name: acronym, displayName: acronym, legacyClientId: associationMap.get(form.hostingAssociationId)?.key ?? "demo",
      });
      else if (editing) await siteService.updateSite(editing.id, { environment: form.environment, templateType: form.templateType });
      setEditing(null);
      await refresh();
    } finally { setSaving(false); }
  };
  const toggleArchive = async (site: Site) => { if (site.deletedAt) await siteService.restoreSite(site.id); else await siteService.archiveSite(site.id); await refresh(); };
  const environmentLinks = new Map(sites.map(site => [site.key, launchLinks(data?.links ?? [], site.key, environments)]));
  const showEnvironments = [...environmentLinks.values()].some(links => links.length > 0);
  return <Workspace><WorkspaceHeader title="Sites" actions={canEdit && <Button variant="contained" onClick={openNew}>Create Site</Button>} />
    {error && <Alert severity="error">{error.message}</Alert>}{loading && <Typography role="status" color="text.secondary">Loading Sites…</Typography>}
    <Stack direction={{ xs: "column", lg: "row" }} gap={1}>
      <Filter label="TPA" value={organizationId} onChange={(value) => { setOrganizationId(value); setHostingAssociationId("all"); setSiteFilter("all"); }} options={organizations.map((org) => ({ id: org.id, label: org.name }))} />
      <Filter label="Association" value={hostingAssociationId} onChange={(value) => { setHostingAssociationId(value); setSiteFilter("all"); }} options={associations.filter((association) => organizationId === "all" || association.organizationId === organizationId).map((association) => ({ id: association.id, label: association.acronym }))} />
      <Filter label="Site" value={siteFilter} onChange={setSiteFilter} options={(data?.sites ?? []).filter((site) => (hostingAssociationId === "all" || site.hostingAssociationId === hostingAssociationId) && (organizationId === "all" || associationMap.get(site.hostingAssociationId)?.organizationId === organizationId)).map((site) => ({ id: site.id, label: site.name }))} />
      <Filter label="Status" value={status} onChange={setStatus} options={Object.entries(statusLabels).map(([id, label]) => ({ id, label }))} />
      <SearchField value={search} onChange={setSearch} placeholder="Search Sites" />
    </Stack>
    {!loading && sites.length === 0 ? <Alert severity="info">No Sites match these filters.</Alert> : <ResponsiveTableContainer><Table size="small" aria-label="Sites">
      <TableHead><TableRow><TableCell>Site</TableCell><TableCell>TPA</TableCell><TableCell>Association</TableCell><TableCell>Status</TableCell>{showEnvironments && <TableCell>Environments</TableCell>}<TableCell>Actions</TableCell></TableRow></TableHead>
      <TableBody>{sites.map(site => {
        const association = associationMap.get(site.hostingAssociationId);
        const links = environmentLinks.get(site.key) ?? [];
        return <TableRow key={site.id} hover>
          <TableCell component="th" scope="row"><Link href={getSitePrototypeUrl(site.key, undefined, { template: site.templateType })} target="_blank" rel="noopener noreferrer" aria-label={`${site.name} prototype`}>{site.name}</Link></TableCell>
          <TableCell>{association ? orgMap.get(association.organizationId)?.name : '—'}</TableCell>
          <TableCell>{association?.name}</TableCell>
          <TableCell><StatusChip label={statusLabels[site.deletedAt ? 'archived' : site.status]} /></TableCell>
          {showEnvironments && <TableCell><Stack direction="row" gap={1.5} flexWrap="wrap">{environments.flatMap(environment => {
            const matches = links.filter(link => link.environment === environment);
            return matches.map(link => <Link key={link.id} href={link.url} target="_blank" rel="noopener noreferrer" aria-label={matches.length === 1 ? `${site.name} ${environmentLabels[environment]}` : undefined}>{matches.length === 1 ? environmentLabels[environment] : link.label}</Link>);
          })}</Stack></TableCell>}
          <TableCell><Stack direction="row" gap={1} alignItems="center">
            <Link component={RouterLink} to={`/admin-center/library?site=${encodeURIComponent(site.key)}`} aria-label={`${site.name} in the Library`}>Library</Link>
            {canEdit && <><Button size="small" onClick={() => openEdit(site)}>Edit</Button><Button size="small" color={site.deletedAt ? 'primary' : 'warning'} onClick={() => void toggleArchive(site)}>{site.deletedAt ? 'Restore' : 'Archive'}</Button></>}
          </Stack></TableCell>
        </TableRow>;
      })}</TableBody>
    </Table></ResponsiveTableContainer>}
    <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} fullWidth maxWidth="sm"><DialogTitle>{editing === "new" ? "Create Site" : "Edit Site"}</DialogTitle><DialogContent><Stack gap={2} sx={{ pt: 1 }}>
      <TextField label="Site acronym" value={form.key} disabled={editing !== "new"} error={Boolean(acronymTaken)} helperText={acronymTaken ? "That Site acronym is already in use." : "Used in Site URLs."} onChange={(e) => setForm({ ...form, key: e.target.value })} />
      <FormControl><InputLabel>Association</InputLabel><Select label="Association" value={form.hostingAssociationId} disabled={editing !== "new"} onChange={(e) => setForm({ ...form, hostingAssociationId: e.target.value })}>{associations.map((association) => <MenuItem key={association.id} value={association.id}>{association.name}</MenuItem>)}</Select></FormControl><TextField label="Environment" value={form.environment} onChange={(e) => setForm({ ...form, environment: e.target.value })} /><FormControl><InputLabel>{applicationTemplate.name}</InputLabel><Select label={applicationTemplate.name} value={form.templateType} onChange={(e) => setForm({ ...form, templateType: e.target.value as "single" | "multi" })}>{applicationTemplateOptions.map(option => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}</Select></FormControl></Stack></DialogContent><DialogActions><Button onClick={() => setEditing(null)}>Cancel</Button><Button variant="contained" disabled={!canEdit || saving || (editing === "new" && (!isSiteKey(acronym) || acronymTaken)) || !form.hostingAssociationId} onClick={() => void save()}>{saving ? "Saving…" : "Save"}</Button></DialogActions></Dialog>
  </Workspace>;
}

function Filter({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: Array<{ id: string; label: string }> }) {
  const labelId = useId();
  return <FormControl size="small" sx={{ minWidth: 150, flex: 1 }}><InputLabel id={labelId}>{label}</InputLabel><Select labelId={labelId} label={label} value={value} onChange={(event) => onChange(event.target.value)}><MenuItem value="all">All</MenuItem>{options.map((option) => <MenuItem key={option.id} value={option.id}>{option.label}</MenuItem>)}</Select></FormControl>;
}
