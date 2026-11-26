import { requirementText } from "../../domain/requirementContent";
import ApplyingStepIllustration from "./ApplyingStepIllustration";
import { useState, type ReactNode } from "react";
import { Box, Stack, Typography, useMediaQuery } from "@mui/material";
import { alpha } from "@mui/material/styles";
import AppDrawer from "../layout/AppDrawer";
import QuickDecisionDrawerContent, {
  InlineDrawerLink,
  QuickDecisionMark,
} from "../content/QuickDecisionExplainer";
import ApplicationReviewDrawerContent from "../content/ApplicationReviewDrawerContent";
import { applyingWorksImages, getApplyingWorksPresentation } from "../../config/homepagePresentation";
import { useComponentContent } from "../content/ComponentContentContext";
import ApplicationPreview, {
  APPLICATION_PREVIEW_STEPS,
  useApplicationPreviewStep,
} from "../home/ApplicationPreview";


type SubDrawerId = "application-review" | "quick-decision" | null;

export type HowApplyingWorksPanelProps = {
  variant: "page" | "drawer";
  presentation?: "animated" | "static";
  onOpenApplicationReview?: () => void;
  onOpenQuickDecision?: () => void;
};

export default function HowApplyingWorksPanel({
  variant,
  presentation = getApplyingWorksPresentation(),
  onOpenApplicationReview,
  onOpenQuickDecision,
}: HowApplyingWorksPanelProps) {
  const [subDrawer, setSubDrawer] = useState<SubDrawerId>(null);
  const prefersReducedMotion = useMediaQuery(
    "(prefers-reduced-motion: reduce)",
    { noSsr: true },
  );
  const content = useComponentContent();
  const applyingSteps = content.home.applyingSteps;
  const isDrawer = variant === "drawer";
  const animated = !isDrawer && presentation === "animated";
  const displayedPreviewStep = useApplicationPreviewStep({
    reducedMotion: prefersReducedMotion,
    enabled: animated,
  });

  const openApplicationReview =
    variant === "drawer"
      ? () => setSubDrawer("application-review")
      : onOpenApplicationReview;
  const openQuickDecision =
    variant === "drawer"
      ? () => setSubDrawer("quick-decision")
      : onOpenQuickDecision;

  function stepBodyExtra(index: number): ReactNode {
    if (index === 1 && openApplicationReview) {
      return (
        <>
          {" "}
          <InlineDrawerLink onClick={openApplicationReview}>
            {content.home.reviewProcessLinkLabel}
          </InlineDrawerLink>
        </>
      );
    }

    if (index === 2 && openQuickDecision) {
      return (
        <>
          {" "}
          {requirementText("home.applying-steps.when")}{" "}
          <InlineDrawerLink onClick={openQuickDecision}>
            <QuickDecisionMark />
          </InlineDrawerLink>
          {content.home.quickDecisionAvailableSuffix}
        </>
      );
    }

    return null;
  }

  return (
    <>
      <Stack
        spacing={4}
        sx={(theme) => ({
          p: isDrawer ? 0 : { xs: 3, sm: 4, md: 5 },
          borderRadius: isDrawer ? 0 : 3,
          bgcolor: isDrawer
            ? "transparent"
            : alpha(theme.palette.secondary.main, 0.1),
        })}
      >
        {variant === "page" ? (
          <Stack spacing={1} sx={{ textAlign: { xs: "center", md: "left" } }}>
            <Typography variant="h2">
              {content.home.howApplyingWorks.title}
            </Typography>
            <Typography variant="body1" color="text.secondary">
              {content.home.howApplyingWorks.description}
            </Typography>
          </Stack>
        ) : (
          <Typography variant="body2" color="text.secondary">
            {content.help.howApplyingWorks.intro}
          </Typography>
        )}

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: isDrawer
              ? "1fr"
              : animated ? { xs: "1fr", md: "minmax(0, 1fr) minmax(270px, 350px)" } : "1fr",
            gap: isDrawer ? 0 : { xs: 5, md: 6 },
            alignItems: "center",
          }}
        >
          <Stack
            spacing={isDrawer || !animated ? 4 : 1.5}
            sx={{ order: 1, ...(!isDrawer && !animated ? { width: "100%", maxWidth: 1100 } : {}) }}
          >
            {applyingSteps.map((step, index) => {
              const isActive =
                animated &&
                APPLICATION_PREVIEW_STEPS[index] === displayedPreviewStep;

              return (
                <Box
                  key={index}
                  sx={(theme) => ({
                    px: animated ? 2 : 0,
                    py: 1.75,
                    borderLeft: animated ? "3px solid" : 0,
                    borderColor: isActive ? "primary.main" : "transparent",
                    borderRadius: isDrawer ? 0 : "0 12px 12px 0",
                    bgcolor: isActive
                      ? alpha(theme.palette.primary.main, 0.055)
                      : "transparent",
                    transition: prefersReducedMotion
                      ? "none"
                      : "background-color 240ms ease, border-color 240ms ease",
                  })}
                >
                  <Box sx={!animated ? {
                    display: "grid",
                    gridTemplateColumns: isDrawer ? "1fr" : { xs: "1fr", sm: "160px minmax(0, 1fr)" },
                    alignItems: "center",
                    gap: isDrawer ? 3 : { xs: 3, sm: 2, md: 3 },
                  } : {}}>
                    {!animated && <ApplyingStepIllustration image={applyingWorksImages[index].image} label={applyingWorksImages[index].alt} />}
                    <Stack spacing={1}>
                    <Stack direction="row" spacing={1.5} alignItems="center" sx={!animated ? {
                      justifyContent: isDrawer ? "center" : { xs: "center", sm: "flex-start" },
                      textAlign: isDrawer ? "center" : { xs: "center", sm: "left" },
                    } : {}}>
                      <Box
                        aria-hidden="true"
                        sx={{
                          width: 28,
                          height: 28,
                          borderRadius: "50%",
                          bgcolor: isActive || !animated ? "primary.main" : "grey.200",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          typography: "body2",
                          color: isActive || !animated ? "common.white" : "text.primary",
                          fontWeight: 700,
                          flexShrink: 0,
                          transition: prefersReducedMotion
                            ? "none"
                            : "background-color 240ms ease, color 240ms ease",
                        }}
                      >
                        {index + 1}
                      </Box>
                      <Typography
                        component={animated ? "h5" : "h3"}
                        variant="h5"
                        color={isActive ? "primary.dark" : "text.primary"}
                      >
                        {step.title}
                      </Typography>
                    </Stack>

                    <Typography
                      variant={isDrawer || !animated ? "body1" : "body2"}
                      color="text.secondary"
                      sx={{ pl: animated ? 5.5 : 0 }}
                    >
                      {step.body}
                      {stepBodyExtra(index)}
                    </Typography>
                    </Stack>
                  </Box>
                </Box>
              );
            })}
          </Stack>

          {animated && (
            <Box sx={{ order: 2 }}>
              <ApplicationPreview
                activeStep={displayedPreviewStep}
                reducedMotion={prefersReducedMotion}
              />
            </Box>
          )}
        </Box>
      </Stack>

      {variant === "drawer" && (
        <AppDrawer
          open={subDrawer !== null}
          title={
            subDrawer === "application-review"
              ? content.help.howApplyingWorks.subDrawerTitles.applicationReview
              : content.help.howApplyingWorks.subDrawerTitles.quickDecision
          }
          onClose={() => setSubDrawer(null)}
        >
          {subDrawer === "application-review" ? (
            <ApplicationReviewDrawerContent
              onOpenQuickDecision={() => setSubDrawer("quick-decision")}
            />
          ) : (
            <QuickDecisionDrawerContent />
          )}
        </AppDrawer>
      )}
    </>
  );
}
