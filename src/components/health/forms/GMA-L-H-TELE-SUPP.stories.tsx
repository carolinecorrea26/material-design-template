import type { Meta, StoryObj } from '@storybook/react-vite';
import SourceHealthFormReference, { sourceHealthReferenceParameters } from '../../../../.storybook/healthForms/SourceHealthFormReference';

const meta = {
  id: "pages-health-forms-gma-l-h-tele-supp",
  title: "Reference/Health source forms/GMA-L-H-TELE-SUPP",
  component: SourceHealthFormReference,
  parameters: sourceHealthReferenceParameters,
  args: { formKey: "GMA-L/H-TELE-SUPP" },
  render: args => <SourceHealthFormReference {...args} />,
} satisfies Meta<typeof SourceHealthFormReference>;
export default meta;
type Story = StoryObj<typeof meta>;
export const MemberOnly: Story = { name: 'Source reference' };
export const MemberAndSpouse: Story = { tags: ['!dev', '!autodocs'] };
