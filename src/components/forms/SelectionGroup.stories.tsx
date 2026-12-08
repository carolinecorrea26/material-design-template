import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Box } from '@mui/material';
import { expect, userEvent, within } from 'storybook/test';
import { getSurfaceField } from '../../config/fields/storedSurfaces';
import ControlledFieldRenderer from './ControlledFieldRenderer';
import SelectionGroup from './SelectionGroup';

const meta = {
  id: 'forms-selectiongroup',
  title: 'Components/Forms/Selection rows/Checkbox and radio rows',
  component: SelectionGroup,
  parameters: { layout: 'padded', docs: { description: { component: 'Shared selection rows as rendered for application fields.' } } },
} satisfies Meta<typeof SelectionGroup>;

export default meta;

function Example({ radio = false, checked = false }: { radio?: boolean; checked?: boolean }) {
  const [value, setValue] = useState<string | boolean | string[]>(radio ? 'yes' : checked);
  const [surface, fieldId] = radio ? ['quoteInputs', 'smoker'] : ['paymentBank', 'bank-authorization'];
  const field = getSurfaceField(surface, fieldId);
  if (!field) throw new Error(`Missing configured field: ${surface}/${fieldId}`);
  return <Box sx={{ maxWidth: 420 }}><ControlledFieldRenderer field={field} value={value} onChange={setValue} /></Box>;
}

export const CheckboxRowUnselected: StoryObj = {
  name: 'Checkbox row — unselected',
  render: () => <Example />,
  play: async ({ canvasElement }) => {
    const checkbox = await within(canvasElement).findByRole('checkbox');
    await userEvent.click(checkbox);
    await expect(checkbox).toBeChecked();
    await userEvent.click(checkbox);
    await expect(checkbox).not.toBeChecked();
  },
};

export const CheckboxRowSelected: StoryObj = {
  name: 'Checkbox row — selected',
  render: () => <Example checked />,
};

export const RadioRow: StoryObj = {
  name: 'Radio row',
  render: () => <Example radio />,
};

export const FocusVisible: StoryObj = {
  name: 'Keyboard focus',
  render: () => <Example />,
  play: async ({ canvasElement }) => {
    const checkbox = await within(canvasElement).findByRole('checkbox');
    await userEvent.tab();
    await expect(checkbox).toHaveFocus();
  },
};
