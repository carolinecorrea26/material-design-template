import { riderDescription } from '../../domain/riderDescription';
import { shouldShowApplicantLabel } from '../../utils/applicantVisibility';
import { requirementText } from "../../domain/requirementContent";
import { requirementConfigurationValue } from '../../domain/requirementConfiguration';
import { coveragePeriodValue } from "../../domain/coverageRuntime";
import { requirementCoverageControl } from "../../domain/requirementFields";
import { combineRateDisplays, rateDisplayForAmount, type RateDisplayState } from '../../domain/rateDisplay';
import { orderCoveragePresentation, singleCoverageAmount } from "../../domain/coveragePresentation";
import CoverageAmountField from "./CoverageAmountField";
import EstimatedRate from "./EstimatedRate";
import { getRiderOnlyOptions, selectedRiderOnly } from "../../domain/coverageRiderOnly";
import { applicationRiderOptions } from "../../domain/applicationRiders";
import type { resolveApplicationCoverage } from "../../domain/coverageRuntime";
import {
  Alert,
  Box,
  Collapse,
  Stack,
  Typography,
} from "@mui/material";
import FeaturedBadge from "./FeaturedBadge";
import CategoryCard from "../layout/CategoryCard";
import CategoryHeader from "../layout/CategoryHeader";
import SectionHeading, { HeadingScope } from "../layout/SectionHeading";
import headingPresentation from "../../../requirements/global/configurations/presentation-tokens.json";
import { ApplicantSectionLabel } from "../layout/ApplicantSectionDivider";
import LoadingSpinner from "../feedback/LoadingSpinner";
import ControlledFieldRenderer from "../forms/ControlledFieldRenderer";
import FieldGrid from '../layout/FieldGrid';
import ProductCardSurface from "../layout/ProductCard";
import QuickDecisionInfoBox from "../content/QuickDecisionInfoBox";
import { getCoverageCategorySectionLabel } from "../../config/coverageCategories";
import {
  getResolvedApplicantSectionTitles,
  applicantIcons,
  coverageApplicantToSection,
} from "../../config/formSectionTitle";
import type {
  CoverageCategoryId,
  CoverageApplicantId,
} from "../../config/coverages/types";
import type {
  EstimatedRateFrequency,
} from "../../config/clients/types";
import { YES_NO_OPTIONS } from "../../config/constants";
import { formatUSD } from "../../utils/formatUSD";
import CoverageCart from "./CoverageCart";
import ProductCostBreakdown, {
  type ProductCostBreakdownItem,
} from "./ProductCostBreakdown";
import {
  getDisplayedPremium,
  } from "../../utils/coverageDisplay";
import { selectedRiderCharges } from "../../domain/pricing";
import { validRateBreakdown } from "../../domain/rateBreakdown";

type ResolvedCoverage = import("../../domain/coverage").CoverageDefinition & { featured: boolean };

const applicantCheckboxLabels = { member: requirementText("people.self"), spouse: requirementText("people.spouse"), child: requirementText("people.child") };

