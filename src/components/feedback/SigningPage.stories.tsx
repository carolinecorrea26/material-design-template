import type { Meta, StoryObj } from '@storybook/react-vite';
import DocuSign from '../../pages/DocuSign';
import ApplicationPageExample, { type ApplicationPageScenario } from '../../../.storybook/applicationPageExample';
import { readSharedCatalog, type SharedCatalog } from '../../persistence/sharedCatalog';

const meta = { id: 'pages-esign-whole-page', title: 'Components/Pages/E-sign/Whole page', component: DocuSign,
  loaders: [async () => ({ catalog: await readSharedCatalog() })], parameters: { review: { scope: 'page-composition', focus: 'The image is a prototype stand-in showing what the external DocuSign page looks like; it is not part of live Sites. The page opens with the standard page load, and clicking the image saves and continues the same way. Production signer and document requirements are recorded in the fresh-start rules.', references: [{ label: 'Shared prototype handoff', storyId: 'feedback-prototype-handoff--single-screen' }] }, catalog: { pages: { SiteAssignedScreen: 'docusign' } }, layout: 'fullscreen', docs: { description: { component: 'Full-screen prototype stand-in for the external DocuSign page. Live Sites do not show this image. Clicking it saves and continues with the standard page load; no signature service is connected.' } } },
} satisfies Meta<typeof DocuSign>;
export default meta;
const example = (scenario: ApplicationPageScenario): StoryObj<typeof meta> => ({
  render: (_args, context) => <ApplicationPageExample key={context.id} catalog={context.loaded.catalog as SharedCatalog} scenario={scenario}><DocuSign /></ApplicationPageExample>,
});
export const SiteAssignedScreen = {
  name: 'Prototype stand-in image',
  ...example({
    capability: 'standard', values: {},
    description: 'Stand-in image for the external DocuSign page. Click it to continue to Receipt with the standard page load.',
  }),
};
