import { riderDescription } from '../../domain/riderDescription';
import { requirementText } from "../../domain/requirementContent";
import { combineRateDisplays, rateDisplayForAmount } from '../../domain/rateDisplay';
import { resolveSiteId } from "../../data/activeSite";
import { orderCoveragePresentation } from "../../domain/coveragePresentation";
import { activeFirstCoverageCategory, activeFeaturedProduct } from "../../config/client/coverageProductScope";
import { coverageLinkUnavailableMessage } from "../../content/interactionLabels";
import { fieldValidationChecks } from "../../utils/fieldValidation";
import { getSurfaceFields, getSurfaceField } from "../../config/fields/storedSurfaces";
import { getPrototypeLibrary, type PrototypeLibrary } from "../../domain/prototypeLibrary";
import { usePrototypeRates } from "../usePrototypeRates";
import { getQuoteRequirements } from "../../config/fields/homeQuoteFields";
import { useForm, useWatch } from "react-hook-form";
import FieldRenderer from "../../components/forms/FieldRenderer";
import { resolveApplicationCoverage, validateApplicationCoverages } from "../../domain/coverageRuntime";
import { numericFact } from "../../utils/applicantFacts";
import { useEffect, useMemo, useRef, useState } from "react";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import {
  Alert,
  Box,
  Button,
  // Checkbox,
  // Chip,
  Divider,
  // InputLabel,
  // MenuItem,
  // Select,
  Stack,
  Typography,
} from "@mui/material";
import { useNavigate } from "react-router-dom";
import AppDrawer from "../../components/layout/AppDrawer";
import CoverageCategorySelector from "../../components/coverage/CoverageCategorySelector";
import SectionDivider from "../../components/layout/SectionDivider";
import CategoryHeader from "../../components/layout/CategoryHeader";
import PageHeader from "../../components/layout/PageHeader";
import RateFrequencyControl from "../../components/coverage/RateFrequencyControl";
import EligibilityFields, {
  type EligibilityValues,
  validateEligibility,
} from "../../components/forms/EligibilityFields";
import { quoteEligibilityPresentation } from "./quoteEligibilityPresentation";
import EstimatorProductCard from "../sections/ConfiguredEstimatorProductCard";
import EmptyState from "../../components/feedback/EmptyState";
import TotalCostSummary, {
  type TotalCostSummaryItem,
} from "../sections/ConfiguredTotalCostSummary";
import {
  getCoverageCategories,
  getCoverageCategorySectionLabel,
} from "../../config/coverageCategories";
import type {
  CoverageApplicantId,
  CoverageCategoryId,
  CoverageDefinition,
} from "../../config/coverages/types";
import {
  // getBenefitAmountLabel,
} from "../../config/coverageConstants";
import { getActiveClient } from "../../config/client/getActiveClient";
import { getActiveClientCoverages } from "../../config/client/getActiveClientCoverages";
import type { EstimatedRateFrequency } from "../../config/clients/types";
import { getPagePath } from "../../config/pages";
import { sectionLabels } from "../../config/pageSections";
import FieldGrid from '../../components/layout/FieldGrid';
import { useApplicationForm, type ApplicationFormValues } from "../ApplicationFormContext";
import { useStartApplication } from "../useStartApplication";
import {
  executeQuoteApplyTransition,
} from "../../config/applicationTransitions";
import { applicationRiderOptions, reconcileApplicationRiders } from "../../domain/applicationRiders";
import { productMonthlyPremium, quoteRiders } from "../../domain/pricing";
import { getDisplayedPremium } from "../../utils/coverageDisplay";
import { evaluateConditionDefinition } from "../../config/conditions/evaluateConditions";
import { withRequirementFields } from "../../domain/requirementFields";
import { quoteFollowUps } from "./quoteFollowUps";

type EstimateGender = "male" | "female" | "";
type EstimateYesNo = "yes" | "no" | "";
const emptyPreviewAnswers: ApplicationFormValues = {};

const INLINE_STEP_COPY = [
  {
    title: requirementText("home.quote.about-you"),
    subhead:
      requirementText("home.quote.tell-us-a-little-about-yourself-to-see-the-coverage-available-to-you"),
  },
  {
    title: requirementText("home.quote.coverage-needs"),
    subhead: requirementText("home.quote.choose-the-coverage-you-d-like-included-in-your-estimate"),
  },
  {
    title: requirementText("home.quote.your-quote"),
    subhead:
      requirementText("home.quote.review-your-coverage-options-and-estimated-rates-then-continue-when-you-re-ready"),
  },
] as const;

export type QuoteCalculatorInitialValues = {
  birthday: string;
  zipCode: string;
  state: string;
};

