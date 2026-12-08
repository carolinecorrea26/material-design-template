import type { Meta, StoryObj } from '@storybook/react-vite';
import StandaloneFormPage from './StandaloneFormPage';
import Resume from '../../pages/Resume';
import ApplicationPageExample, { type ApplicationPageScenario } from '../../../.storybook/applicationPageExample';
import RecoveryExampleProvider from '../../../.storybook/RecoveryExampleProvider';
import { readSharedCatalog, type SharedCatalog } from '../../persistence/sharedCatalog';

const scenario: ApplicationPageScenario = { capability: 'standard', description: 'The Resume form in its standalone layout.', values: {} };
const meta = {
  id: 'layout-standalone-form-page', title: 'Components/Layout/Containers/Standalone form page', component: StandaloneFormPage,
  parameters: { layout: 'fullscreen', pageBody: true, standalone: true, router: { initialEntries: ['/resume'] } },
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
} satisfies Meta<typeof StandaloneFormPage>;
export default meta;

export const Default: StoryObj = {
  render: (_args, context) => <ApplicationPageExample key={context.id} catalog={context.loaded.catalog as SharedCatalog} scenario={scenario}>
    <RecoveryExampleProvider><Resume /></RecoveryExampleProvider>
  </ApplicationPageExample>,
};
