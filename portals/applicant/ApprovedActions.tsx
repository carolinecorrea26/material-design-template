import { useLayoutEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, Typography } from '@mui/material';
import applicantAdmin from '../../requirements/global/admin/applicant-admin.json';
import type { ApprovedSetup } from './api';

type ApprovedAction = (typeof applicantAdmin.approvedActions)[number];

export default function ApprovedActions({ reference, setup }: { reference: string; setup: ApprovedSetup }) {
  const [action, setAction] = useState<ApprovedAction>();
  const [saved, setSaved] = useState('');
  const frame = useRef<HTMLIFrameElement>(null);

  useLayoutEffect(() => {
    if (!action) return;
    const pageId = action.pageId;
    function receive(event: MessageEvent) {
      const preview = frame.current?.contentWindow;
      if (!preview || event.source !== preview || event.origin !== window.location.origin
        || event.data?.record !== reference || event.data?.pageId !== pageId) return;
      if (event.data.type === 'applicant-setup-ready') {
        preview.postMessage({ type: 'applicant-setup-context', record: reference, pageId, setup }, window.location.origin);
      } else if (event.data.type === 'applicant-setup-saved') {
        setSaved(pageId === 'payment' ? 'Payment information saved for this browser session.'
          : 'Beneficiary information saved for this browser session.');
        setAction(undefined);
      }
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [action, reference, setup]);

  const preview = action ? new URL('/admin-center/tutorial-preview/page', window.location.origin) : undefined;
  if (preview && action) preview.search = new URLSearchParams({
    site: setup.site, page: action.pageId, mode: 'sandbox-approved-applicant', record: reference,
  }).toString();

  return <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
    <Stack gap={2}>
      <Typography component="h3" variant="h6">Set up your coverage</Typography>
      <Typography color="text.secondary">Add payment and beneficiary details for your approved coverage.</Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1}>
        {applicantAdmin.approvedActions.map(item => <Button key={item.pageId} variant="outlined" onClick={() => { setSaved(''); setAction(item); }}>{item.label}</Button>)}
      </Stack>
      {saved && <Alert severity="success">{saved}</Alert>}
    </Stack>
    <Dialog open={Boolean(action)} onClose={() => setAction(undefined)} fullWidth maxWidth="lg">
      <DialogTitle>{action?.label}</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" sx={{ mb: 2 }}>Use fictional details. Select Next to save them for this browser session.</Typography>
        {preview && <Box component="iframe" ref={frame} src={preview.href} title={action?.label}
          sx={{ display: 'block', width: '100%', height: '65vh', border: 0 }} />}
      </DialogContent>
      <DialogActions><Button onClick={() => setAction(undefined)}>Close</Button></DialogActions>
    </Dialog>
  </Paper>;
}
