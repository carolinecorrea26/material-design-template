import { completePrototypeQdOutcomes } from '../domain/prototypeQdOutcomes';
import { prepareMockMembershipHandoff } from '../services/membershipLookupService';
import { advanceApplicationWorkflow } from '../services/applicantSaveService';
import { portalDatabaseEnabled } from '../services/portalClient';
import { getPrototypeLibrary } from "../domain/prototypeLibrary";
import FormFieldDefinitions from '../components/forms/FormFieldDefinitions';
import InlineContentLinks from "../components/content/InlineContentLinks";
import { applicantHasSelectedCategory } from '../config/flowGates';
import { configuredHealthQuestionnaire } from "../domain/configuredHealthQuestionnaire";
import { attachPageAnalytics, emitPageAnalytics } from "../analytics/runtime";
import { installedAnalyticsTags } from "../analytics/effectiveTags";
import { resolveSiteId } from "../data/activeSite";
import { getFormTemplate } from "../config/template/resolveTemplate";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Alert, Box } from "@mui/material";
import { keyframes } from "@mui/material/styles";
import { useForm, type FieldErrors } from "react-hook-form";
import { useNavigate, useLocation } from "react-router-dom";
import type { PageId } from "../types";
import { getClientPageFields } from "../config/clientFields/getClientPageFields";
import {
  getResolvedFormFlow,
  getNextFormPageId,
  getPreviousFormPageId,
} from "../config/formFlow";
import { getConfiguredPages, getPagePath, getPageInfoNote, getPageSubhead, getPageTitle } from "../config/pages";
import { getPageSections } from "../config/pageSections";
import type { PageSectionConfig } from "../config/pageSections/types";
import { resolveVisibilityCondition } from "../config/conditions";
import type { FieldDefinition } from "../config/fields/types";
import {
  type ApplicationFormValues,
  useApplicationForm,
} from "./ApplicationFormContext";
import { isApplicantApplying } from "../utils/applicantVisibility";
import PageShell from "../components/layout/PageShell";
import PageHeader from "../components/layout/PageHeader";
import { HeadingScope } from "../components/layout/SectionHeading";
import FormShell from "../components/layout/FormShell";
import PageNav from "../components/navigation/PageNav";
import ProgressStep, {
  Breadcrumbs,
} from "../components/navigation/ProgressStep";
import { getActiveProgressStepIndex } from "../config/progressSteps";
import { generateFormDataUpToPage, getDefaultValueForField as getFixtureValueForField } from "../dev/utils/generateFormData";
import { useApplicationSession } from "./ApplicationSessionContext";
import { useSinglePageFlow } from "./SinglePageFlowContext";
import { usePendingFormLocation } from "./formPageTransition";

import PageTransitionSkeleton from "../components/feedback/PageTransitionSkeleton";
import ProgressSavedSnackbar from "../components/feedback/ProgressSavedSnackbar";
import PageAlert from "../components/feedback/PageAlert";
import { applicationRecovery } from '../content/applicationRecovery';
import { requirementValidationMessage } from '../domain/requirementValidations';

type FormRouteFieldValue = string | boolean | string[];
type FormRoutePageFormValues = Record<string, FormRouteFieldValue>;

const revealForm = keyframes({
  from: { opacity: 0.45 },
  to: { opacity: 1 },
});

export type FormRoutePageValues = ApplicationFormValues;

export type FormRouteRenderProps = {
  navigationPending: boolean;
  showingPageLoader: boolean;
  pageError?: string;
  control: ReturnType<typeof useForm<FormRoutePageFormValues>>["control"];
  errors: ReturnType<
    typeof useForm<FormRoutePageFormValues>
  >["formState"]["errors"];
  watchedValues: FormRoutePageValues;
  allFields: ReturnType<typeof getClientPageFields>;
  pageSections: ReturnType<typeof getPageSections>;
  setValue: ReturnType<typeof useForm<FormRoutePageFormValues>>["setValue"];
  trigger: ReturnType<typeof useForm<FormRoutePageFormValues>>["trigger"];
};

