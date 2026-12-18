import type { Meta, StoryObj } from '@storybook/react-vite';
import Coverage from '../../pages/Coverage';
import CoveragePageExample, { coveragePageScenarios } from '../../../.storybook/coveragePageExample';
import { readSharedCatalog, type SharedCatalog } from '../../persistence/sharedCatalog';

const meta = {
  id: 'pages-coverage-whole-page',
  title: "Components/Pages/Coverage/Whole page",
  component: Coverage,
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: { layout: 'fullscreen', docs: { description: { component: 'The complete Coverage page with its real form template, question validation, product reveal, Next gating, notices and overlays. Uses the saved catalog, fictional applicant answers and local synthetic rates.' } } },
} satisfies Meta<typeof Coverage>;
export default meta;

const renderExample = (key: keyof typeof coveragePageScenarios): NonNullable<StoryObj['render']> =>
  (_args, context) => <CoveragePageExample key={context.id} catalog={context.loaded.catalog as SharedCatalog} scenario={coveragePageScenarios[key]}><Coverage /></CoveragePageExample>;

export const Interactive = { name: 'Selection · Questions and product reveal', render: renderExample('interactive') };
export const DependentOnlyConfirmation = { name: 'Selection · Dependent-only confirmation', render: renderExample('dependentOnly') };

export const CampaignAmountControls = { name: 'Campaign · Preset and locked amounts', render: renderExample('campaignAmounts') };
export const EntryLinkWithoutProducts = { name: 'Campaign · No products specified', render: renderExample('emptyEntry') };
export const EntryLinkWithUnavailableSelections = { name: 'Campaign · Unavailable selections', render: renderExample('restrictedEntry') };
export const PreselectedBaseCoverage = { name: 'Campaign · Preselected base coverage', render: renderExample('preselected') };

export const ReferenceRateTable = { name: 'Pricing · Reference rate table', render: renderExample('referenceRates') };
export const VerifiedExistingMember = { name: 'Existing coverage · Verified portfolio', render: renderExample('verifiedExistingMember') };
export const ExistingMemberDependentApplication = { name: 'Existing coverage · Dependent application', render: renderExample('existingDependent') };