export type ProductPresentation = {
  productNames?: Record<string, string>;
  coverageConfig: import("../../config/clients/types").ClientCoverages;
  applicantLabels?: import("../../config/clients/types").ClientApplicantLabels;
  helpPhone?: import("../../config/clients/types").ClientConfig["support"]["helpPhone"];
  firstCategory?: string | null;
  featuredProduct?: string | null;
  aggregateNotes?: Partial<Record<CoverageCategoryId, import("../../config/coverageConstants").MaxAggregateNote | null>>;
  ratesSuppressed?: boolean;
  ratePresentations?: Record<string, ReturnType<typeof import("../../domain/ratePresentation").resolveRatePresentation>>;
};
const defaultPresentation: ProductPresentation = { coverageConfig: { categories: [], enabled: [] } };
type ProductCatalogProps = {
  controlDefinition?: typeof requirementCoverageControl;
  presentation?: ProductPresentation;
  applicationValues?: import("../../app/ApplicationFormContext").ApplicationFormValues;
  onExistingBenefitChange?: (field: string, value: string) => void;
  getRateDisplay?: (productId: string, applicant: CoverageApplicantId) => RateDisplayState;
  getCoverageBehavior?: (product: ResolvedCoverage, applicant: CoverageApplicantId) => ReturnType<typeof resolveApplicationCoverage>;
  availableCategories: Array<{
    id: CoverageCategoryId;
    label: string;
    icon: React.ElementType;
    shortLabel?: string;
  }>;
  selectedCategories: CoverageCategoryId[];
  categoryProducts: ResolvedCoverage[];
  categoryEligibility: Partial<Record<CoverageCategoryId, boolean>>;
  hasQdCategorySelected: boolean;
  selectedCoverageIds: string[];
  productApplicants: Record<string, CoverageApplicantId[]>;
  storedAmounts: Record<string, number>;
  storedRiders: Record<string, boolean>;
  storedRiderAmounts: Record<string, number>;
  storedWaitingPeriods: Record<string, string>;
  storedMaxBenefitPeriods: Record<string, string>;
  calculatingRateKeys: Set<string>;
  rateFrequency: EstimatedRateFrequency;
  frequencyCalculating: boolean;
  selectionCalculating: boolean;
  showRateFrequencyToggle: boolean;
  showProducts: boolean;
  productsLoading?: boolean;
  grandTotal: number;
  onToggleApplicant: (
    coverageId: string,
    applicant: CoverageApplicantId,
  ) => void;
  onAmountChange: (key: string, amount: number, riderOnlyId?: string) => void;
  onFrequencyToggle: (freq: EstimatedRateFrequency) => void;
  onRiderToggle: (
    coverageId: string,
    riderId: string,
    applicantId: CoverageApplicantId,
  ) => void;
  onRiderAmountChange: (
    coverageId: string,
    riderId: string,
    applicantId: CoverageApplicantId,
    amount: number,
  ) => void;
  onWaitingPeriodChange: (
    coverageId: string,
    value: string,
    applicantId?: CoverageApplicantId,
  ) => void;
  onMaxBenefitPeriodChange: (
    coverageId: string,
    value: string,
    applicantId?: CoverageApplicantId,
  ) => void;
  getVisibleApplicants: (
    applicants: CoverageApplicantId[],
    coverageId?: string,
  ) => CoverageApplicantId[];
  calcApplicantPremium: (
    coverage: ResolvedCoverage,
    applicantId: CoverageApplicantId,
  ) => number;
  generateAmountChoices: (
    coverage: ProductCatalogProps["categoryProducts"][number],
    applicantId?: CoverageApplicantId,
  ) => number[];
  hasSpouse: boolean;
};

