import { Stack, Typography } from '@mui/material';
import BrowseTable from '../../../components/docs/BrowseTable';
import { applicationRecovery, recoveryFamilies, recoveryActions } from '../../../content/applicationRecovery';
import ApplicationStateLibrary from './ApplicationStateLibrary';
import LibraryLink from './LibraryLink';
import { requirementText } from '../../../domain/requirementContent';

export default function RecoveryStatesLibrary() {
  const rows = Object.entries(applicationRecovery).filter(([, definition]) => definition.placement === 'page').map(([key, definition]) => ({ key, ...definition }));
  return <Stack spacing={2}>
    <Typography variant="body2">Recovery pages use the shared <LibraryLink domain="components" filters={{ q: 'ApplicationErrorState' }}>application error component</LibraryLink>.</Typography>
    <BrowseTable label="Redirect-page content cases" hiddenColumns={['displayId']} rows={rows} rowKey={row => row.key} columns={[
      { id: 'state', label: 'State', width: 230, value: row => `${row.title}\n${row.key}` },
      { id: 'family', label: 'Content group', value: row => row.family ? recoveryFamilies[row.family].name : 'In-page feedback/status' },
      { id: 'message', label: 'Message', width: 350, value: row => row.message },
      { id: 'guidance', label: 'Recovery guidance', width: 400, value: row => row.guidance || '—' },
      { id: 'actions', label: 'Actions', width: 200, value: row => row.actions.map(action => requirementText(recoveryActions[action].label)).join(', ') || 'None' },
    ]} />
    <details><summary>Application state definitions</summary><ApplicationStateLibrary /></details>
  </Stack>;
}
