import { lazy } from "react";
import plannedAdmin from '../../requirements/global/admin/planned-workspaces.json';
import Home from "../pages/Home";
import ErrorPage from "../pages/ErrorPage";
import { applicationPageComponents } from "./pageComponents";

import { createBrowserRouter, createHashRouter, replace, type LoaderFunctionArgs } from "react-router-dom";
import AppShell from "../components/layout/AppShell";
import InternalPageShell from "../components/layout/InternalPageShell";
import { getPagePath, getConfiguredPages, pageShellVariant } from "../config/pages";
import AdminCenterShell from "../components/admin/AdminCenterShell";
import { getFormTemplate } from "../config/template/resolveTemplate";
import { getResolvedFormFlow } from "../config/formFlow";
import { portalDatabaseEnabled } from '../services/portalClient';
import { acceptsCoverageEntry, coverageEntryRedirect } from './coverageEntryNavigation';

const internalPages = {
  "mock-email-preview": () => import("../pages/MockEmailPreview"),
  "site-features": () => import("../pages/SiteFeatures"),
  "site-details": () => import("../pages/SiteDetails"),
  "design-system": () => import("../pages/DesignSystem"),
  "portal-admin": () => import("../pages/PortalAdmin"),
  "portal-template-project": () => import("../pages/PortalTemplateProject"),
  "portal-requirements-project": () => import("../pages/PortalRequirementsProject"),
  "cms": () => import("../pages/Cms"),
};

const IssueLogWorkspace = lazy(() => import("../pages/admin/IssueLogWorkspace"));
const AdminPlaceholder = lazy(() => import("../pages/admin/AdminPlaceholder"));
const AccountSettings = lazy(() => import("../pages/admin/AccountSettings"));
const AdminHome = lazy(() => import("../pages/admin/AdminHome"));
const MigrationScheduleWorkspace = lazy(() => import("../pages/admin/MigrationScheduleWorkspace"));
const SitesWorkspace = lazy(() => import("../pages/admin/SitesWorkspace"));
const TemplateEditorWorkspace = lazy(() => import('../pages/admin/TemplateEditorWorkspace'));
const PortalLibrary = lazy(() => import("../pages/admin/PortalLibrary"));
const ChangesWorkspace = lazy(() => import("../pages/admin/ChangesWorkspace"));
const ReleasesWorkspace = lazy(() => import("../pages/admin/ReleasesWorkspace"));
const ApplicantAdminWorkspace = lazy(() => import("../pages/admin/ApplicantAdminWorkspace"));
const TutorialsWorkspace = lazy(() => import("../pages/admin/TutorialsWorkspace"));
const SiteBuilderWorkspace = lazy(() => import("../pages/admin/SiteBuilderWorkspace"));
const ApplicationsWorkspace = lazy(() => import("../pages/admin/ApplicationsWorkspace"));
const AnalyticsWorkspace = lazy(() => import("../pages/admin/AnalyticsWorkspace"));
const AccessibilityWorkspace = lazy(() => import("../pages/admin/AccessibilityWorkspace"));
const AdministrationWorkspace = lazy(() => import("../pages/admin/AdministrationWorkspace"));
const PortalPortfolio = lazy(() => import('../pages/admin/PortalPortfolio'));
const PortalBuilderWorkspace = lazy(() => import('../pages/admin/PortalBuilderWorkspace'));
const PortalUsers = lazy(() => import('../pages/admin/PortalUsers'));

const configuredPages = getConfiguredPages();
const homePage = configuredPages.find(page => page.id === 'home');
const embeddedShell = homePage ? pageShellVariant(homePage) : undefined;

