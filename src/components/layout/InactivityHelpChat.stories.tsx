import type { Meta, StoryObj } from '@storybook/react-vite';
import InactivityHelpChat from './InactivityHelpChat';
import PreviewRuntime from '../../dev/preview/PreviewRuntime';
import { templateSourceLibraries } from '../../dev/storybook/globalTemplate';
import { readSharedCatalog, type SharedCatalog } from '../../persistence/sharedCatalog';
import { pageHelpItems } from '../../content/helpContent';
import { openOverlay } from '../../../.storybook/previewInteractions';

const meta = {
  id: 'layout-inactivity-help-chat',
  title: 'Components/Content and data display/Help and support/Virtual Application Assistant',
  component: InactivityHelpChat,
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: {
    standalone: true,
    layout: 'fullscreen',
    docs: { description: { component: 'Preview of the application help chat with its circular launcher, support status header, and application help topics.' } },
  },
} satisfies Meta<typeof InactivityHelpChat>;

export default meta;

function ContextualAssistant({ client, contextual }: { client: import('../../config/clients/types').ClientConfig; contextual: boolean }) {
  return <InactivityHelpChat client={client} openOnInactivity pageId={contextual ? 'membership' : undefined}
    pageHelp={contextual ? pageHelpItems('membership') : undefined} />;
}

function HelpExample({ catalog, channel }: { catalog: SharedCatalog; channel: 'chat' | 'schedule' }) {
  const library = templateSourceLibraries(catalog).find(({ client: { features } }) => (
    channel === 'chat' ? features?.chat && features.chatUrl : features?.scheduleUrl
  ));
  if (!library) return null;
  return <PreviewRuntime library={library}>
    <ContextualAssistant client={library.client} contextual={channel === 'chat'} />
  </PreviewRuntime>;
}

export const RepresentativeChat: StoryObj = {
  render: (_args, { loaded }) => <HelpExample catalog={loaded.catalog as SharedCatalog} channel="chat" />,
};

export const SpecialistScheduling: StoryObj = {
  render: (_args, { loaded }) => <HelpExample catalog={loaded.catalog as SharedCatalog} channel="schedule" />,
  play: openOverlay('General support'),
};
