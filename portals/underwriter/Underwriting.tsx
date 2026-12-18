import { useId, useState } from 'react';
import { Alert, Button, Stack, Typography } from '@mui/material';
import { redirect, useLoaderData, useRevalidator, useSearchParams, type LoaderFunctionArgs } from 'react-router-dom';
import AppModal from '../../src/components/layout/AppModal';
import CaseSidePanel, { useCasePanel } from '../CaseSidePanel';
import { dashboardPath, portalRequest, PortalError, type UnderwritingOutcome } from '../access/api';
import { submissionDate } from '../applicant/api';
import ReviewQueue, { type ReviewQueueView } from '../review/ReviewQueue';
import { MembershipDetails, ReviewApplicationSummary, ReviewStatus, type ReviewCase, type ReviewSummary } from '../review/ReviewWorkspace';

type Dashboard = { reviewer: string; cases: ReviewSummary[]; decided: ReviewSummary[] };
const decisionLabel = { approved: 'Approve', declined: 'Decline' };
const views = [
  { id: 'review', label: 'Awaiting review', queueLabel: 'Applications awaiting underwriting', date: 'sent',
    emptyTitle: 'No applications awaiting underwriting', emptyBody: 'Cases sent by the TPA will appear here.' },
  { id: 'decisions', label: 'Final decisions', queueLabel: 'Applications with a final decision', date: 'decided',
    emptyTitle: 'No final decisions', emptyBody: 'Approved and declined applications will appear here.' },
] as const satisfies readonly ReviewQueueView[];

const loadCase = (reference: string) => portalRequest<ReviewCase>('underwriter', `case?reference=${encodeURIComponent(reference)}`);

export async function loadUnderwritingQueue({ request }: LoaderFunctionArgs) {
  const params = new URL(request.url).searchParams;
  const reference = params.get('case');
  const [dashboard, record] = await Promise.all([
    portalRequest<Dashboard>('underwriter', 'dashboard'),
    reference ? loadCase(reference).catch((reason: unknown) => {
      if (reason instanceof PortalError && reason.status === 404) return undefined;
      throw reason;
    }) : undefined,
  ]);
  const view = views.find(item => item.id === params.get('view')) ?? views[record?.review.decidedAt ? 1 : 0];
  return { dashboard, record, reference, view };
}

export function openUnderwritingCase({ params }: LoaderFunctionArgs) {
  return redirect(`${dashboardPath.underwriter}?${new URLSearchParams({ case: params.reference ?? '' })}`);
}

export function UnderwritingDashboard() {
  const { dashboard, record, reference, view } = useLoaderData<Awaited<ReturnType<typeof loadUnderwritingQueue>>>();
  const [, setParams] = useSearchParams();
  const { openCase, closeCase } = useCasePanel(view.id);

  return <Stack gap={2.5}>
    <ReviewQueue id="underwriter" title="Underwriting cases" reviewer={dashboard.reviewer} active={view.id}
      views={views.map(item => ({ ...item, records: item.id === 'decisions' ? dashboard.decided : dashboard.cases }))}
      onViewChange={value => setParams({ view: value }, { replace: true, preventScrollReset: true })} onOpenCase={openCase} />

    <CaseSidePanel open={Boolean(reference)} onClose={closeCase} title={record?.applicant.name ?? 'Application case'} reference={record?.reference}>
      {record ? <UnderwritingCaseContent key={record.reference} record={record} />
        : <Alert severity="info">This case is unavailable for underwriting.</Alert>}
    </CaseSidePanel>
  </Stack>;
}

function UnderwritingCaseContent({ record }: { record: ReviewCase }) {
  const { revalidate } = useRevalidator();
  const [choice, setChoice] = useState<UnderwritingOutcome>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const descriptionId = useId();
  const decidedAt = record.review.decidedAt;

  async function decide() {
    if (!choice) return;
    setBusy(true);
    setError('');
    try {
      await portalRequest('underwriter', 'decision', { reference: record.reference, outcome: choice });
      await revalidate();
      setChoice(undefined);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to record the decision.');
      if (reason instanceof PortalError && reason.status === 409) {
        setChoice(undefined);
        void revalidate();
      }
    } finally {
      setBusy(false);
    }
  }

  return <Stack gap={3}>
    <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1}>
      <ReviewStatus review={record.review} />
      <Typography variant="body2" color="text.secondary">
        {record.review.sentToUnderwritingAt ? `Sent to underwriting ${submissionDate(record.review.sentToUnderwritingAt)}` : `Submitted ${submissionDate(record.submittedAt)}`}
      </Typography>
    </Stack>
    <ReviewApplicationSummary record={record} />
    <MembershipDetails record={record} />
    {decidedAt ? <Alert severity={record.review.status === 'Approved' ? 'success' : 'info'}>
      {record.review.status} on {submissionDate(decidedAt)}.
    </Alert> : <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
      <Button variant="contained" onClick={() => { setError(''); setChoice('approved'); }}>Approve application</Button>
      <Button variant="outlined" color="error" onClick={() => { setError(''); setChoice('declined'); }}>Decline application</Button>
    </Stack>}
    {error && (!choice || decidedAt) && <Alert severity="error">{error}</Alert>}
    <AppModal open={Boolean(choice) && !decidedAt} onClose={() => setChoice(undefined)}
      title={choice ? `${decisionLabel[choice]} application?` : 'Confirm decision'}
      descriptionId={descriptionId} dismissible={!busy} showCloseIcon={false} fullScreenOnMobile={false} minHeight="auto" maxWidth={500}
      actions={[
        { label: choice ? `Confirm ${choice === 'approved' ? 'approval' : 'decline'}` : 'Confirm', onClick: () => void decide(), color: choice === 'declined' ? 'error' : 'primary', disabled: busy },
        { label: 'Cancel', onClick: () => setChoice(undefined), autoFocus: true, disabled: busy },
      ]}>
      <Stack gap={2}>
        <Typography id={descriptionId}>Confirm the final underwriting decision for {record.applicant.name}.</Typography>
        {error && <Alert severity="error">{error}</Alert>}
      </Stack>
    </AppModal>
  </Stack>;
}