export default function ProductCatalog(props: ProductCatalogProps) {
  const {
    getCoverageBehavior,
    onExistingBenefitChange,
    getRateDisplay,
    availableCategories,
    selectedCategories,
    categoryProducts,
    categoryEligibility,
    hasQdCategorySelected,
    selectedCoverageIds,
    productApplicants,
    storedAmounts,
    storedRiders,
    storedRiderAmounts,
    storedWaitingPeriods,
    storedMaxBenefitPeriods,
    calculatingRateKeys,
    rateFrequency,
    frequencyCalculating,
    selectionCalculating,
    showRateFrequencyToggle,
    showProducts,
    productsLoading,
    grandTotal,
    onToggleApplicant,
    onAmountChange,
    onFrequencyToggle,
    onRiderToggle,
    onRiderAmountChange,
    onWaitingPeriodChange,
    onMaxBenefitPeriodChange,
    getVisibleApplicants,
    calcApplicantPremium,
    generateAmountChoices,
    hasSpouse,
  } = props;

  const presentation = props.presentation ?? defaultPresentation;
  const { coverageConfig } = presentation;

  const categorySectionLabelOverrides = coverageConfig.categorySectionLabels;

  const additionalCoverageWarningMode =
    coverageConfig.additionalCoverageWarning ?? requirementConfigurationValue('coverage-increase-note');

  const additionalCoverageWarningText =
    additionalCoverageWarningMode === "applyForTotal"
      ? requirementText("coverage.increase.total-note")
      : requirementText("coverage.increase.additional-note");

  const orderedPresentation = orderCoveragePresentation(categoryProducts, coverageConfig, presentation.featuredProduct ?? null, presentation.firstCategory ?? null);
  const categoryDisplayOrder = orderedPresentation.categories;
  const orderedCategories = [...selectedCategories].sort((a, b) => categoryDisplayOrder.indexOf(a) - categoryDisplayOrder.indexOf(b));

  if (selectedCategories.length === 0 || !showProducts) return null;

  if (productsLoading) {
    return (
      <LoadingSpinner variant="spinner" messages={requirementText("coverage.product-catalog.loading-your-coverage-options")} />
    );
  }

  const calcCoveragePremium = (coverageId: string) => {
    const coverage = categoryProducts.find((c) => c.id === coverageId);
    if (!coverage) return 0;
    const applicants = productApplicants[coverageId] ?? [];
    return applicants.reduce(
      (sum, applicantId) => sum + calcApplicantPremium(coverage, applicantId),
      0,
    );
  };

  const isCoverageCalculating = (coverageId: string) => {
    const applicants = productApplicants[coverageId] ?? [];
    return (
      applicants.some((a) => calculatingRateKeys.has(`${coverageId}:${a}`)) ||
      frequencyCalculating
    );
  };

  return (
    <>
      {/* Section header */}
      <SectionHeading variant="h5" sx={{ mb: headingPresentation.headings.contentGap }}>
        {requirementText("coverage.product-catalog.your-eligible-coverage-options")}
      </SectionHeading>

      {/* QuickDecision note */}
      {hasQdCategorySelected && <QuickDecisionInfoBox />}

      {additionalCoverageWarningMode !== "hidden" && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {additionalCoverageWarningText}
        </Alert>
      )}

      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          gap: 3,
        }}
      >
        {/* Product boxes column */}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Collapse in={showProducts}>
            <Stack spacing={headingPresentation.headings.sectionGap}>
              <HeadingScope>
              {orderedCategories.map((categoryId) => {
                const category = availableCategories.find(
                  (c) => c.id === categoryId,
                );
                if (!category) return null;

                if (categoryEligibility[categoryId] === false) {
                  return (
                    <Stack spacing={2} key={categoryId}>
                      <CategoryHeader
                        label={getCoverageCategorySectionLabel(
                          categoryId,
                          categorySectionLabelOverrides,
                        )}
                        icon={category.icon}
                      />
                      <Alert severity="warning">{requirementText("coverage.product-catalog.based-on-your-answers-you-are-not-eligible")}{" "}
                        {category.label}{requirementText("coverage.product-catalog.coverage-at-this-time")}</Alert>
                    </Stack>
                  );
                }

                const productsInCategory = orderedPresentation.products.filter(
                  (c) => c.categoryId === categoryId && getVisibleApplicants(c.applicants, c.id).some(applicant => getCoverageBehavior?.(c, applicant).eligibility !== "ineligible"),
                );
                if (productsInCategory.length === 0) return null;

                const notes = presentation.aggregateNotes?.[categoryId];

                return (
                  <Stack spacing={2} key={categoryId}>
                    <CategoryCard
                      label={getCoverageCategorySectionLabel(
                        categoryId,
                        categorySectionLabelOverrides,
                      )}
                      icon={category.icon}
                    >
                      {notes && (
                        <Alert severity="info">
                          <Typography
                            variant="body2"
                            sx={{ mb: hasSpouse || notes.child ? 1 : 0 }}
                          >
                            {notes.member}
                          </Typography>
                          {hasSpouse && (
                            <Typography
                              variant="body2"
                              sx={{ mb: notes.child ? 1 : 0 }}
                            >
                              {notes.spouse}
                            </Typography>
                          )}
                          {notes.child && (
                            <Typography variant="body2">
                              {notes.child}
                            </Typography>
                          )}
                        </Alert>
                      )}
                      {productsInCategory.map((coverage) => (
                        <ProductCard
                          key={coverage.id}
                          coverage={coverage}
                          presentation={presentation}
                          applicationValues={props.applicationValues}
                          showMemberLabel={shouldShowApplicantLabel('member', props.applicationValues ?? {}, props.categoryProducts)}
                          controlDefinition={props.controlDefinition}
                          productApplicants={productApplicants}
                          storedAmounts={storedAmounts}
                          storedRiders={storedRiders}
                          storedRiderAmounts={storedRiderAmounts}
                          storedWaitingPeriods={storedWaitingPeriods}
                          storedMaxBenefitPeriods={storedMaxBenefitPeriods}
                          calculatingRateKeys={calculatingRateKeys}
                          rateFrequency={rateFrequency}
                          frequencyCalculating={frequencyCalculating}
                          onToggleApplicant={onToggleApplicant}
                          onAmountChange={onAmountChange}
                          onRiderToggle={onRiderToggle}
                          onRiderAmountChange={onRiderAmountChange}
                          onWaitingPeriodChange={onWaitingPeriodChange}
                          onMaxBenefitPeriodChange={onMaxBenefitPeriodChange}
                          getVisibleApplicants={getVisibleApplicants}
                          calcApplicantPremium={calcApplicantPremium}
                          getCoverageBehavior={getCoverageBehavior}
                          onExistingBenefitChange={onExistingBenefitChange}
                          getRateDisplay={getRateDisplay}
                          generateAmountChoices={generateAmountChoices}
                        />
                      ))}
                    </CategoryCard>
                  </Stack>
                );
              })}
              </HeadingScope>
            </Stack>
          </Collapse>
        </Box>
      </Box>

      {/* Estimated cost section (always below products) */}
      <Box sx={{ mt: 3 }}>
        {!presentation.ratesSuppressed && <CoverageCart
          variant="inline"
          frequencyField={(props.controlDefinition ?? requirementCoverageControl)("rate-frequency")}
          categoryProducts={categoryProducts}
          selectedCoverageIds={selectedCoverageIds}
          productApplicants={productApplicants}
          calculatingRateKeys={calculatingRateKeys}
          frequencyCalculating={frequencyCalculating}
          selectionCalculating={selectionCalculating}
          rateFrequency={rateFrequency}
          showRateFrequencyToggle={showRateFrequencyToggle}
          grandTotal={grandTotal}
          onFrequencyToggle={onFrequencyToggle}
          calcCoveragePremium={calcCoveragePremium}
          getCoverageRateDisplay={getRateDisplay ? id => combineRateDisplays((productApplicants[id] ?? []).map(applicant => getRateDisplay(id, applicant))) : undefined}
          isCoverageCalculating={isCoverageCalculating}
        />}
      </Box>
    </>
  );
}

