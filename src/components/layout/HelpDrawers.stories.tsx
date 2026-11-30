import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import AppMenu from './AppMenu';
import { getActiveClient } from '../../config/client/getActiveClient';
import AppDrawer from './AppDrawer';
import HowApplyingWorksPanel from '../home/HowApplyingWorksPanel';
import { openOverlay } from '../../../.storybook/previewInteractions';
import { getContent } from '../../content';
import { menuTools } from '../../content/interactionLabels';

const meta = { title: 'Components/Feedback and overlays/Dialogs and drawers/Application dialogs/Help and application tools',
  parameters: { layout: 'fullscreen', docs: { description: { component: 'Real help/tool owners opened through their application controls. Each dialog is visible when the story finishes preparing; no copied dialog markup or fabricated fields.' } } },
} satisfies Meta;
export default meta;
function MenuExample() {
  const [open, setOpen] = useState(true);
  return <AppMenu open={open} onClose={() => setOpen(false)} client={getActiveClient()} />;
}
export const HowApplyingWorks: StoryObj = { render: () => <MenuExample />, play: openOverlay(/how.*applying.*works/i) };
export const AboutCoverage: StoryObj = { render: () => <MenuExample />, play: openOverlay(/about.*coverage|coverage options/i) };
export const CoverageNeeds: StoryObj = { render: () => <MenuExample />, play: openOverlay('Needs Calculator') };
export const AboutQuickDecision: StoryObj = { name: menuTools["quick-decision"].label, render: () => <MenuExample />, play: openOverlay(/about.*quickdecision/i) };
export const ApplicationReview: StoryObj = {
  render: () => <AppDrawer open title={menuTools['how-applying-works'].title} onClose={() => {}}><HowApplyingWorksPanel variant="drawer" /></AppDrawer>,
  play: async context => openOverlay(getContent().home.reviewProcessLinkLabel)(context),
};
