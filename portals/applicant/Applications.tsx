import { useState } from 'react';
import { Alert, Box, Button, Divider, Paper, Stack, Typography } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import { Link, redirect, useLoaderData, type LoaderFunctionArgs } from 'react-router-dom';
import { createDocumentPdf } from '../../src/utils/documentPdf';
import CaseQueue, { type CaseQueueView } from '../CaseQueue';
import CaseSidePanel, { useCasePanel } from '../CaseSidePanel';
import CaseStatus from '../CaseStatus';
import { dashboardPath, withDemo } from '../access/api';
import DemoSelector from '../access/DemoSelector';
import useRefreshOnReturn from '../useRefreshOnReturn';
import ApprovedActions from './ApprovedActions';
import ApplicantHandoff from './Handoff';
import { loadApplication, loadApplicantCase, loadApplications, submissionDate, type SubmittedApplication } from './api';

const submittedApplications = {
  id: 'applications',
  label: 'Applications',
  queueLabel: 'My submitted applications',
  dateColumn: 'Submitted',
  datePrefix: 'Submitted',
  emptyTitle: 'No submitted applications yet',
  emptyBody: 'Your applications will appear here after you submit them.',
} satisfies Omit<CaseQueueView, 'records'>;

export async function loadApplicantDashboard({ request }: LoaderFunctionArgs) {
  const params = new URL(request.url).searchParams;
  const reference = params.get('case');
  const demo = params.get('demo');
  const selection = reference ? await loadApplicantCase(reference, demo) : undefined;
  const dashboard = await loadApplications(demo ?? selection?.record.viewer?.id);
  return { dashboard, selection, reference };
}

export function openApplicantCase({ params, request }: LoaderFunctionArgs) {
  const demo = new URL(request.url).searchParams.get('demo');
  return redirect(withDemo(`${dashboardPath.applicant}?${new URLSearchParams({ case: params.reference ?? '' })}`, demo));
}

export function Applications() {
  const { dashboard, selection, reference } = useLoaderData<Awaited<ReturnType<typeof loadApplicantDashboard>>>();
  const { applications, accounts, demo } = dashboard;
  const { openCase, closeCase } = useCasePanel(undefined, demo);
  const records = applications.map(record => ({
    reference: record.reference,
    name: record.confirmationId,
    status: record.status,
    date: record.submittedAt,
  }));

  return <Stack gap={2.5}>
    <CaseQueue id="applicant" title="My applications" primaryColumn="Application" showReference={false} refreshLabel="Refresh applications"
      controls={<DemoSelector accounts={accounts} viewer={demo} label="Demo applicant" />} active={submittedApplications.id}
      views={[{ ...submittedApplications, records }]} onOpenCase={openCase} />

    <CaseSidePanel open={Boolean(reference)} onClose={closeCase}
      title={selection?.kind === 'submitted' ? selection.record.confirmationId : selection?.record.product ?? 'Application'}
      reference={selection?.kind === 'handoff' ? selection.record.reference : undefined}>
      {selection?.kind === 'submitted'
        ? <SubmittedCase key={selection.record.reference} application={selection.record} />
        : selection?.kind === 'handoff'
          ? <ApplicantHandoff key={selection.record.reference} record={selection.record} />
          : <Alert severity="info">This application is unavailable for the selected demo applicant.</Alert>}
    </CaseSidePanel>
  </Stack>;
}

function Download({ application }: { application: SubmittedApplication }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function download() {
    setError('');
    setBusy(true);
    try {
      const record = await loadApplication(application.reference, application.viewer?.id);
      const lines = [
        { text: 'Submitted application summary', heading: true },
        ...record.snapshot.flatMap(section => [
          { text: section.title, heading: true },
          ...section.rows.map(([label, value]) => ({ text: value ? `${label}: ${value}` : label })),
        ]),
      ];
      const url = URL.createObjectURL(createDocumentPdf(lines));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${record.confirmationId}-submitted-application.pdf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to download the application.');
    } finally {
      setBusy(false);
    }
  }
  return <Stack gap={1} alignItems="flex-start">
    <Button variant="outlined" startIcon={<DownloadRoundedIcon />} disabled={busy} onClick={download}>Download PDF</Button>
    {error && <Alert severity="error">{error}</Alert>}
  </Stack>;
}

function SummaryRows({ rows }: { rows: [string, string][] }) {
  return <Box component="dl" sx={{ m: 0, display: 'grid', gap: 1.5 }}>
    {rows.map(([label, value], index) => <Box key={`${label}-${index}`}>
      <Typography component="dt" variant={value ? 'body2' : 'body1'} color={value ? 'text.secondary' : undefined}>{label}</Typography>
      {value && <Typography component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>{value}</Typography>}
    </Box>)}
  </Box>;
}

function SubmittedCase({ application }: { application: SubmittedApplication }) {
  const path = `${dashboardPath.applicant}/${encodeURIComponent(application.reference)}/document`;
  const coverage = application.snapshot.find(section => section.id === 'coverage');

  return <>
    <Stack gap={1} alignItems="flex-start">
      <CaseStatus status={application.status} />
      <Typography variant="body2" color="text.secondary">Submitted {submissionDate(application.submittedAt)}</Typography>
      {application.decidedAt && <Typography variant="body2" color="text.secondary">
        Decision recorded {submissionDate(application.decidedAt)}
      </Typography>}
    </Stack>
    {coverage && <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack gap={1.5}>
        <Typography component="h3" variant="h6">{coverage.title}</Typography>
        {coverage.rows.length ? <SummaryRows rows={coverage.rows} />
          : <Typography color="text.secondary">No coverage details are available for this submission.</Typography>}
      </Stack>
    </Paper>}
    {application.approvedSetup && <ApprovedActions reference={application.reference} setup={application.approvedSetup} />}
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack gap={1.5}>
        <Typography component="h3" variant="h6">Submission summary</Typography>
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="flex-start">
          <Button component={Link} to={withDemo(path, application.viewer?.id)}>View summary</Button>
          <Download application={application} />
        </Stack>
      </Stack>
    </Paper>
  </>;
}

export function ApplicationDocument() {
  const application = useLoaderData<SubmittedApplication>();
  useRefreshOnReturn();
  const back = `${dashboardPath.applicant}?${new URLSearchParams({ case: application.reference })}`;
  return <Stack gap={3}>
    <Button component={Link} to={withDemo(back, application.viewer?.id)} startIcon={<ArrowBackRoundedIcon />} sx={{ alignSelf: 'flex-start' }}>
      Application details
    </Button>
    <Stack gap={1} alignItems="flex-start">
      <Typography component="h1" variant="h3">Submitted application summary</Typography>
      <Typography color="text.secondary">{application.confirmationId} · Submitted {submissionDate(application.submittedAt)}</Typography>
      <CaseStatus status={application.status} />
    </Stack>
    <Download application={application} />
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack gap={3} divider={<Divider />}>
        {application.snapshot.map(section => <Box key={section.title}>
          <Typography component="h2" variant="h6" gutterBottom>{section.title}</Typography>
          {section.rows.length ? <SummaryRows rows={section.rows} />
            : <Typography color="text.secondary">No coverage details are available for this submission.</Typography>}
        </Box>)}
      </Stack>
    </Paper>
  </Stack>;
}
