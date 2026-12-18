import { futurePortalPath } from '../paths';
import { Box, Button, Chip, Divider, Stack, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import applicantAdmin from '../../requirements/global/admin/applicant-admin.json';
import DetailsTable from '../../src/components/layout/DetailsTable';
import { CaseDetails } from '../CaseDetails';
import { withDemo, type PortalCase } from '../access/api';
import { submissionDate } from '../applicant/api';
import { advisorApplicationUrl } from './startApplication';

const advisorDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });
const statusLabel = { draft: 'Draft', 'with-applicant': 'With applicant', submitted: 'Submitted' } as const;
const actionOwner = { draft: 'Advisor', 'with-applicant': 'Applicant', submitted: 'Review team' } as const;

export const caseDates = [
  { key: 'startedAt', label: 'Date started' },
  { key: 'deletionAt', label: 'Deletion date' },
  { key: 'lastSentForSignatureAt', label: 'Last sent for signature' },
] as const;

export function caseStatus(record: Pick<PortalCase, 'status' | 'review'>) {
  return record.review?.status ?? statusLabel[record.status];
}

export function caseDate(value?: string) {
  return value ? advisorDate.format(new Date(value)) : 'Unavailable';
}

export function CaseStatus({ record }: { record: PortalCase }) {
  const status = caseStatus(record);
  const color = status === 'Approved' ? 'success' : status === 'Declined' ? 'error'
    : status === 'With applicant' ? 'info' : status === 'In member review' ? 'warning'
      : record.status === 'draft' ? 'default' : 'primary';
  return <Chip size="small" variant="outlined" color={color} label={status} />;
}

export function nextMove(record: PortalCase) {
  if (record.review?.decidedAt) return `Decision recorded ${submissionDate(record.review.decidedAt)}`;
  if (record.status === 'draft') return record.source === 'prototype' && record.advisorStage === 'revising' ? 'Revise application' : 'Continue draft';
  if (record.status === 'with-applicant') return record.source === 'prototype' && record.advisorStage === 'signing' ? 'Awaiting signature' : 'Awaiting applicant';
  const owner = applicantAdmin.stages.find(stage => stage.id === record.review?.stage)?.owner ?? actionOwner[record.status];
  return `${owner} reviewing`;
}

export function AdvisorCaseSummary({ record, sidePanel = false, demo }: { record: PortalCase; sidePanel?: boolean; demo?: string }) {
  const casePath = `${futurePortalPath}/advisor/cases/${record.reference}`;
  const dates: { label: string; value: string }[] = caseDates.map(({ key, label }) => ({ label, value: caseDate(record[key]) }));
  if (record.submittedAt) dates.push({ label: 'Submitted', value: caseDate(record.submittedAt) });

  return <Stack gap={2.5}>
    <Stack gap={1.25} alignItems="flex-start">
      <Typography component="h3" variant="subtitle2">{record.review?.decidedAt ? 'Final decision' : 'Next action'}</Typography>
      <Typography>{nextMove(record)}</Typography>
      {record.status === 'draft' && record.source === 'prototype' &&
        <Button href={advisorApplicationUrl(record.siteKey)} variant="contained">Continue in advisor flow</Button>}
      {sidePanel && record.status === 'draft' && !record.source &&
        <Button component={Link} to={withDemo(casePath, demo)} variant="contained">Edit draft</Button>}
      {record.status === 'with-applicant' &&
        <Button component={Link} to={withDemo(`${casePath}/invitation`, demo ?? record.viewer?.id)} variant="outlined">View applicant invitation</Button>}
    </Stack>
    <Divider />
    <Box>
      <Typography component="h3" variant="subtitle2" gutterBottom>Key dates</Typography>
      <DetailsTable rows={dates} />
    </Box>
    <Box>
      <Typography component="h3" variant="subtitle2" sx={{ mb: 1.5 }}>Application details</Typography>
      <CaseDetails record={record} />
    </Box>
  </Stack>;
}
