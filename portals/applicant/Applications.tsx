import { useState } from 'react';
import { Alert, Box, Button, Chip, Divider, Paper, Stack, Step, StepContent, StepLabel, Stepper, Typography } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import { Link, useLoaderData, useNavigate } from 'react-router-dom';
import EmptyState from '../../src/components/feedback/EmptyState';
import { createDocumentPdf } from '../../src/utils/documentPdf';
import applicantAdmin from '../../requirements/global/admin/applicant-admin.json';
import { applicantRequest, loadApplication, submissionDate, type Application, type SubmittedApplication } from './api';

export function Status({ status }: Pick<Application, 'status'>) {
  return <Chip size="small" label={status} color={status === 'Approved' ? 'success' : 'primary'} variant="outlined" sx={{ alignSelf: 'flex-start' }} />;
}

function SignOut() {
  const [message, setMessage] = useState('');
  const navigate = useNavigate();
  return <Stack alignItems="flex-end" gap={1}>
    <Button onClick={async () => {
      try {
        await applicantRequest('sign-out', {});
        navigate('/applicant', { replace: true });
      } catch {
        setMessage('Unable to sign out. Try again.');
      }
    }}>Sign out</Button>
    {message && <Alert severity="error">{message}</Alert>}
  </Stack>;
}

export function Applications() {
  const applications = useLoaderData<Application[]>();
  return <Stack gap={3}>
    <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={2}>
      <Box>
        <Typography component="h1" variant="h3" gutterBottom>My applications</Typography>
        <Typography color="text.secondary">Track each submission and access a copy of what you sent.</Typography>
      </Box>
      <SignOut />
    </Stack>
    {applications.length ? <Stack component="ul" aria-label="Submitted applications" gap={2} sx={{ m: 0, p: 0, listStyle: 'none' }}>
      {applications.map(application =>
        <Paper component="li" key={application.reference} variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} justifyContent="space-between" gap={2}>
            <Stack gap={0.75}>
              <Typography component="h2" variant="h6">{application.product}</Typography>
              <Typography variant="body2" color="text.secondary">{application.reference} · Submitted {submissionDate(application.submittedAt)}</Typography>
              <Status status={application.status} />
            </Stack>
            <Button component={Link} to={application.reference} aria-label={`View application ${application.reference}`} endIcon={<ArrowForwardRoundedIcon />}>View application</Button>
          </Stack>
        </Paper>)}
    </Stack> : <Paper variant="outlined"><EmptyState title="No submitted applications" body="Submitted applications will appear here after you apply." /></Paper>}
  </Stack>;
}

function Download({ application }: { application: SubmittedApplication }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function download() {
    setError('');
    setBusy(true);
    try {
      const record = await loadApplication(application.reference);
      const lines = [
        { text: 'Submitted insurance application', heading: true },
        ...record.snapshot.flatMap(section => [
          { text: section.title, heading: true },
          ...section.rows.map(([label, value]) => ({ text: `${label}: ${value}` })),
        ]),
      ];
      const url = URL.createObjectURL(createDocumentPdf(lines));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${record.reference}-submitted-application.pdf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to download the application.');
    } finally {
      setBusy(false);
    }
  }
  return <Stack gap={1}>
    <Button variant="outlined" startIcon={<DownloadRoundedIcon />} disabled={busy} onClick={download}>Download PDF</Button>
    {error && <Alert severity="error">{error}</Alert>}
  </Stack>;
}

export function ApplicationDetail({ document = false }: { document?: boolean }) {
  const application = useLoaderData<SubmittedApplication>();
  const activeStage = applicantAdmin.stages.findIndex(stage => stage.id === application.stage);
  const approved = application.status === 'Approved';
  const detailPath = `/applicant/applications/${application.reference}`;
  return <Stack gap={3}>
    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={2}>
      <Button component={Link} to={document ? detailPath : '/applicant/applications'} startIcon={<ArrowBackRoundedIcon />}>
        {document ? 'Application details' : 'My applications'}
      </Button>
      <SignOut />
    </Stack>
    <Stack gap={1}>
      <Typography component="h1" variant="h3">{document ? 'Submitted application' : application.product}</Typography>
      <Typography color="text.secondary">{application.reference} · Submitted {submissionDate(application.submittedAt)}</Typography>
      <Status status={application.status} />
    </Stack>
    <Stack direction={{ xs: 'column', sm: 'row' }} gap={1}>
      {!document && <Button component={Link} to={`${detailPath}/document`} variant="contained">View submitted application</Button>}
      <Download application={application} />
    </Stack>
    {document ? <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack gap={3} divider={<Divider />}>
        {application.snapshot.map(section => <Box key={section.title}>
          <Typography component="h2" variant="h6" gutterBottom>{section.title}</Typography>
          <Box component="dl" sx={{ m: 0, display: 'grid', gap: 1.5 }}>
            {section.rows.map(([label, value]) => <Box key={label}>
              <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
              <Typography component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>{value}</Typography>
            </Box>)}
          </Box>
        </Box>)}
      </Stack>
    </Paper> : <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Typography component="h2" variant="h6" gutterBottom>Application progress</Typography>
      <Stepper orientation="vertical" activeStep={activeStage}>
        {applicantAdmin.stages.map((stage, index) => <Step key={stage.id} expanded completed={index < activeStage || approved}>
          <StepLabel>{stage.label}
            <Typography component="span" variant="body2" color="text.secondary" sx={{ display: 'block' }}>
              {index < activeStage || approved ? 'Complete' : index === activeStage ? 'In progress' : 'Upcoming'} · {stage.owner}
            </Typography>
          </StepLabel>
          <StepContent><Typography variant="body2">{stage.description}</Typography></StepContent>
        </Step>)}
      </Stepper>
      {approved && <Alert severity="success" sx={{ mt: 2 }}>Your application was approved. Look for your welcome kit and coverage information.</Alert>}
    </Paper>}
  </Stack>;
}
