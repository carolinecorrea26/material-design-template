import { Suspense, useCallback, useMemo, useState } from "react";
import LoadingSpinner from "../../components/feedback/LoadingSpinner";
import { Link as RouterLink, Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Alert, Box, Breadcrumbs, Button, Chip, Link, Stack, Tab, Tabs, useMediaQuery, Typography } from "@mui/material";
import { portalDatabaseEnabled } from '../../services/portalClient';
import { Workspace } from "../../components/admin/AdminPrimitives";
import SectionHeading, { HeadingScope } from "../../components/layout/SectionHeading";
import presentation from "../../../requirements/global/configurations/presentation-tokens.json";
import LibrarySiteSelector, { useLibrarySelection, type LibrarySelection } from "./library/shared/LibrarySiteSelector";
import { libraryTabs } from "./library/libraryDomains";
import { LibraryScopeContext, type LibraryScope } from "./library/shared/LibraryScope";
import { libraryHref } from "./library/shared/LibraryLink";
import { LibraryCatalogProvider } from "./library/shared/LibraryCatalogContext";
import { usePortalUser } from "../../admin/AccountContext";
import { useServiceData } from "../../hooks/useServiceData";
import { readSiteBuilderPreview } from "../../services/siteBuilderPreview";
import { CoverageTables } from "./library/coverage/CoverageLibrary";
import { legacyCoverageLibraryHref } from "./library/coverage/coverageLibraryNavigation";
import { LibraryProjectContext, LibraryScopeHiddenTablesContext, libraryTemplateParam, projectScopeFromSearch, projectStateParam, templateLabels, type ProjectScope } from '../../domain/libraryProjectState';
import { canonicalLibraryDomain, isOrderedRuleView, usesSharedLibraryScope } from './library/libraryViewScope';
import ExpressLibraryRecords, { ScopedExpressLibraryRecords } from './library/shared/ExpressLibraryRecords';

/** Template/state scope is set by links; tab links keep it under the same libraryHref rules as other Library links. */
function libraryTabSearch(selection: LibrarySelection, search: URLSearchParams) {
  const next = new URLSearchParams(search);
  next.set("site", selection);
  return next;
}

const projectStateLabels: Record<ProjectScope["state"], string> = { Current: "Current", Future: "Future", All: "Current and Future" };
const legacyTemplateScopes = new Set(["Multi page", "Single page", "Express"]);

function LibraryProjectScopeChip({ scope, search }: { scope: ProjectScope; search: URLSearchParams }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  if (scope.state === "All" && scope.template === "all") return null;
  const label = `${scope.template === "all" ? "All templates" : templateLabels[scope.template]} · ${projectStateLabels[scope.state]}`;
  const cleared = new URLSearchParams(search);
  cleared.delete(projectStateParam);
  cleared.delete(libraryTemplateParam);
  // Older links set the template scope through `templates`; Rules uses other values as a column filter.
  if (legacyTemplateScopes.has(cleared.get("templates") ?? "")) cleared.delete("templates");
  const clear = () => navigate(`${pathname}?${cleared}`);
  return <Stack direction="row" alignItems="center" gap={1} useFlexGap flexWrap="wrap">
    <Typography variant="body2" color="text.secondary">Viewing</Typography>
    <Chip label={label} variant="outlined" color="primary" aria-label={`Template and state: ${label}. Activate to show all templates and states.`}
      onClick={clear} onDelete={clear} />
  </Stack>;
}

