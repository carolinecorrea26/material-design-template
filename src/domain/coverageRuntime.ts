import { requirementValidationMessage } from './requirementValidations';
import { requirementText } from './requirementContent';
import { applicantSupportPhone } from './configuration';
import { verifiedPortfolioAmount, verifiedCoverageElections } from "./tpaPortfolioAmounts";
import { applicationRiderOptions } from "./applicationRiders";
import { applicantPortfolioProcessing, applicantPortfolioProducts, portfolioHealthPage } from "./portfolioHealthParticipation";
import { getPrototypeLibrary, type PrototypeLibrary } from "./prototypeLibrary";
import { resolveJourneyUnderwriting } from "./coverageJourney";
import { prototypeApplicantOperand } from "./prototypeApplicantOperands";
import { prototypeCoverageDecision } from "./prototypeCoverageDecision";
import type { CoverageApplicantId, CoverageDefinition, CoverageUnderwritingType } from "./coverage";
import { coverageRelationshipErrors, evaluateEligibility, resolveBenefitLimit, resolveUnderwritingBand, type RequirementResult } from "./coverageRequirements";
import { applicationApplicantFacts, applicationApplicantFactSet, numericFact } from "../utils/applicantFacts";
import { formatUSD } from '../utils/formatUSD';
import { getCoverageAmountChoices } from "../utils/coverageAmounts";
import { selectedRiderOnly } from "./coverageRiderOnly";
import { isSelectionPolicy } from "./coverageSelectionPolicy";
import { categoryEligibility, readCategoryEligibilityPolicy } from "./categoryEligibilityPolicy";
import { resolveAssociationEligibility } from "./associationEligibilityPolicy";
import { resolveCoverageJourneyPolicy } from "./coverageJourneyPolicy";
import { applicationUnderwritingContext } from "./quickDecisionPolicy";
import { requirementCoverageAmounts, requirementCoverageEligibility, requirementCoverageFacts, requirementCoverageResidencyMessage } from "./requirementCoveragePolicy";
import { offeredBenefitPeriods } from "./benefitPolicy";
import { getCoverageAmountControl } from "./coveragePresentation";
import { selectedApplicationApplicants } from './applicantParticipation';
import { coverageLifeMaximumError } from './coverageSubmitValidation';
import { requirementCoverageSubmitAlert } from './requirementCoveragePolicy';
import type { ClientConfig } from '../config/clients/types';

export function applicationCoverageName(product: CoverageDefinition, values: Record<string, unknown>, library: PrototypeLibrary | null = getPrototypeLibrary()) {
  const association = values.association ?? values.membership;
  const policy = library ? resolveCoverageJourneyPolicy(library.site, product.id) : null;
  return typeof association === "string" ? policy?.associationDisplayNames?.[association] ?? product.name : product.name;
}

