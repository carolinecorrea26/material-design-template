import { useInterfaceText } from '../content/useInterfaceText';
import { getPagePath } from "../../config/pages";
import { useEffect, useState, type ReactNode } from "react";
import {
  Box,
  ButtonBase,
  Breadcrumbs as MuiBreadcrumbs,
  Step,
  StepButton,
  StepContent,
  StepLabel,
  Stepper,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import ArrowRightRoundedIcon from "@mui/icons-material/ArrowRightRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import { useNavigate } from "react-router-dom";
import {
  getActiveProgressSteps,
  getActiveProgressStepIndex,
  HEALTH_PAGE_IDS,
} from "../../config/progressSteps";
import type { PageId } from "../../types";
import { useApplicationForm } from "../../app/ApplicationFormContext";
import { useApplicationSession } from "../../app/ApplicationSessionContext";

import { getPageNavTitle } from "../../config/pages";
import { useSinglePageFlow } from "../../app/SinglePageFlowContext";

const PENDING_BREADCRUMB_COMPLETION_EVENT = "form:pendingbreadcrumbcompletion";

export function getProgressStepLabel(step: {
  id: string;
  label: string;
}) {
  return step.label;
}

type ProgressStepProps = {
  pageId: PageId;
  children: ReactNode;
};

/**
 * Builds a breadcrumb-friendly list of page entries for a step.
 * Health pages are consolidated into a single "Health" entry.
 */
type BreadcrumbEntry = {
  id: string;
  label: string;
  /** The page to navigate to when clicking this breadcrumb */
  navigateTo: PageId;
  /** Whether this entry represents the current page */
  containsCurrentPage: boolean;
};

function getBreadcrumbEntries(
  stepPageIds: PageId[],
  currentPageId: PageId,
): BreadcrumbEntry[] {
  const entries: BreadcrumbEntry[] = [];
  let healthConsolidated = false;

  for (const pid of stepPageIds) {
    if (HEALTH_PAGE_IDS.includes(pid)) {
      if (!healthConsolidated) {
        healthConsolidated = true;
        const activeHealthPages = stepPageIds.filter((p) =>
          HEALTH_PAGE_IDS.includes(p),
        );
        const firstHealthPage = activeHealthPages[0] ?? pid;
        entries.push({
          id: "health",
          label: "Health",
          navigateTo: firstHealthPage,
          containsCurrentPage: activeHealthPages.includes(currentPageId),
        });
      }
    } else {
      entries.push({
        id: pid,
        label: getPageNavTitle(pid),
        navigateTo: pid,
        containsCurrentPage: pid === currentPageId,
      });
    }
  }

  return entries;
}

export function Breadcrumbs({ pageId }: { pageId: PageId }) {
  const text = useInterfaceText();
  const navigate = useNavigate();
  const singlePageFlow = useSinglePageFlow();
  const { values } = useApplicationForm();
  const { reviewSubmitted, advisorApplicantFlow } = useApplicationSession();
  const [pendingCompletedPageId, setPendingCompletedPageId] =
    useState<PageId | null>(null);

  // Clear pending state when the page changes (the new page's index handles completion naturally)
  useEffect(() => {
    setPendingCompletedPageId(null);
  }, [pageId]);

  useEffect(() => {
    function handlePendingCompletion(event: Event) {
      const customEvent = event as CustomEvent<PageId | null>;
      setPendingCompletedPageId(customEvent.detail ?? null);
    }

    window.addEventListener(
      PENDING_BREADCRUMB_COMPLETION_EVENT,
      handlePendingCompletion,
    );

    return () => {
      window.removeEventListener(
        PENDING_BREADCRUMB_COMPLETION_EVENT,
        handlePendingCompletion,
      );
    };
  }, []);

  const activeSteps = getActiveProgressSteps(values, pageId);
  const activeStepIndex = getActiveProgressStepIndex(pageId, values);
  const currentStepConfig = activeSteps[activeStepIndex];

  const breadcrumbEntries = currentStepConfig
    ? getBreadcrumbEntries(currentStepConfig.pageIds, pageId)
    : [];

  if (breadcrumbEntries.length <= 1) {
    return null;
  }

  const currentEntryIndex = breadcrumbEntries.findIndex(
    (entry) => entry.containsCurrentPage,
  );

  return (
    <MuiBreadcrumbs
      aria-label={text('breadcrumbs')}
      separator={
        <ArrowRightRoundedIcon sx={{ fontSize: 16, display: "block" }} />
      }
      sx={{
        my: 1,
        "& .MuiBreadcrumbs-ol": {
          alignItems: "center",
        },
        "& .MuiBreadcrumbs-separator": {
          mx: 0.5,
          color: "text.disabled",
          cursor: "default",
          lineHeight: 1,
        },
      }}
    >
      {breadcrumbEntries.map((entry, index) => {
        const isCurrentEntry = index === currentEntryIndex;
        const isPendingCompletedEntry =
          pendingCompletedPageId === entry.navigateTo ||
          (entry.id === "health" &&
            pendingCompletedPageId !== null &&
            HEALTH_PAGE_IDS.includes(pendingCompletedPageId));
        const isCompleted =
          index < currentEntryIndex || isPendingCompletedEntry;
        const isClickable =
          isCompleted && !reviewSubmitted && !advisorApplicantFlow && !singlePageFlow?.navigationPending;

        return (
          <Box
            key={entry.id}
            component={isClickable ? ButtonBase : "span"}
            onClick={isClickable ? () => singlePageFlow ? singlePageFlow.goToSection(entry.navigateTo) : navigate(getPagePath(entry.navigateTo)) : undefined}
            aria-label={isClickable ? text('go-to-step', { label: entry.label }) : undefined}
            aria-current={isCurrentEntry ? "page" : undefined}
            data-completed={isCompleted ? "true" : undefined}
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 0.5,
              background: "none",
              border: "none",
              padding: 0,
            }}
          >
            <Typography
              variant="inherit"
              sx={{
                color:
                  isCompleted || isCurrentEntry ? "primary.dark" : "text.secondary",
              }}
            >
              {entry.label}
            </Typography>
            {isCompleted && (
              <CheckCircleRoundedIcon sx={{ fontSize: 16, color: "success.main" }} />
            )}
          </Box>
        );
      })}
    </MuiBreadcrumbs>
  );
}