export type BeforeNextContext = {
  values: FormRoutePageValues;
  continueNavigation: () => void;
};

type DevFillContext = {
  currentValues: FormRoutePageValues;
  currentFields: FieldDefinition[];
  setValue: ReturnType<typeof useForm<FormRoutePageFormValues>>["setValue"];
  setPageValues: ReturnType<typeof useApplicationForm>["setPageValues"];
};

type FormRoutePageProps = {
  pageId: PageId;
  title?: ReactNode;
  subhead?: ReactNode;
  formMaxWidth?: number | string;
  /** Full-width presentation above the padded form body, within the shared surface. */
  formHeader?: ReactNode;
  noTitle?: boolean;
  hideActions?: boolean;
  hideNextButton?: boolean | ((values: FormRoutePageValues) => boolean);
  disableNextButton?: boolean | ((values: FormRoutePageValues) => boolean);
  help?: ReactNode | ((props: FormRouteRenderProps) => ReactNode);
  children: ReactNode | ((props: FormRouteRenderProps) => ReactNode);
  validate?: (values: FormRoutePageValues) => string | undefined;
  defaultValueOverrides?: FormRoutePageFormValues;
  prepareSubmitValues?: (values: FormRoutePageValues) => FormRoutePageValues;
  devFillFields?: (currentValues: FormRoutePageValues) => FieldDefinition[];
  /** Explicitly rendered policy fields participate in restoration, validation and dev fill. */
  runtimeFields?: (currentValues: FormRoutePageValues) => FieldDefinition[];
  onDevFill?: (context: DevFillContext) => void;
  onBeforeNext?: (context: BeforeNextContext) => boolean;
  resolveNextPageId?: (values: FormRoutePageValues) => PageId | null;
};

/** Restore configured repeatable records alongside scalar field defaults. */
export function getPageCollectionDefaults(pageId: PageId, values: Record<string, unknown>): FormRoutePageFormValues {
  const library = getPrototypeLibrary();
  const healthCollections = library && ["health-tele", "health-di-supp", "health-cir"].includes(pageId)
    ? (["member", "spouse"] as const).flatMap(applicant => configuredHealthQuestionnaire(library.site, pageId, applicant, values).items.filter(item => item.repeated).map(item => item.collection))
    : [];
  const names = new Set([
    ...getPageSections(pageId).flatMap(section => section.collectionName ? [section.collectionName] : []),
    ...Object.values(getPrototypeLibrary()?.fieldCollections ?? {}).filter(collection => collection.pageKey === pageId).map(collection => collection.name),
    ...healthCollections,
  ]);
  return Object.fromEntries([...names].flatMap(name => Array.isArray(values[name]) ? [[name, values[name]]] : [])) as FormRoutePageFormValues;
}

function getDefaultValueForField(field: FieldDefinition): FormRouteFieldValue {
  if (field.defaultValue !== undefined) return field.defaultValue;
  if (field.inputType === "checkbox") {
    return false;
  }

  if (
    field.inputType === "checkbox-group" ||
    field.inputType === "multi-select"
  ) {
    return [];
  }

  return "";
}

function getStoredFieldValue(
  value: ApplicationFormValues[string] | undefined,
): FormRouteFieldValue | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (
    typeof value === "string" ||
    typeof value === "boolean" ||
    (Array.isArray(value) && value.every((entry) => typeof entry === "string"))
  ) {
    return value;
  }

  return undefined;
}

function getMergedPageFields(
  pageId: PageId,
  values: FormRoutePageValues,
  devFillFields?: (currentValues: FormRoutePageValues) => FieldDefinition[],
  runtimeFields?: (currentValues: FormRoutePageValues) => FieldDefinition[],
) {
  return [
    ...getClientPageFields(pageId, values),
    ...(runtimeFields?.(values) ?? []),
    ...(devFillFields?.(values) ?? []).filter(f => { const library = getPrototypeLibrary(); if (!library) return true; const captured = library.site.configuration.pages.find(p => p.key === pageId)?.fields.find(field => field.key === f.id); return captured ? captured.included : f.id.startsWith("payment-method:") || f.id.startsWith("payment-frequency:"); }),
  ].filter(
    (field, index, fields) =>
      fields.findIndex((entry) => entry.id === field.id) === index,
  );
}

