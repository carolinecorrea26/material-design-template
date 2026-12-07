import type { Meta, StoryObj } from '@storybook/react-vite';
import SourceHealthFormReference, { sourceHealthReferenceParameters } from '../../../../.storybook/healthForms/SourceHealthFormReference';

const meta = {
  id: "pages-health-forms-prs1",
  title: "Reference/Health source forms/PRS1",
  component: SourceHealthFormReference,
  parameters: sourceHealthReferenceParameters,
  args: { formKey: "PRS1" },
  render: args => <SourceHealthFormReference {...args} />,
} satisfies Meta<typeof SourceHealthFormReference>;
export default meta;
type Story = StoryObj<typeof meta>;
export const MemberOnly: Story = { name: 'Source reference' };
export const MemberAndSpouse: Story = { tags: ['!dev', '!autodocs'] };
