import { lazy, Suspense } from "react";
import LoadingSpinner from "../../components/feedback/LoadingSpinner";
import { Link as RouterLink, Navigate, useParams, useSearchParams } from "react-router-dom";
import { Alert, Box, Button, Stack, Tab, Tabs, useMediaQuery, Typography } from "@mui/material";
import { portalDatabaseEnabled } from '../../services/portalClient';
import { Workspace } from "../../components/admin/AdminPrimitives";
import SitePreview from "../../components/docs/SitePreview";
import LibrarySiteSelector, { useLibrarySelection } from "./library/LibrarySiteSelector";
import { LibraryScopeContext, type LibraryScope } from "./library/LibraryScope";
import { libraryHref } from "./library/LibraryLink";
import { LibraryCatalogProvider, useLibraryCatalog } from "./library/LibraryCatalogContext";
import { resolvePageCatalog } from "../../domain/pageCatalog";
import StoredLibraryDomain from "./library/StoredLibraryDomain";
import StoredPagesLibrary from "./library/StoredPagesLibrary";
import StoredFieldsLibrary from "./library/StoredFieldsLibrary";
import AnalyticsLibrary from "./library/AnalyticsLibrary";
import ContentLibrary from "./library/ContentLibrary";
import SiteInformationLibrary from "./library/SiteInformationLibrary";
import RulesLibrary from "./library/RulesLibrary";
import ConfigurationsLibrary from "./library/ConfigurationsLibrary";
import ValidationLibrary from "./library/ValidationLibrary";
import AccessibilityLibrary from "./library/AccessibilityLibrary";
import FormsLibrary from "./library/FormsLibrary";
import { usePortalUser } from "../../admin/AccountContext";
import { useServiceData } from "../../hooks/useServiceData";
import { readSiteBuilderPreview } from "../../services/siteBuilderPreview";
import CoverageLibrary, { CoverageTables } from "./library/CoverageLibrary";
import { legacyCoverageLibraryHref } from "./library/coverageLibraryNavigation";
import ComponentCatalogTable from "../../components/docs/ComponentCatalogTable";

const CommunicationsLibrary = lazy(() => import('./library/CommunicationsLibrary'));
const StoredFlowsLibrary = lazy(() => import("./library/StoredFlowsLibrary"));
const RequirementChangesLibrary = lazy(() => import("./library/RequirementChangesLibrary"));

export const libraryTabs = [
  { id: "overview", label: "Overview" },
  { id: "pages", label: "Pages" },
  { id: "forms", label: "Forms" },
  { id: "fields", label: "Fields" },
  { id: "components", label: "Components" },
  { id: "flows", label: "Flows" },
  { id: "coverage", label: "Coverage" },
  { id: "rules", label: "Rules" },
  { id: "validation", label: "Validations" },
  { id: "configurations", label: "Configurations" },
  { id: "content", label: "Content" },
  { id: "emails", label: "Emails" },
  { id: "accessibility", label: "Accessibility" },
  { id: "analytics", label: "Analytics" },
  { id: "changes", label: "Fresh-start changelog" },
];
const domainDescriptions: Record<string, string> = {
  overview: "Site, Association and TPA information, with an interactive Site preview.",
  pages: "Browse pages by flow, requirement and available fields, grouped by page, modal and drawer. Select a Site to see its configured requirements, including pages set to none. Page sequence is defined by the navigation rules for each flow.",
  forms: "Inventory of application pages, calculators, dialogs and embedded forms, with internal or external hosting, providers and prototype implementation.",
  fields: "Browse field IDs, input labels, types, Storybook components, keyboards, options, defaults and helper text. Page and section usage is listed below the field catalog.",
  components: "The complete shared component reference used by Storybook, with examples and application placements.",
  validation: "Page errors, field errors, and application recovery and processing states.",
  analytics: "Review the pages, fields, controls, overlays, and tools that need analytics tags, including event triggers, Site applicability, and tagging gaps.",
  changes: "Agreed requirement changes from the fresh-start migration: change ID, description and reason.",
  accessibility: "Accessibility tracking setup, prototype concerns and WCAG 2.2 AA review.",
  coverage: "Browse coverage and rider details for the selected scope.",
  patterns: "Review reusable integration, calculation, and coverage patterns.",
  flags: "Review configured and derived flags, scopes, and decision values.",
  rules: "Review application behavior, coverage policies, and calculations.",
  flows: "Explore application journeys as branching diagrams or detailed steps.",
  features: "Browse documented portal capabilities and impacted areas. Site-specific settings are listed in Configurations.",
  configurations: "Applicant, coverage, theme and portal settings for the selected scope.",
  "url-parameters": "Review supported URL parameters, their behavior, and recorded Site usage.",
  content: "Shared wording, images, links and documents, with global defaults, effective Site values and all usage references.",
  emails: "Inspect transactional email templates and their contact configuration.",
  themes: "Inspect branding, icons and design foundations, with interactive theme previews for the selected scope.",
};
const aliases: Record<string, string> = { "client-information": "overview", "site-preview": "overview", templates: "configurations", themes: "configurations", "url-parameters": "configurations", features: "configurations", communications: "emails", documents: "content", "pages-fields": "pages", "site-details": "pages", "site-overview": "pages", patterns: "rules", flags: "rules", validations: "validation" };

