import { MenuItem, TextField } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import type { DemoAccount } from './api';

export default function DemoSelector({ accounts, viewer, label }: {
  accounts: DemoAccount[];
  viewer?: string | null;
  label: string;
}) {
  const [, setParams] = useSearchParams();
  if (accounts.length < 2) return null;

  function select(id: string) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      next.set('demo', id);
      for (const key of ['page', 'case', 'status', 'q']) next.delete(key);
      return next;
    });
  }

  return <TextField select size="small" label={label} value={viewer ?? accounts[0].id}
    onChange={event => select(event.target.value)} sx={{ minWidth: 172 }}>
    {accounts.map(account => <MenuItem key={account.id} value={account.id}>{account.name}</MenuItem>)}
  </TextField>;
}
