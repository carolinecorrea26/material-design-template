import { Box, Button, Container, Paper, Stack, Typography } from '@mui/material';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import PolicyOutlinedIcon from '@mui/icons-material/PolicyOutlined';
import WorkOutlineRoundedIcon from '@mui/icons-material/WorkOutlineRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import { Link, Outlet, redirect, redirectDocument, useLocation, useRouteError, type LoaderFunctionArgs, type RouteObject } from 'react-router-dom';
import { futurePortalPath } from './paths';
import { ApplicationDocument, Applications, loadApplicantDashboard, openApplicantCase } from './applicant/Applications';
import { loadApplication } from './applicant/api';
import { AdvisorCase, AdvisorInvitation, loadDraft } from './advisor/AdvisorPortal';
import AdvisorDashboard, { loadAdvisorDashboard } from './advisor/AdvisorDashboard';
import { advisorStartApplicationUrl } from './advisor/startApplication';
import { loadReviewQueue, openReviewCase, TpaDashboard } from './tpa/MemberReview';
import { loadUnderwritingQueue, openUnderwritingCase, UnderwritingDashboard } from './underwriter/Underwriting';
import { advisorRequest, dashboardPath, destination, PortalError, withDemo, type PortalCase, type PortalRole } from './access/api';

const portals = [
  { role: 'applicant', name: 'Applicant Admin', description: 'Track a submission, view a copy, or complete an application your advisor sent.', icon: AssignmentOutlinedIcon },
  { role: 'advisor', name: 'Advisor', description: 'Prepare applications and see whose action is needed next.', icon: WorkOutlineRoundedIcon },
  { role: 'tpa', name: 'TPA', description: 'Review membership and eligibility for submitted applications.', icon: FactCheckOutlinedIcon },
  { role: 'underwriter', name: 'Underwriting', description: 'Review cases sent by the TPA and record a decision.', icon: PolicyOutlinedIcon },
] as const;

function FutureWorkspace() {
  return <Container maxWidth="xl" sx={{ py: { xs: 2, sm: 3 } }}>
    <Outlet />
  </Container>;
}

function PortalHome() {
  return <Stack gap={3}>
    <Typography component="h1" variant="h3">Application workspaces</Typography>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' }, gap: 2 }}>
      {portals.map(({ role, name, description, icon: Icon }) => <Paper key={role} variant="outlined" sx={{ p: { xs: 3, sm: 4 } }}>
        <Stack alignItems="flex-start" gap={2}>
          <Icon color="primary" aria-hidden />
          <Typography component="h2" variant="h6">{name}</Typography>
          <Typography color="text.secondary">{description}</Typography>
          <Button component={Link} to={dashboardPath[role]} endIcon={<ArrowForwardRoundedIcon />} variant="contained">Open {name}</Button>
        </Stack>
      </Paper>)}
    </Box>
  </Stack>;
}

function LoadError() {
  const error = useRouteError();
  const { pathname, search } = useLocation();
  const [section] = pathname.slice(futurePortalPath.length).split('/').filter(Boolean);
  const role = Object.hasOwn(dashboardPath, section) ? section as PortalRole : 'applicant';
  const message = error instanceof PortalError ? error.message : 'The portal is temporarily unavailable.';
  const demo = error instanceof PortalError && error.status === 404 ? null : new URLSearchParams(search).get('demo');
  return <Stack gap={2} alignItems="flex-start" role="alert">
    <Typography component="h1" variant="h4">{message}</Typography>
    <Button component={Link} to={withDemo(dashboardPath[role], demo)}>
      {role === 'applicant' ? 'Back to my applications' : 'Back to dashboard'}
    </Button>
  </Stack>;
}

const demoFrom = (request: Request) => new URL(request.url).searchParams.get('demo');
const detailLoader = ({ params, request }: LoaderFunctionArgs) => loadApplication(params.reference ?? '', demoFrom(request));
const portalEntry = (role: PortalRole) => ({ request }: LoaderFunctionArgs) => {
  const search = new URL(request.url).searchParams;
  return redirect(withDemo(destination(role, search.get('next')), search.get('demo')));
};
export const futurePortalRoutes: RouteObject = {
  path: 'future',
  element: <FutureWorkspace />,
  hydrateFallbackElement: <Typography role="status" sx={{ p: 3 }}>Loading portal…</Typography>,
  children: [
    { index: true, element: <PortalHome /> },
    { path: 'applicant', loader: portalEntry('applicant') },
    { path: 'applicant/applications', loader: loadApplicantDashboard, element: <Applications />, errorElement: <LoadError /> },
    { path: 'applicant/applications/:reference', loader: openApplicantCase },
    { path: 'applicant/applications/:reference/document', loader: detailLoader, element: <ApplicationDocument />, errorElement: <LoadError /> },
    { path: 'applicant/handoff/:reference', loader: openApplicantCase },
    { path: 'advisor', loader: portalEntry('advisor') },
    { path: 'advisor/dashboard', loader: loadAdvisorDashboard, element: <AdvisorDashboard />, errorElement: <LoadError /> },
    { path: 'advisor/cases/new', loader: () => redirectDocument(advisorStartApplicationUrl) },
    { path: 'advisor/cases/:reference', loader: ({ params, request }) => loadDraft(params.reference ?? '', demoFrom(request)), element: <AdvisorCase />, errorElement: <LoadError /> },
    { path: 'advisor/cases/:reference/invitation', loader: ({ params, request }) => advisorRequest<PortalCase>(withDemo(`case?reference=${encodeURIComponent(params.reference ?? '')}`, demoFrom(request))), element: <AdvisorInvitation />, errorElement: <LoadError /> },
    { path: 'tpa', loader: portalEntry('tpa') },
    { path: 'tpa/dashboard', loader: loadReviewQueue, element: <TpaDashboard />, errorElement: <LoadError /> },
    { path: 'tpa/cases/:reference', loader: openReviewCase },
    { path: 'underwriter', loader: portalEntry('underwriter') },
    { path: 'underwriter/dashboard', loader: loadUnderwritingQueue, element: <UnderwritingDashboard />, errorElement: <LoadError /> },
    { path: 'underwriter/cases/:reference', loader: openUnderwritingCase },
    { path: '*', element: <Stack gap={2} alignItems="flex-start"><Typography component="h1" variant="h4">Page unavailable</Typography><Button component={Link} to={futurePortalPath}>Future workspaces</Button></Stack> },
  ],
};
