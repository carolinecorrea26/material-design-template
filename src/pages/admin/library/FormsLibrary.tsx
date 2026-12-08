import { Stack, Typography } from '@mui/material';
import BrowseTable from '../../../components/docs/BrowseTable';
import { applicationFormHostingDefinition, applicationFormRows } from '../../../domain/applicationForms';
import LibraryLink from './LibraryLink';
import library from '../../../../requirements/global/admin/library.json';

type FormDefinition = ReturnType<typeof applicationFormRows>[number];

/** Global form definitions stay visible under effective-Site filters, like shared components. */
export default function FormsLibrary() {
  const forms = applicationFormRows();
  return <Stack spacing={2}>
    <Typography variant="body2" color="text.secondary">Global template forms. {applicationFormHostingDefinition}</Typography>
    <BrowseTable<FormDefinition> label="Forms" tableName="forms" rows={forms} rowKey={form => form.id} hiddenColumns={['displayId']} columns={[
      { id: 'form', label: 'Form', width: 250, value: form => form.name, render: form => <Typography variant="body2" fontWeight={700}>{form.name}</Typography> },
      { id: 'hosting', label: 'Hosting', width: 120, value: form => form.hosting, filter: true, tag: true },
      { id: 'usedIn', label: library.labels.usedIn, width: 200, value: form => form.placements.map(page => page.name).join(', '), filter: true, filterValues: form => form.placements.map(page => page.name), render: form => <Stack spacing={0.5}>{form.placements.map(page => <LibraryLink key={`${page.kind}:${page.key}`} domain={page.kind === "page" ? "pages" : "components"} filters={{ q: page.kind === "page" ? page.key : page.name }}>{page.name}</LibraryLink>)}</Stack> },
      { id: 'description', label: 'Description', width: 330, value: form => form.description },
    ]} />
  </Stack>;
}