export type ResolutionStatus = "no-rule" | "resolved" | "needs-information" | "unresolved";
export type UnderwritingOutcome = { status: ResolutionStatus; underwritingType?: CoverageUnderwritingType; healthPage?: "health-tele" | "health-di-supp" | "health-si" | "health-qd" | null; missingFacts?: string[] };
export function applicationUnderwriting(product: CoverageDefinition, applicant: CoverageApplicantId, values: Record<string, unknown>, library: PrototypeLibrary | null = getPrototypeLibrary()): UnderwritingOutcome {
  if (selectedRiderOnly(product, applicant, values)) {
    if (!library) return { status: "no-rule", underwritingType: product.underwritingType };
    const policies = library.site.configuration.products.find(row => row.productKey === product.id)?.selectionPolicies ?? [];
    const policy = policies[0]?.value;
    if (policies.length !== 1 || !isSelectionPolicy(policy) || !policy.modes.includes("rider-only") || !policy.riderOnlyApplicants.includes(applicant)) return { status: "unresolved" };
    return { status: "resolved", underwritingType: policy.healthForRiderOnly ? "FUW" : product.underwritingType };
  }
  if (library) {
    const applicantClass = prototypeApplicantOperand(library, product.id, applicant, values, "applicantClass");
    const amount = (values.coverageAmounts as Record<string, number> | undefined)?.[`${product.id}:${applicant}`];
    const candidates = applicant === "child" ? productApplicantEligibility(product, applicant, values, library) : null;
    if (candidates && !candidates.eligible.length) return { status: candidates.status === "needs-information" ? "needs-information" : "unresolved" };
    const outcomes = (candidates?.eligible ?? applicationApplicantFactSet(values, applicant)).map(facts => resolveJourneyUnderwriting(library.site, product.id, applicant, facts.ageYears, amount, typeof applicantClass === "string" ? applicantClass : undefined, facts.associationKey, applicationUnderwritingContext(library.site, product.id, applicant, values)));
    if (outcomes.some(outcome => outcome.status === "unresolved")) return { status: "unresolved" };
    if (outcomes.some(outcome => outcome.status === "needs-information")) return { status: "needs-information", missingFacts: [...new Set(outcomes.flatMap(outcome => "missingFacts" in outcome ? outcome.missingFacts : ["applicant-information"]))] };
    const pathways = [...new Set(outcomes.map(outcome => outcome.pathway))];
    const portfolioPage = resolveCoverageJourneyPolicy(library.site, product.id)?.healthPageForPortfolio ? portfolioHealthPage(library.site, product.id, applicant, pathways[0], applicantPortfolioProducts(library.site, applicant, values), applicantPortfolioProcessing(library.site, applicant, values)) : { status: "unmatched" as const };
    if (portfolioPage.status === "needs-information") return { status: "needs-information" };
    const healthPages = portfolioPage.status === "matched" ? [portfolioPage.healthPage] : [...new Set(outcomes.flatMap(outcome => "healthPage" in outcome ? [outcome.healthPage] : []))];
    return pathways.length === 1 && pathways[0] && healthPages.length <= 1 ? { status: "resolved", underwritingType: pathways[0] as CoverageUnderwritingType, ...(healthPages.length ? { healthPage: healthPages[0] } : {}) } : { status: "unresolved" };
  }
  if (!product.underwritingBands?.length) return { status: "no-rule", underwritingType: product.underwritingType };
  if (!product.underwritingBands.some(band => !band.scope.applicantType || band.scope.applicantType === applicant)) return { status: "unresolved" };
  const facts = applicationApplicantFacts(values, applicant);
  const amount = (values.coverageAmounts as Record<string, number> | undefined)?.[`${product.id}:${applicant}`];
  if (facts.ageYears === undefined || !amount) return { status: "needs-information" };
  const band = resolveUnderwritingBand(product, applicant, facts.ageYears, amount);
  return band?.status === "documented" && band.underwritingType
    ? { status: "resolved", underwritingType: band.underwritingType }
    : { status: "unresolved" };
}

function productApplicantEligibility(product: CoverageDefinition, applicant: CoverageApplicantId, values: Record<string, unknown>, library: PrototypeLibrary | null) {
  const candidates = applicationApplicantFactSet(values, applicant, product.id).map(facts => {
    const scoped = library ? resolveAssociationEligibility(library.site, product.id, applicant, facts) : null;
    const requirements = scoped?.replacesAgeBounds ? { ...product.requirements, eligibility: product.requirements?.eligibility?.map(rule => rule.applicantType !== applicant ? rule : { ...rule, minimumAgeDays: undefined, minimumAgeYears: undefined, maximumAgeYears: undefined, fullTimeStudentMaximumAgeYears: undefined }) } : product.requirements;
    const results = [
      scoped && scoped.result !== "eligible" ? scoped.result : evaluateEligibility(requirements, applicant, facts),
      requirementCoverageEligibility(product, applicant, facts),
    ];
    const status: RequirementResult = results.includes("ineligible") ? "ineligible" : results.includes("needs-information") ? "needs-information" : "eligible";
    return { facts, status };
  });
  const eligible = candidates.filter(candidate => candidate.status === "eligible").map(candidate => candidate.facts);
  const eldest = eligible.reduce<(typeof eligible)[number] | undefined>((current, candidate) =>
    !current || (candidate.ageDays ?? -1) > (current.ageDays ?? -1) ? candidate : current, undefined);
  const status: RequirementResult = eligible.length ? "eligible" : candidates.some(candidate => candidate.status === "needs-information") ? "needs-information" : "ineligible";
  return { status, eligible, facts: requirementCoverageFacts(product, eldest ?? (applicant === "child" ? {} : candidates[0].facts)) };
}

