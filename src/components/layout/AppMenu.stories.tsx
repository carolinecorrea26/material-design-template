import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box, Button } from "@mui/material";
import AppMenu from "./AppMenu";
import { getActiveClient } from "../../config/client/getActiveClient";

/** The menu and its tools use the same responsive drawer and Back history. */
const meta = {
  id: "layout-appmenu",
  title: "Components/Navigation/Application menu",
  component: AppMenu,
  parameters: { docs: { description: { component: "Provides application navigation and informational drawers." } }, layout: "fullscreen" },
} satisfies Meta<typeof AppMenu>;

export default meta;

function AppMenuDemo() {
  const [open, setOpen] = useState(true);
  return (
    <Box sx={{ p: 2 }}>
      <Button variant="outlined" onClick={() => setOpen(true)}>
        Reopen menu
      </Button>
      <AppMenu open={open} onClose={() => setOpen(false)} client={getActiveClient()} />
    </Box>
  );
}

export const Default: StoryObj = {
  render: () => <AppMenuDemo />,
  parameters: {
    docs: {
      description: {
        story:
          "Open a tool from the menu. Use Back in the drawer header to return to the previous view.",
      },
    },
  },
};
