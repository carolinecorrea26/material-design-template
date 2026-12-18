import { futurePortalPath } from '../paths';
import { useState, type FormEvent } from 'react';
import { Alert, Button, Divider, Paper, Stack, TextField, Typography } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import { Link, useLoaderData, useNavigate, useRevalidator } from 'react-router-dom';
import { AdvisorCaseSummary, CaseStatus } from './AdvisorCaseSummary';
import useRefreshOnReturn from '../useRefreshOnReturn';
import { dashboardPath, advisorRequest, withDemo, type DemoAccount, type PortalCase, type SandboxCase } from '../access/api';
import { applicantHandoffPath } from '../prototypeLinks';

type DraftOptions = { applicants: DemoAccount[]; products: string[] };
export type DraftData = { record: PortalCase; options: DraftOptions };

export async function loadDraft(reference: string, demo?: string | null): Promise<DraftData> {
  const [options, record] = await Promise.all([
    advisorRequest<DraftOptions>('draft-options'),
    advisorRequest<PortalCase>(withDemo(`case?reference=${encodeURIComponent(reference)}`, demo)),
  ]);
  return { options, record };
}

function DraftForm({ record, options }: { record: SandboxCase; options: DraftOptions }) {
  const [applicantId, setApplicantId] = useState(record.applicant.id);
  const [product, setProduct] = useState(record.product);
  const [amount, setAmount] = useState(record.amount.toString());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [savedInputs, setSavedInputs] = useState(() => ({ applicantId: record.applicant.id, product: record.product, amount: record.amount.toString(), revision: record.revision }));
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const changed = applicantId !== savedInputs.applicantId || product !== savedInputs.product || amount !== savedInputs.amount;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setSaved(false);
    setError('');
    try {
      const result = await advisorRequest<SandboxCase>(withDemo('draft', record.viewer?.id), { reference: record.reference, revision: savedInputs.revision, applicantId, product, amount: Number(amount) });
      const value = result.amount.toString();
      setAmount(value);
      setSavedInputs({ applicantId, product, amount: value, revision: result.revision });
      setSaved(true);
      void revalidator.revalidate();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save the draft.');
    } finally {
      setBusy(false);
    }
  }

  async function handoff() {
    if (changed) return;
    setBusy(true);
    setError('');
    try {
      await advisorRequest(withDemo('handoff', record.viewer?.id), { reference: record.reference, revision: savedInputs.revision });
      navigate(withDemo(`${futurePortalPath}/advisor/cases/${record.reference}/invitation`, record.viewer?.id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to hand off the application.');
    } finally {
      setBusy(false);
    }
  }

  return <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
    <Stack component="form" gap={2.5} onSubmit={save}>
      {error && <Alert severity="error">{error}</Alert>}
      {saved && !changed && <Alert severity="success">Draft saved.</Alert>}
      <TextField required select disabled={busy} label="Sample applicant" value={applicantId} onChange={event => setApplicantId(event.target.value)}
        slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
        <option value="">Choose an applicant</option>
        {options.applicants.map(account => <option key={account.id} value={account.id}>{account.name} ({account.email})</option>)}
      </TextField>
      <TextField required select disabled={busy} label="Coverage" value={product} onChange={event => setProduct(event.target.value)}
        slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
        <option value="">Choose coverage</option>
        {options.products.map(option => <option key={option}>{option}</option>)}
      </TextField>
      <TextField required type="number" disabled={busy} label={product === 'Disability Income Insurance' ? 'Requested monthly benefit ($)' : 'Requested coverage ($)'}
        value={amount} onChange={event => setAmount(event.target.value)} slotProps={{ htmlInput: { min: 1, step: 1 } }} />
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5}>
        <Button type="submit" variant="outlined" disabled={busy}>Save draft</Button>
        <Button type="button" variant="contained" disabled={busy || changed} onClick={handoff}>Send to applicant</Button>
      </Stack>
      <Typography color="text.secondary" variant="body2">Once sent, the draft is read-only for the advisor and the applicant completes the submission.</Typography>
    </Stack>
  </Paper>;
}

export function AdvisorCase() {
  const data = useLoaderData<DraftData>();
  useRefreshOnReturn();
  const record = data.record;
  return <Stack gap={3}>
    <Button component={Link} to={withDemo(dashboardPath.advisor, record.viewer?.id)} startIcon={<ArrowBackRoundedIcon />} sx={{ alignSelf: 'flex-start' }}>My cases</Button>
    <Stack alignItems="flex-start" gap={1}>
      <Typography component="h1" variant="h3">Case {record.reference}</Typography>
      <CaseStatus record={record} />
    </Stack>
    {!record.source && record.status === 'draft'
      ? <DraftForm key={record.reference} record={record} options={data.options} />
      : <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}><AdvisorCaseSummary record={record} /></Paper>}
  </Stack>;
}

export function AdvisorInvitation() {
  const record = useLoaderData<PortalCase>();
  return <Stack gap={3}>
    <Button component={Link} to={withDemo(`${futurePortalPath}/advisor/cases/${record.reference}`, record.viewer?.id)} startIcon={<ArrowBackRoundedIcon />} sx={{ alignSelf: 'flex-start' }}>Case {record.reference}</Button>
    <Typography component="h1" variant="h3">Applicant invitation</Typography>
    {record.status === 'with-applicant' ? <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack gap={2} alignItems="flex-start" divider={<Divider flexItem />}>
        <Stack gap={1}>
          <Typography variant="body2" color="text.secondary">Simulated email to {record.applicant.email}</Typography>
          <Typography component="h2" variant="h6">Your application is ready to review</Typography>
          <Typography>{record.applicant.name}, open your application to review the coverage your advisor prepared and finish your application.</Typography>
        </Stack>
        <Button component={Link} to={applicantHandoffPath(record.reference)} variant="contained">Open applicant invitation</Button>
      </Stack>
    </Paper> : <Alert severity="info">{record.status === 'submitted' ? 'The applicant already submitted this application.' : 'Send this case to the applicant to create an invitation.'}</Alert>}
  </Stack>;
}