type QuoteCalculatorProps = {
  open: boolean;
  onClose: () => void;
  title?: string;
  previewLibrary?: PrototypeLibrary;
  /** Keep the existing drawer by default; homepage variants can render the
   * same calculator state and business logic directly in the page. */
  displayMode?: "drawer" | "inline";
  /**
   * When provided, DOB/ZIP/State fields are shown inside the calculator
   * (Membership page trigger). When omitted, those fields are not shown
   * (Homepage trigger — they were collected on the card already and passed
   * via initialEligibility).
   */
  collectEligibility?: boolean;
  /**
   * Pre-filled eligibility values from the homepage card. Only used when
   * collectEligibility is false (i.e. values already collected externally).
   */
  initialEligibility?: QuoteCalculatorInitialValues;
};

export default function QuoteCalculator({
  open,
  onClose,
  title = requirementText("home.quote.how-much-does-it-cost"),
  collectEligibility = false,
  initialEligibility,
  displayMode = "drawer",
  previewLibrary,
}: QuoteCalculatorProps) {
  const navigate = useNavigate();
  const application = useApplicationForm();
  const values = previewLibrary ? emptyPreviewAnswers : application.values;
  const startApplication = useStartApplication();
  const library = previewLibrary ?? getPrototypeLibrary();
  const quoteOptions = { purpose: 'quote' as const, library: previewLibrary };
  const activeClient = useMemo(() => previewLibrary?.client ?? getActiveClient(), [previewLibrary]);
  const coverages = useMemo(() => previewLibrary?.products ?? getActiveClientCoverages(), [previewLibrary]);
  const ordered = useMemo(() => {
    if (previewLibrary) return orderCoveragePresentation(coverages, activeClient.coverages);
    const siteKey = resolveSiteId();
    return orderCoveragePresentation(coverages, activeClient.coverages, activeFeaturedProduct(siteKey), activeFirstCoverageCategory(siteKey));
  }, [coverages, activeClient, previewLibrary]);
  const availableCategories = useMemo(
    () =>
      ordered.categories.map(id => getCoverageCategories(activeClient.coverages.categoryNames).find(category => category.id === id)!).filter((category) =>
        coverages.some((coverage) => coverage.categoryId === category.id),
      ),
    [ordered, coverages, activeClient],
  );
  const singleAvailableCategory =
    availableCategories.length === 1 ? availableCategories[0] : null;
  const rateDisplayConfig = activeClient.coverages.estimatedRateDisplay;
  const showRateFrequencyToggle =
    rateDisplayConfig?.showFrequencyToggle === true;
  const defaultRateFrequency: EstimatedRateFrequency =
    rateDisplayConfig?.defaultFrequency ?? "monthly";
  const [rateFrequency, setRateFrequency] =
    useState<EstimatedRateFrequency>(defaultRateFrequency);
  const eligibilityPresentation = quoteEligibilityPresentation(library);

  // ── Eligibility fields (only shown when collectEligibility=true) ──────────
  const [eligibilityValues, setEligibilityValues] = useState<EligibilityValues>(
    {
      birthday: initialEligibility?.birthday ?? String(values["birth-date"] ?? ""),
      zipCode: initialEligibility?.zipCode ?? String(values["zip-postal-code"] ?? ""),
      state: initialEligibility?.state ?? String(values["state-province"] ?? ""),
    },
  );
  const [eligibilityAttempted, setEligibilityAttempted] = useState(false);
  const [eligibilityError, setEligibilityError] = useState("");
  const [inlineStep, setInlineStep] = useState(0);
  const [categoryAttempted, setCategoryAttempted] = useState(false);

  // ── Coverage category selection ───────────────────────────────────────────
  const [selectedCategories, setSelectedCategories] = useState<
    CoverageCategoryId[]
  >(() => (singleAvailableCategory ? [singleAvailableCategory.id] : []));

  const requirements = getQuoteRequirements(activeClient, selectedCategories, library);
  const allQuoteFields = library ? getSurfaceFields('quoteInputs', library) : withRequirementFields(getSurfaceFields('quoteInputs'), { component: "quote-calculator" }, resolveSiteId(), quoteFollowUps);
  const categoryField = getSurfaceField('quoteInputs', 'quote-categories', library);
  const frequencyField = getSurfaceField('quoteInputs', 'quote-rate-frequency', library);
  const quoteInputForm = useForm<Record<string, string | boolean | string[]>>({ defaultValues: Object.fromEntries(
    allQuoteFields.map(field => {
      const value = values[field.id];
      return [field.id, typeof value === 'string' || typeof value === 'boolean' || Array.isArray(value) && value.every(item => typeof item === 'string') ? value : field.inputType === 'multi-select' || field.inputType === 'checkbox-group' ? [] : ''];
    }),
  ) });
  const inputValues = useWatch({ control: quoteInputForm.control });
  const showTobaccoFollowUps = evaluateConditionDefinition("condition-member-smoker", { ...values, smoker: inputValues.smoker ?? "" }, [], library);
  const neededRoles = new Set([
    ...(requirements.needsGender ? ['gender'] : []), ...(requirements.needsSmoker ? ['smoker'] : []),
    ...(showTobaccoFollowUps && requirements.needsTobaccoLastUsed ? ['tobacco-last-used'] : []),
    ...(showTobaccoFollowUps && requirements.needsTobaccoProducts ? ['tobacco-products'] : []),
    ...(requirements.needsDi ? ['average-monthly-income'] : []), ...(requirements.needsHours ? ['hours-worked-per-week'] : []),
    ...(requirements.needsActiveWork ? ['actively-at-work'] : []),
    ...(requirements.needsExpenses ? ['monthly-business-expenses'] : []), ...(requirements.needsResponsibility ? ['business-expense-responsibility'] : []),
  ]);
  const quoteInputFields = allQuoteFields.filter(field => neededRoles.has(field.id));
  const needsAdditionalFields = quoteInputFields.length > 0;
  const gender = String(inputValues.gender ?? '') as EstimateGender;
  const smoker = String(inputValues.smoker ?? '') as EstimateYesNo;
  const avgIncome = String(inputValues['average-monthly-income'] ?? '').replace(/[^0-9]/g, '');
  const hoursPerWeek = String(inputValues['hours-worked-per-week'] ?? '');
  const monthlyExpenses = String(inputValues['monthly-business-expenses'] ?? '').replace(/[^0-9]/g, '');
  const responsibilityPct = String(inputValues['business-expense-responsibility'] ?? '');
  const [fieldsAttempted, setFieldsAttempted] = useState(false);
  const [applyError, setApplyError] = useState("");
  const fieldErrors: Record<string, string> = {};
  for (const field of quoteInputFields) {
    const value = inputValues[field.id];
    const invalid = fieldValidationChecks(field).find(check => !check.validate(value));
    if (invalid) fieldErrors[field.id] = invalid.message;
    else if (typeof value === 'string' && value && field.options && !field.options.some(option => option.value === value)) fieldErrors[field.id] = requirementText("home.quote.invalid-field", { field: field.label });
  }
  const isFieldsValid = Object.keys(fieldErrors).length === 0;

  // ── Products ──────────────────────────────────────────────────────────────
  const [amountsByKey, setAmountsByKey] = useState<Record<string, number>>({});
  const [productApplicants, setProductApplicants] = useState<
    Record<string, CoverageApplicantId[]>
  >({});
  const [riderChoices, setRiderChoices] = useState<Record<string, boolean>>({});
  const [riderAmountChoices, setRiderAmountChoices] = useState<Record<string, number>>({});
  const [showProducts, setShowProducts] = useState(false);
  const [calculatingRates, setCalculatingRates] = useState<Set<string>>(
    new Set(),
  );
  const rateTimersRef = useRef<Record<string, number>>({});
  const productsSectionRef = useRef<HTMLDivElement>(null);
  const inlineRootRef = useRef<HTMLDivElement>(null);
  const previousInlineStepRef = useRef(inlineStep);
  const shouldReanchorInlineRef = useRef(false);

  const categoryProducts = useMemo(
    () =>
      ordered.products.filter((c) => selectedCategories.includes(c.categoryId)),
    [ordered, selectedCategories],
  );

  const activeInputValues = Object.fromEntries(quoteInputFields.map(field => [field.id, inputValues[field.id]]));
  const quoteFacts = { ...values, ...activeInputValues,
    "birth-date": collectEligibility ? eligibilityValues.birthday : initialEligibility?.birthday ?? values["birth-date"],
    "state-province": collectEligibility ? eligibilityValues.state : initialEligibility?.state ?? values["state-province"],
    "hours-worked-per-week": quoteInputFields.some(field => field.id === "hours-worked-per-week") ? hoursPerWeek : values["hours-worked-per-week"], "average-monthly-income": avgIncome, "monthly-business-expenses": monthlyExpenses, "business-expense-responsibility": responsibilityPct,
    productApplicants, coverageAmounts: amountsByKey };
  const quoteRiderElections = reconcileApplicationRiders(
    categoryProducts.map(product => ({ ...product, riders: quoteRiders(product) })),
    { ...quoteFacts, dependents: [], coverageRiders: riderChoices, coverageRiderAmounts: riderAmountChoices },
    quoteOptions,
  );
  const quoteValues = { ...quoteFacts, ...quoteRiderElections, coverageSelections: categoryProducts.filter(product => (productApplicants[product.id] ?? []).length > 0).map(product => product.id) };
  const quoteBehavior = (product: CoverageDefinition, applicant: CoverageApplicantId = "member") => resolveApplicationCoverage(product, applicant, quoteValues, coverages, quoteOptions);

  const workThresholds = categoryProducts.map(product => product.requirements?.eligibility?.find(rule => rule.applicantType === "member")?.minimumWorkHoursPerWeek);
  const minimumWorkHours = Math.min(...workThresholds.map(hours => hours ?? Infinity));
  const allProductsIneligible = categoryProducts.length > 0 && categoryProducts.every(product => quoteBehavior(product).eligibility === "ineligible");
  const workedHours = numericFact(quoteValues["hours-worked-per-week"]);
  const isHoursIneligible = allProductsIneligible && workedHours !== undefined && workThresholds.every(hours => hours !== undefined && workedHours < hours);

  const selectedProducts = useMemo(
    () =>
      categoryProducts.filter(
        (p) => (productApplicants[p.id] ?? []).length > 0,
      ),
    [categoryProducts, productApplicants],
  );

  // ── Handlers ──────────────────────────────────────────────────────────────

  /** Re-hides the revealed products and re-shows "See my quote" whenever a
   * coverage question or category selection is edited after the quote was
   * already revealed — mirrors the Coverage page's handleCoverageQuestionChange. */
  function handleQuoteFieldChange() {
    setApplyError("");
    if (showProducts) {
      setShowProducts(false);
      setFieldsAttempted(false);
    }
  }

  function handleCategoryToggle(categoryId: CoverageCategoryId) {
    const isAdding = !selectedCategories.includes(categoryId);
    const nextCategories = isAdding
      ? [...selectedCategories, categoryId]
      : selectedCategories.filter((id) => id !== categoryId);

    setSelectedCategories(nextCategories);
    handleQuoteFieldChange();
  }

  function initAmountsForProducts(products: CoverageDefinition[]) {
    const newAmounts = { ...amountsByKey };
    products.forEach((product) => {
      const key = `${product.id}:member`;
      if (newAmounts[key] == null) {
        const choices = quoteBehavior(product).amounts;
        newAmounts[key] = choices[0] ?? 0;
      }
    });
    setAmountsByKey(newAmounts);
  }

  function handleGetEstimates() {
    setFieldsAttempted(true);
    if (!isFieldsValid) return;
    setShowProducts(true);
    initAmountsForProducts(categoryProducts);
    if (displayMode === "drawer") {
      requestAnimationFrame(() => {
        productsSectionRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
        productsSectionRef.current?.focus();
      });
    }
  }

  useEffect(() => {
    if (
      displayMode !== "inline" ||
      previousInlineStepRef.current === inlineStep
    ) {
      return;
    }
    previousInlineStepRef.current = inlineStep;
    if (!shouldReanchorInlineRef.current) return;
    shouldReanchorInlineRef.current = false;
    requestAnimationFrame(() => {
      inlineRootRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }, [displayMode, inlineStep]);

  function handleInlineContinue() {
    const inlineRootTop =
      inlineRootRef.current?.getBoundingClientRect().top ?? 0;
    shouldReanchorInlineRef.current = inlineRootTop < -160;

    if (inlineStep === 0) {
      setEligibilityAttempted(true);
      const { eligibilityError: newEligibilityError, isValid } =
        validateEligibility(eligibilityValues, eligibilityPresentation);
      setEligibilityError(newEligibilityError);
      if (!isValid) return;
      setInlineStep(1);
      return;
    }

    setCategoryAttempted(true);
    setFieldsAttempted(true);
    if (selectedCategories.length === 0 || !isFieldsValid) return;
    if (!showProducts) handleGetEstimates();
    setInlineStep(2);
  }

  // Auto-reveal when no additional fields needed
  useEffect(() => {
    if (
      selectedCategories.length > 0 &&
      !needsAdditionalFields &&
      !showProducts
    ) {
      setShowProducts(true);
      const prods = coverages.filter((c) =>
        selectedCategories.includes(c.categoryId),
      );
      initAmountsForProducts(prods);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCategories, needsAdditionalFields]);

  function handleRiderToggle(product: CoverageDefinition, riderId: string) {
    const key = `${product.id}:${riderId}:member`;
    setRiderChoices(current => ({ ...current, [key]: !quoteRiderElections.coverageRiders[key] }));
    markRateCalculating(`${product.id}:member`);
  }

  function handleRiderAmountChange(product: CoverageDefinition, riderId: string, amount: number) {
    setRiderAmountChoices(current => ({ ...current, [`${product.id}:${riderId}:member`]: amount }));
    markRateCalculating(`${product.id}:member`);
  }

  function handleAmountChange(key: string, amount: number) {
    setAmountsByKey((current) => ({ ...current, [key]: amount }));
    markRateCalculating(key);
  }

  function markRateCalculating(key: string) {
    setCalculatingRates((current) => new Set(current).add(key));
    if (rateTimersRef.current[key])
      window.clearTimeout(rateTimersRef.current[key]);
    rateTimersRef.current[key] = window.setTimeout(() => {
      setCalculatingRates((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }, 600);
  }

  function toggleApplicantForProduct(
    product: CoverageDefinition,
    applicant: CoverageApplicantId,
  ) {
    const current = productApplicants[product.id] ?? [];
    const isAdding = !current.includes(applicant);
    if (isAdding && !quoteBehavior(product, applicant).selectable) return;
    const next = isAdding
      ? [...current, applicant]
      : current.filter((a) => a !== applicant);
    setProductApplicants((prev) => ({ ...prev, [product.id]: next }));
    if (isAdding) {
      const key = `${product.id}:${applicant}`;
      if (!quoteBehavior(product, applicant).amounts.includes(amountsByKey[key])) {
        const choices = quoteBehavior(product, applicant).amounts;
        setAmountsByKey((prev) => ({ ...prev, [key]: choices[0] ?? 0 }));
      }
    }
  }

  const prototypeRates = usePrototypeRates((showProducts ? categoryProducts : []).flatMap(p => (quoteBehavior(p).eligibility === "ineligible" ? [] : ["member" as CoverageApplicantId]).map(applicant => ({ productKey: p.id, applicant, amount: amountsByKey[`${p.id}:${applicant}`] ?? 0 }))), { ...quoteValues, gender, smoker, ...quoteRiderElections }, rateFrequency, 'quote-tool', previewLibrary);

  function getApplicantPremium(
    product: CoverageDefinition,
    applicant: CoverageApplicantId,
  ): number {
    const key = `${product.id}:${applicant}`;
    if (prototypeRates.enabled) { const price = prototypeRates.premium(key); return rateFrequency === "annual" ? price / 12 : price; }
    const amount = amountsByKey[key] ?? 0;
    return productMonthlyPremium(product, applicant, amount, quoteRiderElections.coverageRiders, quoteRiderElections.coverageRiderAmounts);
  }

  const grandTotal = useMemo(() => {
    return selectedProducts.reduce((total, product) => {
      const applicants = productApplicants[product.id] ?? [];
      return (
        total +
        applicants.reduce(
          (sum, applicant) => sum + getApplicantPremium(product, applicant),
          0,
        )
      );
    }, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProducts, productApplicants, amountsByKey, riderChoices, riderAmountChoices, prototypeRates]);

  const costSummaryItems: TotalCostSummaryItem[] = useMemo(() => {
    const suffix = rateFrequency === "annual" ? "/yr" : "/mo";
    return selectedProducts.map((product) => {
      const applicants = productApplicants[product.id] ?? [];
      const productTotal = applicants.reduce(
        (sum, applicant) => sum + getApplicantPremium(product, applicant),
        0,
      );
      const displayedProductTotal = getDisplayedPremium(productTotal, rateFrequency);
      const isCalculating = applicants.some((applicant) =>
        calculatingRates.has(`${product.id}:${applicant}`),
      );
      return {
        id: product.id,
        name: product.name,
        amount: displayedProductTotal,
        display: prototypeRates.enabled ? combineRateDisplays(applicants.map(applicant => prototypeRates.display(`${product.id}:${applicant}`))) : rateDisplayForAmount(displayedProductTotal),
        isCalculating,
        suffix,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProducts, productApplicants, amountsByKey, riderChoices, riderAmountChoices, rateFrequency, calculatingRates, prototypeRates]);

  async function handleApply() {
    if (previewLibrary) return;
    setFieldsAttempted(true);
    setApplyError("");
    if (!isFieldsValid) {
      setApplyError(requirementText("home.quote.please-correct-the-quote-answers-before-applying"));
      return;
    }
    const covereligibilityError = validateApplicationCoverages(coverages, quoteValues, { purpose: "quote" });
    if (covereligibilityError) {
      setApplyError(covereligibilityError);
      return;
    }
    // Validate eligibility fields if collecting them here
    if (collectEligibility) {
      setEligibilityAttempted(true);
      const { eligibilityError: newEligibilityError, isValid } =
        validateEligibility(eligibilityValues, eligibilityPresentation);
      setEligibilityError(newEligibilityError);
      if (!isValid) return;
    }

    const effectiveBirthday = collectEligibility
      ? eligibilityValues.birthday
      : (initialEligibility?.birthday ?? String(values["birth-date"] ?? ""));
    const effectiveZip = collectEligibility
      ? eligibilityValues.zipCode
      : (initialEligibility?.zipCode ?? String(values["zip-postal-code"] ?? ""));
    const effectiveState = collectEligibility
      ? eligibilityValues.state
      : (initialEligibility?.state ?? String(values["state-province"] ?? ""));

    const applicationValues = executeQuoteApplyTransition(
      {
        birthday: effectiveBirthday,
        zipCode: effectiveZip,
        state: effectiveState,
        gender: quoteInputFields.some(field => field.id === "gender") ? gender : "",
        smoker: quoteInputFields.some(field => field.id === "smoker") ? smoker : "",
        averageMonthlyIncome: quoteInputFields.some(field => field.id === "average-monthly-income") ? avgIncome : "",
        hoursWorkedPerWeek: quoteInputFields.some(field => field.id === "hours-worked-per-week") ? hoursPerWeek : "",
        monthlyBusinessExpenses: quoteInputFields.some(field => field.id === "monthly-business-expenses") ? monthlyExpenses : "",
        businessExpenseResponsibility: quoteInputFields.some(field => field.id === "business-expense-responsibility") ? responsibilityPct : "",
        collectedFieldIds: quoteInputFields.map(field => field.id),
        selectedCategories,
        selectedProductIds: selectedProducts.map((product) => product.id),
        productApplicants,
        coverageAmounts: amountsByKey,
        ...quoteRiderElections,
        hideSmokerQuestion: activeClient.coverages.hideSmokerQuestion,
      },
      {},
      [...(requirements.needsActiveWork ? ['actively-at-work' as const] : []), ...(['tobacco-last-used', 'tobacco-products'] as const).filter(id => quoteInputFields.some(field => field.id === id))].flatMap(id => {
        const value = inputValues[id];
        return value === undefined ? [] : [{ fieldId: id, value }];
      }),
    );
    startApplication();
    application.setPageValues(applicationValues);

    onClose();
    navigate(getPagePath("membership"));
  }

  const rateSuffix = rateFrequency === "annual" ? "/yr" : "/mo";
  const displayedGrandTotal = getDisplayedPremium(grandTotal, rateFrequency);
  const inlineStepCopy =
    inlineStep === 1 && singleAvailableCategory
      ? {
          title: requirementText("home.quote.coverage-details"),
          subhead: requirementText("home.quote.coverage-details-description", { category: singleAvailableCategory.label.toLowerCase() }),
        }
      : INLINE_STEP_COPY[inlineStep];

  const calculatorContent = (
    <Stack spacing={3}>
        {coverages.length === 0 && <Alert severity="info">{coverageLinkUnavailableMessage}</Alert>}
        {applyError && <Alert severity="error">{applyError}</Alert>}
        {displayMode === "inline" && (
          <PageHeader
            title={inlineStepCopy.title}
            subhead={inlineStepCopy.subhead}
            onBack={
              inlineStep > 0
                ? () => {
                    shouldReanchorInlineRef.current = false;
                    setInlineStep((step) => step - 1);
                  }
                : undefined
            }
          />
        )}

        {/* ── Eligibility fields (Membership page trigger only) ── */}
        {collectEligibility &&
          (displayMode === "drawer" || inlineStep === 0) && (
            <EligibilityFields
              {...eligibilityPresentation}
              values={eligibilityValues}
              onChange={(next) =>
                setEligibilityValues((prev) => ({ ...prev, ...next }))
              }
              attempted={eligibilityAttempted}
              eligibilityError={eligibilityError}
              idPrefix="qc"
            />
          )}

        {/* ── Category selection ── */}
        {(displayMode === "drawer" || inlineStep === 1) && (
          <>
            {!singleAvailableCategory && categoryField && (
              <CoverageCategorySelector
                legend={categoryField.label}
                categories={availableCategories}
                selectedIds={selectedCategories}
                onToggle={handleCategoryToggle}
              />
            )}
            {categoryAttempted && selectedCategories.length === 0 && (
              <Alert severity="error">
                {requirementText("home.quote.select-at-least-one-coverage-category")}</Alert>
            )}
          </>
        )}

        {/* ── Additional fields grouped by section (gender/smoker=Personal, income/hours=Work, expenses=Business) ── */}
        {needsAdditionalFields &&
          selectedCategories.length > 0 &&
          (displayMode === "drawer" || inlineStep === 1) && (
            <FieldGrid>
              {quoteInputFields.map((field, index) => {
                const section = (id: string) => ['gender', 'smoker', 'tobacco-last-used', 'tobacco-products'].includes(id) ? sectionLabels.personalDetails : ['average-monthly-income', 'hours-worked-per-week', 'actively-at-work'].includes(id) ? sectionLabels.workAndIncome : sectionLabels.businessDetails;
                return <FieldGrid key={field.id}>
                  {(index === 0 || section(quoteInputFields[index - 1].id) !== section(field.id)) && <SectionDivider label={section(field.id)} variant="subsection" />}
                  <FieldRenderer field={field} onValueChange={handleQuoteFieldChange} control={quoteInputForm.control} errors={fieldsAttempted ? Object.fromEntries(Object.entries(fieldErrors).map(([id, message]) => [id, { type: 'validate', message }])) : {}} />
                </FieldGrid>;
              })}

            {!showProducts && displayMode === "drawer" && (
              <Button
                variant="contained"
                size="large"
                onClick={handleGetEstimates}
              >
                {requirementText("home.quote.see-my-quote")}</Button>
            )}
            </FieldGrid>
          )}

        {/* ── Empty state ── */}
        {displayMode === "drawer" && selectedCategories.length === 0 && (
          <EmptyState
            title={requirementText("home.quote.your-estimated-cost-will-appear-here")}
            body={requirementText("home.quote.select-a-coverage-category-to-see-your-estimated-cost")}
          />
        )}

        {/* ── Products ── */}
        {showProducts &&
          selectedCategories.length > 0 &&
          (displayMode === "drawer" || inlineStep === 2) && (
          <Stack spacing={2} ref={productsSectionRef} tabIndex={-1}>
            <Divider />
            {allProductsIneligible ? (
              <Alert severity="error">
                {isHoursIneligible ? <>{requirementText("home.quote.we-re-sorry-but-products-in-this-category-require-working-at-least")}{minimumWorkHours} {requirementText("home.quote.hours-per-week")}</> : requirementText("home.quote.based-on-your-answers-you-are-not-eligible-for-coverage-in-this-category-at-this")}
              </Alert>
            ) : (
              <>
                {/* Group products by category */}
                {availableCategories
                  .filter((cat) => selectedCategories.includes(cat.id))
                  .map((cat) => {
                    const products = categoryProducts.filter(
                      (p) => p.categoryId === cat.id && quoteBehavior(p).eligibility !== "ineligible",
                    );
                    if (products.length === 0) return null;
                    const CatIcon = cat.icon;
                    return (
                      <Stack spacing={2} key={cat.id}>
                        <CategoryHeader
                          label={getCoverageCategorySectionLabel(
                            cat.id,
                            activeClient.coverages.categorySectionLabels,
                          )}
                          icon={CatIcon}
                        />
                        {products.map((product) => {
                          const behavior = quoteBehavior(product);
                          const choices = behavior.amounts;
                          const currentApplicants =
                            productApplicants[product.id] ?? [];
                          const hasAnyApplicantSelected =
                            currentApplicants.length > 0;
                          const key = `${product.id}:member`;
                          const currentAmount =
                            choices.includes(amountsByKey[key]) ? amountsByKey[key] : choices[0] ?? 0;
                          const isCalculating = calculatingRates.has(key);
                          const premium = getApplicantPremium(
                            product,
                            "member",
                          );
                          const displayedPremium = getDisplayedPremium(premium, rateFrequency);

                          return (
                            <EstimatorProductCard
                              previewLibrary={previewLibrary}
                              key={product.id}
                              product={{ ...product, underwritingType: behavior.underwriting.underwritingType }}
                              unavailableReason={behavior.messages[0]}
                              currentAmount={currentAmount}
                              amountChoices={choices}
                              selected={hasAnyApplicantSelected}
                              isCalculating={isCalculating}
                              displayedPremium={displayedPremium}
                              rateDisplay={prototypeRates.enabled ? prototypeRates.display(key) : rateDisplayForAmount(displayedPremium)}
                              rateSuffix={rateSuffix}
                              onToggleSelected={() =>
                                toggleApplicantForProduct(product, "member")
                              }
                              onAmountChange={(amount) =>
                                handleAmountChange(key, amount)
                              }
                              riders={quoteRiders(product).map(rider => {
                                const riderKey = `${product.id}:${rider.id}:member`;
                                const checked = !!quoteRiderElections.coverageRiders[riderKey];
                                const options = applicationRiderOptions(product, rider, "member", quoteValues, quoteOptions);
                                return { id: rider.id, name: rider.name, description: riderDescription(rider, "member"), checked, disabled: !!rider.included || currentAmount <= 0 || !options.available,
                                  amount: rider.hasAmount && rider.coverageAmounts ? { label: rider.amountLabel ?? requirementText("home.quote.rider-benefit-amount"), value: quoteRiderElections.coverageRiderAmounts[riderKey] ?? rider.defaultAmount ?? 0, choices: [...(rider.included || options.configured ? [] : [0]), ...options.choices] } : undefined };
                              })}
                              onRiderToggle={riderId => handleRiderToggle(product, riderId)}
                              onRiderAmountChange={(riderId, amount) => handleRiderAmountChange(product, riderId, amount)}
                            />
                          );
                        })}
                      </Stack>
                    );
                  })}

                <Typography variant="caption" color="text.secondary">
                  <Box
                    component="sup"
                    sx={{ fontSize: "caption.fontSize", lineHeight: 1 }}
                  >
                    1
                  </Box>
                  {requirementText("home.quote.quoted-cost-is-the-best-rate-available-final-cost-may-vary-based-on-gender-healt")}</Typography>
              </>
            )}
          </Stack>
        )}

        {/* ── Estimated cost total + Apply ── */}
        {showProducts &&
          selectedCategories.length > 0 &&
          !allProductsIneligible &&
          (displayMode === "drawer" || inlineStep === 2) && (
            <Stack spacing={1.5}>
              {selectedProducts.length > 0 && (
                <TotalCostSummary
                  previewLibrary={previewLibrary}
                  items={costSummaryItems}
                  total={displayedGrandTotal}
                  totalSuffix={rateSuffix}
                  disclaimer={
                    <>
                      <sup>1</sup> {requirementText("home.quote.quoted-cost-is-the-best-rate-available-final-cost-may-vary-based-on-gender-healt")}</>
                  }
                />
              )}

              {showRateFrequencyToggle && frequencyField && (
                <RateFrequencyControl
                  field={frequencyField}
                  value={rateFrequency}
                  onChange={setRateFrequency}
                  ariaLabel="Toggle between monthly and annual"
                />
              )}

              <Button
                variant="contained"
                color="primary"
                size="large"
                fullWidth
                endIcon={<ArrowForwardRoundedIcon />}
                onClick={handleApply}
                disabled={Boolean(previewLibrary)}
                sx={{ mt: 1, display: displayMode === "inline" ? "none" : undefined }}
              >
                {requirementText("home.quote.apply-for-coverage")}</Button>
            </Stack>
          )}

        {displayMode === "inline" && (
          <Stack
            direction="row"
            justifyContent="flex-end"
            sx={{
              pt: 2.5,
              borderTop: 1,
              borderColor: "divider",
            }}
          >
            <Button
              variant="contained"
              size="large"
              fullWidth
              endIcon={
                inlineStep === 2 ? <ArrowForwardRoundedIcon /> : undefined
              }
              onClick={inlineStep === 2 ? handleApply : handleInlineContinue}
              disabled={inlineStep === 2 && (allProductsIneligible || Boolean(previewLibrary))}
            >
              {inlineStep === 2 ? requirementText("home.quote.apply-for-coverage") : "Continue"}
            </Button>
          </Stack>
        )}
    </Stack>
  );

  if (displayMode === "inline") {
    return (
      <Stack ref={inlineRootRef} spacing={2.5} sx={{ scrollMarginTop: 24 }}>
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          spacing={2}
        >
          <Typography
            variant="overline"
            sx={{ color: "primary.main", fontWeight: 800, letterSpacing: 1.1 }}
          >
            {requirementText("home.quote-section.title")}</Typography>
          <Typography
            variant="body2"
            color="text.secondary"
            aria-live="polite"
          >
            {requirementText("home.quote.step")}{inlineStep + 1} {requirementText("home.quote.of-3")}</Typography>
        </Stack>
        <Box
          sx={{
            width: "100%",
            maxWidth: 760,
            alignSelf: "center",
            p: { xs: 2, sm: 3, md: 3.5 },
            bgcolor: "background.paper",
            border: 1,
            borderColor: "divider",
            borderRadius: 3,
            boxShadow: "0 12px 32px rgba(20, 42, 74, 0.08)",
          }}
        >
          {calculatorContent}
        </Box>
      </Stack>
    );
  }

  return (
    <AppDrawer open={open} onClose={onClose} title={title}>
      {calculatorContent}
    </AppDrawer>
  );
}
