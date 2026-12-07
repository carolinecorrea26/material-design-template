import BrowseTable from '../../../components/docs/BrowseTable';
import { emailTemplateRows } from '../../../components/docs/emailTemplateRows';

export default function CommunicationsLibrary() {
  return <BrowseTable label="Email templates" tableName="emails" hiddenColumns={["displayId"]} rows={emailTemplateRows} rowKey={row => row.id} columns={[
    { id: "type", label: "Type", width: 120, filter: true, value: row => row.flow },
    { id: "recipient", label: "Recipient", width: 130, value: row => row.recipient },
    { id: "email", label: "Email", width: 230, value: row => `${row.title} ${row.type}`, render: row => row.title },
    { id: "description", label: "Description", width: 320, value: row => row.description },
    { id: "whenSent", label: "When sent", width: 360, value: row => row.whenSent },
    { id: "notes", label: "Notes", width: 360, value: row => row.notes },
  ]} />;
}