export function isSectionVisible(
  section: PageSectionConfig,
  values: FormRoutePageValues,
): boolean {
  const resolvedFlow = getResolvedFormFlow();
  const coverageIndex = resolvedFlow.indexOf("coverage");
  const sectionPageIndex = resolvedFlow.indexOf(section.pageId);
  const useApplicantCoverageGate =
    sectionPageIndex >= coverageIndex && coverageIndex !== -1;

  if (
    useApplicantCoverageGate &&
    section.applicantParticipation !== 'always' &&
    section.applicant &&
    !isApplicantApplying(section.applicant, values)
  ) {
    return false;
  }

  if (section.coverageCategories?.length && !applicantHasSelectedCategory(values, section.applicant ?? 'self', section.coverageCategories)) return false;
  return resolveVisibilityCondition(section, values);
}

function getDevValue(field: FieldDefinition): FormRouteFieldValue {
  if (field.id === "dependents") return [];
  if (field.id.includes("-onset")) return "01/2020";
  if (field.id.startsWith("payment-method:")) return "bill-me";
  if (field.id.startsWith("payment-frequency:")) return "monthly";
  if (field.id === "payment-routing-number") return "021000021";
  if (field.id === "payment-account-number") return "123456789";
  if (field.id === "payment-account-type") return "checking";
  if (field.id === "bank-authorization") return true;
  if (field.format === "currency") return "$5,000";
  if (field.format === "percent") return "50";
  if (field.inputType === "checkbox") return true;
  if (field.inputType === "checkbox-group") {
    return field.options?.[0]?.value ? [field.options[0].value] : [];
  }
  if (field.inputType === "multi-select") {
    return field.options?.[0]?.value ? [field.options[0].value] : [];
  }
  if (
    field.inputType === "radio" ||
    field.inputType === "dropdown" ||
    field.inputType === "searchable-select"
  ) {
    return field.options?.[0]?.value ?? "";
  }
  if (field.inputType === "date") return "1990-01-01";
  if (field.inputType === "number") {
    const fixture = getFixtureValueForField(field);
    return fixture === "" ? "100" : String(fixture);
  }
  if (field.format === "ssn") return "123-45-6789";
  if (field.format === "email" || field.id.toLowerCase().includes("email"))
    return "test@example.com";
  if (field.format === "phone" || field.id.toLowerCase().includes("phone"))
    return "(555) 123-4567";
  if (field.id.toLowerCase().includes("zip")) return "10001";
  if (field.id.toLowerCase().includes("state")) return "NY";
  return "Test";
}

function emitProgressSnapshot(values: FormRoutePageValues) {
  window.dispatchEvent(
    new CustomEvent<FormRoutePageValues>("form:progresssnapshot", {
      detail: values,
    }),
  );
}

