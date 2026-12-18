import { selectedApplicationApplicants } from '../domain/applicantParticipation';
import { coveragePreselectEnabled, coveragePreselection } from "../domain/coveragePreselection";
import { getPageSections } from "../config/pageSections";
import { getClientPageFields } from "../config/clientFields/getClientPageFields";
import { resolveCoverageQuestionSections } from "../config/resolvers/resolveCoverageQuestionSections";
import { resolveVisibilityCondition } from "../config/conditions";
import { coverageFactFieldIds } from "../config/fields/coverageFactFields";
import { getDisplayedPremium } from "../utils/coverageDisplay";
import { rateDisplayForAmount, type RateDisplayState } from '../domain/rateDisplay';
import { resolveSiteId } from "../data/activeSite";
import { activeFirstCoverageCategory, activeFeaturedProduct } from "../config/client/coverageProductScope";
import { orderCoveragePresentation } from "../domain/coveragePresentation";
import { reconcileApplicationRiders } from "../domain/applicationRiders";
import { productMonthlyPremium } from "../domain/pricing";
import { getPrototypeLibrary } from "../domain/prototypeLibrary";
import { categoryEligibility as evaluateCategoryEligibility, readCategoryEligibilityPolicy, reconcileCategoryElections } from "../domain/categoryEligibilityPolicy";
import { changeCoverageAmount, selectedRiderOnly } from "../domain/coverageRiderOnly";
import { usePrototypeRates } from "./usePrototypeRates";
import { initialCoverageCategories } from "../config/client/coverageCategoryScope";
import { noAvailableCoverageMessage, noEligibleProductsMessage, resolveApplicationCoverage, validateCoverageSubmission } from "../domain/coverageRuntime";
import type { CoverageDefinition } from "../domain/coverage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getActiveClient } from "../config/client/getActiveClient";
import { getActiveClientCoverages } from "../config/client/getActiveClientCoverages";
import { getCoverageCategories } from "../config/coverageCategories";
import { getCategoryRequirements } from "../config/coverageQuestionRequirements";
import type { CoverageCategoryId } from "../config/coverages/types";
import type { CoverageApplicantId } from "../config/coverages/types";
import type { EstimatedRateFrequency } from "../config/clients/types";
import { useApplicationForm } from "./ApplicationFormContext";
import { RATE_CALCULATION_DELAY_MS } from "../config/coverageConstants";

