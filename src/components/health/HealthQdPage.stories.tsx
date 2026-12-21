import type { Meta, StoryObj } from '@storybook/react-vite';
import HealthQd from '../../pages/HealthQd';
import ApplicationPageExample from '../../../.storybook/applicationPageExample';
import { healthPageScenario } from '../../../.storybook/healthPageScenario';
import { readSharedCatalog, type SharedCatalog } from '../../persistence/sharedCatalog';

const member = healthPageScenario('qd');

const meta = {
  id: "pages-health-quickdecision",
  title: "Components/Pages/Health/Whole page/QuickDecision℠",
  component: HealthQd,
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: { catalog: { pages: { Processing: 'health-qd' } }, layout: 'fullscreen', review: { scope: 'page-composition', focus: 'The images are prototype stand-ins showing what the external QuickDecision pages look like; they are not part of live Sites. The page opens with the standard page load. The shared handoff owns the click-through sequence, pending/error states and fallback.', references: [{ label: 'Application frame', storyId: 'application-patterns-application-page-template--standard-form-page' }, { label: 'Shared prototype handoff', storyId: 'feedback-prototype-handoff--multiple-screens' }] }, docs: { description: { component: 'Full-screen prototype stand-in for the external QuickDecision pages. Live Sites do not show these images. Click through both images; the last click saves and continues with the standard page load.' } } },
} satisfies Meta<typeof HealthQd>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Processing: Story = {
  name: 'Prototype stand-in images',
  render: (_args, context) => <ApplicationPageExample key={context.id} catalog={context.loaded.catalog as SharedCatalog} scenario={member}><HealthQd /></ApplicationPageExample>,
};
