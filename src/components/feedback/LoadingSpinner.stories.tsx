import type { Meta, StoryObj } from '@storybook/react-vite';
import LoadingSpinner from './LoadingSpinner';
import { useComponentContent } from '../content/ComponentContentContext';
import { homeStartupMessages } from '../../app/homeStartupMessages';
import { requirementText } from '../../domain/requirementContent';
import { getActiveClient } from '../../config/client/getActiveClient';

const meta = {
  id: 'feedback-loadingspinner',
  title: 'Components/Feedback and overlays/Loading and processing/Loading indicator',
  component: LoadingSpinner,
} satisfies Meta<typeof LoadingSpinner>;
export default meta;

function HomeExample() {
  const { home } = useComponentContent();
  const { acronym, name } = getActiveClient().branding;
  return <LoadingSpinner fullPage variant="logo" messages={homeStartupMessages(acronym || name, home.startupMessages)} />;
}

export const Home: StoryObj = {
  render: () => <HomeExample />,
  parameters: { layout: 'fullscreen' },
};

export const Coverage: StoryObj = {
  render: () => <LoadingSpinner variant="spinner" messages={requirementText('coverage.product-catalog.loading-your-coverage-options')} />,
};

export const Page: StoryObj = {
  render: () => <LoadingSpinner fullPage />,
  parameters: { layout: 'fullscreen' },
};
