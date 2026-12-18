import { riderDescription } from '../../domain/riderDescription';
import { requirementValidationMessage } from "../../domain/requirementValidations";
import { requirementText } from "../../domain/requirementContent";
import { combineRateDisplays, rateDisplayForAmount } from '../../domain/rateDisplay';
import { resolveSiteId } from "../../data/activeSite";
import { orderCoveragePresentation } from "../../domain/coveragePresentation";
import { activeFirstCoverageCategory, activeFeaturedProduct } from "../../config/client/coverageProductScope";
import { coverageLinkUnavailableMessage } from "../../content/interactionLabels";
import { fieldValidationChecks } from "../../utils/fieldValidation";
import { getSurfaceFields, getSurfaceField } from "../../config/fields/storedSurfaces";
import { getPrototypeLibrary } from "../../domain/prototypeLibrary";
import { requirementCoverageControl } from "../../domain/requirementFields";
import { usePrototypeRates } from "../usePrototypeRates";
import { getQuoteQuestionFieldIds, homeQuoteFieldIds } from "../../config/fields/homeQuoteFields";
import { useForm, useWatch } from "react-hook-form";
import FieldRenderer from "../../components/forms/FieldRenderer";
import ControlledFieldRenderer from "../../components/forms/ControlledFieldRenderer";
import type { FieldId } from "../../config/fields/types";
import { resolveQuoteBenefitPeriods, resolveApplicationCoverage, validateApplicationCoverages } from "../../domain/coverageRuntime";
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
import { HeadingScope } from "../../components/layout/SectionHeading";
import RateFrequencyControl from "../../components/coverage/RateFrequencyControl";
import EligibilityFields, {
  type EligibilityValues,
  validateEligibility,
} from "../sections/ConfiguredEligibilityFields";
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
import { useApplicationForm } from "../ApplicationFormContext";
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

export type QuoteCalculatorInitialValues = {
  birthday: string;
  zipCode: string;
  state: string;
};

