import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box } from "@mui/material";
import PageNav from "./PageNav";

/**
 * PageNav renders the single forward action (Next / Submit) at the bottom of
 * every FormRoutePage-based page. It has no back-navigation of its own — that
 * lives in PageHeader via PageTitle's onBack — so this component only ever
 * owns the `type="submit"` button tied to the page's `<form id={formId}>` via
 * the `form` attribute (not by DOM nesting), which is why every story below
 * wraps it in a real `<form>` with a matching id.
 */
const meta = {
  id: "navigation-pagenav",
  title: "Components/Navigation/Page navigation",
  component: PageNav,
  parameters: { docs: { description: { component: "Provides the application page's Next or submit action." } }, layout: "padded" },
  decorators: [
    (Story) => (
      <Box sx={{ maxWidth: 480 }}>
        <form id="demo-form" onSubmit={event => event.preventDefault()} />
        <Story />
      </Box>
    ),
  ],
} satisfies Meta<typeof PageNav>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { formId: "demo-form" },
};

export const Transitioning: Story = {
  name: "Submitting",
  args: { formId: "demo-form", isTransitioning: true },
  parameters: {
    docs: {
      description: {
        story:
          "The button shows a spinner and announces that the form is submitting.",
      },
    },
  },
};

export const Disabled: Story = {
  args: { formId: "demo-form", disabled: true },
};