// ── Product Card ──────────────────────────────────────────────────────────────

type ProductCardProps = {
  showMemberLabel?: boolean;
  presentation?: ProductPresentation;
  applicationValues?: ProductCatalogProps["applicationValues"];
  getCoverageBehavior?: ProductCatalogProps["getCoverageBehavior"];
  onExistingBenefitChange?: ProductCatalogProps["onExistingBenefitChange"];
  controlDefinition?: typeof requirementCoverageControl;
  getRateDisplay?: ProductCatalogProps["getRateDisplay"];
  coverage: ProductCatalogProps["categoryProducts"][number];
  productApplicants: Record<string, CoverageApplicantId[]>;
  storedAmounts: Record<string, number>;
  storedRiders: Record<string, boolean>;
  storedRiderAmounts: Record<string, number>;
  storedWaitingPeriods: Record<string, string>;
  storedMaxBenefitPeriods: Record<string, string>;
  calculatingRateKeys: Set<string>;
  rateFrequency: EstimatedRateFrequency;
  frequencyCalculating: boolean;
  onToggleApplicant: ProductCatalogProps["onToggleApplicant"];
  onAmountChange: ProductCatalogProps["onAmountChange"];
  onRiderToggle: ProductCatalogProps["onRiderToggle"];
  onRiderAmountChange: ProductCatalogProps["onRiderAmountChange"];
  onWaitingPeriodChange: ProductCatalogProps["onWaitingPeriodChange"];
  onMaxBenefitPeriodChange: ProductCatalogProps["onMaxBenefitPeriodChange"];
  getVisibleApplicants: ProductCatalogProps["getVisibleApplicants"];
  calcApplicantPremium: ProductCatalogProps["calcApplicantPremium"];
  generateAmountChoices: ProductCatalogProps["generateAmountChoices"];
};

