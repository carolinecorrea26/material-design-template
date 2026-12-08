import type { Meta, StoryObj } from '@storybook/react-vite';
import { readSharedCatalog } from '../../persistence/sharedCatalog';
import { Empty as ContactPage } from '../contact/ContactPage.stories';
import PageShell from './PageShell';

const meta = {
  id: 'layout-pageshell',
  title: 'Components/Layout/Containers/Page container',
  component: PageShell,
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: {
    layout: 'fullscreen',
    pageBody: true,
    router: { initialEntries: ['/contact'] },
    docs: { description: { component: 'The shared container as used by Contact, with application navigation, form spacing, and validation.' } },
  },
} satisfies Meta<typeof PageShell>;

export default meta;

export const Default: StoryObj = { ...ContactPage };
