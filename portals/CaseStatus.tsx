import { Chip } from '@mui/material';

export default function CaseStatus({ status }: { status: string }) {
  const color = status === 'Approved' ? 'success' : status === 'Declined' ? 'error' : 'primary';
  return <Chip size="small" variant="outlined" color={color} label={status} />;
}