function categoryParticipation(product: CoverageDefinition, values: Record<string, unknown>, library: PrototypeLibrary | null, deferUnansweredMembership?: boolean) {
  const policy = readCategoryEligibilityPolicy(library?.site.configuration.categoryEligibilityPolicies ?? []);
  return categoryEligibility(policy, policy ? values[policy.fieldId] : undefined, product.categoryId, deferUnansweredMembership);
}

function combineEligibility(applicant: RequirementResult, category: RequirementResult): RequirementResult {
  if (applicant === "ineligible" || category === "ineligible") return "ineligible";
  return applicant === "needs-information" || category === "needs-information" ? "needs-information" : "eligible";
}

/** Shared product participation decision. Missing later-page facts stay unresolved. */
export function applicationProductEligibility(product: CoverageDefinition, applicant: CoverageApplicantId, values: Record<string, unknown>, deferUnansweredMembership = false) {
  const library = getPrototypeLibrary();
  return combineEligibility(productApplicantEligibility(product, applicant, values, library).status, categoryParticipation(product, values, library, deferUnansweredMembership));
}

export function noEligibleProductsMessage(products: CoverageDefinition[], values: Record<string, unknown>) {
  const people = new Set(['member', ...(Array.isArray(values.dependents) ? values.dependents.map(String) : [])]);
  if (products.some(product => product.applicants.some(applicant => people.has(applicant) && resolveApplicationCoverage(product, applicant, values, products).eligibility !== 'ineligible'))) return undefined;
  const library = getPrototypeLibrary();
  if (!library) throw new Error('Missing fresh-start eligibility projection');
  return noAvailableCoverageMessage(library.client);
}

export function noAvailableCoverageMessage(client: Pick<ClientConfig, 'branding' | 'support'>) {
  const { phoneDisplay, phone } = applicantSupportPhone(client.support);
  const contact = [client.branding.name, phoneDisplay || phone, client.support.email, client.support.website].filter(Boolean).join(' · ');
  return requirementValidationMessage('eligibility-available-coverage', { contact });
}

