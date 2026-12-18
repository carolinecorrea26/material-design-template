import { Paper, Stack, Typography } from '@mui/material';
import DetailsTable from '../../src/components/layout/DetailsTable';
import { CaseDetails } from '../CaseDetails';
import CaseStatus from '../CaseStatus';
import { type ReviewProgress } from '../access/api';

export type ReviewSummary = {
  reference: string;
  applicantName: string;
  product: string;
  submittedAt: string;
  review: ReviewProgress;
};

export type ReviewCase = ReviewSummary & {
  applicant: { name: string; email: string };
  coverageAmount: string;
  coverage: [string, string][];
  membership: [string, string][];
};

export function ReviewStatus({ review }: { review: ReviewProgress }) {
  return <CaseStatus status={review.status} />;
}

export function ReviewApplicationSummary({ record }: { record: ReviewCase }) {
  return <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
    <Stack gap={2}>
      <Typography component="h2" variant="h6">Application summary</Typography>
      <CaseDetails record={record} productLabel="Application" />
      {record.coverage?.length > 0 && <>
        <Typography component="h3" variant="subtitle2">Coverage requested</Typography>
        <DetailsTable rows={record.coverage.map(([label, value]) => ({ label, value }))} />
      </>}
    </Stack>
  </Paper>;
}

export function MembershipDetails({ record }: { record: ReviewCase }) {
  return <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
    <Stack gap={2}>
      <Typography component="h2" variant="h6">Membership and eligibility</Typography>
      {record.membership.length
        ? <DetailsTable rows={record.membership.map(([label, value]) => ({ label, value }))} />
        : <Typography color="text.secondary">No membership or eligibility details were captured for this submission.</Typography>}
    </Stack>
  </Paper>;
}
