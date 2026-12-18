import { lazy } from "react";
import { futurePortalsEnabled } from '../../portals/paths';
import { futurePortalRoutes } from '../../portals/routes';
import Home from "../pages/Home";
import ErrorPage from "../pages/ErrorPage";
// src/app/router.tsx

import { applicationPageComponents } from "./pageComponents";
import MockEmailPreview from "../pages/MockEmailPreview";
import SiteFeatures from "../pages/SiteFeatures";
import SiteDetails from "../pages/SiteDetails";
import DesignSystem from "../pages/DesignSystem";
import PortalAdmin from "../pages/PortalAdmin";
import PortalTemplateProject from "../pages/PortalTemplateProject";
import PortalRequirementsProject from "../pages/PortalRequirementsProject";
import Cms from "../pages/Cms";

import { createBrowserRouter, createHashRouter, replace, type LoaderFunctionArgs } from "react-router-dom";
import AppShell from "../components/layout/AppShell";
import LoadingSpinner from "../components/feedback/LoadingSpinner";
import InternalPageShell from "../components/layout/InternalPageShell";
import { getPagePath, getConfiguredPages, pageShellVariant } from "../config/pages";
import AdminCenterShell from "../components/admin/AdminCenterShell";
import { getFormTemplate, isExpressTemplate } from "../config/template/resolveTemplate";
import { expressIntakeRedirect } from '../config/template/express';
import { getResolvedFormFlow } from "../config/formFlow";
import { portalDatabaseEnabled } from '../services/portalClient';
import { acceptsCoverageEntry, coverageEntryRedirect } from './coverageEntryNavigation';
import { waitForFormPageTransition } from './formPageTransition';

/**
 * Maps each page ID to its React component.
 * To add a new page: add its entry to config/pages.ts and add a mapping here.
 */


const pageComponents = { ...applicationPageComponents, "mock-email-preview": MockEmailPreview, "site-features": SiteFeatures, "site-details": SiteDetails, "design-system": DesignSystem, "portal-admin": PortalAdmin, "portal-template-project": PortalTemplateProject, "portal-requirements-project": PortalRequirementsProject, "cms": Cms };

const IssueLogWorkspace = lazy(() => import("../pages/admin/IssueLogWorkspace"));
const AdminPlaceholder = lazy(() => import("../pages/admin/AdminPlaceholder"));
const AccountSettings = lazy(() => import("../pages/admin/AccountSettings"));
const AdminHome = lazy(() => import("../pages/admin/AdminHome"));
const MigrationScheduleWorkspace = lazy(() => import("../pages/admin/MigrationScheduleWorkspace"));
const SitesWorkspace = lazy(() => import("../pages/admin/SitesWorkspace"));
const TemplatesWorkspace = lazy(() => import("../pages/admin/TemplatesWorkspace"));
const TemplateEditorWorkspace = lazy(() => import('../pages/admin/TemplateEditorWorkspace'));
const PortalLibrary = lazy(() => import("../pages/admin/PortalLibrary"));
const FilingWorkspace = lazy(() => import("../pages/admin/FilingWorkspace"));
const ChangesWorkspace = lazy(() => import("../pages/admin/ChangesWorkspace"));
const ReleasesWorkspace = lazy(() => import("../pages/admin/ReleasesWorkspace"));
const ApplicantAdminWorkspace = lazy(() => import("../pages/admin/ApplicantAdminWorkspace"));
const TutorialsWorkspace = lazy(() => import("../pages/admin/TutorialsWorkspace"));
const SiteBuilderWorkspace = lazy(() => import("../pages/admin/SiteBuilderWorkspace"));
const UrlParameterBuilderWorkspace = lazy(() => import("../pages/admin/UrlParameterBuilderWorkspace"));
const ApplicationsWorkspace = lazy(() => import("../pages/admin/ApplicationsWorkspace"));
const AnalyticsWorkspace = lazy(() => import("../pages/admin/AnalyticsWorkspace"));
const AccessibilityWorkspace = lazy(() => import("../pages/admin/AccessibilityWorkspace"));
const AdministrationWorkspace = lazy(() => import("../pages/admin/AdministrationWorkspace"));
const PortalBuilderWorkspace = lazy(() => import('../pages/admin/PortalBuilderWorkspace'));
const PortalUsers = lazy(() => import('../pages/admin/PortalUsers'));

const configuredPages = getConfiguredPages();
const homePage = configuredPages.find(page => page.id === 'home');
const embeddedShell = homePage ? pageShellVariant(homePage) : undefined;

const createRouter = import.meta.env.VITE_STANDALONE_HTML ? createHashRouter : createBrowserRouter;
const basename = import.meta.env.VITE_STANDALONE_HTML ? '/' : import.meta.env.BASE_URL;
const routePath = (path: string) => path.replace(/\/+$/, '').toLowerCase();
const applicationFormPaths = new Set(configuredPages
  .filter(page => page.flow === 'application' && page.type === 'form')
  .map(page => routePath(`${basename.replace(/\/$/, '')}${getPagePath(page.id)}`)));