export function ProductCard({
  showMemberLabel = false,
  controlDefinition = requirementCoverageControl,
  presentation = defaultPresentation, applicationValues = {},
  getCoverageBehavior,
  onExistingBenefitChange,
  getRateDisplay,
  coverage,
  productApplicants,
  storedAmounts,
  storedRiders,
  storedRiderAmounts,
  storedWaitingPeriods,
  storedMaxBenefitPeriods,
  calculatingRateKeys,
  rateFrequency,
  frequencyCalculating,
  onToggleApplicant,
  onAmountChange,
  onRiderToggle,
  onRiderAmountChange,
  onWaitingPeriodChange,
  onMaxBenefitPeriodChange,
  getVisibleApplicants,
  calcApplicantPremium,
  generateAmountChoices,
}: ProductCardProps) {
  const ratePresentation = presentation.ratePresentations?.[coverage.id];
  const ratesSuppressed = presentation.ratesSuppressed;
  const breakdownConfig = presentation.coverageConfig.productEstimatedCostBreakdown;
  const resolvedSectionTitles = getResolvedApplicantSectionTitles(presentation.applicantLabels);
  const visibleApplicants = getVisibleApplicants(
    coverage.applicants,
    coverage.id,
  ).filter(applicant => getCoverageBehavior?.(coverage, applicant).eligibility !== "ineligible");
  const currentApplicants = productApplicants[coverage.id] ?? [];
  const hasAnyApplicantSelected = currentApplicants.length > 0;
  const rateSuffix = rateFrequency === "annual" ? "/yr" : "/mo";
  const isMultiApplicant = visibleApplicants.length > 1;

  const quoted = currentApplicants.map(applicant => {
    const state = getRateDisplay?.(coverage.id, applicant);
    const charges = selectedRiderCharges(coverage, applicant, storedAmounts[`${coverage.id}:${applicant}`] ?? 0, storedRiders, storedRiderAmounts);
    return state?.status === 'available' && validRateBreakdown(state.breakdown, state.amount, charges.length)
      ? { applicant, components: state.breakdown, charges } : null;
  });
  const divisor = rateFrequency === 'annual' ? 12 : 1;
  let premiumCost = 0;
  const riderItems: ProductCostBreakdownItem[] = [];
  for (const price of quoted) if (price) for (const component of price.components) {
    if (component.kind === 'base' && price.applicant !== 'child') { premiumCost += component.amount / divisor; continue; }
    const label = component.label ?? (component.kind === 'rider' ? price.charges[component.riderIndex!].rider.name
      : component.kind === 'base' ? requirementText('coverage.rider.child-fallback')
      : component.kind === 'adjustment' ? requirementText('coverage.cost-breakdown.adjustment') : requirementText('coverage.cost-breakdown.fee'));
    riderItems.push({ key: `${price.applicant}:${component.key}`, label: isMultiApplicant ? `${label} (${applicantCheckboxLabels[price.applicant]})` : label, amount: component.amount / divisor });
  }
  const shouldShowBreakdown = breakdownConfig?.enabled === true && quoted.length > 0 && quoted.every(Boolean)
    && !currentApplicants.some(applicant => selectedRiderOnly(coverage, applicant, applicationValues));

  if (!visibleApplicants.length) return null;

  return (
    <ProductCardSurface
      selected={hasAnyApplicantSelected}
      productName={presentation.productNames?.[coverage.id] ?? coverage.name}
      brochureUrl={coverage.brochureUrl}
      description={coverage.description ?? coverage.definition}
      descriptionNotice={coverage.descriptionNotice}
      quickDecision={!coverage.underwritingBands?.length && coverage.underwritingType === "QD"}
      headerAction={coverage.featured && <FeaturedBadge />}
    >
      {/* Product-level warning alert */}
      {coverage.productWarning && (
        <Alert severity="info" sx={coverage.productWarning.presentation === "required-disclosure" ? { fontSize: "14pt" } : undefined}>
          {coverage.productWarning.title && (
            <Typography variant="subtitle2" component="p" sx={{ mb: 1 }}>
              {coverage.productWarning.title}
            </Typography>
          )}
          {coverage.productWarning.message}
        </Alert>
      )}

      {/* Product-level additional content */}
      {coverage.productContent && coverage.productContent.length > 0 && (
        <Box
          sx={{
            backgroundColor: "background.paper",
            border: "1px solid",
            borderColor: "divider",
            borderRadius: "16px",
            p: 2,
          }}
        >
          {coverage.productContent.map((block, i) => {
            if (typeof block === "string") {
              return (
                <Typography key={i} variant="caption" sx={{ mb: 1 }}>
                  {block}
                </Typography>
              );
            }
            switch (block.type) {
              case "heading":
                return (
                  <SectionHeading
                    key={i}
                    variant="subtitle1"
                    fontWeight={700}
                    sx={{ textAlign: "center", mb: 0.5 }}
                  >
                    {block.text}
                  </SectionHeading>
                );
              case "paragraph":
                return (
                  <Typography key={i} variant="body1" sx={{ mb: 1.5 }}>
                    {block.text}
                  </Typography>
                );
              case "list":
                return (
                  <Box key={i} component="ul" sx={{ pl: 2.5, mb: 1.5, mt: 0 }}>
                    {block.items.map((item, j) => (
                      <Typography
                        key={j}
                        component="li"
                        variant="body1"
                        sx={{ mb: 0.5 }}
                      >
                        {item}
                      </Typography>
                    ))}
                  </Box>
                );
              case "section":
                return (
                  <Box key={i} sx={{ mb: 1.5 }}>
                    <SectionHeading
                      variant="subtitle1"
                      fontWeight={700}
                      sx={{ mb: 0.5 }}
                    >
                      {block.heading}
                    </SectionHeading>
                    {block.body.map((line, j) => (
                      <Typography key={j} variant="body1" sx={{ mb: 0.5 }}>
                        {line}
                      </Typography>
                    ))}
                  </Box>
                );
              default:
                return null;
            }
          })}
        </Box>
      )}

      {/* Per-applicant sections */}
      <Stack spacing={isMultiApplicant ? 3 : 2} sx={{ mt: 1 }}>
        {visibleApplicants.map((applicantId) => {
          const behavior = getCoverageBehavior?.(coverage, applicantId);
          const isSelected = currentApplicants.includes(applicantId);
          const sectionId = coverageApplicantToSection[applicantId];
          const key = `${coverage.id}:${applicantId}`;
          const choices = generateAmountChoices(coverage, applicantId);
          const standaloneOptions = getRiderOnlyOptions(coverage, applicantId);
          const standalone = selectedRiderOnly(coverage, applicantId, applicationValues);
          const isRiderOnly = !!standalone;
          const currentAmount = storedAmounts[key] ?? 0;
          const hasAmountSelection = storedAmounts[key] != null;
          const selectValue = standalone ? `rider-only:${standalone.id}` : hasAmountSelection && choices.includes(currentAmount) && (currentAmount !== 0 || !standaloneOptions.length) ? currentAmount : "";
          const isCalculatingRate = calculatingRateKeys.has(key);
          const premium = calcApplicantPremium(coverage, applicantId);
          const displayedPremium = getDisplayedPremium(premium, rateFrequency);
          const applicantNote = coverage.applicantNotes?.[applicantId];
          const existingBenefitField = coverage.requirements?.dependencies?.find(rule => rule.applicantType === applicantId && rule.existingBenefitField)?.existingBenefitField;
          const disabledSelection = !isSelected && (!!behavior?.prerequisiteError || behavior?.residencyExcluded === true || applicantId === "child" && behavior?.selectable === false);
          const existingCoverageQuestion = behavior?.existingCoverageQuestion;
          const selectionField = controlDefinition("add-coverage", applicantId);
          const selectionHelp = behavior?.residencyExcluded && disabledSelection
            ? requirementText("coverage.error.applicant-ineligible")
            : behavior?.prerequisiteError ?? (disabledSelection ? behavior?.messages[0] ?? selectionField.helperText : selectionField.helperText);
          const waitingPeriodOptions = behavior?.waitingPeriod.options ??
            coverage.waitingPeriodOptionsByApplicant?.[applicantId] ??
            coverage.waitingPeriodOptions;
          const maxBenefitPeriodOptions = behavior?.benefitPeriod.options ??
            coverage.maxBenefitPeriodOptionsByApplicant?.[applicantId] ??
            coverage.maxBenefitPeriodOptions;
          const applicantOptionKey = `${coverage.id}:${applicantId}`;

          return (
            <Box key={applicantId}>
              {(applicantId !== 'member' || isMultiApplicant || showMemberLabel) && (
                <ApplicantSectionLabel
                  label={resolvedSectionTitles[sectionId]}
                  icon={applicantIcons[sectionId]}
                  sx={{ mb: 1.5 }}
                />
              )}

              {/* Applicant-level info note */}
              {applicantNote && (
                <Alert severity="info" sx={{ mb: 1.5 }}>
                  {applicantNote}
                </Alert>
              )}

              {behavior?.notices.map(notice => <Alert key={notice} severity="info" sx={{ mb: 1 }}>{notice}</Alert>)}
              {/* Benefit amount & cost */}
              <FieldGrid sx={{ mt: 1.5 }}>
                {existingCoverageQuestion && onExistingBenefitChange && <ControlledFieldRenderer
                  field={{ id: existingCoverageQuestion.key, label: existingCoverageQuestion.label, inputType: "radio", options: YES_NO_OPTIONS }}
                  value={String(applicationValues[existingCoverageQuestion.key] ?? "")}
                  onChange={value => onExistingBenefitChange(existingCoverageQuestion.key, String(value))}
                />}
                {existingBenefitField && onExistingBenefitChange && <ControlledFieldRenderer
                  field={controlDefinition(existingBenefitField, applicantId)}
                  value={String(applicationValues[existingBenefitField] ?? "")}
                  onChange={value => onExistingBenefitChange(existingBenefitField, String(value ?? ""))}
                />}
                {coverage.benefitAmountElection !== false && <CoverageAmountField
                  displayAmount={singleCoverageAmount(choices, standaloneOptions.length > 0 || isSelected && hasAmountSelection && currentAmount === 0)}
                  field={{ ...controlDefinition("coverage-amount", applicantId), id: `${key}-amount`, label: controlDefinition("coverage-amount", applicantId).label, disabled: behavior?.amountControl?.locked, options: [
                    ...standaloneOptions.map(rider => ({ value: `rider-only:${rider.id}`, label: requirementText("coverage.rider.only-label", { rider: rider.name }) })),
                    ...choices.filter(amount => amount !== 0 || !standaloneOptions.length).map(amount => ({ value: String(amount), label: formatUSD(amount, 0) })),
                  ] }}
                  value={String(selectValue)}
                  onChange={next => {
                    const value = String(next);
                    if (value.startsWith("rider-only:")) onAmountChange(key, 0, value.slice("rider-only:".length));
                    else onAmountChange(key, Number(value));
                  }}
                />}
                <Box>
                  <ControlledFieldRenderer
                    field={{ ...selectionField, id: `${key}-selected`, disabled: disabledSelection, helperText: selectionHelp }}
                    value={isSelected}
                    onChange={() => onToggleApplicant(coverage.id, applicantId)}
                  />
                </Box>

                {/* Additional fields when applicant is selected */}
                {((isSelected && currentAmount > 0) || isRiderOnly) && (
                  <>
                    {/* Period controls follow the options configured for this product and applicant. */}
                    {!!waitingPeriodOptions?.length && (
                        <ControlledFieldRenderer
                          field={{
                            ...controlDefinition("waiting-period", applicantId === "child" ? "member" : applicantId), id: `${applicantOptionKey}-waiting-period`,
                            disabled: isRiderOnly || !!behavior?.waitingPeriod.requiredValue, options: waitingPeriodOptions,
                            helperText: controlDefinition("waiting-period", applicantId === "child" ? "member" : applicantId).helperText,
                          }}
                          value={coveragePeriodValue({ options: waitingPeriodOptions, requiredValue: behavior?.waitingPeriod.requiredValue }, storedWaitingPeriods[applicantOptionKey] ?? storedWaitingPeriods[coverage.id]) ?? ""}
                          onChange={value => onWaitingPeriodChange(coverage.id, String(value), applicantId)}
                        />
                      )}

                    {!!maxBenefitPeriodOptions?.length && (
                        <ControlledFieldRenderer
                          field={{
                            ...controlDefinition("benefit-option", applicantId === "child" ? "member" : applicantId),
                            id: `${applicantOptionKey}-max-benefit-period`,
                            disabled: isRiderOnly || !!behavior?.benefitPeriod.requiredValue, options: maxBenefitPeriodOptions,
                            helperText: coverage.categoryId === "OO" ? requirementText("coverage.product-catalog.the-maximum-length-of-time-office-overhead-benefits") : undefined,
                          }}
                          value={coveragePeriodValue({ options: maxBenefitPeriodOptions, requiredValue: behavior?.benefitPeriod.requiredValue }, storedMaxBenefitPeriods[applicantOptionKey] ?? storedMaxBenefitPeriods[coverage.id]) ?? ""}
                          onChange={value => onMaxBenefitPeriodChange(coverage.id, String(value), applicantId)}
                        />
                      )}
                  </>
                )}

                {/* Riders follow the same selection boundary as benefit periods. */}
                {isSelected && (currentAmount > 0 || isRiderOnly) && coverage.riders && coverage.riders.length > 0 && (
                  <Box>
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 700, mb: 1 }}
                    >{requirementText("coverage.product-catalog.optional-benefit-s")}</Typography>
                    <FieldGrid>
                      {coverage.riders
                        .filter(
                          (rider) =>
                            (!rider.applicants || rider.applicants.includes(applicantId)) && (!rider.dependentApplicant || Array.isArray(applicationValues.dependents) && applicationValues.dependents.includes(rider.dependentApplicant)),
                        )
                        .map((rider) => {
                        const riderKey = `${coverage.id}:${rider.id}:${applicantId}`;
                        const isChecked = !!storedRiders[riderKey];
                        const options = applicationRiderOptions(coverage, rider, applicantId, applicationValues);

                        return (
                          <Box key={rider.id} sx={rider.displayAsProduct ? { border: "1px solid", borderColor: "divider", borderRadius: 1, p: 2 } : undefined}>
                            <FieldGrid>
                            {rider.dependentApplicant && <ApplicantSectionLabel label={resolvedSectionTitles[coverageApplicantToSection[rider.dependentApplicant]]} sx={{ mb: 1 }} />}
                            <ControlledFieldRenderer
                              field={{ ...controlDefinition("rider", applicantId === "child" ? "member" : applicantId), id: `${riderKey}-selected`, label: rider.name, helperText: riderDescription(rider, applicantId), disabled: isRiderOnly || rider.included || !options.available }}
                              value={isChecked}
                              onChange={() => onRiderToggle(coverage.id, rider.id, applicantId)}
                            />

                            {rider.hasAmount &&
                              isChecked &&
                              rider.coverageAmounts && (
                                <ControlledFieldRenderer
                                  field={{
                                    ...controlDefinition("rider-amount", applicantId === "child" ? "member" : applicantId), id: `${riderKey}-amount`, label: rider.amountLabel ?? controlDefinition("rider-amount", applicantId === "child" ? "member" : applicantId).label,
                                    disabled: isRiderOnly && standalone?.id !== rider.id,
                                    options: [...(rider.included || rider.dependentApplicant || isRiderOnly || options.configured ? [] : [0]), ...options.choices].map(amount => ({ value: String(amount), label: formatUSD(amount, 0) })),
                                  }}
                                  value={String(storedRiderAmounts[riderKey] ?? rider.defaultAmount ?? 0)}
                                  onChange={value => onRiderAmountChange(coverage.id, rider.id, applicantId, Number(value))}
                                />
                              )}
                            {!ratesSuppressed && rider.referenceRateTable && <EstimatedRate display={{ status: 'reference-table', table: rider.referenceRateTable }} />}
                            </FieldGrid>
                          </Box>
                        );
                      })}
                    </FieldGrid>
                  </Box>
                )}

                {/* Message when amount is $0 */}
                {isSelected && hasAmountSelection && currentAmount === 0 && !isRiderOnly && (
                  <Alert severity="info" icon={false} sx={{ mt: 1 }}>{requirementText("coverage.product-catalog.you-have-selected-0-for-this-coverage-this")}</Alert>
                )}

                {/* Estimated cost */}
                {hasAmountSelection && currentAmount > 0 && !ratesSuppressed && (
                  <Stack
                    direction="row"
                    spacing={1}
                    justifyContent="flex-end"
                    alignItems="center"
                    sx={{ minHeight: 21 }}
                  >
                    <EstimatedRate
                      display={getRateDisplay?.(coverage.id, applicantId) ?? (ratePresentation?.referenceTable ? { status: 'reference-table', table: ratePresentation.referenceTable } : ratePresentation?.rateArea === 'hidden' ? { status: 'hidden' } : rateDisplayForAmount(displayedPremium))}
                      amount={displayedPremium} suffix={rateSuffix} isCalculating={isCalculatingRate || frequencyCalculating}
                      label={<>{requirementText("coverage.estimated-cost")}<sup>1</sup>:</>} appearance="product"
                    />
                  </Stack>
                )}
              </FieldGrid>
            </Box>
          );
        })}
      </Stack>

      {shouldShowBreakdown && !ratesSuppressed && (
        <ProductCostBreakdown
          premiumCost={premiumCost}
          riderItems={riderItems}
          rateFrequency={rateFrequency}
        />
      )}
    </ProductCardSurface>
  );
}
