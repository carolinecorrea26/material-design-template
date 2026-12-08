import type { Meta, StoryObj } from '@storybook/react-vite';
import { userEvent, within } from 'storybook/test';
import LegalReviewSection from './LegalReviewSection';
import { getContent } from '../../content';
import { readSharedCatalog } from '../../persistence/sharedCatalog';
import { Empty as ReviewPage } from '../review/ReviewPage.stories';
const meta = {
  id: "forms-legal-review-section",
  title: "Components/Pages/Review/Sections/Disclosures and consent", component: LegalReviewSection,
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: { pageBody: true, layout: 'fullscreen', review: { scope: 'shared-component', focus: 'Disclosure layout, document links and Print use the real Review page.' } },
} satisfies Meta<typeof LegalReviewSection>;
export default meta;
export const Default: StoryObj = { ...ReviewPage, name: 'Read & Sign and Electronic Consent' };
export const Scrollable: StoryObj = { ...ReviewPage, name: 'Electronic Consent notice', play: async ({ canvasElement }) => {
  const consent = await within(canvasElement).findByRole('region', { name: getContent().review.electronicConsentTitle });
  const [notice] = await within(consent).findAllByRole('link', { name: /important notice/i });
  await userEvent.click(notice);
} };