export default function ProgressStep({
  pageId,
  children,
}: ProgressStepProps) {
  const navigate = useNavigate();
  const { values } = useApplicationForm();
  const { reviewSubmitted, advisorApplicantFlow } = useApplicationSession();
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up("md"));

  const activeSteps = getActiveProgressSteps(values, pageId);
  const activeStep = getActiveProgressStepIndex(pageId, values);

  return (
    <Box
      sx={{
        width: "100%",
        maxWidth: 1100,
        mx: "auto",
      }}
    >
      <Box
        sx={{
          display: isDesktop ? "grid" : "block",
          gridTemplateColumns: isDesktop
            ? {
                md: "240px minmax(0, 1fr)",
                lg: "300px minmax(0, 1fr)",
              }
            : undefined,
          columnGap: isDesktop ? { md: 6, lg: 3 } : undefined,
          alignItems: "flex-start",
        }}
      >
        <Box
          component="nav"
          aria-label="Main steps"
          sx={
            isDesktop
              ? { position: "sticky", top: 12, borderRadius: "24px" }
              : undefined
          }
        >
          <Stepper
            activeStep={activeStep}
            orientation="vertical"
            sx={
              !isDesktop
                ? {
                    "& .MuiStepConnector-line": {
                      display: "none",
                    },
                    "& .MuiStepContent-root": {
                      marginLeft: 0,
                      paddingLeft: 0,
                      paddingRight: 0,
                      borderLeft: "none",
                    },
                    "& .MuiStep-root": {
                      paddingLeft: 0,
                    },
                    "& .MuiStepButton-root": {
                      boxSizing: "border-box",
                      marginInline: 0,
                      paddingInline: 0,
                    },
                  }
                : undefined
            }
          >
            {activeSteps.map((step, index) => {
              const isActive = index === activeStep;
              const isCompleted = index < activeStep;
              // In advisor-applicant mode, only the application-review step and beyond
              // are accessible — earlier advisor-completed steps are locked.
              const isAdvisorLockedStep =
                advisorApplicantFlow &&
                step.id !== "application-review" &&
                step.id !== "esign-submit";
              const isClickable = isCompleted && !reviewSubmitted && !isAdvisorLockedStep;
              const label = (
                <Typography
                  variant="body1" component="span"
                  sx={{ fontWeight: isActive ? "fontWeightBold" : "fontWeightRegular", color: isActive ? "text.primary" : "text.secondary" }}
                >
                  {getProgressStepLabel(step)}
                </Typography>
              );

              return (
                <Step
                  key={step.id}
                  completed={isCompleted}
                  aria-current={isActive ? "step" : undefined}
                >
                  {isClickable ? (
                    <StepButton
                      onClick={() => {
                        const firstPage = step.pageIds[0];
                        if (firstPage) navigate(getPagePath(firstPage));
                      }}
                      aria-label={`Go to ${step.label}`}
                    >
                      {label}
                    </StepButton>
                  ) : (
                    <StepLabel>{label}</StepLabel>
                  )}
                  {!isDesktop && (
                    <StepContent>
                      {isActive && (
                        <Box sx={{ width: "100%", mt: 1 }}>{children}</Box>
                      )}
                    </StepContent>
                  )}
                </Step>
              );
            })}
          </Stepper>
        </Box>

        {isDesktop && <Box sx={{ minWidth: 0 }}>{children}</Box>}
      </Box>
    </Box>
  );
}