export function resolveApplicationCoverage(product: CoverageDefinition, applicant: CoverageApplicantId, values: Record<string, unknown>, products: CoverageDefinition[] = [product], options?: { deferUnansweredMembership?: boolean; purpose?: "quote" }) {
  const library = getPrototypeLibrary();
  const quote = options?.purpose === "quote";
  const participation = quote ? null : productApplicantEligibility(product, applicant, values, library);
  const facts = participation?.facts ?? requirementCoverageFacts(product, applicationApplicantFacts(values, applicant));
  const calculatedLimit = resolveBenefitLimit(product.requirements, applicant, facts);
  const limit = quote && calculatedLimit?.maximum === undefined ? undefined : calculatedLimit;
  // A quote does not collect application classifications. Offer the configured
  // amount choices across those classes without inventing an applicant answer.
  const classes = quote ? [undefined, ...(product.coverageAmounts ?? []).map(amount => amount.scope?.applicantClassId)] : [undefined];
  let amounts = [...new Set(classes.flatMap(classId => getCoverageAmountChoices(product, applicant, classId)))].filter(amount => amount > 0 && (!limit || (limit.maximum !== undefined && amount <= limit.maximum)));
  const selections = selectedApplicationApplicants(values, products);
  const selectedAmounts = values.coverageAmounts as Record<string, number> | undefined;
  if (selectedAmounts) for (const id of Object.keys(selections)) {
    selections[id] = selections[id].filter(type => selectedAmounts[`${id}:${type}`] === undefined || selectedAmounts[`${id}:${type}`] > 0);
  }
  selections[product.id] = [...new Set([...(selections[product.id] ?? []), applicant])];
  if (!quote) amounts = requirementCoverageAmounts(product, applicant, facts.ageYears, amounts, "new", library ? verifiedPortfolioAmount(library.client, values, applicant, [product.id]) : 0);
  const normalized = quote ? null : prototypeCoverageDecision(product.id, applicant, values, amounts, facts);
  if (normalized) amounts = normalized.amounts;
  if (!quote) amounts = requirementCoverageAmounts(product, applicant, facts.ageYears, amounts, "new", library ? verifiedPortfolioAmount(library.client, values, applicant, [product.id]) : 0);
  const residencyMessage = quote ? undefined : requirementCoverageResidencyMessage(product, applicant, values);
  const residencyExcluded = !!residencyMessage || normalized?.residencyExcluded === true;
  const eligibility = !participation ? 'eligible' : residencyExcluded || normalized?.applicantExcluded ? 'ineligible' : combineEligibility(participation.status, categoryParticipation(product, values, library, options?.deferUnansweredMembership));
  const amountControl = getCoverageAmountControl(product, applicant, amounts, library?.client.coverages ?? {}, values.coverageEntryScope);
  amounts = amountControl.choices;
  const relationshipErrors = quote ? [] : coverageRelationshipErrors(products, selections, library ? verifiedCoverageElections(library.client, library.products, values) : []);
  const prerequisite = quote ? undefined : product.requirements?.dependencies?.find(rule => rule.applicantType === applicant && rule.minimumMonthlyBenefit !== undefined);
  let prerequisiteError: string | undefined;
  if (prerequisite?.minimumMonthlyBenefit !== undefined && prerequisite.requiredNewCoverage) {
    const { productKey, message } = prerequisite.requiredNewCoverage;
    const required = products.find(candidate => candidate.id === productKey);
    const requested = selectedAmounts?.[`${productKey}:${prerequisite.requiresApplicant}`] ?? 0;
    if (!required || !selections[required.id]?.includes(prerequisite.requiresApplicant)
      || selectedRiderOnly(required, prerequisite.requiresApplicant, values)
      || !Number.isFinite(requested) || requested < prerequisite.minimumMonthlyBenefit) {
      prerequisiteError = message;
    }
  } else if (prerequisite?.minimumMonthlyBenefit !== undefined) {
    const qualifies = (candidate: CoverageDefinition) => candidate.benefitAmountElection !== false && candidate.categoryId === prerequisite.categoryId
      && (!prerequisite.sameProduct || candidate.id === product.id);
    const eligibleProducts = (library?.products ?? products).filter(qualifies);
    const requested = products.some(candidate => qualifies(candidate) && selections[candidate.id]?.includes(prerequisite.requiresApplicant)
      && (selectedAmounts?.[`${candidate.id}:${prerequisite.requiresApplicant}`] ?? 0) >= prerequisite.minimumMonthlyBenefit!);
    const existing = prerequisite.existingBenefitField ? numericFact(values[prerequisite.existingBenefitField]) ?? 0 : 0;
    const verified = library ? verifiedPortfolioAmount(library.client, values, prerequisite.requiresApplicant, eligibleProducts.map(candidate => candidate.id)) : 0;
    if (!requested && Math.max(existing, verified) < prerequisite.minimumMonthlyBenefit) {
      prerequisiteError = requirementText('coverage.error.minimum-monthly-prerequisite', { amount: formatUSD(prerequisite.minimumMonthlyBenefit, 0) });
    }
  }
  const messages = [
    ...(!product.applicants.includes(applicant) ? [requirementText("coverage.error.unsupported-applicant")] : []),
    ...(eligibility === "needs-information" ? [applicant === "child" ? requirementText("coverage.error.child-eligibility-information") : requirementText("coverage.error.applicant-eligibility-information")] : []),
    ...(eligibility === "ineligible" ? [requirementText("coverage.error.applicant-ineligible")] : []),
    ...(limit && limit.maximum === undefined ? [requirementText("coverage.error.income-employment-information")] : []),
    ...relationshipErrors,
    ...(prerequisiteError ? [prerequisiteError] : []),
    ...(product.benefitAmountElection !== false && amounts.length === 0 && (!limit || limit.maximum !== undefined) ? [requirementText("coverage.error.no-benefit-amount")] : []),
    ...(normalized?.messages ?? []),
    ...(residencyMessage ? [residencyMessage] : []),
  ];
  const savedWaiting = (values.coverageWaitingPeriods as Record<string, string> | undefined)?.[`${product.id}:${applicant}`];
  const offered = library && !normalized?.waitingPeriods ? offeredBenefitPeriods(library.site, product.id, applicant, savedWaiting) : undefined;
  const { waitingOptions, benefitOptions } = coveragePeriodOptions(product, applicant, normalized?.waitingPeriods ? normalized : offered);
  return {
    eligibility, limit, amounts, amountControl, messages, diagnostics: normalized?.diagnostics ?? [], notices: normalized?.notices ?? [], selectable: messages.length === 0,
    prerequisiteError,
    existingCoverageQuestion: normalized?.existingCoverageQuestion,
    residencyExcluded,
    eligibilityStatus: (!product.requirements?.eligibility?.some(rule => rule.applicantType === applicant) ? "no-rule" : eligibility === "needs-information" ? "needs-information" : "resolved") as ResolutionStatus,
    benefitLimitStatus: (!limit ? "no-rule" : limit.maximum === undefined ? "needs-information" : "resolved") as ResolutionStatus,
    requirementsStatus: (product.requirements?.unresolved?.length ? "unresolved" : !product.requirements ? "no-rule" : eligibility === "needs-information" || (limit && limit.maximum === undefined) ? "needs-information" : "resolved") as ResolutionStatus,
    unresolvedRequirements: product.requirements?.unresolved ?? [],
    underwriting: quote ? { status: "no-rule" as const, underwritingType: product.underwritingType } : applicationUnderwriting(product, applicant, values),
    waitingPeriod: { requiredValue: (normalized ? undefined : limit?.requiredWaitingPeriod) ?? (waitingOptions?.length === 1 ? waitingOptions[0].value : undefined), options: waitingOptions },
    benefitPeriod: { requiredValue: (normalized ? undefined : limit?.requiredBenefitPeriod) ?? (benefitOptions?.length === 1 ? benefitOptions[0].value : undefined), options: benefitOptions },
  };
}

