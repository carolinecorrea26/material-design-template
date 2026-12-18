import { Box, Typography } from '@mui/material';
import { useInterfaceText } from '../content/useInterfaceText';
import AppModal from './AppModal';

export default function SupportScheduleDialog({ open, onClose, url }: { open: boolean; onClose: () => void; url: string }) {
  const text = useInterfaceText();
  const title = text('help-schedule-title');
  return (
    <AppModal open={open} onClose={onClose} title={<Typography component="span" variant="h6">{title}</Typography>}
      closeLabel={text('help-schedule-close')} maxWidth={600} minHeight="auto" fullScreenOnMobile={false} contentDividers={false}>
      <Box component="iframe" src={url} title={title} sx={{ display: 'block', width: '100%', height: 'min(500px, 65dvh)', border: 'none' }} />
    </AppModal>
  );
}
