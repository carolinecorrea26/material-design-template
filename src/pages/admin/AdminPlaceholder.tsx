import { Paper, Stack, Typography, Chip } from '@mui/material';
import { Workspace, WorkspaceHeader } from '../../components/admin/AdminPrimitives';
import plannedAdmin from '../../../requirements/global/admin/planned-workspaces.json';
export default function AdminPlaceholder({ title }: { title: string }) {
  return <Workspace>
    <WorkspaceHeader title={title} />
    <Paper variant="outlined" sx={{ p: 4 }}>
      <Stack spacing={2} alignItems="flex-start">
        <Chip label={plannedAdmin.statusLabel} color="primary" variant="outlined" />
        <Typography component="h2" variant="h6">{plannedAdmin.heading}</Typography>
      </Stack>
    </Paper>
  </Workspace>;
}
