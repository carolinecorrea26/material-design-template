import type { Meta, StoryObj } from "@storybook/react-vite";
import AppFooter from "./AppFooter";
import { getActiveClient } from "../../config/client/getActiveClient";

/** The shared insurer logo, policy, legal links and Site administrator details
 * wrap together on narrow screens. The privacy event also opens the notice
 * from the cookie banner and application help. */
const meta = {
  id: "layout-appfooter",
  title: "Components/Layout/Footer",
  component: AppFooter,
  parameters: { docs: { description: { component: "Displays administrator, insurer, support and legal details." } }, layout: "fullscreen" },
} satisfies Meta<typeof AppFooter>;

export default meta;

export const Default: StoryObj = {
  render: () => <AppFooter client={getActiveClient()} />,
  parameters: {
    docs: {
      description: {
        story:
          'Open Terms of Use, Privacy Notice or Disclosures to read and print the documents and insurer ratings.',
      },
    },
  },
};
