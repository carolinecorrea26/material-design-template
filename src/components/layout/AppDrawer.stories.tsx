import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, Typography } from "@mui/material";
import AppDrawer from "./AppDrawer";

/**
 * AppDrawer is the shared adaptive drawer shell: a right-side panel on
 * desktop, a bottom sheet on mobile. `swipeable` opts into `SwipeableDrawer`
 * on mobile instead of plain `Drawer` — but the cart (AppHeader) is the only
 * real consumer that passes it. Menu tools and linked page help stay in
 * the same drawer as the view that opened them.
 */
const meta = {
  id: "overlays-appdrawer",
  title: "Components/Feedback and overlays/Dialogs and drawers/Containers/Drawer",
  component: AppDrawer,
  parameters: {
    docs: { description: { component: "The same drawer switches between a side panel and a bottom sheet as the viewport changes." } },
    review: { references: [{ label: 'Swipeable coverage summary', storyId: 'coverage-commerce-coveragecart--populated-drawer' }] },
    layout: "centered",
  },
} satisfies Meta<typeof AppDrawer>;

export default meta;

function DrawerDemo(props: Omit<React.ComponentProps<typeof AppDrawer>, "open" | "onClose" | "children">) {
  const [open, setOpen] = useState(true);
  return (
    <>
      {!open && <Button variant="outlined" onClick={() => setOpen(true)}>Reopen dialog</Button>}
      <AppDrawer {...props} open={open} onClose={() => setOpen(false)}>
        <Typography variant="body2" color="text.secondary">
          Drawer content goes here.
        </Typography>
      </AppDrawer>
    </>
  );
}

export const Default: StoryObj = {
  name: "Responsive drawer",
  render: () => <DrawerDemo title="Drawer title" />,
};

export const NoTitleAriaLabelOnly: StoryObj = {
  name: "No title (ariaLabel only)",
  render: () => <DrawerDemo ariaLabel="Untitled drawer example" />,
  parameters: {
    docs: {
      description: {
        story:
          "When content manages its own header (e.g. a sub-drawer with its own back button), omit title and pass ariaLabel instead so the drawer still has an accessible name.",
      },
    },
  },
};