type QuoteCalculatorProps = {
  open: boolean;
  onClose: () => void;
  title?: string;
  /**
   * When provided, DOB/ZIP/State fields are shown inside the calculator
   * in a standalone example. Home passes its collected values via initialEligibility.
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
}: QuoteCalculatorProps) {
  const navigate = useNavigate();
  const { values } = useApplicationForm();
  const startApplication = useStartApplication();
  const activeClient = useMemo(() => getActiveClient(), []);
  const coverages = useMemo(() => getActiveClientCoverages(), []);
  const availableCategories = useMemo(
    () =>
      orderCoveragePresentation(coverages, activeClient.coverages, activeFeaturedProduct(resolveSiteId()), activeFirstCoverageCategory(resolveSiteId())).categories.map(id => getCoverageCategories(activeClient.coverages.categoryNames).find(category => category.id === id)!).filter((category) =>
        coverages.some((coverage) => coverage.categoryId === category.id),
      ),
    [coverages, activeClient],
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

  // ── Coverage category selection ───────────────────────────────────────────
  const [selectedCategories, setSelectedCategories] = useState<
    CoverageCategoryId[]
  >(() => (singleAvailableCategory ? [singleAvailableCategory.id] : []));

  const library = getPrototypeLibrary();
  const allQuoteFields = library ? getSurfaceFields('quoteInputs') : withRequirementFields(getSurfaceFields('quoteInputs'), { component: "quote-calculator" }, resolveSiteId(), quoteFollowUps);
  const quoteInputForm = useForm<Record<string, string | boolean | string[]>>({ defaultValues: Object.fromEntries(
    allQuoteFields.map(field => {
      const value = values[field.id];
      return [field.id, typeof value === 'string' || typeof value === 'boolean' || Array.isArray(value) && value.every(item => typeof item === 'string') ? value : field.inputType === 'multi-select' || field.inputType === 'checkbox-group' ? [] : ''];
    }),
  ) });
  const inputValues = useWatch({ control: quoteInputForm.control });
  const showTobaccoFollowUps = evaluateConditionDefinition("condition-member-smoker", { ...values, smoker: inputValues.smoker ?? "" });
  function questionFieldsFor(categories: CoverageCategoryId[]) {
    const neededRoles = new Set<string>(getQuoteQuestionFieldIds(activeClient, categories, library).filter(id =>
      homeQuoteFieldIds.includes(id) &&
        (showTobaccoFollowUps || (id !== 'tobacco-last-used' && id !== 'tobacco-products')),
    ));
    return allQuoteFields.filter(field => neededRoles.has(field.id));
  }
  const quoteInputFields = questionFieldsFor(selectedCategories);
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
  const [waitingPeriods, setWaitingPeriods] = useState<Record<string, string>>({});
  const [benefitPeriods, setBenefitPeriods] = useState<Record<string, string>>({});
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

  const categoryProducts = useMemo(
    () =>
      orderCoveragePresentation(coverages, activeClient.coverages, activeFeaturedProduct(resolveSiteId()), activeFirstCoverageCategory(resolveSiteId())).products
        .filter((c) => selectedCategories.includes(c.categoryId)),
    [coverages, selectedCategories, activeClient],
  );

  const activeInputValues = Object.fromEntries(quoteInputFields.map(field => [field.id, inputValues[field.id]]));
  const ratePeriods = new Map(categoryProducts.flatMap(product => {
    const key = `${product.id}:member`;
    const periods = library && resolveQuoteBenefitPeriods(library, product, {
      waiting: waitingPeriods[key], benefit: benefitPeriods[key],
    });
    return periods ? [[key, periods] as const] : [];
  }));
  const coverageWaitingPeriods = Object.fromEntries([...ratePeriods].flatMap(([key, periods]) => periods.waiting ? [[key, periods.waiting]] : []));
  const coverageMaxBenefitPeriods = Object.fromEntries([...ratePeriods].flatMap(([key, periods]) => periods.benefit ? [[key, periods.benefit]] : []));
  const quoteFacts = { ...values, ...activeInputValues,
    "birth-date": collectEligibility ? eligibilityValues.birthday : initialEligibility?.birthday ?? values["birth-date"],
    "state-province": collectEligibility ? eligibilityValues.state : initialEligibility?.state ?? values["state-province"],
    "hours-worked-per-week": quoteInputFields.some(field => field.id === "hours-worked-per-week") ? hoursPerWeek : values["hours-worked-per-week"], "average-monthly-income": avgIncome, "monthly-business-expenses": monthlyExpenses, "business-expense-responsibility": responsibilityPct,
    productApplicants, coverageAmounts: amountsByKey, coverageWaitingPeriods, coverageMaxBenefitPeriods };
  const quoteRiderElections = reconcileApplicationRiders(
    categoryProducts.map(product => ({ ...product, riders: quoteRiders(product) })),
    { ...quoteFacts, dependents: [], coverageRiders: riderChoices, coverageRiderAmounts: riderAmountChoices },
    { purpose: "quote" },
  );
  const quoteValues = { ...quoteFacts, ...quoteRiderElections, coverageSelections: categoryProducts.filter(product => (productApplicants[product.id] ?? []).length > 0).map(product => product.id) };
  const quoteBehavior = (product: CoverageDefinition, applicant: CoverageApplicantId = "member") => resolveApplicationCoverage(product, applicant, quoteValues, coverages, { purpose: "quote" });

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

  /** A changed answer must pass validation before the products are shown again. */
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
    if (!nextCategories.length || isAdding && questionFieldsFor([categoryId]).length > 0) {
      handleQuoteFieldChange();
    } else {
      setApplyError("");
      if (isAdding && showProducts) initAmountsForProducts(coverages.filter(product => product.categoryId === categoryId));
    }
  }

  function initAmountsForProducts(products: CoverageDefinition[]) {
    const newAmounts = { ...amountsByKey };
    products.forEach((product) => {
      const key = `${product.id}:member`;
      if (product.benefitAmountElection !== false && newAmounts[key] == null) {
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
    requestAnimationFrame(() => {
      productsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      productsSectionRef.current?.focus();
    });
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
    if (isAdding && product.benefitAmountElection !== false) {
      const key = `${product.id}:${applicant}`;
      if (!quoteBehavior(product, applicant).amounts.includes(amountsByKey[key])) {
        const choices = quoteBehavior(product, applicant).amounts;
        setAmountsByKey((prev) => ({ ...prev, [key]: choices[0] ?? 0 }));
      }
    }
  }

  const prototypeRates = usePrototypeRates((showProducts ? categoryProducts : []).flatMap(p => (quoteBehavior(p).eligibility === "ineligible" ? [] : ["member" as CoverageApplicantId]).map(applicant => ({ productKey: p.id, applicant, amount: amountsByKey[`${p.id}:${applicant}`] ?? 0 }))), quoteValues, rateFrequency, 'quote-tool');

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
    setFieldsAttempted(true);
    setApplyError("");
    if (!isFieldsValid) {
      setApplyError(requirementValidationMessage("quote-apply-answers"));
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
        validateEligibility(eligibilityValues);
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
        coverageWaitingPeriods,
        coverageMaxBenefitPeriods,
        ...quoteRiderElections,
        hideSmokerQuestion: activeClient.coverages.hideSmokerQuestion,
      },
      {},
      (['actively-at-work', 'tobacco-last-used', 'tobacco-products'] satisfies FieldId[]).filter(id => quoteInputFields.some(field => field.id === id)).flatMap(id => {
        const value = inputValues[id];
        return value === undefined ? [] : [{ fieldId: id, value }];
      }),
    );
    startApplication(applicationValues);

    onClose();
    navigate(getPagePath("membership"));
  }

  const rateSuffix = rateFrequency === "annual" ? "/yr" : "/mo";
  const displayedGrandTotal = getDisplayedPremium(grandTotal, rateFrequency);
  const calculatorContent = (
    <Stack spacing={3}>
        {coverages.length === 0 && <Alert severity="info">{coverageLinkUnavailableMessage}</Alert>}
        {applyError && <Alert severity="error">{applyError}</Alert>}
        <HeadingScope level={3}>
        {collectEligibility && (
            <EligibilityFields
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
        {!singleAvailableCategory && getSurfaceField("quoteInputs", "quote-categories") && (
          <CoverageCategorySelector
            legend={getSurfaceField("quoteInputs", "quote-categories")!.label}
            categories={availableCategories}
            selectedIds={selectedCategories}
            onToggle={handleCategoryToggle}
          />
        )}

        {/* ── Additional fields grouped by section (gender/smoker=Personal, income/hours=Work, expenses=Business) ── */}
        {needsAdditionalFields && selectedCategories.length > 0 && (
            <FieldGrid>
              {quoteInputFields.map((field, index) => {
                const section = (id: string) => ['gender', 'smoker', 'tobacco-last-used', 'tobacco-products'].includes(id) ? sectionLabels.personalDetails : ['average-monthly-income', 'hours-worked-per-week', 'actively-at-work'].includes(id) ? sectionLabels.workAndIncome : sectionLabels.businessDetails;
                return <FieldGrid key={field.id}>
                  {(index === 0 || section(quoteInputFields[index - 1].id) !== section(field.id)) && <SectionDivider label={section(field.id)} variant="subsection" />}
                  <FieldRenderer field={field} onValueChange={handleQuoteFieldChange} control={quoteInputForm.control} errors={fieldsAttempted ? Object.fromEntries(Object.entries(fieldErrors).map(([id, message]) => [id, { type: 'validate', message }])) : {}} />
                </FieldGrid>;
              })}

            {!showProducts && (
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
        {selectedCategories.length === 0 && (
          <EmptyState
            title={requirementText("home.quote.your-estimated-cost-will-appear-here")}
            body={requirementText("home.quote.select-a-coverage-category-to-see-your-estimated-cost")}
          />
        )}

        {/* ── Products ── */}
        {showProducts && selectedCategories.length > 0 && (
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
                            getActiveClient().coverages.categorySectionLabels,
                          )}
                          icon={CatIcon}
                        />
                        <HeadingScope>{products.map((product) => {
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
                          const periods = ratePeriods.get(key);
                          const premium = getApplicantPremium(
                            product,
                            "member",
                          );
                          const displayedPremium = getDisplayedPremium(premium, rateFrequency);

                          return (
                            <EstimatorProductCard
                              key={product.id}
                              amountField={product.benefitAmountElection === false ? null : undefined}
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
                              rateQuestions={periods && <>
                                {periods.waiting && <ControlledFieldRenderer
                                  field={{ ...requirementCoverageControl('waiting-period'), id: `${key}-quote-waiting-period`, disabled: periods.waitingOptions?.length === 1, options: periods.waitingOptions }}
                                  value={periods.waiting}
                                  onChange={value => setWaitingPeriods(current => ({ ...current, [key]: String(value) }))}
                                />}
                                {periods.benefit && <ControlledFieldRenderer
                                  field={{ ...requirementCoverageControl('benefit-option'), id: `${key}-quote-benefit-period`, disabled: periods.benefitOptions?.length === 1, options: periods.benefitOptions }}
                                  value={periods.benefit}
                                  onChange={value => setBenefitPeriods(current => ({ ...current, [key]: String(value) }))}
                                />}
                              </>}
                              riders={quoteRiders(product).map(rider => {
                                const riderKey = `${product.id}:${rider.id}:member`;
                                const checked = !!quoteRiderElections.coverageRiders[riderKey];
                                const options = applicationRiderOptions(product, rider, "member", quoteValues, { purpose: "quote" });
                                return { id: rider.id, name: rider.name, description: riderDescription(rider, "member"), checked, disabled: !!rider.included || currentAmount <= 0 || !options.available,
                                  amount: rider.hasAmount && rider.coverageAmounts ? { label: rider.amountLabel ?? requirementText("home.quote.rider-benefit-amount"), value: quoteRiderElections.coverageRiderAmounts[riderKey] ?? rider.defaultAmount ?? 0, choices: [...(rider.included || options.configured ? [] : [0]), ...options.choices] } : undefined };
                              })}
                              onRiderToggle={riderId => handleRiderToggle(product, riderId)}
                              onRiderAmountChange={(riderId, amount) => handleRiderAmountChange(product, riderId, amount)}
                            />
                          );
                        })}</HeadingScope>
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
          !allProductsIneligible && (
            <Stack spacing={1.5}>
              {selectedProducts.length > 0 && (
                <TotalCostSummary
                  items={costSummaryItems}
                  total={displayedGrandTotal}
                  totalSuffix={rateSuffix}
                  disclaimer={
                    <>
                      <sup>1</sup> {requirementText("home.quote.quoted-cost-is-the-best-rate-available-final-cost-may-vary-based-on-gender-healt")}</>
                  }
                />
              )}

              {showRateFrequencyToggle && getSurfaceField("quoteInputs", "quote-rate-frequency") && (
                <RateFrequencyControl
                  field={getSurfaceField("quoteInputs", "quote-rate-frequency")}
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
                sx={{ mt: 1 }}
              >
                {requirementText("home.quote.apply-for-coverage")}</Button>
            </Stack>
          )}

        </HeadingScope>
    </Stack>
  );

  return (
    <AppDrawer open={open} onClose={onClose} title={title}>
      {calculatorContent}
    </AppDrawer>
  );
}