function LibraryBreadcrumbs({ domain, domainId, selection, search }: { domain: { id: string; label: string }; domainId?: string; selection: LibrarySelection; search: URLSearchParams }) {
  const record = search.get("q");
  return <Breadcrumbs aria-label="Library location">
    <Link component={RouterLink} to="/admin-center">Admin Center</Link>
    <Link component={RouterLink} to={libraryHref("overview", new URLSearchParams({ site: selection }))}>Portal Library</Link>
    {record
      ? <Link component={RouterLink} to={libraryHref(canonicalLibraryDomain(domainId) === domain.id ? domainId! : domain.id, libraryTabSearch(selection, search), {}, domainId)}>{domain.label}</Link>
      : <Typography aria-current="page" color="text.primary">{domain.label}</Typography>}
    {record && <Typography aria-current="page" color="text.primary">“{record}”</Typography>}
  </Breadcrumbs>;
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
  const location = useLocation();
  const [selection, setSelection] = useLibrarySelection(true);
  const [hiddenTables, setHiddenTables] = useState<string[]>([]);
  const reportHiddenTable = useCallback((label: string) => {
    setHiddenTables(previous => [...previous, label]);
    return () => setHiddenTables(previous => previous.filter((_, index) => index !== previous.indexOf(label)));
  }, []);
  const scope: LibraryScope = selection === "all" ? "global" : "effective";
  const domains = libraryTabs;
  const requested = domainId === "content" && search.get("view") === "emails" ? "emails" : canonicalLibraryDomain(domainId);
  const domain = domains.find(entry => entry.id === requested) ?? libraryTabs[0];
  const View = domain.view;
  const scopedSearch = projectScopeFromSearch(usesSharedLibraryScope(domain.id, search) ? new URLSearchParams() : search);
  // Stable between renders so hidden-table reports do not recompute scoped views.
  const projectScope = useMemo<ProjectScope>(() => ({ state: scopedSearch.state, template: scopedSearch.template }), [scopedSearch.state, scopedSearch.template]);
  const globalOverview = domain.id === 'overview' && selection === 'all' && (portalDatabaseEnabled || import.meta.env.VITE_MOCK_PLATFORM_ENABLED);
  const showExpressRecords = projectScope.state !== 'Current' && (projectScope.template === 'all' || projectScope.template === 'express')
    && !isOrderedRuleView(domain.id, search)
    && (!search.has('q') || search.get('table') === 'express-records')
    && (domain.id !== 'configurations' || domainId === 'configurations' && (search.get('view') ?? 'portal') === 'portal')
    && (domain.id !== 'flows' || search.get('table') === 'express-records')
    && (!['pages', 'forms'].includes(domain.id) || search.get('table') === 'express-records')
    && (domain.id !== 'overview' || globalOverview || projectScope.template === 'express' || projectScope.state === 'Future');
  const legacyHref = legacyCoverageLibraryHref(domainId, search);
  const browserDraftId = search.get("browserDraft");
  const localDraftId = search.get("siteBuilderDraft");
  if (domain.id === "coverage" && (browserDraftId || localDraftId)) {
    return <LibraryProjectContext.Provider value={projectScope}>
      <SavedCoveragePreview id={browserDraftId ?? localDraftId!} storage={browserDraftId ? "browser" : "local"} />
    </LibraryProjectContext.Provider>;
  }
  if (legacyHref) return <Navigate replace to={legacyHref} />;
  if (domain.id === 'content' && search.get('table') === 'express-records') {
    return <Navigate replace to={libraryHref('content', search, { q: 'receipt.express.' })} />;
  }
  if (domain.id === "overview" && search.get("view") === "requirements") {
    return <Navigate replace to={libraryHref("overview", search)} />;
  }
  const includeCurrent = new URLSearchParams(search);
  includeCurrent.delete(projectStateParam);
  return <Workspace>
    <LibraryBreadcrumbs domain={domain} domainId={domainId} selection={selection} search={search} />
    <Typography component="h1" variant="h3">Portal Library</Typography>
    <LibraryScopeContext.Provider value={scope}>
      <LibraryProjectContext.Provider value={projectScope}>
      <LibrarySiteSelector siteId={selection} onChange={setSelection} />
      <LibraryProjectScopeChip scope={projectScope} search={search} />
      <Box sx={{ display: "flex", flexDirection: { xs: "column", lg: "row" }, gap: 3, minWidth: 0 }}>
      <Tabs orientation={desktop ? "vertical" : "horizontal"} value={domain.id} variant="scrollable" scrollButtons="auto" aria-label="Portal Library domains" sx={{ borderRight: { lg: 1 }, borderBottom: { xs: 1, lg: 0 }, borderColor: "divider", flexShrink: 0, width: { lg: 210 }, "& .MuiTab-root": { alignItems: { lg: "flex-start" }, textAlign: "left", maxWidth: "none", minHeight: 44 } }}>
        {domains.map((entry) => <Tab key={entry.id} value={entry.id} label={entry.label} component={RouterLink} to={libraryHref(entry.id, libraryTabSearch(selection, search), {}, domainId)} />)}
      </Tabs>
      <Stack spacing={presentation.headings.contentGap} sx={{ flex: 1, minWidth: 0 }}>
        <Stack component="header" aria-label="Library domain heading" spacing={presentation.headings.descriptionGap}>
          <SectionHeading variant="h5">{domain.label}</SectionHeading>
          {!globalOverview && <Typography variant="body2" color="text.secondary">{domain.description}</Typography>}
        </Stack>
        {hiddenTables.length > 0 && <Alert severity="info" role="status">
          No Future {projectScope.template === "all" ? "" : `${templateLabels[projectScope.template]} `}records in {[...new Set(hiddenTables)].join(", ")}, so {new Set(hiddenTables).size === 1 ? "that table is" : "those tables are"} hidden.{" "}
          <Link component={RouterLink} to={`${location.pathname}?${includeCurrent}`}>Include Current requirements</Link>
        </Alert>}
        <HeadingScope>
          <LibraryScopeHiddenTablesContext.Provider value={reportHiddenTable}>
          <Suspense fallback={<LoadingSpinner />}>
            {globalOverview ? <Stack spacing={2} alignItems="flex-start">
              <Typography>Multi-page and Single-page use the shared Current requirements. Express inherits the applicable Multi-page requirements and moves Payment and Beneficiary collection after approval.</Typography>
              <Stack direction="row" gap={1} useFlexGap flexWrap="wrap">
                <Button component={RouterLink} to={libraryHref("flows", search, { flow: "consumer" })}>Browse application flows</Button>
                <Button component={RouterLink} to={libraryHref("pages", search)}>Browse template pages</Button>
                <Button component={RouterLink} to={libraryHref("rules", search)}>Browse business rules</Button>
                <Button component={RouterLink} to={libraryHref("configurations", search)}>Browse configurations</Button>
                <Button component={RouterLink} to="/admin-center/sites">View Site portfolio</Button>
                <Button component={RouterLink} to={libraryHref("flows", search, { flow: "express", projectState: "All", libraryTemplate: "express" })}>Explore Express</Button>
              </Stack>
              {showExpressRecords && <ExpressLibraryRecords domain={domain.id} siteKey={selection} />}
            </Stack> : domain.standalone ? <View siteKey={selection} /> : <LibraryCatalogProvider siteKey={selection}>
              <View siteKey={selection} domain={domainId} />
              {showExpressRecords && <ScopedExpressLibraryRecords domain={domain.id} siteKey={selection} />}
            </LibraryCatalogProvider>}
          </Suspense>
          </LibraryScopeHiddenTablesContext.Provider>
        </HeadingScope>
      </Stack>
      </Box>
      </LibraryProjectContext.Provider>
    </LibraryScopeContext.Provider>
  </Workspace>;
}
