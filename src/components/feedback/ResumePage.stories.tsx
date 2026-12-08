import type { Meta, StoryObj } from '@storybook/react-vite';
import ResumePageExample, { type ResumeExampleState } from '../../../.storybook/ResumePageExample';
import { readSharedCatalog, type SharedCatalog } from '../../persistence/sharedCatalog';

const meta = {
  id: 'pages-resume-whole-page', title: 'Components/Pages/Resume/Whole page',
  render: ({ state }: { state: ResumeExampleState }, context) => <ResumePageExample key={`${context.id}:${state}`} catalog={context.loaded.catalog as SharedCatalog} state={state} />,
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: {
    pageBody: true, layout: 'fullscreen',
    docs: { description: { component: 'Resume pages use the shared fields and recovery policy with local responses for email links and phone codes.' } },
    catalog: { pages: { EmailRequest: 'resume', ExpiredMagicLink: 'resume', DeliveryMethod: 'resume-method', PhoneCode: 'resume-code' } },
    review: { scope: 'page-composition', focus: 'Review private confirmation, phone-only verification, independent fixed session/code deadlines, warning and distinct terminal page errors.', references: [{ label: 'Shared expiry and resend controls', storyId: 'feedback-resume-expiration--active-link' }] },
  },
} satisfies Meta<{ state: ResumeExampleState }>;
export default meta;
const example = (state: ResumeExampleState, description: string): StoryObj<typeof meta> => ({ args: { state }, parameters: { docs: { description: { story: description } } } });
export const EmailRequest = example('email', 'Email entry uses the canonical required/email checks and optional session prefill.');
export const DeliveryMethod = example('method', 'Text and Call to the saved phone. Only explicit Next consumes a valid email link and starts MFA.');
export const PhoneCode = example('phone', 'Six-digit phone code and masked target; code and MFA deadlines come from the same global policy.');
export const ExpiredCode = example('expired', 'Code expiry stays inline with resend available in an active MFA session; it does not create an expiry page.');
export const MfaSessionWarning = example('warning', 'Two-minute fixed MFA warning without a session-extension action. Zero opens the shared Session expired page; link/code expiry stays inline.');
export const ExpiredMagicLink = example('link-expired', 'Invalid, expired or used link returns to the initial email request page with the configured inline error.');
export const LinkRequestConfirmation = example('sent', 'Uniform confirmation for matching, absent, expired and recovery-locked applications.');
export const LinkConfirmationExpired = example('sent-expired', 'Expired link confirmation retains shared explicit resend controls.');
export const LinkRequestLimit = example('link-limit', 'Identical request-limit feedback for matching and unmatched emails, with fixed ten-minute cooldown.');
export const CodeRequestLimit = example('code-limit', 'Application-shared phone-code request budget; fixed thirty-minute resend cooldown.');
export const PhoneAttemptLock = example('attempts-locked', 'Third incorrect current code locks application recovery for thirty minutes across browsers and links.');

export const AdvisorIdentity = example('advisor', 'Continue identifies the applicant first; this shared Resume form then collects the advisor’s own email and phone using canonical required identity fields.');
