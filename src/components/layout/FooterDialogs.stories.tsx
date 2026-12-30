import type { Meta, StoryObj } from '@storybook/react-vite';
import AppFooter from './AppFooter';
import { footerDefaults } from "../../content/defaults/footer";
import { getActiveClient } from '../../config/client/getActiveClient';
import { openOverlay } from '../../../.storybook/previewInteractions';

const meta = { id: 'layout-appfooter', title: 'Components/Feedback and overlays/Dialogs and drawers/Application dialogs/Footer documents',
  component: AppFooter, parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof AppFooter>;
export default meta;
export const TermsOfUse: StoryObj = { render: () => <AppFooter client={getActiveClient()} />, play: openOverlay(footerDefaults.links.termsOfUse, 'link') };
export const PrivacyNotice: StoryObj = { render: () => <AppFooter client={getActiveClient()} />, play: openOverlay(footerDefaults.links.privacyNotice, 'link') };
export const Disclosures: StoryObj = { render: () => <AppFooter client={getActiveClient()} />, play: openOverlay(footerDefaults.links.disclosures, 'link') };
