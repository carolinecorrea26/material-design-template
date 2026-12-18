import { useCanEdit } from '../../admin/AccountContext';
import { foundationRepositories } from "../../repositories/foundations";
import { getSitePrototypeUrl, getSiteTemplatePrototypeUrl } from "../../config/sitePrototype";
import { launchLinks } from "../../data/siteEnvironmentLinks";
import { siteMigrationStages, type SiteEnvironment, type SiteEnvironmentLink } from "../../domain/sites";
import { useId, useMemo, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Alert, Button, FormControl, InputLabel, MenuItem, Select, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { siteService } from "../../services/siteService";
import { readLibraryCatalog } from "../../services/libraryCatalogService";
import { portalDatabaseEnabled, readPortalSites } from "../../services/portalClient";
import type { DatabaseSchema, Site } from "../../persistence/types";
import { persistence } from "../../persistence/client";
import { useServiceData } from "../../hooks/useServiceData";
import { Workspace, WorkspaceHeader } from "../../components/admin/AdminPrimitives";
import SitePicker, { sitePickerOptions } from "../../components/admin/SitePicker";
import SiteLaunchLink from "../../components/admin/SiteLaunchLink";
import LibraryTag from "../../components/docs/LibraryTag";
import ResizableHeaderCell from "../../components/docs/ResizableHeaderCell";
import useResizableColumns from "../../components/docs/useResizableColumns";
import SearchField from "../../components/docs/SearchField";
import ResponsiveTableContainer from "../../components/docs/ResponsiveTableContainer";

type Data = Pick<DatabaseSchema, "sites" | "associationEntities" | "organizations" | "organizationProfiles"> & { links: SiteEnvironmentLink[] };
const environmentColumns: { label: string; environment: SiteEnvironment; width: number }[] = [
  { label: "UAT Sandbox", environment: "uat-sandbox", width: 148 },
  { label: "UAT", environment: "test", width: 134 },
  { label: "Pre-production", environment: "pre-production", width: 138 },
  { label: "Production", environment: "production", width: 126 },
];
const siteColumns = [
  { id: "association", label: "Association", width: 224, minWidth: 148 },
  { id: "site", label: "Site", width: 130, minWidth: 88 },
  { id: "prototype", label: "Prototype", width: 188, minWidth: 104 },
  ...environmentColumns.map(({ label, environment, width }) => ({ id: environment, label, width, minWidth: 104 })),
  { id: "status", label: "Status", width: 156, minWidth: 146 },
];
const initialWidths = Object.fromEntries(siteColumns.map(column => [column.id, column.width]));
const defaultMigrationStage = "Requirements";
const isReadOnlyCatalog = () => portalDatabaseEnabled || Boolean(import.meta.env.VITE_STANDALONE_HTML) || !import.meta.env.VITE_MOCK_PLATFORM_ENABLED;

async function load(): Promise<Data> {
  if (isReadOnlyCatalog()) {
    const [catalog, permittedSites] = await Promise.all([
      readLibraryCatalog("all"),
      portalDatabaseEnabled ? readPortalSites() : null,
    ]);
    const { sites, associationEntities, organizations, organizationProfiles, siteEnvironmentLinks: links } = catalog.data;
    if (!permittedSites) return { sites, associationEntities, organizations, organizationProfiles, links };

    const permittedKeys = new Set(permittedSites.map(site => site.key));
    const visibleSites = sites.filter(site => permittedKeys.has(site.key));
    const associationIds = new Set(visibleSites.map(site => site.hostingAssociationId));
    const visibleAssociations = associationEntities.filter(association => associationIds.has(association.id));
    const organizationIds = new Set(visibleAssociations.map(association => association.organizationId));
    return {
      sites: visibleSites,
      associationEntities: visibleAssociations,
      organizations: organizations.filter(organization => organizationIds.has(organization.id)),
      organizationProfiles,
      links,
    };
  }
  const [sites, associationEntities, organizations, organizationProfiles, links] = await Promise.all([
    siteService.getSites({ includeArchived: true }), foundationRepositories.associationEntities.list(), foundationRepositories.organizations.list(),
    persistence.list("organizationProfiles"), foundationRepositories.siteEnvironmentLinks.list(),
  ]);
  return { sites, associationEntities, organizations, organizationProfiles, links };
}

export default function SitesWorkspace() {
  const readOnlyCatalog = isReadOnlyCatalog();
  const canEdit = useCanEdit();
  const { data, error, loading, refresh } = useServiceData(load);
  const { widths, resize } = useResizableColumns(initialWidths);
  const [organizationId, setOrganizationId] = useState("all"); const [siteFilter, setSiteFilter] = useState("all");
  const [search, setSearch] = useState(""); const [hostingAssociationId, setHostingAssociationId] = useState("all"); const [status, setStatus] = useState("all");
  const associations = useMemo(() => data?.associationEntities ?? [], [data?.associationEntities]); const organizations = useMemo(() => data?.organizations ?? [], [data?.organizations]);
  const associationMap = useMemo(() => new Map(associations.map((association) => [association.id, association])), [associations]); const orgMap = useMemo(() => new Map(organizations.map((org) => [org.id, org])), [organizations]);
  const availableSites = useMemo(() => (data?.sites ?? []).filter(site =>
    (hostingAssociationId === "all" || site.hostingAssociationId === hostingAssociationId)
    && (organizationId === "all" || associationMap.get(site.hostingAssociationId)?.organizationId === organizationId)
  ), [data, hostingAssociationId, organizationId, associationMap]);
  const sites = availableSites.filter(site => {
    const association = associationMap.get(site.hostingAssociationId);
    const org = association && orgMap.get(association.organizationId);
    const haystack = `${site.name} ${site.key} ${association?.name} ${association?.acronym} ${org?.name}`.toLowerCase();
    return haystack.includes(search.toLowerCase()) && (siteFilter === "all" || site.key === siteFilter)
      && (status === "all" || (site.migrationStage ?? defaultMigrationStage) === status);
  });
  const siteOptions = data ? sitePickerOptions({ ...data, sites: availableSites }) : [];
  const sitesByKey = new Map(sites.map(site => [site.key, site]));
  const tpaGroups = new Map<string, { label: string; sites: Site[] }>();
  for (const option of siteOptions) {
    const site = sitesByKey.get(option.key);
    if (!site) continue;
    const group = tpaGroups.get(option.tpaId);
    if (group) group.sites.push(site);
    else tpaGroups.set(option.tpaId, { label: orgMap.get(option.tpaId)?.name ?? option.tpaLabel, sites: [site] });
  }
  return <Workspace><WorkspaceHeader title="Sites" description="Open site environments and track migration progress." actions={!readOnlyCatalog && <Button variant="contained" component={RouterLink} to="/admin-center/site-builder?view=new" disabled={!canEdit}>Create site</Button>} />
    {error && <Alert severity="error" action={<Button onClick={() => void refresh()}>Retry</Button>}>{error.message}</Alert>}{loading && <Typography color="text.secondary" role="status">Loading sites…</Typography>}
    <Stack direction={{ xs: "column", lg: "row" }} gap={1}>
      <Filter label="TPA / Organization" value={organizationId} onChange={(value) => { setOrganizationId(value); setHostingAssociationId("all"); setSiteFilter("all"); }} options={organizations.map((org) => ({ id: org.id, label: org.name }))} />
      <Filter label="Association" value={hostingAssociationId} onChange={(value) => { setHostingAssociationId(value); setSiteFilter("all"); }} options={associations.filter((association) => organizationId === "all" || association.organizationId === organizationId).map((association) => ({ id: association.id, label: association.acronym.toUpperCase() }))} />
      <Stack sx={{ minWidth: 150, flex: 1 }}>
        <SitePicker sites={siteOptions}
          siteId={siteFilter} onChange={setSiteFilter} allLabel="All Sites" />
      </Stack>
      <Filter label="Status" value={status} onChange={setStatus} options={siteMigrationStages.map((id) => ({ id, label: id }))} />
      <SearchField value={search} onChange={setSearch} placeholder="Search sites" />
    </Stack>
    {!loading && !error && sites.length === 0 && <Alert severity="info">No sites match these filters.</Alert>}
    {sites.length > 0 &&
      <ResponsiveTableContainer variant="library" resizable scrollLabel="Portal sites table scroll area">
        <Table size="small" aria-label="Portal sites" sx={{
          tableLayout: "fixed",
          width: siteColumns.reduce((total, column) => total + widths[column.id], 0),
          minWidth: "100%",
        }}>
          <colgroup>{siteColumns.map(column => <col key={column.id} style={{ width: widths[column.id] }} />)}</colgroup>
          <TableHead><TableRow>
            {siteColumns.map(column => <ResizableHeaderCell key={column.id} width={widths[column.id]} minWidth={column.minWidth}
              onResize={width => resize(column.id, width)}>{column.label}</ResizableHeaderCell>)}
          </TableRow></TableHead>
          {[...tpaGroups].map(([id, group]) => <TableBody key={id}>
            <TableRow>
              <TableCell component="th" scope="rowgroup" colSpan={siteColumns.length}>{group.label}</TableCell>
            </TableRow>
            {group.sites.map(site => {
              const association = associationMap.get(site.hostingAssociationId);
              const prototypeUrl = portalDatabaseEnabled ? getSiteTemplatePrototypeUrl(site.key, site.templateType) : getSitePrototypeUrl(site.key);
              return <TableRow key={site.id} hover>
                <TableCell>{association && <>
                  <Typography component="div" variant="caption" color="text.secondary" fontWeight={600}>
                    {association.acronym.toUpperCase()}
                  </Typography>
                  <Typography variant="body1">{association.name}</Typography>
                </>}</TableCell>
                <TableCell component="th" scope="row">{site.key}</TableCell>
                <TableCell><SiteLaunchLink url={prototypeUrl} label={`${site.key} prototype`} /></TableCell>
                {environmentColumns.map(({ environment }) => {
                  const links = launchLinks(data?.links ?? [], site.key, [environment]);
                  return <TableCell key={environment}>{links.length ? <Stack spacing={0.5}>
                    {links.map(link => <SiteLaunchLink key={link.id} url={link.url} label={link.label} showLabel={links.length > 1} />)}
                  </Stack> : <Typography component="span" variant="body2" color="text.disabled" aria-label="No URL configured">—</Typography>}</TableCell>;
                })}
                <TableCell><LibraryTag label={site.migrationStage ?? defaultMigrationStage} /></TableCell>
              </TableRow>;
            })}
          </TableBody>)}
        </Table>
      </ResponsiveTableContainer>}
  </Workspace>;
}

function Filter({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: Array<{ id: string; label: string }> }) {
  const labelId = useId();
  return <FormControl size="small" sx={{ minWidth: 150, flex: 1 }}><InputLabel id={labelId}>{label}</InputLabel><Select labelId={labelId} label={label} value={value} onChange={(event) => onChange(event.target.value)}><MenuItem value="all">All</MenuItem>{options.map((option) => <MenuItem key={option.id} value={option.id}>{option.label}</MenuItem>)}</Select></FormControl>;
}
