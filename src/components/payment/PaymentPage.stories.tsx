import type { Meta, StoryObj } from '@storybook/react-vite';
import Payment from '../../pages/Payment';
import { useState } from 'react';
import { Alert } from '@mui/material';
import { ApprovedCollectionForm } from '../../dev/preview/ApprovedApplicantPreview';
import ApplicationPageExample, { type ApplicationPageScenario } from '../../../.storybook/applicationPageExample';
import { readSharedCatalog, type SharedCatalog } from '../../persistence/sharedCatalog';

const baseValues = {
  membership: 'yes', gender: 'female', smoker: 'no', 'birth-date': '1990-01-01', 'zip-postal-code': '19103', 'state-province': 'PA',
  'first-name': 'Jordan', 'last-name': 'Morgan', dependents: [],
  coverageSelections: ['li-term'], productApplicants: { 'li-term': ['member'] }, coverageAmounts: { 'li-term:member': 100000 },
};
const optionalCollection = { requirement: 'optional' } as const;
const scenarios = {
  empty: { capability: 'multipleTerms', payment: optionalCollection, description: 'Choose whether to provide payment information, then inspect applicable controls and validation.', values: baseValues },
  bank: { capability: 'multipleTerms', description: 'Restored bank method, frequency and fictional banking details. The real form restores policy-generated payment controls.', values: { ...baseValues, 'payment-information-opt-in': 'yes', 'payment-method:li-term': 'bank-account', 'payment-frequency:li-term': 'monthly', 'bank-name-on-account': 'Jordan Morgan', 'bank-institution': 'Example Bank', 'bank-authorization': true, 'bank-routing-number': '021000021', 'bank-account-number': '123456789' } },
  bill: { capability: 'multipleTerms', description: 'Bill me with the effective method/frequency policy. Banking fields stay hidden.', values: { ...baseValues, 'payment-information-opt-in': 'yes', coverageSelections: ['li-term'], productApplicants: { 'li-term': ['member'] }, coverageAmounts: { 'li-term:member': 50000 }, 'payment-method:li-term': 'bill-me', 'payment-frequency:li-term': 'annually' } },
  optional: { payment: optionalCollection, capability: 'multipleTerms', description: 'The applicant chose No. The rate footnote remains visible.', values: { ...baseValues, 'payment-information-opt-in': 'no' } },
  optionalYes: { payment: optionalCollection, capability: 'multipleTerms', description: 'The applicant opted in and chose Bank account. The applicable banking fields still need answers.', values: { ...baseValues, 'payment-information-opt-in': 'yes', 'payment-method:li-term': 'bank-account', 'payment-frequency:li-term': 'monthly' } },
  spouse: { capability: 'multipleTerms', description: 'Member and spouse share the product payment election while their coverage amounts and cost rows remain separate.', values: { ...baseValues, 'payment-information-opt-in': 'yes', dependents: ['spouse'], 'spouse-birth-date': '1991-01-01', productApplicants: { 'li-term': ['member', 'spouse'] }, coverageAmounts: { 'li-term:member': 100000, 'li-term:spouse': 50000 }, 'payment-method:li-term': 'bank-account', 'payment-frequency:li-term': 'monthly' } },
  shared: { capability: 'optionalBeneficiaries', description: 'Multiple products retain their independent payment elections under the saved configuration.', values: { ...baseValues, 'payment-information-opt-in': 'yes', coverageSelections: ['li-term', 'di-ltd'], productApplicants: { 'li-term': ['member'], 'di-ltd': ['member'] }, coverageAmounts: { 'li-term:member': 100000, 'di-ltd:member': 1000 } } },
  noProducts: { capability: 'multipleTerms', description: 'No applied-for products: inspect the existing return-to-coverage guidance.', values: { ...baseValues, 'payment-information-opt-in': 'yes', coverageSelections: [], productApplicants: {}, coverageAmounts: {} } },
} satisfies Record<string, ApplicationPageScenario>;
const meta = {
  id: "pages-payment-whole-page",
  title: "Components/Pages/Payment/Whole page", component: Payment,
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: { layout: 'fullscreen', review: { scope: 'page-composition', focus: 'Review optional collection, restored product elections, shared payment controls, banking visibility, cost placement and help. Payment collects details and continues through the normal form navigation; no payment service is called.', references: [
    { label: 'Application frame', storyId: 'application-patterns-application-page-template--standard-form-page' },
    { label: 'Shared payment choices', storyId: 'forms-shared-payment-controls--shared-method-and-frequency' },
  ] } },
} satisfies Meta<typeof Payment>;
export default meta;
type Story = StoryObj<typeof meta>;
const renderExample = (scenario: ApplicationPageScenario): NonNullable<Story['render']> =>
  (_args, context) => <ApplicationPageExample pageId="payment" key={context.id} catalog={context.loaded.catalog as SharedCatalog} scenario={{ ...scenario, estimatedRates: true }}><Payment /></ApplicationPageExample>;

