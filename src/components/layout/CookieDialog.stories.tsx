import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box, Button } from "@mui/material";
import { getActiveClient } from "../../config/client/getActiveClient";
import AppFooter from "./AppFooter";
import CookieDialog from "./CookieDialog";

/** AppShell shows this notice at the bottom of the viewport and saves dismissal. */
const meta = {
  id: "overlays-cookiedialog",
  title: "Components/Feedback and overlays/Banners/Cookie notice",
  component: CookieDialog,
  parameters: { docs: { description: { component: "Fixed cookie banner with an inline link to the Privacy Notice modal and a dismiss button. AppShell saves the dismissal." } }, layout: "fullscreen" },
} satisfies Meta<typeof CookieDialog>;

export default meta;

export const Default: StoryObj = {
  render: () => {
    function Demo() {
      const [visible, setVisible] = useState(true);
      return (
        <Box sx={{ position: "relative", height: 320 }}>
          <Box sx={{ display: "none" }}>
            <AppFooter client={getActiveClient()} />
          </Box>
          {!visible && (
            <Button sx={{ position: "absolute", top: 8, right: 8 }} onClick={() => setVisible(true)}>
              Show again
            </Button>
          )}
          {visible && <CookieDialog onClose={() => setVisible(false)} />}
        </Box>
      );
    }
    return <Demo />;
  },
};