let currentRoutePath: () => string | undefined = () => undefined;
const validateCoverageEntry = ({ request }: LoaderFunctionArgs) => {
  const destination = coverageEntryRedirect(new URL(request.url).searchParams);
  return destination ? replace(destination) : null;
};
export const router = createRouter(
  [
    { path: "*", element: <AppShell variant={pageShellVariant({ type: 'error' })}><ErrorPage status={404} /></AppShell> },
    ...configuredPages.map(page => {
    const { id: pageId, type, flow } = page;
    const PageComponent = pageComponents[pageId];
    if (!PageComponent) throw new Error(`No renderer registered for stored page: ${pageId}`);
    const variant = pageShellVariant(page);
    const isSingleApplication = getFormTemplate() === "single" && getResolvedFormFlow().includes(pageId);
    const checksCoverageEntry = acceptsCoverageEntry(page);
    const hasFormTransition = !isSingleApplication && flow === 'application' && (type === 'form' || pageId === 'receipt');

    return {
      path: getPagePath(pageId),
      ...(hasFormTransition && { hydrateFallbackElement: <LoadingSpinner fullPage variant="logo" /> }),
      ...((checksCoverageEntry || hasFormTransition) && {
        loader: async (args: LoaderFunctionArgs) => {
          const afterApproval = isExpressTemplate() ? expressIntakeRedirect(pageId) : undefined;
          if (afterApproval) return replace(getPagePath(afterApproval));
          const redirect = checksCoverageEntry ? validateCoverageEntry(args) : null;
          if (redirect) return redirect;
          const currentPath = currentRoutePath();
          if (hasFormTransition && currentPath && applicationFormPaths.has(currentPath) && currentPath !== routePath(new URL(args.request.url).pathname)) {
            await waitForFormPageTransition(args.request.signal);
          }
          return null;
        },
      }),
      errorElement: <AppShell variant={pageShellVariant({ type: 'error' })}><ErrorPage status="technical-error" /></AppShell>,
      element:
        type === "internal" ? (
          <InternalPageShell pageId={pageId}>
            <PageComponent />
          </InternalPageShell>
        ) : (
          <AppShell pageId={pageId} variant={isSingleApplication ? embeddedShell : variant} sessionActive={flow === 'application' && (type === 'form' || pageId === 'home' && getFormTemplate() === 'single')}>
            {isSingleApplication ? <Home initialFormPageId={pageId} /> : <PageComponent />}
          </AppShell>
        ),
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
        ...['TPA Admin', 'Customer Admin', 'Advisor Admin', 'Adobe Analytics', 'Contentsquare'].map(title => ({ path: title.toLowerCase().replaceAll(' ', '-'), element: <AdminPlaceholder title={title} /> })),
        { path: "migration-schedule", element: <MigrationScheduleWorkspace /> },
        { path: "sites", element: <SitesWorkspace /> },
        { path: "templates", element: <TemplatesWorkspace /> },
        { path: "template-editor", element: <TemplateEditorWorkspace /> },
        { path: "library", element: <PortalLibrary /> },
        { path: "library/:domainId", element: <PortalLibrary /> },
        { path: "filing", element: <FilingWorkspace /> },
        { path: "changes", element: <ChangesWorkspace /> },
        { path: "changes/:changeId", element: <ChangesWorkspace /> },
        { path: "releases", element: <ReleasesWorkspace /> },
        { path: "releases/:releaseId", element: <ReleasesWorkspace /> },
        { path: "applicant-admin", element: <ApplicantAdminWorkspace /> },
        ...(futurePortalsEnabled ? [futurePortalRoutes] : []),
        { path: "tutorials", element: <TutorialsWorkspace /> },
        { path: "tutorials/:tutorialId", element: <TutorialsWorkspace /> },
        { path: "site-builder/browser-drafts", element: <SiteBuilderWorkspace browserDrafts /> },
        { path: "site-builder", element: portalDatabaseEnabled ? <PortalBuilderWorkspace /> : <SiteBuilderWorkspace browserDrafts={!import.meta.env.VITE_MOCK_PLATFORM_ENABLED} /> },
        { path: "url-parameter-builder", element: <UrlParameterBuilderWorkspace /> },
        { path: "applications", element: <ApplicationsWorkspace /> },
        { path: "applications/:applicationId", element: <ApplicationsWorkspace /> },
        { path: "analytics", element: <AnalyticsWorkspace /> },
        { path: "issue-log", element: <IssueLogWorkspace /> },
        { path: "accessibility", element: <AccessibilityWorkspace /> },
        { path: "administration", element: portalDatabaseEnabled ? <PortalUsers /> : <AdministrationWorkspace /> },
      ],
    },
  ],
  { basename },
);
currentRoutePath = () => router.state.initialized ? routePath(router.state.location.pathname) : undefined;
