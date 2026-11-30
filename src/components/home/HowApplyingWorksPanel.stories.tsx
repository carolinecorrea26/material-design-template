import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box } from "@mui/material";
import HowApplyingWorksPanel from "./HowApplyingWorksPanel";
import AppDrawer from "../layout/AppDrawer";
import { menuTools } from "../../content/interactionLabels";

/**
 * HowApplyingWorksPanel renders the step-by-step "how applying works"
 * explainer in two shapes: full-width `page` variant (Home page) or a
 * narrower `drawer` variant (AppMenu), which opens QuickDecision℠ and
 * Application Review in the current drawer. The page variant defaults to regular images; clients can select an animated
 * application preview; the drawer always uses the illustrated small-viewport
 * layout, stacking each image above its step text.
 */
const meta = {
  id: "coverage-commerce-howapplyingworkspanel",
  title: "Components/Pages/Home/Sections/How applying works/Panel variations",
  component: HowApplyingWorksPanel,
  parameters: { standalone: true, docs: { description: { component: "Explains the three application steps using images or a configured animated preview." } }, layout: "padded" },
} satisfies Meta<typeof HowApplyingWorksPanel>;

export default meta;

export const PageVariant: StoryObj = {
  name: 'variant="page" (Home page)',
  render: () => (
    <Box sx={{ maxWidth: 900 }}>
      <HowApplyingWorksPanel variant="page" />
    </Box>
  ),
};

export const DrawerVariant: StoryObj = {
  name: 'variant="drawer" (AppMenu, with sub-drawers)',
  render: () => (
    <AppDrawer open title={menuTools["how-applying-works"].title} onClose={() => {}}>
      <HowApplyingWorksPanel variant="drawer" />
    </AppDrawer>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'The illustrations and steps stack at every viewport width. The review and QuickDecision℠ links open views in the same drawer.',
      },
    },
  },
};

export const Animated: StoryObj = { render: () => <HowApplyingWorksPanel variant="page" presentation="animated" /> };
