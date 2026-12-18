import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Box, Stack, Step, StepLabel, Stepper, Typography } from "@mui/material";
import StepEditButton from "../navigation/StepEditButton";
import AppSnackbar from "../feedback/AppSnackbar";
import { getResolvedFormFlow } from "../../config/formFlow";
import { getActiveProgressSteps } from "../../config/progressSteps";
import { useApplicationForm } from "../../app/ApplicationFormContext";
import { useApplicationSession } from "../../app/ApplicationSessionContext";
import { SinglePageFlowContext } from "../../app/SinglePageFlowContext";
import { AssistantPageContext } from "../../app/AssistantPageContext";
import { FORM_PAGE_TRANSITION_MS, useFormPageHeight } from "../../app/formPageTransition";
import type { PageId } from "../../types";
import { requirementText } from '../../domain/requirementContent';

/** A persistent application embedded in the landing page. */
export default function SinglePageSections({ initialPageId = "membership", renderPage }: {
  initialPageId?: PageId;
  renderPage: (pageId: PageId) => ReactNode;
}) {
  const { values } = useApplicationForm();
  const { reviewSubmitted, advisorApplicantFlow } = useApplicationSession();
  const [pageId, setPageId] = useState(initialPageId);
  const reportPage = useContext(AssistantPageContext);
  useEffect(() => {
    reportPage?.(pageId);
    return () => reportPage?.(null);
  }, [pageId, reportPage]);
  const [furthestPageId, setFurthestPageId] = useState(initialPageId);
  const [sectionTransition, setSectionTransition] = useState<{ page: PageId; target: PageId; completed?: PageId } | null>(null);
  useEffect(() => {
    setPageId(initialPageId);
    setFurthestPageId(initialPageId);
    setSectionTransition(null);
  }, [initialPageId]);
  const [scrollTarget, setScrollTarget] = useState<PageId | null>(null);
  const [lastCompleted, setLastCompleted] = useState<Partial<Record<PageId, boolean>>>({});
  const sectionRefs = useRef(new Map<string, HTMLElement>());
  const [saving, setNavigationPending] = useState(false);
  const navigationPending = saving || sectionTransition !== null;
  const sections = useFormPageHeight(pageId, navigationPending);
  const [showProgressSaved, setShowProgressSaved] = useState(false);
  const flow = getResolvedFormFlow();
  const furthestIndex = Math.max(flow.indexOf(pageId), flow.indexOf(furthestPageId));
  const steps = getActiveProgressSteps(values, pageId);
  const activeStepIndex = steps.findIndex(step => step.pageIds.includes(pageId));
  const activeStepId = steps[activeStepIndex]?.id;
  useEffect(() => {
    if (!sectionTransition) return;
    const timer = window.setTimeout(() => {
      const { page, target, completed } = sectionTransition;
      setPageId(page);
      setScrollTarget(target);
      setFurthestPageId(page);
      if (completed) {
        setLastCompleted(previous => ({ ...previous, [completed]: true }));
        setShowProgressSaved(true);
      } else {
        // Editing reopens this checkpoint and its successors.
        const sectionFlow = getResolvedFormFlow();
        const index = sectionFlow.indexOf(page);
        setLastCompleted(previous => Object.fromEntries(Object.entries(previous).filter(([id]) => sectionFlow.indexOf(id as PageId) < index)));
      }
      setSectionTransition(null);
    }, FORM_PAGE_TRANSITION_MS);
    return () => window.clearTimeout(timer);
  }, [sectionTransition]);
  const goToSection = useCallback((next: PageId, target: PageId = next) => {
    const index = flow.indexOf(next);
    if (navigationPending || index < 0 || index > flow.indexOf(furthestPageId)) return;
    setSectionTransition({ page: next, target });
  }, [flow, furthestPageId, navigationPending]);

  const scrollTargetStepId = steps.find(step => step.pageIds.includes(scrollTarget ?? pageId))?.id ?? "receipt";

  useLayoutEffect(() => {
    if (navigationPending && activeStepId) {
      sectionRefs.current.get(activeStepId)?.scrollIntoView?.({ behavior: "instant", block: "start" });
    }
  }, [activeStepId, navigationPending]);

  useLayoutEffect(() => {
    if (!scrollTarget) return;
    const section = sectionRefs.current.get(scrollTargetStepId);
    section?.scrollIntoView({ behavior: "instant", block: "start" });
    section?.focus({ preventScroll: true });
  }, [pageId, scrollTarget, scrollTargetStepId]);

  const completeSection = useCallback((completed: PageId, next: PageId) => {
    setSectionTransition({ page: next, target: next, completed });
  }, []);

  return (
    <SinglePageFlowContext value={{ pageId, goToSection, completeSection, navigationPending, advancing: Boolean(sectionTransition?.completed), setNavigationPending }}>
      <AppSnackbar open={showProgressSaved} onClose={() => setShowProgressSaved(false)} message={requirementText('recovery.progress-saved')} severity="success" />
      <Box ref={sections} sx={{ width: "100%" }}>
        <Stepper orientation="vertical" activeStep={activeStepIndex} sx={{
          width: "100%", "& .MuiStepConnector-line": { display: "none" },
          "& .MuiStepLabel-root": { py: 2 },
          "& .MuiStepIcon-root.Mui-completed": { color: "success.main" },
        }}>
          {steps.map((step) => {
            const expanded = step.pageIds.includes(pageId);
            const completed = !expanded && step.pageIds.every(id => lastCompleted[id] || (flow.indexOf(id) >= 0 && flow.indexOf(id) < furthestIndex));
            const reachedPages = step.pageIds.filter(id => flow.indexOf(id) >= 0 && flow.indexOf(id) <= furthestIndex);
            const lastCompletedPage = [...step.pageIds].reverse().find(id => lastCompleted[id] || (flow.indexOf(id) >= 0 && flow.indexOf(id) < furthestIndex));
            const editPage = lastCompletedPage ?? reachedPages.at(-1);
            return (
              <Step key={step.id} completed={completed}>
                <Box component="section" ref={(element: HTMLElement | null) => {
                  if (element) sectionRefs.current.set(step.id, element);
                  else sectionRefs.current.delete(step.id);
                }} tabIndex={-1} aria-label={step.label} data-single-page-step={step.id}
                  sx={{ scrollMarginTop: "120px", outline: "none" }}>
                  <StepLabel>
                    <Stack direction="row" alignItems="center" spacing={2}>
                      <Typography variant="body1" component="span" sx={{
                        flex: 1, fontWeight: expanded ? "fontWeightBold" : "fontWeightRegular",
                        color: expanded ? "text.primary" : "text.secondary",
                      }}>{step.label}</Typography>
                      {!expanded && editPage && !reviewSubmitted && !advisorApplicantFlow && (
                        <StepEditButton label={step.label} disabled={navigationPending} onClick={() => goToSection(editPage)} />
                      )}
                    </Stack>
                  </StepLabel>
                  {expanded && renderPage(pageId)}
                </Box>
              </Step>
            );
          })}
        </Stepper>
        {pageId === "receipt" && <Box ref={(element: HTMLElement | null) => {
          if (element) sectionRefs.current.set("receipt", element);
        }} tabIndex={-1} sx={{ scrollMarginTop: "120px" }}>{renderPage("receipt")}</Box>}
      </Box>
    </SinglePageFlowContext>
  );
}
