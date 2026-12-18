import { useState } from 'react';
import { Alert, Button, Stack, Typography } from '@mui/material';
import { redirect, useLoaderData, useRevalidator, useSearchParams, type LoaderFunctionArgs } from 'react-router-dom';
import applicantAdmin from '../../requirements/global/admin/applicant-admin.json';
import CaseSidePanel, { useCasePanel } from '../CaseSidePanel';
import { dashboardPath, portalRequest, PortalError } from '../access/api';
import { submissionDate } from '../applicant/api';
import { MembershipDetails, ReviewApplicationSummary, ReviewStatus, type ReviewCase, type ReviewSummary } from '../review/ReviewWorkspace';
import ReviewQueue, { type ReviewQueueView } from '../review/ReviewQueue';

const memberReviewStage = applicantAdmin.stages.find(stage => stage.id === 'member-review')!;
const views = [
  { id: 'review', label: memberReviewStage.label, queueLabel: 'Applications for member review', date: 'submitted',
    emptyTitle: 'No cases awaiting Member Review', emptyBody: 'Submitted applications will appear here.' },
  { id: 'sent', label: 'Sent to underwriting', queueLabel: 'Applications sent to underwriting', date: 'sent',
    emptyTitle: 'No cases sent to underwriting', emptyBody: 'Cases will appear here after Member Review is complete.' },
] as const satisfies readonly ReviewQueueView[];
type Dashboard = { reviewer: string; cases: ReviewSummary[]; sent: ReviewSummary[] };

const loadCase = (reference: string) => portalRequest<ReviewCase>('tpa', `case?reference=${encodeURIComponent(reference)}`);

export async function loadReviewQueue({ request }: LoaderFunctionArgs) {
  const params = new URL(request.url).searchParams;
  const reference = params.get('case');
  const [dashboard, record] = await Promise.all([
    portalRequest<Dashboard>('tpa', 'dashboard'),
    reference ? loadCase(reference).catch((reason: unknown) => {
      if (reason instanceof PortalError && reason.status === 404) return undefined;
      throw reason;
    }) : undefined,
  ]);
  const view = views.find(item => item.id === params.get('view')) ??
    (record?.review.sentToUnderwritingAt ? views[1] : views[0]);
  return { dashboard, record, reference, view };
}

export function openReviewCase({ params }: LoaderFunctionArgs) {
  return redirect(`${dashboardPath.tpa}?${new URLSearchParams({ case: params.reference ?? '' })}`);
}

export function TpaDashboard() {
  const { dashboard, record, reference, view } = useLoaderData<Awaited<ReturnType<typeof loadReviewQueue>>>();
  const [, setParams] = useSearchParams();
  const { openCase, closeCase } = useCasePanel(view.id);
  return <Stack gap={2.5}>
    <ReviewQueue id="tpa" title="TPA cases" reviewer={dashboard.reviewer} active={view.id}
      views={views.map(item => ({ ...item, records: item.id === 'sent' ? dashboard.sent : dashboard.cases }))}
      onViewChange={value => setParams({ view: value }, { replace: true, preventScrollReset: true })} onOpenCase={openCase} />

    <CaseSidePanel open={Boolean(reference)} onClose={closeCase} title={record?.applicant.name ?? 'Application case'} reference={record?.reference}>
      {record ? <TpaCaseContent key={record.reference} record={record} />
        : <Alert severity="info">This case is unavailable for review.</Alert>}
    </CaseSidePanel>
  </Stack>;
}

function TpaCaseContent({ record }: { record: ReviewCase }) {
  const { revalidate } = useRevalidator();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sentAt = record.review.sentToUnderwritingAt;

  async function sendToUnderwriting() {
    setBusy(true);
    setError('');
    try {
      await portalRequest('tpa', 'send-to-underwriting', { reference: record.reference });
      await revalidate();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to send the case to underwriting.');
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1}>
      <ReviewStatus review={record.review} />
      <Typography variant="body2" color="text.secondary">Submitted {submissionDate(record.submittedAt)}</Typography>
    </Stack>
    {sentAt && <Alert severity="success">
      Membership review complete. Sent to underwriting on {submissionDate(sentAt)}.
    </Alert>}
    <MembershipDetails record={record} />
    <ReviewApplicationSummary record={record} />
    {error && <Alert severity="error">{error}</Alert>}
    {!sentAt && <Button variant="contained" disabled={busy} onClick={sendToUnderwriting} sx={{ alignSelf: 'flex-start' }}>
      Complete review and send to underwriting
    </Button>}
  </>;
}
