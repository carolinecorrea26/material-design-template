import type { Meta, StoryObj } from '@storybook/react-vite';
import SourceHealthFormReference, { sourceHealthReferenceParameters } from '../../../../.storybook/healthForms/SourceHealthFormReference';

const meta = {
  id: "pages-health-forms-waepawl",
  title: "Reference/Health source forms/WAEPAWL",
  component: SourceHealthFormReference,
  parameters: sourceHealthReferenceParameters,
  args: { formKey: "WAEPAWL" },
  render: args => <SourceHealthFormReference {...args} />,
} satisfies Meta<typeof SourceHealthFormReference>;
export default meta;
type Story = StoryObj<typeof meta>;
export const MemberOnly: Story = { name: 'Source reference' };
export const MemberAndSpouse: Story = { tags: ['!dev', '!autodocs'] };
export const SimplifiedIssue: Story = { tags: ['!dev', '!autodocs'] };
