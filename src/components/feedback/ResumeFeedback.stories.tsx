import ResumeSessionWarning from './ResumeSessionWarning';
import type { Meta, StoryObj } from "@storybook/react-vite";
import ExpiringCodeAlert from "./ExpiringCodeAlert";
import ResendCountdownRow from "./ResendCountdownRow";
import ResumePageExample, { type ResumeExampleState } from '../../../.storybook/ResumePageExample';
import { openOverlay } from '../../../.storybook/previewInteractions';
import { readSharedCatalog, type SharedCatalog } from '../../persistence/sharedCatalog';

const meta = {
  id: "feedback-resume-expiration",
  title: "Components/Feedback and overlays/Alerts/Verification-code expiry",
  component: ExpiringCodeAlert,
  subcomponents: { ResendCountdownRow, ResumeSessionWarning },
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: { docs: { description: { component: "Expiry alerts and resend controls in the application recovery pages." } }, pageBody: true, layout: "fullscreen" },
} satisfies Meta;

export default meta;

function example(state: ResumeExampleState): StoryObj {
  return { render: (_args, context) => <ResumePageExample key={context.id} catalog={context.loaded.catalog as SharedCatalog} state={state} /> };
}

export const ActiveLink = example('sent');
export const ExpiredCode = example('expired');
export const ResentConfirmation: StoryObj = { ...example('expired'), play: openOverlay('Resend code') };

export const MfaWarning = example('warning');
