import type { Meta, StoryObj } from '@storybook/react-vite';
import AppShell from './AppShell';
import { getConfiguredPages, pageShellVariant } from '../../config/pages';
import type { PageId } from '../../types';
import ApplicationPageExample, { type ApplicationPageScenario } from '../../../.storybook/applicationPageExample';
import { readSharedCatalog, type SharedCatalog } from '../../persistence/sharedCatalog';
import Membership from '../../pages/Membership';
import Home from '../../pages/Home';
import AdvisorLogin from '../../pages/AdvisorLogin';

const meta = {
  id: 'layout-appshell',
  title: 'Components/Layout/Application shell',
  component: AppShell,
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: { docs: { description: { component: 'Shared header, footer and page notices around the application, Home and Advisor sign-in.' } }, layout: 'fullscreen', standalone: true },
} satisfies Meta<typeof AppShell>;

export default meta;

const scenario: ApplicationPageScenario = { capability: 'multipleTerms', description: 'The prototype shell and page with local answers.', values: {}, estimatedRates: true };
function Shell({ pageId, children }: { pageId: PageId; children: React.ReactNode }) {
  const page = getConfiguredPages().find(page => page.id === pageId)!;
  // The canvas owns local answers. Session timeouts are reviewed with their own stories.
  return <AppShell pageId={pageId} variant={pageShellVariant(page)} sessionActive={false}>{children}</AppShell>;
}

export const ApplicationFormVariant: StoryObj = {
  parameters: { router: { initialEntries: ['/membership'] } },
  render: (_args, context) => (
    <ApplicationPageExample key={context.id} catalog={context.loaded.catalog as SharedCatalog} scenario={scenario}>
      <Shell pageId="membership"><Membership /></Shell>
    </ApplicationPageExample>
  ),
};

export const HomepageVariant: StoryObj = {
  render: (_args, context) => (
    <ApplicationPageExample key={context.id} catalog={context.loaded.catalog as SharedCatalog} scenario={scenario}>
      <Shell pageId="home"><Home /></Shell>
    </ApplicationPageExample>
  ),
};

export const AdvisorLoginVariant: StoryObj = {
  name: 'Advisor sign-in layout',
  parameters: { router: { initialEntries: ['/advisor-login'] } },
  render: (_args, context) => (
    <ApplicationPageExample key={context.id} catalog={context.loaded.catalog as SharedCatalog} scenario={scenario}>
      <Shell pageId="advisor-login"><AdvisorLogin /></Shell>
    </ApplicationPageExample>
  ),
};