export { getDisplayedPremium, getBenefitAmountLabel } from "../utils/coverageDisplay";
export function useCoverageState() {
  const activeClient = useMemo(() => getActiveClient(), []);
  const coverages = useMemo(() => getActiveClientCoverages(), []);
  const { values, setPageValues } = useApplicationForm();
  const categoryPolicy = readCategoryEligibilityPolicy(getPrototypeLibrary()?.site.configuration.categoryEligibilityPolicies ?? []);

  function generateAmountChoices(coverage: CoverageDefinition, applicantId: CoverageApplicantId = "member"): number[] {
    return [0, ...resolveApplicationCoverage(coverage, applicantId, values, coverages).amounts];
  }

  // ── Rate calculation state ──────────────────────────────────────────────
  const [calculatingRateKeys, setCalculatingRateKeys] = useState<Set<string>>(
    () => new Set(),
  );
  const [showProducts, setShowProducts] = useState(false);
  const [summaryDrawerOpen, setSummaryDrawerOpen] = useState(false);
  // Existing selections count as an established cart. Only the first addition
  // to a previously empty cart opens the drawer; later additions use a snackbar.
  const initialDrawerShownRef = useRef(Array.isArray(values.coverageSelections) && values.coverageSelections.length > 0);
  const [addedSnackbarOpen, setAddedSnackbarOpen] = useState(false);
  const rateCalculationTimersRef = useRef<Record<string, number>>({});

  const revealProducts = useCallback(() => setShowProducts(true), []);

  // ── Rate frequency ──────────────────────────────────────────────────────
  const rateDisplayConfig = activeClient.coverages.estimatedRateDisplay;
  const showRateFrequencyToggle =
    rateDisplayConfig?.showFrequencyToggle === true;
  const defaultRateFrequency: EstimatedRateFrequency =
    rateDisplayConfig?.defaultFrequency ?? "monthly";
  const [rateFrequency, setRateFrequency] =
    useState<EstimatedRateFrequency>(defaultRateFrequency);
  const [frequencyCalculating, setFrequencyCalculating] = useState(false);
  const frequencyTimerRef = useRef<number | null>(null);
  const [selectionCalculating, setSelectionCalculating] = useState(false);
  const selectionTimerRef = useRef<number | null>(null);

  // ── Category selection ──────────────────────────────────────────────────
  const availableCategories = orderCoveragePresentation(coverages, activeClient.coverages, activeFeaturedProduct(resolveSiteId()), activeFirstCoverageCategory(resolveSiteId())).categories.map(id => getCoverageCategories(activeClient.coverages.categoryNames).find(category => category.id === id)!).filter((category) =>
    coverages.some((coverage) => coverage.categoryId === category.id) && evaluateCategoryEligibility(categoryPolicy, categoryPolicy ? values[categoryPolicy.fieldId] : undefined, category.id, true) === "eligible",
  );

  const [selectedCategories, setSelectedCategories] = useState<
    CoverageCategoryId[]
  >(() => {
    const storedChips = Array.isArray(values.selectedCategoryChips)
      ? (values.selectedCategoryChips as CoverageCategoryId[])
      : [];
    const existingSelections = Array.isArray(values.coverageSelections) ? values.coverageSelections : [];
    if (coveragePreselectEnabled(values) && values.coveragePreselectionApplied !== true) return availableCategories.map(category => category.id);
    return initialCoverageCategories(availableCategories.map(category => category.id), storedChips, coverages.filter(coverage => existingSelections.includes(coverage.id)).map(coverage => coverage.categoryId));
  });

  useEffect(() => {
    const stored = Array.isArray(values.selectedCategoryChips) ? values.selectedCategoryChips : [];
    if (stored.join(",") !== selectedCategories.join(",")) setPageValues({ selectedCategoryChips: selectedCategories });
  }, [selectedCategories, values.selectedCategoryChips, setPageValues]);

  const availableCategoryKey = availableCategories.map(category => category.id).join(",");
  useEffect(() => {
    const allowed = new Set(availableCategoryKey.split(","));
    setSelectedCategories(previous => previous.some(category => !allowed.has(category)) ? previous.filter(category => allowed.has(category)) : previous);
    const patch = reconcileCategoryElections(categoryPolicy, values, coverages);
    if (patch) setPageValues(patch);
  }, [availableCategoryKey, categoryPolicy, values, coverages, setPageValues]);

  // ── Category needs ─────────────────────────────────────────────────────
  const {
    needsGender: categoryNeedsGender,
    needsSmoker: categoryNeedsSmoker,
    needsDi: categoryNeedsDi,
    needsOo: categoryNeedsOo,
    needsHours: categoryNeedsHours,
  } = getCategoryRequirements(selectedCategories);

  const clientCoverageQuestions = activeClient.coverageQuestions;

  // ── Dependents ─────────────────────────────────────────────────────────
  const selectedDependents = useMemo<string[]>(
    () => (Array.isArray(values.dependents) ? values.dependents.filter((value): value is string => typeof value === "string") : []),
    [values.dependents],
  );
  const hasSpouse = selectedDependents.includes("spouse") && coverages.some(product => selectedCategories.includes(product.categoryId) && product.applicants.includes("spouse"));

  const questionFields = getClientPageFields("coverage", values);
  function hasQuestionsFor(categories: CoverageCategoryId[]) {
    const products = coverages.filter(product => categories.includes(product.categoryId));
    const spouseParticipates = selectedDependents.includes("spouse") && products.some(product => product.applicants.includes("spouse"));
    const sections = resolveCoverageQuestionSections({ sections: getPageSections("coverage"), selectedCategories: categories, coverageQuestions: clientCoverageQuestions });
    return sections.some(section => (section.applicant !== "spouse" || spouseParticipates)
      && resolveVisibilityCondition(section, values, questionFields)
      && section.fieldIds.some(id => questionFields.some(field => field.id === id)))
      || coverageFactFieldIds(products, values).some(id => questionFields.some(field => field.id === id));
  }
  const needsAdditionalQuestions = hasQuestionsFor(selectedCategories);

  // ── Product applicants ─────────────────────────────────────────────────
  const productApplicants = useMemo(() => selectedApplicationApplicants(values, coverages), [values, coverages]);

  // ── Coverage amounts ───────────────────────────────────────────────────
  const storedAmounts = useMemo<Record<string, number>>(() => {
    if (
      values.coverageAmounts != null &&
      typeof values.coverageAmounts === "object" &&
      !Array.isArray(values.coverageAmounts)
    ) {
      return values.coverageAmounts as Record<string, number>;
    }
    return {};
  }, [values.coverageAmounts]);

  // ── Riders ─────────────────────────────────────────────────────────────
  const storedRiders: Record<string, boolean> =
    values.coverageRiders != null &&
    typeof values.coverageRiders === "object" &&
    !Array.isArray(values.coverageRiders)
      ? (values.coverageRiders as Record<string, boolean>)
      : {};

  const storedRiderAmounts: Record<string, number> =
    values.coverageRiderAmounts != null &&
    typeof values.coverageRiderAmounts === "object" &&
    !Array.isArray(values.coverageRiderAmounts)
      ? (values.coverageRiderAmounts as Record<string, number>)
      : {};

  const reconciledRiders = JSON.stringify(reconcileApplicationRiders(coverages, values));
  useEffect(() => {
    const next = JSON.parse(reconciledRiders);
    if (JSON.stringify(values.coverageRiders ?? {}) !== JSON.stringify(next.coverageRiders) || JSON.stringify(values.coverageRiderAmounts ?? {}) !== JSON.stringify(next.coverageRiderAmounts)) setPageValues(next);
  }, [reconciledRiders, values.coverageRiders, values.coverageRiderAmounts, setPageValues]);

  // ── Waiting / max benefit periods ──────────────────────────────────────
  const storedWaitingPeriods = useMemo<Record<string, string>>(() => {
    if (
      values.coverageWaitingPeriods != null &&
      typeof values.coverageWaitingPeriods === "object" &&
      !Array.isArray(values.coverageWaitingPeriods)
    ) {
      return values.coverageWaitingPeriods as Record<string, string>;
    }
    return {};
  }, [values.coverageWaitingPeriods]);

  const storedMaxBenefitPeriods = useMemo<Record<string, string>>(() => {
    if (
      values.coverageMaxBenefitPeriods != null &&
      typeof values.coverageMaxBenefitPeriods === "object" &&
      !Array.isArray(values.coverageMaxBenefitPeriods)
    ) {
      return values.coverageMaxBenefitPeriods as Record<string, string>;
    }
    return {};
  }, [values.coverageMaxBenefitPeriods]);

  // ── Products ───────────────────────────────────────────────────────────
  const categoryProducts = useMemo(
    () =>
      coverages
        .filter((c) => selectedCategories.includes(c.categoryId)),
    [coverages, selectedCategories],
  );

  const eligibleApplicants = useMemo(() => new Map(coverages.map(product => [
    product.id,
    product.applicants.filter(applicant => (applicant === "member" || selectedDependents.includes(applicant)) &&
      resolveApplicationCoverage(product, applicant, values, coverages).eligibility !== "ineligible"),
  ])), [coverages, values, selectedDependents]);

  const categoryEligibility = Object.fromEntries(selectedCategories.map(category => [
    category, categoryProducts.some(product => product.categoryId === category && eligibleApplicants.get(product.id)?.length),
  ]));
  const noProductsMessage = coverages.length && [...eligibleApplicants.values()].every(applicants => !applicants.length)
    ? noAvailableCoverageMessage(activeClient) : undefined;

  const hasQdCategorySelected = categoryProducts.some(
    (c) => c.underwritingType === "QD" && eligibleApplicants.get(c.id)?.length,
  );

  const selectedCoverageIds = useMemo(
    () =>
      Array.isArray(values.coverageSelections)
        ? (values.coverageSelections as string[])
        : [],
    [values.coverageSelections],
  );

  useEffect(() => {
    const rejected = Object.entries(productApplicants).flatMap(([id, applicants]) =>
      applicants.filter(applicant => !eligibleApplicants.get(id)?.includes(applicant)).map(applicant => [id, applicant] as const));
    if (!rejected.length) return;
    const rejectedProducts = new Set(rejected.map(([id]) => id));
    const applicants = { ...values.productApplicants as Record<string, CoverageApplicantId[]>, ...productApplicants };
    for (const [id, applicant] of rejected) applicants[id] = applicants[id].filter(person => person !== applicant);
    setPageValues({ productApplicants: applicants, coverageSelections: selectedCoverageIds.filter(id => !rejectedProducts.has(id) || applicants[id].length > 0) });
  }, [eligibleApplicants, productApplicants, selectedCoverageIds, setPageValues, values.productApplicants]);

  // ── Applicant helpers ──────────────────────────────────────────────────
  const getVisibleApplicants = useCallback(
    (applicants: CoverageApplicantId[], productId?: string): CoverageApplicantId[] => {
      if (productId) return eligibleApplicants.get(productId) ?? [];
      return applicants.filter((a) => {
        if (a === "member") return true;
        if (a === "spouse") return selectedDependents.includes("spouse");
        if (a === "child") return selectedDependents.includes("child");
        return false;
      });
    },
    [eligibleApplicants, selectedDependents],
  );

  // ── Rate calculation helpers ───────────────────────────────────────────
  const beginRateCalculation = useCallback((rateKey: string) => {
    window.clearTimeout(rateCalculationTimersRef.current[rateKey]);

    setCalculatingRateKeys((current) => {
      const next = new Set(current);
      next.add(rateKey);
      return next;
    });

    rateCalculationTimersRef.current[rateKey] = window.setTimeout(() => {
      setCalculatingRateKeys((current) => {
        const next = new Set(current);
        next.delete(rateKey);
        return next;
      });
      delete rateCalculationTimersRef.current[rateKey];
    }, RATE_CALCULATION_DELAY_MS);
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    const rateCalculationTimers = rateCalculationTimersRef.current;
    return () => {
      Object.values(rateCalculationTimers).forEach((timerId) => {
        window.clearTimeout(timerId);
      });
      if (frequencyTimerRef.current != null) {
        window.clearTimeout(frequencyTimerRef.current);
      }
      if (selectionTimerRef.current != null) {
        window.clearTimeout(selectionTimerRef.current);
      }
    };
  }, []);

  // Auto-show products when categories don't need additional questions
  useEffect(() => {
    if (
      selectedCategories.length > 0 &&
      !needsAdditionalQuestions &&
      !showProducts
    ) {
      revealProducts();
    }
  }, [
    selectedCategories,
    needsAdditionalQuestions,
    showProducts,
    revealProducts,
  ]);

  // On mount: if categories are restored and there are existing coverage selections, auto-reveal products
  useEffect(() => {
    if (
      selectedCategories.length > 0 &&
      needsAdditionalQuestions &&
      !showProducts &&
      selectedCoverageIds.length > 0
    ) {
      revealProducts();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!showProducts) return;
    const patch = coveragePreselection(categoryProducts, values);
    if (patch) setPageValues(patch);
  }, [showProducts, categoryProducts, values, setPageValues]);

  // Seed configured/campaign defaults without turning them into elections.
  useEffect(() => {
    if (!showProducts || categoryProducts.length === 0) return;

    const nextAmounts = { ...storedAmounts };
    let hasChanges = false;

    for (const coverage of categoryProducts) {
      const visibleApplicants = getVisibleApplicants(coverage.applicants, coverage.id);
      for (const applicantId of visibleApplicants) {
        const key = `${coverage.id}:${applicantId}`;
        const control = resolveApplicationCoverage(coverage, applicantId, values, coverages).amountControl;
        if (nextAmounts[key] == null || control.locked && nextAmounts[key] !== control.defaultAmount) {
          const firstNonZero = control.defaultAmount;
          if (firstNonZero != null) {
            nextAmounts[key] = firstNonZero;
            hasChanges = true;
          }
        }
      }
    }

    if (hasChanges) {
      setPageValues({ coverageAmounts: nextAmounts });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showProducts, categoryProducts, values.coverageEntryScope]);

  useEffect(() => {
    const amounts = { ...storedAmounts };
    const waiting = { ...storedWaitingPeriods };
    const benefits = { ...storedMaxBenefitPeriods };
    let changed = false;
    for (const product of coverages) for (const applicant of productApplicants[product.id] ?? []) {
      const result = resolveApplicationCoverage(product, applicant, values, coverages);
      const key = `${product.id}:${applicant}`;
      // No available choices can be a temporary conflict or missing information.
      // Preserve the saved amount until a valid replacement is actually known.
      if (result.amountControl.defaultAmount !== undefined && (result.amountControl.locked && amounts[key] !== result.amountControl.defaultAmount || amounts[key] !== 0 && !result.amounts.includes(amounts[key]))) {
        const next = result.amountControl.defaultAmount;
        if (amounts[key] !== next) { amounts[key] = next; changed = true; }
      }
      for (const [target, constraint] of [[waiting, result.waitingPeriod], [benefits, result.benefitPeriod]] as const) {
        if (constraint.options?.length === 0) {
          if (Object.hasOwn(target, key)) { delete target[key]; changed = true; }
          if (product.applicants.length === 1 && Object.hasOwn(target, product.id)) { delete target[product.id]; changed = true; }
          continue;
        }
        const current = target[key] ?? target[product.id];
        const required = constraint.requiredValue ?? (current && constraint.options?.length && !constraint.options.some(o => o.value === current) ? constraint.options[0].value : undefined);
        const next = required ?? target[key] ?? target[product.id] ?? constraint.options?.[0]?.value;
        if (next !== undefined && target[key] !== next) { target[key] = next; changed = true; }
      }
    }
    if (changed) setPageValues({ coverageAmounts: amounts, coverageWaitingPeriods: waiting, coverageMaxBenefitPeriods: benefits });
  }, [values, coverages, productApplicants, storedAmounts, storedWaitingPeriods, storedMaxBenefitPeriods, setPageValues]);

  // ── Handlers ───────────────────────────────────────────────────────────

  function handleCategoryToggle(categoryId: CoverageCategoryId) {
    const isAdding = !selectedCategories.includes(categoryId);
    const categoryRequiresQuestions = hasQuestionsFor([categoryId]);

    if (isAdding && categoryRequiresQuestions && showProducts) {
      setShowProducts(false);
    }

    if (!isAdding) {
      const productsInCategory = coverages
        .filter((c) => c.categoryId === categoryId)
        .map((c) => c.id);

      const nextSelectedCoverageIds = selectedCoverageIds.filter(
        (id) => !productsInCategory.includes(id),
      );

      const nextProductApplicants = { ...productApplicants };
      const nextAmounts = { ...storedAmounts };
      for (const prodId of productsInCategory) {
        delete nextProductApplicants[prodId];
        for (const key of Object.keys(nextAmounts)) {
          if (key.startsWith(`${prodId}:`)) {
            delete nextAmounts[key];
          }
        }
      }

      setPageValues({
        coverageSelections: nextSelectedCoverageIds,
        productApplicants: nextProductApplicants,
        coverageAmounts: nextAmounts,
      });

      const nextCategories = selectedCategories.filter(
        (id) => id !== categoryId,
      );
      if (nextCategories.length === 0) {
        setShowProducts(false);
      }

      setSelectedCategories(nextCategories);
      setPageValues({ selectedCategoryChips: nextCategories });
      return;
    }

    const nextCategories = [...selectedCategories, categoryId];
    setSelectedCategories(nextCategories);
    setPageValues({ selectedCategoryChips: nextCategories });
  }

  function toggleApplicantForProduct(
    coverageId: string,
    applicant: CoverageApplicantId,
  ) {
    const currentApplicants = productApplicants[coverageId] ?? [];
    const isAdding = !currentApplicants.includes(applicant);
    const product = coverages.find(product => product.id === coverageId);
    if (!product || !product.applicants.includes(applicant) || isAdding && !eligibleApplicants.get(coverageId)?.includes(applicant)) return;
    if (isAdding && resolveApplicationCoverage(product, applicant, values, coverages).prerequisiteError) return;
    const nextApplicants = isAdding
      ? [...currentApplicants, applicant]
      : currentApplicants.filter((a) => a !== applicant);

    let nextSelectedCoverageIds = [...selectedCoverageIds];
    const currentlySelected = selectedCoverageIds.includes(coverageId);
    if (nextApplicants.length > 0 && !currentlySelected) {
      nextSelectedCoverageIds = [...selectedCoverageIds, coverageId];
    } else if (nextApplicants.length === 0 && currentlySelected) {
      nextSelectedCoverageIds = selectedCoverageIds.filter(
        (id) => id !== coverageId,
      );
    }

    const nextAmounts = { ...storedAmounts };
    if (isAdding) {
      const coverage = categoryProducts.find((c) => c.id === coverageId);
      if (coverage) {
        const key = `${coverageId}:${applicant}`;
        if (nextAmounts[key] == null || nextAmounts[key] === 0 && !selectedRiderOnly(coverage, applicant, values)) {
          const firstNonZero = resolveApplicationCoverage(coverage, applicant, values, coverages).amountControl.defaultAmount;
          if (firstNonZero != null) {
            nextAmounts[key] = firstNonZero;
          }
        }
      }
    }

    setSelectionCalculating(true);
    if (selectionTimerRef.current != null) {
      window.clearTimeout(selectionTimerRef.current);
    }
    selectionTimerRef.current = window.setTimeout(() => {
      setSelectionCalculating(false);
      selectionTimerRef.current = null;
    }, RATE_CALCULATION_DELAY_MS);

    setPageValues({
      coverageSelections: nextSelectedCoverageIds,
      productApplicants: {
        ...productApplicants,
        [coverageId]: nextApplicants,
      },
      coverageAmounts: nextAmounts,
    });

    if (isAdding) {
      // Show the "Coverage added" drawer only on the very first product added
      // from a state of zero selections. For all subsequent adds, show a snackbar.
      const wasEmpty = selectedCoverageIds.length === 0 && !currentlySelected;
      if (wasEmpty && !initialDrawerShownRef.current) {
        initialDrawerShownRef.current = true;
        setSummaryDrawerOpen(true);
      } else {
        setAddedSnackbarOpen(true);
      }
    }
  }

  function handleAmountChange(key: string, amount: number, riderOnlyId?: string) {
    const [productId, applicant] = key.split(":");
    const product = coverages.find(product => product.id === productId);
    if (!product || !generateAmountChoices(product, applicant as CoverageApplicantId).includes(amount)) return;
    if (resolveApplicationCoverage(product, applicant as CoverageApplicantId, values, coverages).amountControl.locked) return;
    beginRateCalculation(key);
    setPageValues(changeCoverageAmount(product, applicant as CoverageApplicantId, values, amount, riderOnlyId));
  }

  function handleFrequencyToggle(newFrequency: EstimatedRateFrequency) {
    setRateFrequency(newFrequency);
    setFrequencyCalculating(true);
    if (frequencyTimerRef.current != null) {
      window.clearTimeout(frequencyTimerRef.current);
    }
    frequencyTimerRef.current = window.setTimeout(() => {
      setFrequencyCalculating(false);
      frequencyTimerRef.current = null;
    }, RATE_CALCULATION_DELAY_MS);
  }

  function handleRiderToggle(
    coverageId: string,
    riderId: string,
    applicantId: CoverageApplicantId,
  ) {
    const product = coverages.find(product => product.id === coverageId);
    if (product && selectedRiderOnly(product, applicantId, values)) return;
    const key = `${coverageId}:${riderId}:${applicantId}`;
    const rateKey = `${coverageId}:${applicantId}`;
    beginRateCalculation(rateKey);
    setPageValues({
      coverageRiders: { ...storedRiders, [key]: !storedRiders[key] },
    });
  }

  function handleRiderAmountChange(
    coverageId: string,
    riderId: string,
    applicantId: CoverageApplicantId,
    amount: number,
  ) {
    const product = coverages.find(product => product.id === coverageId);
    const standalone = product && selectedRiderOnly(product, applicantId, values);
    if (standalone && standalone.id !== riderId) return;
    const key = `${coverageId}:${riderId}:${applicantId}`;
    const rateKey = `${coverageId}:${applicantId}`;
    beginRateCalculation(rateKey);
    setPageValues({
      coverageRiderAmounts: { ...storedRiderAmounts, [key]: amount },
    });
  }

  function handleWaitingPeriodChange(
    coverageId: string,
    value: string,
    applicantId?: CoverageApplicantId,
  ) {
    const coverage = categoryProducts.find((c) => c.id === coverageId);
    if (coverage) {
      const applicants = applicantId
        ? [applicantId]
        : (productApplicants[coverageId] ?? []);
      applicants.forEach((applicantId) => {
        beginRateCalculation(`${coverageId}:${applicantId}`);
      });
    }
    setPageValues({
      coverageWaitingPeriods: {
        ...storedWaitingPeriods,
        [applicantId ? `${coverageId}:${applicantId}` : coverageId]: value,
      },
    });
  }

  function handleMaxBenefitPeriodChange(
    coverageId: string,
    value: string,
    applicantId?: CoverageApplicantId,
  ) {
    const coverage = categoryProducts.find((c) => c.id === coverageId);
    if (coverage) {
      const applicants = applicantId
        ? [applicantId]
        : (productApplicants[coverageId] ?? []);
      applicants.forEach((applicantId) => {
        beginRateCalculation(`${coverageId}:${applicantId}`);
      });
    }
    setPageValues({
      coverageMaxBenefitPeriods: {
        ...storedMaxBenefitPeriods,
        [applicantId ? `${coverageId}:${applicantId}` : coverageId]: value,
      },
    });
  }

  const rateRequests = (showProducts ? categoryProducts : []).flatMap(product => getVisibleApplicants(product.applicants, product.id).map(applicant => ({
    productKey: product.id, applicant, amount: storedAmounts[`${product.id}:${applicant}`] ?? 0,
  })));
  const prototypeRates = usePrototypeRates(rateRequests, values, rateFrequency, 'coverage');

  // ── Premium calculation ────────────────────────────────────────────────

  function calcApplicantPremium(
    coverage: (typeof categoryProducts)[number],
    applicantId: CoverageApplicantId,
  ): number {
    const key = `${coverage.id}:${applicantId}`;
    if (productApplicants[coverage.id]?.includes(applicantId) && storedAmounts[key] == null) return NaN;
    // Zero new base coverage is not a quoted zero premium for the rider.
    if (selectedRiderOnly(coverage, applicantId, values)) return NaN;
    if (prototypeRates.enabled) { const price = prototypeRates.premium(key); return rateFrequency === "annual" ? price / 12 : price; }
    const amount = storedAmounts[key] ?? 0;
    return productMonthlyPremium(coverage, applicantId, amount, storedRiders, storedRiderAmounts);
  }

  function getRateDisplay(productId: string, applicant: CoverageApplicantId): RateDisplayState {
    const product = coverages.find(product => product.id === productId);
    if (!product) return { status: 'hidden' };
    if (selectedRiderOnly(product, applicant, values)) return { status: 'provided-separately' };
    if (prototypeRates.enabled) return prototypeRates.display(`${productId}:${applicant}`);
    return rateDisplayForAmount(getDisplayedPremium(calcApplicantPremium(product, applicant), rateFrequency));
  }

  const grandTotal = useMemo(() => {
    return categoryProducts
      .filter((c) => selectedCoverageIds.includes(c.id))
      .reduce((total, coverage) => {
        const applicants = productApplicants[coverage.id] ?? [];
        return (
          total +
          applicants.reduce(
            (sum, applicantId) =>
              sum + calcApplicantPremium(coverage, applicantId),
            0,
          )
        );
      }, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryProducts, selectedCoverageIds, productApplicants, storedAmounts, prototypeRates]);

  // ── Validation ─────────────────────────────────────────────────────────

  function validate(nextValues: Record<string, unknown>) {
    return (coverages.length ? noEligibleProductsMessage(coverages, nextValues) : undefined) ?? validateCoverageSubmission(coverages, nextValues, { deferProfileUnderwriting: true });
  }

  return {
    // Client / coverages
    activeClient,
    coverages,
    values,
    setPageValues,

    // Category state
    availableCategories,
    selectedCategories,
    categoryNeedsGender,
    categoryNeedsSmoker,
    categoryNeedsDi,
    categoryNeedsOo,
    categoryNeedsHours,
    needsAdditionalQuestions,
    clientCoverageQuestions,
    hasSpouse,

    // Product state
    showProducts,
    setShowProducts,
    categoryProducts,
    categoryEligibility,
    noProductsMessage,
    hasQdCategorySelected,
    selectedCoverageIds,
    productApplicants,
    storedAmounts,
    storedRiders,
    storedRiderAmounts,
    storedWaitingPeriods,
    storedMaxBenefitPeriods,

    // Rate state
    calculatingRateKeys,
    rateFrequency,
    frequencyCalculating,
    selectionCalculating,
    showRateFrequencyToggle,

    // Drawer / snackbar state
    summaryDrawerOpen,
    setSummaryDrawerOpen,
    addedSnackbarOpen,
    setAddedSnackbarOpen,

    // Handlers
    handleCategoryToggle,
    toggleApplicantForProduct,
    handleAmountChange,
    handleFrequencyToggle,
    handleRiderToggle,
    handleRiderAmountChange,
    handleWaitingPeriodChange,
    handleMaxBenefitPeriodChange,
    revealProducts,
    getVisibleApplicants,
    calcApplicantPremium,
    getRateDisplay,
    validate,

    // Computed
    grandTotal,
    generateAmountChoices,
  };
}
