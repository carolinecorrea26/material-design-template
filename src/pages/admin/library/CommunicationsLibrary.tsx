import BrowseTable from '../../../components/docs/BrowseTable';
import { emailTemplateRows } from '../../../components/docs/emailTemplateRows';
import { Stack } from '@mui/material';
import LibraryLink from './LibraryLink';
import library from '../../../../requirements/global/admin/library.json';

export default function CommunicationsLibrary() {
  return <Stack spacing={2} alignItems="stretch">
    <LibraryLink domain="configurations" filters={{ view: 'contacts' }}>{library.configurationViews.contacts}</LibraryLink>
    <BrowseTable label="Email templates" tableName="emails" hiddenColumns={["displayId"]} rows={emailTemplateRows} rowKey={row => row.id} columns={[
      { id: "email", label: "Email", width: 230, value: row => `${row.title} ${row.type}`, render: row => row.title },
      { id: "type", label: "Flow", width: 120, filter: true, value: row => row.flow },
      { id: "recipient", label: "Recipient", width: 130, value: row => row.recipient },
      { id: "description", label: "Description", width: 320, value: row => row.description },
      { id: "whenSent", label: "When sent", width: 360, value: row => row.whenSent },
      { id: "notes", label: "Notes", width: 360, value: row => row.notes },
    ]} />
  </Stack>;
}
