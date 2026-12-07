import { resolveMappedFields } from '../../domain/requirementFields';
import { requirementText } from '../../domain/requirementContent';
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, Stack, type AlertColor } from "@mui/material";
import PageAlert from "./PageAlert";
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import FieldRenderer from '../forms/FieldRenderer';
import { applicationRecovery } from '../../content/applicationRecovery';

/**
 * PageAlert is the canonical full-width contextual alert rendered above form
 * content. Renders nothing when `message` is falsy.
 */
const meta = {
  id: "feedback-pagealert",
  title: "Components/Feedback and overlays/Alerts/Page alert",
  component: PageAlert,
  parameters: { docs: { description: { component: "Displays page-level errors, warnings, or informational messages." } }, layout: "padded" },
} satisfies Meta<typeof PageAlert>;

export default meta;

const messages = {
  error: applicationRecovery.validation.message,
  warning: requirementText("application.ui.you-re-entering-the-final-stages-of-your-application"),
  info: requirementText("coverage.increase.additional-note"),
  success: requirementText("recovery.resume-loaded"),
};

export const Error: StoryObj<{ severity: AlertColor }> = {
  name: "Severity",
  args: { severity: "error" },
  argTypes: { severity: { control: "select", options: Object.keys(messages) } },
  parameters: { controls: { include: ["severity"] } },
  render: ({ severity }) => <PageAlert severity={severity} message={messages[severity]} />,
};

function DismissibleExample() {
  const [open, setOpen] = useState(true);
  return open ? <PageAlert severity="info" message={messages.info} onDismiss={() => setOpen(false)} /> : null;
}

export const Dismissible: StoryObj = {
  parameters: { controls: { disable: true } },
  render: () => <DismissibleExample />,
};

function ValidationOnNextDemo() {
  const { control, handleSubmit, formState: { errors } } = useForm<Record<string, string | boolean | string[]>>({ defaultValues: { email: '' } });
  const [showSummary, setShowSummary] = useState(false);
  return <Stack component="form" spacing={2} noValidate onSubmit={handleSubmit(() => setShowSummary(false), () => setShowSummary(true))}>
    {showSummary && <PageAlert message={applicationRecovery.validation.message} />}
    <FieldRenderer field={resolveMappedFields({ component: 'membership' }).find(field => field.id === 'email')!} control={control} errors={errors} />
    <Button type="submit" variant="contained">Next</Button>
  </Stack>;
}
export const FieldValidationOnNext: StoryObj = {
  render: () => <ValidationOnNextDemo />,
  parameters: {
    controls: { disable: true },
    docs: { description: { story: 'Next shows one page summary alongside the field error.' } },
  },
};