function coveragePeriodOptions(product: CoverageDefinition, applicant: CoverageApplicantId, periods: ReturnType<typeof offeredBenefitPeriods> | ReturnType<typeof prototypeCoverageDecision> | undefined) {
  const waitingOptions = periods?.waitingPeriods?.map(p => ({
    value: p.key,
    label: p.accidentDays === p.sicknessDays ? `${p.sicknessDays} days` : `${p.accidentDays}-day Accident / ${p.sicknessDays}-day Sickness`,
    days: p.sicknessDays,
  })) ?? product.waitingPeriodOptionsByApplicant?.[applicant] ?? product.waitingPeriodOptions;
  const benefitOptions = periods?.benefitPeriods?.map(value => ({ value, label: value.replaceAll("-", " ") }))
    ?? product.maxBenefitPeriodOptionsByApplicant?.[applicant] ?? product.maxBenefitPeriodOptions;
  return { waitingOptions, benefitOptions };
}

export function resolveQuoteBenefitPeriods(
  library: Pick<PrototypeLibrary, "site">,
  product: CoverageDefinition,
  { waiting: savedWaiting, benefit: savedBenefit }: { waiting?: string; benefit?: string } = {},
) {
  const offered = offeredBenefitPeriods(library.site, product.id, "member");
  const { waitingOptions } = coveragePeriodOptions(product, "member", offered);
  const waiting = coveragePeriodValue({ options: waitingOptions }, savedWaiting);
  const periods = waiting ? offeredBenefitPeriods(library.site, product.id, "member", waiting) : offered;
  const { benefitOptions } = coveragePeriodOptions(product, "member", periods);
  const benefit = coveragePeriodValue({ options: benefitOptions }, savedBenefit);
  return waiting || benefit ? { waiting, benefit, waitingOptions, benefitOptions } : undefined;
}

export function coveragePeriodValue(
  period: { requiredValue?: string; options?: { value: string }[] },
  saved: unknown,
) {
  return period.requiredValue ?? period.options?.find(option => option.value === saved)?.value ?? period.options?.[0]?.value;
}

