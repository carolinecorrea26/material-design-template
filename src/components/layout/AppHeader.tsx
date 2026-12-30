import { useState } from "react";
import { useLocation } from "react-router-dom";

import {
  AppBar,
  Badge,
  Box,
  IconButton,
  LinearProgress,
  Stack,
  Toolbar,
} from "@mui/material";
import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import ShoppingCartRoundedIcon from "@mui/icons-material/ShoppingCartRounded";
import AppMenu from "./AppMenu";
import HeaderBrand from "./HeaderBrand";
import AppDrawer from "../layout/AppDrawer";
import { getConfiguredPages, getPagePath } from "../../config/pages";
import { getFormProgressPercent, isFormPage } from "../../config/formFlow";
import type { ClientConfig } from "../../config/clients/types";
import type { PageId } from "../../types";
import { useApplicationForm } from "../../app/ApplicationFormContext";
import { useApplicationSession } from "../../app/ApplicationSessionContext";
import { router } from "../../app/router";
import CoverageCart, { useCoverageCartBadge } from "../../app/sections/ConfiguredCoverageCart";
import type { AppShellVariant } from "./AppShell";
import ClientHelpBanner from "./ClientHelpBanner";
import { getActiveSite, resolveEffectiveBranding } from "../../data";


type AppHeaderProps = {
  client: ClientConfig;
  /** Controls which header actions are shown. Defaults to "applicationForm". */
  variant?: AppShellVariant;
  supportInAssistant?: boolean;
};

export default function AppHeader({
  client,
  variant = "applicationForm",
  supportInAssistant = false,
}: AppHeaderProps) {
  // "applicationForm" and "homepage" both show the menu icon.
  // Utility variants (advisorLogin, advisorSend, resumeEmailCode) show logo only.
  const showMenu = variant === "applicationForm" || variant === "homepage";

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [summarySource, setSummarySource] = useState<
    "cart-icon" | "coverage-page"
  >("cart-icon");
  const { values, activeAssociationId } = useApplicationForm();
  const { reviewSubmitted } = useApplicationSession();
  const effectiveBranding = resolveEffectiveBranding({
    siteId: getActiveSite().id,
    associationId: activeAssociationId,
  });
  const summaryBadgeCount = useCoverageCartBadge();

  const { pathname } = useLocation();

  const normalizedPath =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;

  const currentPage = getConfiguredPages().find((page) => page.path === normalizedPath);
  const currentPageId = currentPage?.id as PageId | undefined;

  // Progress bar only on applicationForm variant, not homepage
  const showProgress =
    variant === "applicationForm" &&
    !!currentPage &&
    isFormPage(currentPage.id as PageId) &&
    currentPage.id !== "receipt";

  const overallProgressPercent =
    showProgress && currentPageId
      ? getFormProgressPercent(currentPageId, values)
      : 0;

  const showSummaryIcon =
    variant === "applicationForm" &&
    currentPageId !== undefined &&
    currentPageId !== "home" &&
    currentPageId !== "receipt" &&
    !reviewSubmitted;

  return (
    <>
      {variant !== 'recovery' && !supportInAssistant && <ClientHelpBanner client={client} />}
      <AppBar
        position="static"
        color="default"
        elevation={0}
        sx={{
          backgroundColor: "background.paper",
          borderBottom: "none",
          boxShadow: "none",
        }}
      >
        <Toolbar
          sx={{
            width: "100%",
            marginLeft: "auto",
            marginRight: "auto",
            minHeight: "auto !important",
            px: { xs: 2, sm: 3, md: 4 },
            alignItems: "stretch",
            flexDirection: "column",
          }}
        >
          <Box
            sx={{
              width: "100%",
              minHeight: 56,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 2,
            }}
          >
            <HeaderBrand branding={effectiveBranding}
              onClick={variant === 'recovery' ? undefined : () => void router.navigate(getPagePath("home"))} />

            {/* Align the 18px menu glyph with the gutter while keeping its 44px target. */}
            <Box sx={{ ml: "auto", flexShrink: 0, mr: showMenu ? "-13px" : 0 }}>
              <Stack direction="row" spacing={0.75} alignItems="center">
                {showSummaryIcon && (
                  <IconButton
                    aria-label={
                      summaryBadgeCount
                        ? `Open coverage summary, ${summaryBadgeCount} item${
                            summaryBadgeCount === 1 ? "" : "s"
                          }`
                        : "Open coverage summary"
                    }
                    onClick={() => {
                      setSummarySource("cart-icon");
                      setIsSummaryOpen(true);
                    }}
                    size="small"
                    sx={{ width: 44, height: 44, borderRadius: 1, gap: 0.5 }}
                  >
                    <Badge
                      badgeContent={summaryBadgeCount}
                      color="error"
                      max={99}
                    >
                      <ShoppingCartRoundedIcon sx={{ color: "primary.main" }} />
                    </Badge>
                  </IconButton>
                )}

                {showMenu && (
                  <IconButton
                    aria-label="Open application navigation menu"
                    sx={{ width: 44, height: 44 }}
                    onClick={() => setIsMenuOpen(true)}
                    size="small"
                  >
                    <MenuRoundedIcon />
                  </IconButton>
                )}
              </Stack>
            </Box>
          </Box>

          {showProgress && (
            <Box sx={{ width: "100%", minWidth: 0 }}>
              <LinearProgress
                variant="determinate"
                value={overallProgressPercent}
                aria-label="Overall application progress"
                sx={{
                  width: {
                    xs: "calc(100% + 32px)",
                    sm: "calc(100% + 48px)",
                    md: "calc(100% + 64px)",
                  },
                  mx: { xs: -2, sm: -3, md: -4 },
                  "& .MuiLinearProgress-bar": {
                    bgcolor: "primary.main",
                  },
                }}
              />
            </Box>
          )}
        </Toolbar>
      </AppBar>

      {showMenu && (
        <AppMenu
          open={isMenuOpen}
          onClose={() => setIsMenuOpen(false)}
          client={client}
        />
      )}

      <AppDrawer
        open={isSummaryOpen}
        onClose={() => setIsSummaryOpen(false)}
        ariaLabel="Coverage summary"
        swipeable
      >
        <CoverageCart
          variant="drawer"
          source={summarySource}
          onClose={() => setIsSummaryOpen(false)}
        />
      </AppDrawer>
    </>
  );
}
