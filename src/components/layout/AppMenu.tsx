import { getPagePath } from "../../config/pages";
import { menuTools } from "../../content/interactionLabels";
import {
  Box,
  Button,
  Stack,
  Typography,
} from "@mui/material";
import PrivacyTipRoundedIcon from "@mui/icons-material/PrivacyTipRounded";
import ListAltRoundedIcon from "@mui/icons-material/ListAltRounded";
import CalculateRoundedIcon from "@mui/icons-material/CalculateRounded";
import QuickDecisionIcon from "../coverage/QuickDecisionIcon";
import AppDrawer, { useDrawerNavigation } from "../layout/AppDrawer";
import HowApplyingWorksPanel from "../home/HowApplyingWorksPanel";
import CoverageOptionsPanel from "../../app/sections/ConfiguredCoverageOptionsPanel";
import CoverageNeedsCalculator from "../../app/sections/ConfiguredCoverageNeedsCalculator";
import QuickDecisionDrawerContent, {
  QuickDecisionMark,
} from "../content/QuickDecisionExplainer";
import { useComponentContent } from "../content/ComponentContentContext";
import type { ClientConfig } from "../../config/clients/types";
import { useNavigate } from "react-router-dom";
import AssociationContactDetails from "./AssociationContactDetails";

type AppMenuProps = {
  open: boolean;
  onClose: () => void;
  client: ClientConfig;
};

export default function AppMenu({ open, onClose, client }: AppMenuProps) {
  return (
    <AppDrawer open={open} onClose={onClose} title="Menu" closeLabel="Close application navigation menu" mobilePresentation="side-panel">
      <AppMenuContent onClose={onClose} client={client} />
    </AppDrawer>
  );
}

function AppMenuContent({ onClose, client }: Pick<AppMenuProps, "onClose" | "client">) {
  const openDrawer = useDrawerNavigation()!;
  const navigate = useNavigate();
  const { titlePrefix } = useComponentContent().help.quickDecision;

  function handleNavigate(path: string) {
    onClose();
    void navigate(path);
  }

  return (
    <Stack spacing={2}>
      {/* Continue saved application */}
      <Box sx={{ p: 2, borderRadius: 1, bgcolor: "background.default" }}>
        <Stack spacing={1}>
          <Typography variant="subtitle2" color="text.primary">
            Continue Saved Application
          </Typography>
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            You can continue your saved application below. Applications are
            only saved for 10 days from starting.
          </Typography>
        </Stack>
        <Button
          variant="contained"
          size="large"
          fullWidth
          onClick={() => handleNavigate(getPagePath("resume"))}
          sx={{ margin: "1.25rem 0" }}
        >
          Continue Application
        </Button>
      </Box>

      {/* Application tools */}
      <Box sx={{ p: 2, borderRadius: 1, bgcolor: "background.default" }}>
        <Stack spacing={2}>
          <Typography variant="subtitle2" color="text.primary">
            Application Tools
          </Typography>
          <Stack spacing={1.5}>
            <Button
              variant="outlined"
              fullWidth
              onClick={() => openDrawer({ title: menuTools["how-applying-works"].title, content: <HowApplyingWorksPanel variant="drawer" /> })}
              sx={{
                flexDirection: "row",
                textTransform: "none",
                py: 1.5,
                px: 2,
                gap: 1.5,
                borderRadius: 2,
                justifyContent: "flex-start",
              }}
            >
              <ListAltRoundedIcon />
              <Typography variant="body2" fontWeight={600}>
                {menuTools["how-applying-works"].label}
              </Typography>
            </Button>

            <Button
              variant="outlined"
              fullWidth
              onClick={() => openDrawer({ title: menuTools["about-coverage"].title, content: <CoverageOptionsPanel variant="drawer" /> })}
              sx={{
                flexDirection: "row",
                textTransform: "none",
                py: 1.5,
                px: 2,
                gap: 1.5,
                borderRadius: 2,
                justifyContent: "flex-start",
              }}
            >
              <PrivacyTipRoundedIcon />
              <Typography variant="body2" fontWeight={600}>
                {menuTools["about-coverage"].label}
              </Typography>
            </Button>

            <Button
              variant="outlined"
              fullWidth
              onClick={() => openDrawer({ title: <>{titlePrefix} <QuickDecisionMark />?</>, content: <QuickDecisionDrawerContent /> })}
              sx={{
                flexDirection: "row",
                textTransform: "none",
                py: 1.5,
                px: 2,
                gap: 1.5,
                borderRadius: 2,
                justifyContent: "flex-start",
              }}
            >
              <QuickDecisionIcon color="success" />
              <Typography variant="body2" fontWeight={600}>
                {menuTools["quick-decision"].label}
              </Typography>
            </Button>

            <Button
              variant="outlined"
              fullWidth
              onClick={() => openDrawer({ title: menuTools["coverage-needs"].title, content: <CoverageNeedsCalculator /> })}
              sx={{
                flexDirection: "row",
                textTransform: "none",
                py: 1.5,
                px: 2,
                gap: 1.5,
                borderRadius: 2,
                justifyContent: "flex-start",
              }}
            >
              <CalculateRoundedIcon />
              <Typography variant="body2" fontWeight={600}>
                {menuTools["coverage-needs"].label}
              </Typography>
            </Button>
          </Stack>
        </Stack>
      </Box>

      {/* Contact */}
      <Box sx={{ p: 2, borderRadius: 1, bgcolor: "background.default" }}>
        <Stack spacing={1.5}>
          <Typography variant="subtitle2" color="text.primary">
            Contact Us
          </Typography>
          <AssociationContactDetails client={client} />
        </Stack>
      </Box>

    </Stack>
  );
}
