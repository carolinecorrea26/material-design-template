import type { Meta, StoryObj } from '@storybook/react-vite';
import { HealthAndSafetyRounded } from '@mui/icons-material';
import { paymentDefaultSections } from '../../config/fields/paymentFields';
import PaymentSections from './PaymentSections';
import SectionStoryForm from '../../../.storybook/forms/SectionStoryForm';
import TotalCostSummary from '../coverage/TotalCostSummary';
import { resolveMappedFields } from '../../domain/requirementFields';
const fields = resolveMappedFields({ page: 'payment' });
const source = (id: string) => fields.find(field => field.id === id)!;
const methodField = { ...source('payment-method'), id: 'payment-method:life', options: source('payment-method').options!.filter(option => option.value !== 'credit-card') };
const frequencyField = { ...source('payment-frequency'), id: 'payment-frequency:life' };
const meta = { id: "pages-payment-sections",
  title: "Components/Pages/Payment/Sections/Payment choices", component: PaymentSections, parameters: { standalone: true, layout: 'fullscreen', review: { scope: 'section-example', focus: 'Product choice fields and the cost summary in the shared section.', references: [
    { label: 'Optional collection', storyId: 'pages-payment-whole-page--empty' },
    { label: 'Restored bank details', storyId: 'pages-payment-whole-page--restored-bank-account' },
    { label: 'No applicable products', storyId: 'pages-payment-whole-page--no-products' },
  ] } } } satisfies Meta<typeof PaymentSections>;
export default meta;
export const Default: StoryObj = {
  name: 'Product fields and cost summary',
  render: () => <SectionStoryForm sections={paymentDefaultSections} fields={fields}>
    {props => <PaymentSections {...props} showPaymentQuestions bankFields={[]} categories={[{
      id: 'LI', label: 'Life insurance', icon: HealthAndSafetyRounded,
      products: [{ id: 'life', name: 'Term Life', quickDecision: false, methodField, frequencyField,
        costs: <TotalCostSummary showItems={false} items={[{ id: 'life', name: 'Self', amount: 20 }]} total={20} /> }],
    }]} />}
  </SectionStoryForm>,
};
