import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Box, Button, Container, CssBaseline, Link as TextLink, Paper, Stack, ThemeProvider, Typography } from '@mui/material';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import { createBrowserRouter, Link, Outlet, redirect, RouterProvider, useRouteError, type LoaderFunctionArgs } from 'react-router-dom';
import { createAppTheme } from '../src/app/theme';
import { ApplicationDetail, Applications } from './applicant/Applications';
import SignIn from './applicant/SignIn';
import { applicantRequest, loadApplication, PortalError, type Application, type DemoAccount } from './applicant/api';

function Shell() {
  return <>
    <Box component="header" sx={{ bgcolor: '#122947', color: '#fff', py: 2.5 }}>
      <Container maxWidth="md">
        <Typography component={Link} to="/" variant="h6" sx={{ color: 'inherit', textDecoration: 'none', fontWeight: 700 }}>Application Portals</Typography>
      </Container>
    </Box>
    <Container component="main" maxWidth="md" sx={{ py: { xs: 4, sm: 7 } }} tabIndex={-1}>
      <Outlet />
    </Container>
  </>;
}

function PortalHome() {
  return <Stack gap={3}>
    <Typography component="h1" variant="h3">Applicant Portal</Typography>
    <Paper variant="outlined" sx={{ p: { xs: 3, sm: 4 }, maxWidth: 550 }}>
      <Stack alignItems="flex-start" gap={2}>
        <AssignmentOutlinedIcon color="primary" aria-hidden />
        <Typography color="text.secondary">Check your application status and get a copy of your submission.</Typography>
        <Button component={Link} to="/applicant" endIcon={<ArrowForwardRoundedIcon />} variant="contained">Track my application</Button>
        <TextLink component={Link} to="/applicant/receipt">See how applicants get here</TextLink>
      </Stack>
    </Paper>
  </Stack>;
}

function Receipt({ email = false }: { email?: boolean }) {
  return <Paper variant="outlined" sx={{ p: { xs: 3, sm: 4 }, maxWidth: 600 }}>
    <Stack gap={2} alignItems="flex-start">
      <Typography variant="overline">{email ? 'Sample confirmation email' : 'Sample submission receipt'}</Typography>
      <Typography component="h1" variant="h4">We received your application</Typography>
      <Typography color="text.secondary">Sign in anytime to check its progress or get a copy of your submission.</Typography>
      <Button component={Link} to="/applicant" variant="contained">Track my application</Button>
      {!email && <TextLink component={Link} to="/applicant/confirmation-email">See the confirmation email</TextLink>}
    </Stack>
  </Paper>;
}

function LoadError() {
  const error = useRouteError();
  const message = error instanceof PortalError ? error.message : 'The portal is temporarily unavailable.';
  return <Stack gap={2} alignItems="flex-start" role="alert">
    <Typography component="h1" variant="h4">{message}</Typography>
    <Button component={Link} to="/applicant/applications">Back to my applications</Button>
    <TextLink component={Link} to="/">Portal home</TextLink>
  </Stack>;
}

function requireSignIn<T>(loader: (args: LoaderFunctionArgs) => Promise<T>) {
  return async (args: LoaderFunctionArgs) => {
    try {
      return await loader(args);
    } catch (error) {
      if (error instanceof PortalError && error.status === 401) {
        throw redirect(`/applicant?next=${encodeURIComponent(new URL(args.request.url).pathname)}`);
      }
      throw error;
    }
  };
}

const detailLoader = requireSignIn(({ params }) => loadApplication(params.reference ?? ''));
const router = createBrowserRouter([{
  element: <Shell />,
  children: [
    { index: true, element: <PortalHome /> },
    { path: 'applicant', loader: () => applicantRequest<DemoAccount[]>('demo-accounts'), element: <SignIn />, errorElement: <LoadError /> },
    { path: 'applicant/receipt', element: <Receipt /> },
    { path: 'applicant/confirmation-email', element: <Receipt email /> },
    { path: 'applicant/applications', loader: requireSignIn(() => applicantRequest<Application[]>('applications')), element: <Applications />, errorElement: <LoadError /> },
    { path: 'applicant/applications/:reference', loader: detailLoader, element: <ApplicationDetail />, errorElement: <LoadError /> },
    { path: 'applicant/applications/:reference/document', loader: detailLoader, element: <ApplicationDetail document />, errorElement: <LoadError /> },
    { path: '*', element: <Stack gap={2} alignItems="flex-start"><Typography component="h1" variant="h4">Page unavailable</Typography><Button component={Link} to="/">Portal home</Button></Stack> },
  ],
}]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={createAppTheme('dark-blue')}>
      <CssBaseline />
      <RouterProvider router={router} />
    </ThemeProvider>
  </StrictMode>,
);