export const Empty = { name: 'Collection · Optional, unanswered', render: renderExample(scenarios.empty) };
export const Required = {
  name: 'Collection · Required',
  render: renderExample({ ...scenarios.empty, payment: { requirement: 'required' }, description: 'Required collection opens the shared payment fields directly.' }),
};
export const OptionalDeferred = { name: 'Collection · Optional, declined', render: renderExample(scenarios.optional) };
export const OptionalOptedIn = { name: 'Collection · Optional, accepted', render: renderExample(scenarios.optionalYes) };
export const NoProducts = { name: 'Collection · No applicable products', render: renderExample(scenarios.noProducts) };

export const RestoredBankAccount = { name: 'Method · Restored bank details', render: renderExample(scenarios.bank) };
export const BillMe = { name: 'Method · Bill me', render: renderExample(scenarios.bill) };

export const MemberAndSpouse = { name: 'Product policy · Two applicants share one election', render: renderExample(scenarios.spouse) };
export const MultipleProducts = { name: 'Product policy · Independent product choices', render: renderExample(scenarios.shared) };
export const SharedChoices = {
  name: 'Product policy · Common method and frequency',
  render: renderExample({ ...scenarios.shared, description: 'A synthetic assignment enables shared choices. Changing a shared choice updates both product elections.', payment: { sharedMethod: true, sharedFrequency: true } }),
};
export const LockedFrequency = {
  name: 'Product policy · Locked frequency',
  render: renderExample({ ...scenarios.empty, values: { ...baseValues, 'payment-information-opt-in': 'yes', 'payment-frequency:li-term': 'quarterly' }, payment: { products: { 'li-term': {
    collection: 'required', methods: [{ method: 'bank-account', frequencies: ['monthly'] }, { method: 'bill-me', frequencies: ['monthly'] }],
    defaultMethod: 'bank-account', defaultFrequency: 'monthly', frequencyLocked: true, synchronizeAcrossProducts: false,
  } } }, description: 'An effective product policy locks the preselected frequency while allowing either configured method.' }),
};

export const ProductNotes = {
  name: 'Wording · Shared and product notes',
  render: renderExample({ ...scenarios.shared, payment: { notes: [
    { id: 'shared', productKeys: [], text: 'A configurable note shared across the selected products.' },
    { id: 'life', productKeys: ['li-term'], text: 'A configurable note for this product, such as billing-fee information.' },
  ] }, description: 'Shared and product-scoped notes are selected in a detached source assignment.' }),
};

function ApprovedPaymentExample({ catalog }: { catalog: SharedCatalog }) {
  const [saved, setSaved] = useState(false);
  return saved ? <Alert severity="success">Payment details saved in this approved application example.</Alert>
    : <ApprovedCollectionForm pageId="payment" catalog={catalog} approvedValues={scenarios.bill.values}
      scenario={{ ...scenarios.bill, estimatedRates: true, description: 'Approved coverage with Payment set to Bill me. Next validates the same form and saves details locally.' }}
      onSave={() => setSaved(true)}><Payment /></ApprovedCollectionForm>;
}

export const AfterApproval: Story = {
  name: 'Express · Payment after approval',
  render: (_args, context) => <ApprovedPaymentExample catalog={context.loaded.catalog as SharedCatalog} />,
};
