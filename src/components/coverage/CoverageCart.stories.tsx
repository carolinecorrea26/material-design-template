import type { Meta, StoryObj } from '@storybook/react-vite';
import CoverageCart from './CoverageCart';
import AppHeader from '../layout/AppHeader';
import ApplicationPageExample from '../../../.storybook/applicationPageExample';
import { openOverlay } from '../../../.storybook/previewInteractions';
import { getActiveClient } from '../../config/client/getActiveClient';
import { readSharedCatalog, type SharedCatalog } from '../../persistence/sharedCatalog';

const meta = {
  id: 'coverage-commerce-coveragecart', title: "Components/Feedback and overlays/Dialogs and drawers/Application dialogs/Coverage summary", component: CoverageCart,
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: { router: { initialEntries: ['/coverage'] }, layout: 'fullscreen', docs: { description: { component: 'The application header opens the saved coverage summary and removes products through the same confirmation as the prototype.' } } },
} satisfies Meta<typeof CoverageCart>;
export default meta;

function Header() {
  return <AppHeader client={getActiveClient()} />;
}

const values = {
  membership: 'yes', 'birth-date': '1990-01-15', 'zip-postal-code': '19103', 'state-province': 'PA', gender: 'female', smoker: 'no',
  coverageSelections: ['li-10yr', 'li-20yr'],
  productApplicants: { 'li-10yr': ['member'], 'li-20yr': ['member'] },
  coverageAmounts: { 'li-10yr:member': 100000, 'li-20yr:member': 100000 },
};
const openSummary = openOverlay(/^Open coverage summary/);
function example(populated: boolean, name: string, play = openSummary): StoryObj {
  return { name, render: (_args, context) => <ApplicationPageExample key={context.id} catalog={context.loaded.catalog as SharedCatalog}
    scenario={{ capability: 'multipleTerms', description: 'Coverage summary from the application header.', values: populated ? values : {}, estimatedRates: true }}>
    <Header />
  </ApplicationPageExample>, play };
}
export const EmptyDrawer = example(false, 'No coverage selected');
export const PopulatedDrawer = example(true, 'Coverage selected');
export const RemoveCoverageDialog = example(true, 'Remove Coverage Dialog', async context => {
  await openSummary(context);
  await openOverlay(/^Remove /)(context);
});