export default function FormRoutePage({
  pageId,
  title,
  subhead,
  formMaxWidth,
  formHeader,
  noTitle,
  hideActions,
  hideNextButton,
  disableNextButton,
  help,
  children,
  validate,
  defaultValueOverrides,
  prepareSubmitValues,
  devFillFields,
  runtimeFields,
  onDevFill,
  onBeforeNext,
  resolveNextPageId,
}: FormRoutePageProps) {
  const analyticsRoot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!analyticsRoot.current) return;
    const siteKey = resolveSiteId();
    return attachPageAnalytics(analyticsRoot.current, pageId, { siteKey, template: getFormTemplate(), revision: getPrototypeLibrary(siteKey)?.revision ?? "prototype" }, installedAnalyticsTags(siteKey));
  }, [pageId]);
  const navigate = useNavigate();
  const location = useLocation();
  const pendingLocation = usePendingFormLocation();
  const { values, setPageValues, saveApplication, getApplicationGeneration } = useApplicationForm();
  const applicationGeneration = getApplicationGeneration?.();
  const { reviewSubmitted, markReviewSubmitted } = useApplicationSession();
  const singlePageFlow = useSinglePageFlow();
  const isSinglePage = Boolean(singlePageFlow);
  const [isSaving, setIsSaving] = useState(false);
  const formSurface = useRef<HTMLDivElement>(null);
  const routePending = !isSinglePage && !!pendingLocation;
  const showSkeleton = isSaving || !!singlePageFlow?.navigationPending || routePending;

  useLayoutEffect(() => {
    if (showSkeleton && !isSinglePage) window.scrollTo({ top: 0, behavior: "instant" });
  }, [isSinglePage, showSkeleton]);

  useLayoutEffect(() => {
    const surface = formSurface.current;
    if (!surface || showSkeleton) return;

    // Keep the outgoing layout while fields and saved values update behind the loader.
    const rememberHeight = () => surface.style.setProperty("--form-page-height", `${surface.getBoundingClientRect().height}px`);
    rememberHeight();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(rememberHeight);
    observer.observe(surface);
    return () => observer.disconnect();
  }, [showSkeleton]);

  const [showProgressSaved, setShowProgressSaved] = useState(false);

  useEffect(() => {
    if ((location.state as Record<string, unknown>)?.showProgressSaved) {
      setShowProgressSaved(true);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location, navigate]);

  const initialFields = getMergedPageFields(pageId, values, devFillFields, runtimeFields);
  const defaultValueOverridesRef = useRef(defaultValueOverrides);
  defaultValueOverridesRef.current = defaultValueOverrides;

  const defaultValues = initialFields.reduce<FormRoutePageFormValues>(
    (acc, field) => {
      acc[field.id] =
        defaultValueOverrides?.[field.id] ??
        getStoredFieldValue(values[field.id]) ??
        getDefaultValueForField(field);
      return acc;
    },
    getPageCollectionDefaults(pageId, values),
  );

  const {
    control,
    handleSubmit,
    watch,
    getValues,
    setValue,
    trigger,
    reset,
    subscribe,
    formState: { errors, isSubmitting },
  } = useForm<FormRoutePageFormValues>({
    defaultValues,
  });
  const showNextSpinner = isSubmitting || isSaving || Boolean(isSinglePage
    ? singlePageFlow?.advancing
    : pendingLocation?.state?.showProgressSaved);

  const watchedValues = { ...values, ...watch() };

  const watchRef = useRef(watch);
  watchRef.current = watch;
  const setPageValuesRef = useRef(setPageValues);
  setPageValuesRef.current = setPageValues;
  const hasExplicitlySavedRef = useRef(false);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    let draftGeneration = getApplicationGeneration?.();
    const unsubscribe = subscribe({
      formState: { values: true },
      callback: ({ type }) => {
        const currentGeneration = getApplicationGeneration?.();
        if (type === "change" && draftGeneration !== currentGeneration) {
          draftGeneration = currentGeneration;
          hasExplicitlySavedRef.current = false;
        }
      },
    });
    return () => {
      mountedRef.current = false;
      unsubscribe();
      if (!hasExplicitlySavedRef.current && draftGeneration === getApplicationGeneration?.()) {
        setPageValuesRef.current(watchRef.current());
      }
    };
  }, [getApplicationGeneration, subscribe]);

  const allFields = getMergedPageFields(pageId, watchedValues, devFillFields, runtimeFields);
  const runtimeFieldsRef = useRef(runtimeFields);
  runtimeFieldsRef.current = runtimeFields;
  const devFillFieldsRef = useRef(devFillFields);
  devFillFieldsRef.current = devFillFields;
  const pageSections = getPageSections(pageId);

  useEffect(() => {
    const fields = getMergedPageFields(pageId, values, devFillFieldsRef.current, runtimeFieldsRef.current);

    const restoredValues = fields.reduce<FormRoutePageFormValues>(
      (acc, field) => {
        acc[field.id] =
          defaultValueOverridesRef.current?.[field.id] ??
          getStoredFieldValue(values[field.id]) ??
          getDefaultValueForField(field);
        return acc;
      },
      getPageCollectionDefaults(pageId, values),
    );

    reset(restoredValues);
  }, [pageId, reset, values]);

  // Newly applicable controls receive their configured defaults too. Retained
  // answers (including an explicitly cleared value) always take precedence.
  const configuredFieldDefaults = JSON.stringify(Object.fromEntries(allFields.flatMap(field =>
    field.defaultValue !== undefined ? [[field.id, field.defaultValue]] : [])));
  useEffect(() => {
    for (const [id, value] of Object.entries(JSON.parse(configuredFieldDefaults) as FormRoutePageFormValues)) {
      if (getValues(id) === undefined) setValue(id, value);
    }
  }, [configuredFieldDefaults, getValues, setValue]);

  useEffect(() => {
    function handleDevFillForm() {
      const formDataUpToPage = generateFormDataUpToPage(pageId, structuredClone(values));

      const currentValues = {
        ...formDataUpToPage,
        ...getValues(),
      };

      const currentFields = getMergedPageFields(
        pageId,
        currentValues,
        devFillFields,
        runtimeFields,
      );

      const devFilledValues = currentFields.reduce<FormRoutePageFormValues>(
        (acc, field) => {
          acc[field.id] = getDevValue(field);
          return acc;
        },
        {},
      );

      setPageValuesRef.current({
        ...formDataUpToPage,
        ...devFilledValues,
      });

      currentFields.forEach((field) => {
        setValue(field.id, devFilledValues[field.id], {
          shouldDirty: true,
          shouldTouch: true,
          shouldValidate: false,
        });
      });

      onDevFill?.({
        currentValues: {
          ...currentValues,
          ...devFilledValues,
        },
        currentFields,
        setValue,
        setPageValues: setPageValuesRef.current,
      });
    }

    window.addEventListener("devtools:fillform", handleDevFillForm);

    return () =>
      window.removeEventListener("devtools:fillform", handleDevFillForm);
  }, [devFillFields, getValues, onDevFill, pageId, runtimeFields, setValue, values]);

  const [pageError, setPageError] = useState<string | undefined>();

  const scrollToFirstError = useCallback(() => {
    requestAnimationFrame(() => {
      const firstErrorField = document.querySelector(
        '[aria-invalid="true"], .Mui-error input, .Mui-error textarea, .Mui-error .MuiSelect-select',
      );

      if (firstErrorField) {
        firstErrorField.scrollIntoView({ behavior: "smooth", block: "center" });
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }, []);

  const continueToNextPage = useCallback(
    (nextNavigationValues: FormRoutePageValues) => {
      const resolvedNextPageId = resolveNextPageId?.(nextNavigationValues);
      const nextPageId =
        resolvedNextPageId === undefined
          ? getNextFormPageId(pageId, nextNavigationValues)
          : resolvedNextPageId;

      const destination =
        nextPageId ?? (pageId === "payment" ? "receipt" : null);
      if (!destination) return;

      emitProgressSnapshot(nextNavigationValues);
      if (singlePageFlow) {
        singlePageFlow.completeSection(pageId, destination);
      } else {
        navigate(getPagePath(destination), { flushSync: true, state: { showProgressSaved: true } });
      }
    },
    [navigate, pageId, resolveNextPageId, singlePageFlow],
  );

  function analyticsEvent(event: "submit" | "validation-failed") {
    const siteKey = resolveSiteId();
    emitPageAnalytics(pageId, event, { siteKey, template: getFormTemplate(), revision: getPrototypeLibrary(siteKey)?.revision ?? "prototype" }, installedAnalyticsTags(siteKey));
  }
  async function onSubmit(formValues: FormRoutePageValues) {
    const isCurrentApplication = () => applicationGeneration === getApplicationGeneration?.();
    const canContinue = () => mountedRef.current && isCurrentApplication();
    if (showSkeleton || !canContinue()) return;
    const submittedValues = { ...values, ...formValues };
    const nextNavigationValues = completePrototypeQdOutcomes(prepareSubmitValues?.(submittedValues) ?? submittedValues, undefined, pageId);

    const validationError = validate?.(nextNavigationValues);

    if (validationError) {
      analyticsEvent("validation-failed");
      setPageError(validationError);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    analyticsEvent("submit");
    setPageError(undefined);
    setIsSaving(true);
    singlePageFlow?.setNavigationPending(true);
    try {
      if (!portalDatabaseEnabled && (pageId === 'membership' || pageId === 'eligibility' || pageId === 'review')) {
        const siteKey = resolveSiteId();
        const recipient = getPrototypeLibrary(siteKey)?.client.applicantExperience?.membershipLookup?.submissionRecipient;
        if (recipient) Object.assign(nextNavigationValues, await prepareMockMembershipHandoff(siteKey, recipient, nextNavigationValues));
      }
      if (!canContinue()) return;
      if (!(portalDatabaseEnabled && pageId === 'docusign') && getConfiguredPages().find(page => page.id === pageId)?.saveProgress !== false) await saveApplication?.(nextNavigationValues, pageId === 'membership' || pageId === 'coverage' || pageId === 'review' ? pageId : undefined);
      if (!canContinue()) return;
      if (pageId === 'docusign') {
        const submission = await advanceApplicationWorkflow(resolveSiteId(), 'complete-signing');
        if (!canContinue()) return;
        if (submission?.applicationNumber) nextNavigationValues['mock-submission-id'] = submission.applicationNumber;
      }
      setPageValues(nextNavigationValues);
      hasExplicitlySavedRef.current = true;

      if (pageId === "review") {
        markReviewSubmitted();
      }

      const shouldContinue = onBeforeNext?.({
        values: nextNavigationValues,
        continueNavigation: () => {
          if (canContinue()) continueToNextPage(nextNavigationValues);
        },
      });

      // Synchronous hooks can deliberately start a fresh draft before advancing.
      if (shouldContinue !== false) continueToNextPage(nextNavigationValues);
    } catch {
      if (canContinue()) setPageError(applicationRecovery['technical-error'].message);
    } finally {
      if (mountedRef.current) setIsSaving(false);
      if (isCurrentApplication()) singlePageFlow?.setNavigationPending(false);
    }
  }

  function onFormError(fieldErrors: FieldErrors<FormRoutePageValues>) {
    analyticsEvent("validation-failed");
    setPageError(requirementValidationMessage('form-validation-summary'));

    if (Object.keys(fieldErrors).length > 0) {
      scrollToFirstError();
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function handleBack() {
    if (isSubmitting || showSkeleton) return;
    const previousPageId = getPreviousFormPageId(pageId, watchedValues);

    if (previousPageId) {
      const previousNavigationValues = {
        ...values,
        ...getValues(),
      };

      setPageValues(previousNavigationValues);
      hasExplicitlySavedRef.current = true;

      emitProgressSnapshot(previousNavigationValues);
      if (singlePageFlow) {
        singlePageFlow.goToSection(previousPageId);
      } else {
        navigate(getPagePath(previousPageId), { flushSync: true });
      }
    }
  }

  const renderProps: FormRouteRenderProps = {
    navigationPending: isSubmitting || showSkeleton,
    showingPageLoader: showSkeleton,
    pageError,
    control,
    errors,
    watchedValues,
    allFields,
    pageSections,
    setValue,
    trigger,
  };

  const renderedHelp = typeof help === "function" ? help(renderProps) : help;

  const activeProgressStepIndex = getActiveProgressStepIndex(pageId, values);
  const hasMainSteps = !isSinglePage && activeProgressStepIndex >= 0;

  const resolvedTitle = title ?? getPageTitle(pageId);
  const resolvedSubhead = subhead ?? getPageSubhead(pageId);
  const resolvedInfoNote = getPageInfoNote(pageId);

  // After review is submitted, disable back navigation on post-review pages
  const flow = getResolvedFormFlow();
  const reviewIndex = flow.indexOf("review");
  const currentIndex = flow.indexOf(pageId);
  const isAfterReview =
    reviewSubmitted && reviewIndex !== -1 && currentIndex > reviewIndex;

  const formPageElement = (
    <PageShell
      title={resolvedTitle}
      maxWidth={hasMainSteps || isSinglePage ? "100%" : formMaxWidth}
      noTitle
      actions={undefined}
    >
      <FormFieldDefinitions fields={allFields}>
      <Box ref={analyticsRoot} data-analytics-page={pageId}>
        <FormShell
          sx={{
            ...(formHeader ? { p: 0, overflow: "hidden" } : {}),
            mb: hasMainSteps ? 1 : 0,
          }}
        >
          <Box ref={formSurface} sx={{
            display: "flow-root",
            position: "relative",
            ...(showSkeleton
              ? { minHeight: "var(--form-page-height, 0px)", overflow: "clip" }
              : { "@media (prefers-reduced-motion: no-preference)": { animation: `${revealForm} 180ms ease-out` } }),
          }}>
            <Box inert={showSkeleton} sx={showSkeleton
              ? { position: "absolute", inset: "0 0 auto", visibility: "hidden", opacity: 0 }
              : undefined}>
              {formHeader}
              <Box sx={formHeader ? { p: { xs: 2, sm: 3 } } : undefined}>
                {(hasMainSteps || isSinglePage) && (
                  <Box sx={{ mb: 1.5 }}>
                    <Breadcrumbs pageId={pageId} />
                  </Box>
                )}
                {!noTitle && (
                  <PageHeader
                    title={resolvedTitle}
                    headingLevel={isSinglePage ? 2 : 1}
                    subhead={resolvedSubhead}
                    onBack={
                      !isSubmitting && !isAfterReview &&
                      getPreviousFormPageId(pageId, watchedValues)
                        ? handleBack
                        : undefined
                    }
                    help={renderedHelp}
                  />
                )}
                {resolvedInfoNote && (
                  <Box sx={{ mb: 2 }}>
                    <Alert severity="info" sx={{ width: "100%", whiteSpace: "pre-line" }}>
                      <InlineContentLinks text={resolvedInfoNote} />
                    </Alert>
                  </Box>
                )}
                <PageAlert severity="error" message={pageError} />
                <form
                  id={`${pageId}-form`}
                  noValidate
                  onSubmit={handleSubmit(onSubmit, onFormError)}
                >
                  <HeadingScope level={isSinglePage ? 3 : 2}>
                    {typeof children === "function" ? children(renderProps) : children}
                  </HeadingScope>
                </form>
              </Box>
            </Box>
            {showSkeleton && <PageTransitionSkeleton />}
            {(!showSkeleton || showNextSpinner) && !hideActions &&
              !(typeof hideNextButton === "function"
                ? hideNextButton(watchedValues)
                : hideNextButton) && (
                <PageNav
                  formId={`${pageId}-form`}
                  isTransitioning={showNextSpinner}
                  disabled={typeof disableNextButton === "function"
                    ? disableNextButton(watchedValues)
                    : Boolean(disableNextButton)}
                />
              )}
          </Box>
        </FormShell>
      </Box>
      </FormFieldDefinitions>
    </PageShell>
  );

  return (
    <>
      <ProgressSavedSnackbar
        open={showProgressSaved}
        onClose={() => setShowProgressSaved(false)}
      />

      {hasMainSteps ? (
        <ProgressStep pageId={pageId}>{formPageElement}</ProgressStep>
      ) : (
        formPageElement
      )}
    </>
  );
}
