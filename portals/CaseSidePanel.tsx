import { useId, type MouseEvent, type ReactNode } from 'react';
import { Box, Drawer, IconButton, Stack, Typography } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

export function useCasePanel(fallbackView?: string, fallbackDemo?: string) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  function panelParams() {
    const next = new URLSearchParams(params);
    if (fallbackView && !next.has('view')) next.set('view', fallbackView);
    if (fallbackDemo && !next.has('demo')) next.set('demo', fallbackDemo);
    return next;
  }

  function openCase(reference: string, event?: MouseEvent<HTMLTableRowElement>) {
    event?.currentTarget.querySelector('button')?.focus({ preventScroll: true });
    const next = panelParams();
    next.set('case', reference);
    setParams(next, { preventScrollReset: true, state: { openedFromQueue: true } });
  }

  function closeCase() {
    if (location.state?.openedFromQueue) {
      void navigate(-1);
      return;
    }
    const next = panelParams();
    next.delete('case');
    setParams(next, { replace: true, preventScrollReset: true });
  }

  return { openCase, closeCase };
}

export default function CaseSidePanel({ open, onClose, title, reference, children }: {
  open: boolean;
  onClose: () => void;
  title: string;
  reference?: string;
  children: ReactNode;
}) {
  const headingId = useId();
  return <Drawer anchor="right" open={open} onClose={onClose}
    slotProps={{
      backdrop: { sx: { bgcolor: 'rgba(18, 41, 71, 0.24)' } },
      paper: {
        role: 'dialog', 'aria-modal': true, 'aria-labelledby': headingId,
        sx: { width: { xs: '100%', sm: 480 }, maxWidth: '100%', boxShadow: 8 },
      },
    }}>
    <Stack gap={2.5} sx={{ p: { xs: 2.5, sm: 3 } }}>
      <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={2}>
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h2" variant="h5" id={headingId}>{title}</Typography>
          {reference && <Typography color="text.secondary" variant="body2" sx={{ mt: 0.5, overflowWrap: 'anywhere' }}>
            {reference}
          </Typography>}
        </Box>
        <IconButton onClick={onClose} aria-label="Close case"><CloseRoundedIcon /></IconButton>
      </Stack>
      {children}
    </Stack>
  </Drawer>;
}
