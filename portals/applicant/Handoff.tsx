import { useState } from 'react';
import { Alert, Button, Paper, Stack, Typography } from '@mui/material';
import { useRevalidator } from 'react-router-dom';
import { CaseDetails } from '../CaseDetails';
import CaseStatus from '../CaseStatus';
import { applicantRequest, withDemo, type PortalCase } from '../access/api';
import { prototypeResumeUrl } from '../prototypeLinks';

export function handoffStatus(record: PortalCase) {
  return record.source === 'prototype' && record.advisorStage === 'signing' ? 'Signature needed' : 'Ready for review';
}

export default function ApplicantHandoff({ record }: { record: PortalCase }) {
  const { revalidate } = useRevalidator();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await applicantRequest(withDemo('submit-handoff', record.viewer?.id), { reference: record.reference });
      await revalidate();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to submit your application.');
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Stack gap={1.5} alignItems="flex-start">
      <CaseStatus status={handoffStatus(record)} />
      <Typography color="text.secondary">Review the details your advisor prepared before submitting.</Typography>
      {record.source === 'prototype'
        ? <Button href={prototypeResumeUrl(record)} variant="contained">Continue application</Button>
        : <Button variant="contained" disabled={busy} onClick={submit}>Submit application</Button>}
      {error && <Alert severity="error">{error}</Alert>}
    </Stack>
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Typography component="h3" variant="h6" sx={{ mb: 2 }}>Application details</Typography>
      <CaseDetails record={record} />
    </Paper>
  </>;
}