export function validateApplicationCoverages(products: CoverageDefinition[], values: Record<string, unknown>, options?: { deferProfileUnderwriting?: boolean; deferUnansweredMembership?: boolean; purpose?: "quote" }): string | undefined {
  const selected = Array.isArray(values.coverageSelections) ? values.coverageSelections : [];
  const applicants = selectedApplicationApplicants(values, products);
  if (!selected.length) return requirementValidationMessage("coverage-product-election");
  for (const id of selected) {
    const product = products.find(p => p.id === id);
    if (!product) return requirementValidationMessage("coverage-product-availability");
    if (!applicants[product.id]?.length) return requirementValidationMessage("coverage-applicant-election");
    for (const applicant of applicants[product.id] ?? []) {
      const result = resolveApplicationCoverage(product, applicant, values, products, options);
      if (!result.selectable) return requirementValidationMessage("coverage-election-acceptance", { product: product.name, message: result.messages[0] });
      const key = `${product.id}:${applicant}`;
      const amount = (values.coverageAmounts as Record<string, number> | undefined)?.[key];
      const standalone = selectedRiderOnly(product, applicant, values);
      if (standalone) {
        const riderKey = `${product.id}:${standalone.id}:${applicant}`;
        if (!(values.coverageRiders as Record<string, boolean> | undefined)?.[riderKey]) return requirementValidationMessage("coverage-rider-only-election", { product: product.name, rider: standalone.name });
        if (standalone.hasAmount) {
          const riderAmount = (values.coverageRiderAmounts as Record<string, number> | undefined)?.[riderKey];
          if (riderAmount === undefined || !getCoverageAmountChoices({ coverageAmounts: standalone.coverageAmounts }, applicant).includes(riderAmount)) return requirementValidationMessage("coverage-rider-availability", { rider: standalone.name });
        }
      } else if (product.benefitAmountElection !== false && (!amount || !result.amounts.includes(amount) || result.amountControl.locked && amount !== result.amountControl.defaultAmount)) return requirementValidationMessage("coverage-amount-election", { product: product.name, applicant });
      for (const rider of product.riders ?? []) {
        const riderKey = `${product.id}:${rider.id}:${applicant}`;
        if (!(values.coverageRiders as Record<string, boolean> | undefined)?.[riderKey]) continue;
        const riderOptions = applicationRiderOptions(product, rider, applicant, values, options);
        const riderAmount = (values.coverageRiderAmounts as Record<string, number> | undefined)?.[riderKey];
        if (!riderOptions.available || rider.hasAmount && (riderAmount === undefined || !riderOptions.choices.includes(riderAmount))) return requirementValidationMessage("coverage-rider-availability", { rider: rider.name });
      }
      for (const [field, constraint] of standalone ? [] : [["coverageWaitingPeriods", result.waitingPeriod], ["coverageMaxBenefitPeriods", result.benefitPeriod]] as const) {
        const stored = values[field] as Record<string, string> | undefined;
        const value = stored?.[key] ?? stored?.[product.id] ?? constraint.requiredValue ?? constraint.options?.[0]?.value;
        if ((constraint.requiredValue && value !== constraint.requiredValue) || (constraint.options?.length && !constraint.options.some(o => o.value === value))) return requirementValidationMessage("coverage-benefit-period-election", { product: product.name, applicant });
      }
      if (result.underwriting.status === "unresolved") return requirementValidationMessage("coverage-underwriting-unresolved", { product: product.name });
      if (result.underwriting.status === "needs-information" && !(options?.deferProfileUnderwriting && result.underwriting.missingFacts?.length && result.underwriting.missingFacts.every(fact => fact === "existingLifeAmount"))) return requirementValidationMessage(result.underwriting.missingFacts?.includes("existingLifeAmount") ? "coverage-underwriting-existing-life" : "coverage-underwriting-age-benefit", { product: product.name });
    }
  }
}

/** Global submission orchestration. Every application checkpoint enforces the
 * same effective policies; only facts collected later may be explicitly deferred. */
export function validateCoverageSubmission(products: CoverageDefinition[], values: Record<string, unknown>, options?: { deferProfileUnderwriting?: boolean }) {
  const library = getPrototypeLibrary();
  return requirementCoverageSubmitAlert(products, values)
    ?? validateApplicationCoverages(products, values, options)
    ?? (library ? coverageLifeMaximumError(library.site, products, values, library.client) : undefined);
}
