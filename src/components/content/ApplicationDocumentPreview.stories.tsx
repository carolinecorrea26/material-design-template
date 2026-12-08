import type { Meta, StoryObj } from '@storybook/react-vite';
import { Box } from '@mui/material';
import { readSharedCatalog } from '../../persistence/sharedCatalog';
import { Empty as ReviewPage } from '../review/ReviewPage.stories';
import ApplicationDocumentPreview, { type ApplicationDocumentSection } from './ApplicationDocumentPreview';

const meta = {
  id: 'content-applicationdocumentpreview', title: "Components/Content and data display/Document preview", component: ApplicationDocumentPreview,
  parameters: {
    standalone: true, layout: 'padded',
    review: { scope: 'shared-component', focus: 'Document pagination, placeholders, signatures and the Review edit workflow.' },
    docs: { description: { component: 'Application document with read-only and editable examples.' } },
  },
} satisfies Meta<typeof ApplicationDocumentPreview>;
export default meta;
const exampleDocumentSections: ApplicationDocumentSection[] = [
  { title: 'Membership', groups: [{ entries: [{ label: 'Name', value: 'Jordan Morgan' }, { label: 'Email', value: 'jordan@example.org' }] }] },
  { title: 'Coverage', groups: [{ title: 'Example Term Life', entries: [{ label: 'Member coverage', value: '$100,000' }] }] },
  { title: 'Contact', groups: [{ entries: [{ label: 'Street address', value: '100 Example Street' }] }] },
  { title: 'Profile', groups: [{ entries: [{ label: 'Physician', value: '' }] }] },
];
function PreviewExample({ hideSignature = false }: { hideSignature?: boolean }) {
  return <Box sx={{ maxWidth: 800 }}>
    <ApplicationDocumentPreview sections={exampleDocumentSections} associationName="Example Association"
      signatureName="Jordan Morgan" signedDate="2026-10-28" hideSignature={hideSignature} />
  </Box>;
}
export const Default: StoryObj = { render: () => <PreviewExample /> };
export const HiddenSignature: StoryObj = { name: 'Signature hidden', render: () => <PreviewExample hideSignature /> };
export const WithEditButtons: StoryObj = {
  ...ReviewPage, name: 'Editable sections', loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: { standalone: false, pageBody: true, layout: 'fullscreen', router: { initialEntries: ['/review'] } },
};
