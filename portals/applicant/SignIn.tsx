import { useState, type FormEvent } from 'react';
import { Alert, Button, Divider, Paper, Stack, TextField, Typography } from '@mui/material';
import { useLoaderData, useNavigate, useSearchParams } from 'react-router-dom';
import { applicantRequest, type DemoAccount } from './api';

export default function SignIn() {
  const accounts = useLoaderData<DemoAccount[]>();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [delivery, setDelivery] = useState<{ challenge: string; demoCode: string }>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (delivery) {
        await applicantRequest('verify', { challenge: delivery.challenge, code });
        const next = params.get('next') ?? '';
        navigate(/^\/applicant\/applications(?:\/[\w-]+(?:\/document)?)?$/.test(next) ? next : '/applicant/applications', { replace: true });
      } else {
        setDelivery(await applicantRequest('challenge', { email, phone }));
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }

  return <Paper variant="outlined" sx={{ p: { xs: 3, sm: 4 }, maxWidth: 480, width: '100%', mx: 'auto' }}>
    <Stack component="form" gap={3} onSubmit={submit}>
      <Stack gap={1}>
        <Typography component="h1" variant="h4">{delivery ? 'Verify your sign-in' : 'Track my application'}</Typography>
        <Typography color="text.secondary">{delivery
          ? 'Enter the six-digit verification code.'
          : 'Use the email address and phone number from your application.'}</Typography>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {delivery ? <>
        <TextField required fullWidth autoFocus label="Verification code" value={code} onChange={event => setCode(event.target.value)}
          autoComplete="one-time-code" slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 6, pattern: '[0-9]{6}' } }} />
        <Paper variant="outlined" sx={{ px: 2, py: 1.5 }}>
          <Typography variant="body2">Simulated verification code <strong>{delivery.demoCode}</strong></Typography>
        </Paper>
        <Button type="submit" variant="contained" size="large" disabled={busy}>Verify and sign in</Button>
        <Button disabled={busy} onClick={() => { setDelivery(undefined); setCode(''); setError(''); }}>Change sign-in details or request a new code</Button>
      </> : <>
        <TextField required fullWidth label="Email address" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} />
        <TextField required fullWidth label="Phone number" type="tel" autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)} />
        <Button type="submit" variant="contained" size="large" disabled={busy}>Get verification code</Button>
        <Divider />
        <Stack gap={1}>
          <Typography variant="body2" color="text.secondary">Choose a sample applicant to fill in their sign-in details.</Typography>
          <Stack direction="row" gap={1} flexWrap="wrap">
            {accounts.map(account => <Button key={account.email} variant="outlined" size="small" disabled={busy}
              onClick={() => { setEmail(account.email); setPhone(account.phone); setError(''); }}>{account.name}</Button>)}
          </Stack>
        </Stack>
      </>}
    </Stack>
  </Paper>;
}
