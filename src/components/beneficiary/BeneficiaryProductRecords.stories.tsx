import type { Meta, StoryObj } from '@storybook/react-vite';
import BeneficiaryPageExample from '../../../.storybook/beneficiaryPageExample';
import { beneficiaryScenarios } from '../../../.storybook/beneficiaryScenarios';
import { readSharedCatalog, type SharedCatalog } from '../../persistence/sharedCatalog';
import Beneficiary from '../../pages/Beneficiary';
import BeneficiaryProductRecords from './BeneficiaryProductRecords';
const meta = { id: 'pages-beneficiary-product-records',
  title: 'Components/Pages/Beneficiary/Sections/Product records', component: BeneficiaryProductRecords,
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: { layout: 'fullscreen', pageBody: true, docs: { description: { component: 'One product’s beneficiary records, with the application’s Add, Edit and Remove actions.' } } },
} satisfies Meta<typeof BeneficiaryProductRecords>;
export default meta;

const product = 'li-10yr';
const owner = `${product}:member` as const;
const [individual, , trust] = beneficiaryScenarios.completed.values.beneficiaries[owner];
const base = beneficiaryScenarios.empty;
function productRecords(records: typeof beneficiaryScenarios.completed.values.beneficiaries[typeof owner]): StoryObj {
  const scenario = { ...base, description: 'Beneficiary records for one selected coverage.', values: {
    ...base.values, coverageSelections: [product], productApplicants: { [product]: ['member'] },
    coverageAmounts: { [owner]: base.values.coverageAmounts[owner] }, beneficiaries: { [owner]: records },
  } };
  return { render: (_args, context) => <BeneficiaryPageExample key={context.id} catalog={context.loaded.catalog as SharedCatalog} scenario={scenario}><Beneficiary /></BeneficiaryPageExample> };
}
export const Empty = productRecords([]);
export const Individual = productRecords([{ ...individual, share: 100 }]);
export const Trust = productRecords([{ ...trust, designation: 'primary' }]);