const createRouter = import.meta.env.VITE_STANDALONE_HTML ? createHashRouter : createBrowserRouter;
const validateCoverageEntry = ({ request }: LoaderFunctionArgs) => {
  const destination = coverageEntryRedirect(new URL(request.url).searchParams);
  return destination ? replace(destination) : null;
};
export const router = createRouter(
  [
    { path: "*", element: <AppShell variant={pageShellVariant({ type: 'error' })}><ErrorPage status={404} /></AppShell> },
    ...configuredPages.map(page => {
    const { id: pageId, type, flow } = page;
    if (type === "internal") {
      const load = internalPages[pageId as keyof typeof internalPages];
      if (!load) throw new Error(`No renderer registered for stored internal page: ${pageId}`);
      return {
        path: getPagePath(pageId),
        lazy: async () => {
          const { default: PageComponent } = await load();
          return { element: <InternalPageShell pageId={pageId}><PageComponent /></InternalPageShell> };
        },
        errorElement: <AppShell variant={pageShellVariant({ type: 'error' })}><ErrorPage status="technical-error" /></AppShell>,
      };
    }
    const PageComponent = applicationPageComponents[pageId];
    if (!PageComponent) throw new Error(`No renderer registered for stored page: ${pageId}`);
    const variant = pageShellVariant(page);
    const isSingleApplication = getFormTemplate() === "single" && getResolvedFormFlow().includes(pageId);

    return {
      path: getPagePath(pageId),
      ...(acceptsCoverageEntry(page) && { loader: validateCoverageEntry }),
      errorElement: <AppShell variant={pageShellVariant({ type: 'error' })}><ErrorPage status="technical-error" /></AppShell>,
      element: <AppShell pageId={pageId} variant={isSingleApplication ? embeddedShell : variant} sessionActive={flow === 'application' && (type === 'form' || pageId === 'home' && getFormTemplate() === 'single')}>
        {isSingleApplication ? <Home initialFormPageId={pageId} /> : <PageComponent />}
      </AppShell>,
    };
    }),
    {
      path: "/admin-center",
      element: <AdminCenterShell />,
      children: [
        { index: true, element: <AdminHome /> },
        { path: "account", element: <AccountSettings /> },
        { path: "account/profile", element: <AccountSettings /> },
        { path: "account/settings", element: <AccountSettings /> },
        ...Object.entries(plannedAdmin.workspaces).map(([path, title]) => ({ path, element: <AdminPlaceholder title={title} /> })),
        { path: "migration-schedule", element: <MigrationScheduleWorkspace /> },
        { path: "sites", element: portalDatabaseEnabled ? <PortalPortfolio /> : <SitesWorkspace /> },
        { path: "template-editor", element: <TemplateEditorWorkspace /> },
        { path: "library", element: <PortalLibrary /> },
        { path: "library/:domainId", element: <PortalLibrary /> },
        { path: "changes", element: <ChangesWorkspace /> },
        { path: "changes/:changeId", element: <ChangesWorkspace /> },
        { path: "releases", element: <ReleasesWorkspace /> },
        { path: "releases/:releaseId", element: <ReleasesWorkspace /> },
        { path: "applicant-admin", element: <ApplicantAdminWorkspace /> },
        { path: "tutorials", element: <TutorialsWorkspace /> },
        { path: "tutorials/:tutorialId", element: <TutorialsWorkspace /> },
        { path: "site-builder/browser-drafts", element: <SiteBuilderWorkspace browserDrafts /> },
        { path: "site-builder", element: portalDatabaseEnabled ? <PortalBuilderWorkspace /> : <SiteBuilderWorkspace browserDrafts={!import.meta.env.VITE_MOCK_PLATFORM_ENABLED} /> },
        { path: "applications", element: <ApplicationsWorkspace /> },
        { path: "applications/:applicationId", element: <ApplicationsWorkspace /> },
        { path: "analytics", element: <AnalyticsWorkspace /> },
        { path: "issue-log", element: <IssueLogWorkspace /> },
        { path: "accessibility", element: <AccessibilityWorkspace /> },
        { path: "administration", element: portalDatabaseEnabled ? <PortalUsers /> : <AdministrationWorkspace /> },
      ],
    },
  ],
  { basename: import.meta.env.VITE_STANDALONE_HTML ? '/' : import.meta.env.BASE_URL },
);