function LibraryComponents() {
  const { data } = useLibraryCatalog();
  return <ComponentCatalogTable rows={data.components} />;
}

function StoredSitePreview({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  if (siteKey === "all") return <Typography>Select a Site to open its interactive preview.</Typography>;
  const home = resolvePageCatalog(catalog.data, siteKey).find(page => page.enabled && page.definition.type === "home");
  return home ? <SitePreview siteId={siteKey} clientName={siteKey} homePath={home.definition.path} /> : <Typography>No Home page is enabled for this Site.</Typography>;
}

function LibraryOverview({ siteKey, legacyPreview }: { siteKey: string; legacyPreview: boolean }) {
  const [search, setSearch] = useSearchParams();
  const view = search.get("view") === "site-preview" || legacyPreview && !search.has("view") ? "site-preview" : "client-information";
  return <Stack spacing={3}>
    <Tabs value={view} aria-label="Overview views" onChange={(_, next: string) => setSearch({ site: siteKey, view: next })}>
      <Tab value="client-information" label="Site information" /><Tab value="site-preview" label="Site preview" />
    </Tabs>
    {view === "site-preview" ? <StoredSitePreview siteKey={siteKey} /> : <SiteInformationLibrary siteKey={siteKey} />}
  </Stack>;
}

function SavedCoveragePreview({ id, storage }: { id: string; storage: "browser" | "local" }) {
  const user = usePortalUser();
  const result = useServiceData(() => readSiteBuilderPreview(id, storage, storage === "browser" ? user?.id : undefined), [id, storage, user?.id]);
  const back = `/admin-center/site-builder${storage === "browser" ? "/browser-drafts" : ""}?view=progress`;
  return <Workspace>
    <Typography component="h1" variant="h3">{result.data?.row.siteName ?? "Site Builder"} · Saved coverage</Typography>
    <Button component={RouterLink} to={back} sx={{ alignSelf: "flex-start" }}>Back to Site Builder</Button>
    {result.loading && <LoadingSpinner />}
    {result.error && <Alert severity="error">{result.error.message}</Alert>}
    {result.data && <CoverageTables siteKey={result.data.draft.siteKey} data={result.data.data} />}
  </Workspace>;
}

export default function PortalLibrary() {
  const { domainId } = useParams();
  const desktop = useMediaQuery((theme) => theme.breakpoints.up("lg"));
  const [search] = useSearchParams();
  const [selection, setSelection] = useLibrarySelection(true);
  const scope: LibraryScope = selection === "all" ? "global" : "effective";
  const domains = libraryTabs;
  const requested = domainId === "content" && search.get("view") === "emails" ? "emails" : aliases[domainId ?? ""] ?? domainId;
  const domain = domains.find(entry => entry.id === requested) ?? libraryTabs[0];
  const globalOverview = domain.id === 'overview' && selection === 'all' && (portalDatabaseEnabled || import.meta.env.VITE_MOCK_PLATFORM_ENABLED);
  const legacyHref = legacyCoverageLibraryHref(domainId, search);
  const browserDraftId = search.get("browserDraft");
  const localDraftId = search.get("siteBuilderDraft");
  if (domain.id === "coverage" && (browserDraftId || localDraftId)) {
    return <SavedCoveragePreview id={browserDraftId ?? localDraftId!} storage={browserDraftId ? "browser" : "local"} />;
  }
  if (legacyHref) return <Navigate replace to={legacyHref} />;
  if (domain.id === "overview" && search.get("view") === "requirements") {
    return <Navigate replace to={libraryHref("overview", search)} />;
  }
  return <Workspace>
    <Typography component="h1" variant="h3">Portal Library</Typography>
    <LibraryScopeContext.Provider value={scope}>
      <LibrarySiteSelector siteId={selection} onChange={setSelection} />
      <Box sx={{ display: "flex", flexDirection: { xs: "column", lg: "row" }, gap: 3, minWidth: 0 }}>
      <Tabs orientation={desktop ? "vertical" : "horizontal"} value={domain.id} variant="scrollable" scrollButtons="auto" aria-label="Portal Library domains" sx={{ borderRight: { lg: 1 }, borderBottom: { xs: 1, lg: 0 }, borderColor: "divider", flexShrink: 0, width: { lg: 210 }, "& .MuiTab-root": { alignItems: { lg: "flex-start" }, textAlign: "left", maxWidth: "none", minHeight: 44 } }}>
        {domains.map((entry) => <Tab key={entry.id} value={entry.id} label={entry.label} component={RouterLink} to={libraryHref(entry.id, search)} />)}
      </Tabs>
      <Stack spacing={3} sx={{ flex: 1, minWidth: 0 }}>
        <Stack component="header" aria-label="Library domain heading" spacing={0.75}>
          <Typography component="h2" variant="h5">{domain.label}</Typography>
          {!globalOverview && <Typography variant="body2" color="text.secondary">{domainDescriptions[domain.id]}</Typography>}
        </Stack>
        <Suspense fallback={<LoadingSpinner />}>
        {globalOverview ? <Stack spacing={1} alignItems="flex-start">
          <Typography>Choose a Site for its effective configuration, or browse the shared template definitions.</Typography>
          <Button component={RouterLink} to="/admin-center/library/pages?scope=global">Browse template pages</Button>
          <Button component={RouterLink} to="/admin-center/sites">View Site portfolio</Button>
        </Stack> : domain.id === "accessibility" ? <AccessibilityLibrary siteKey={selection} /> : domain.id === "changes" ? <RequirementChangesLibrary /> : <LibraryCatalogProvider siteKey={selection}>
          {domain.id === "forms" ? <FormsLibrary /> : domain.id === "components" ? <LibraryComponents /> : domain.id === "pages" ? <StoredPagesLibrary siteKey={selection} /> : domain.id === "fields" ? <StoredFieldsLibrary siteKey={selection} /> : domain.id === "overview" ? <LibraryOverview siteKey={selection} legacyPreview={domainId === "site-preview"} /> : domain.id === "coverage" ? <CoverageLibrary siteKey={selection} /> : domain.id === "rules" ? <RulesLibrary siteKey={selection} /> : domain.id === "configurations" ? <ConfigurationsLibrary domain={domainId} siteKey={selection} /> : domain.id === "flows" ? <StoredFlowsLibrary siteKey={selection} /> : domain.id === "analytics" ? <AnalyticsLibrary siteKey={selection} /> : domain.id === "content" ? <ContentLibrary siteKey={selection} /> : domain.id === "emails" ? <CommunicationsLibrary siteKey={selection} /> : domain.id === "validation" ? <ValidationLibrary siteKey={selection} /> : <StoredLibraryDomain domain={domain.id} siteKey={selection} />}
        </LibraryCatalogProvider>}
        </Suspense>
      </Stack>
      </Box>
    </LibraryScopeContext.Provider>
  </Workspace>;
}
