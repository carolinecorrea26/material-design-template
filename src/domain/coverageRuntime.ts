import { requirementText } from './requirementContent';
import { getResolvedApplicantLabels } from '../config/formSectionTitle';
import { applicantSupportPhone } from './configuration';
import { verifiedPortfolioAmount, verifiedCoverageElections } from "./tpaPortfolioAmounts";
import { applicationRiderOptions } from "./applicationRiders";
import { applicantPortfolioProcessing, applicantPortfolioProducts, portfolioLifeHealthPage } from "./portfolioHealthParticipation";
import { getPrototypeLibrary, type PrototypeLibrary } from "./prototypeLibrary";
import { resolveJourneyUnderwriting } from "./coverageJourney";
import { prototypeApplicantOperand } from "./prototypeApplicantOperands";
import { prototypeCoverageDecision } from "./prototypeCoverageDecision";
import type { CoverageApplicantId, CoverageDefinition, CoverageUnderwritingType } from "./coverage";
import { coverageRelationshipErrors, evaluateEligibility, resolveBenefitLimit, resolveUnderwritingBand } from "./coverageRequirements";
import { applicationApplicantFacts, applicationApplicantFactSet } from "../utils/applicantFacts";
import { getCoverageAmountChoices } from "../utils/coverageAmounts";
import { selectedRiderOnly } from "./coverageRiderOnly";
import { isSelectionPolicy } from "./coverageSelectionPolicy";
import { categoryEligibility, readCategoryEligibilityPolicy } from "./categoryEligibilityPolicy";
import { resolveAssociationEligibility } from "./associationEligibilityPolicy";
import { resolveCoverageJourneyPolicy } from "./coverageJourneyPolicy";
import { applicationUnderwritingContext } from "./quickDecisionPolicy";
import { requirementCoverageAmounts, requirementCoverageEligibility, requirementCoverageFacts, requirementCoverageResidencyMessage } from "./requirementCoveragePolicy";
import { getCoverageAmountControl } from "./coveragePresentation";
import { selectedApplicationApplicants } from './applicantParticipation';
import { coverageLifeMaximumError } from './coverageSubmitValidation';
import { requirementCoverageSubmitAlert } from './requirementCoveragePolicy';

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
    const outcomes = applicationApplicantFactSet(values, applicant).map(facts => resolveJourneyUnderwriting(library.site, product.id, applicant, facts.ageYears, amount, typeof applicantClass === "string" ? applicantClass : undefined, facts.associationKey, applicationUnderwritingContext(library.site, product.id, applicant, values)));
    if (outcomes.some(outcome => outcome.status === "unresolved")) return { status: "unresolved" };
    if (outcomes.some(outcome => outcome.status === "needs-information")) return { status: "needs-information", missingFacts: [...new Set(outcomes.flatMap(outcome => "missingFacts" in outcome ? outcome.missingFacts : ["applicant-information"]))] };
    const pathways = [...new Set(outcomes.map(outcome => outcome.pathway))];
    const portfolioPage = resolveCoverageJourneyPolicy(library.site, product.id)?.healthPageForPortfolio ? portfolioLifeHealthPage(library.site, product.id, applicant, pathways[0], applicantPortfolioProducts(library.site, applicant, values), applicantPortfolioProcessing(library.site, applicant, values)) : { status: "unmatched" as const };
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

/** Shared product participation decision. Missing later-page facts stay unresolved. */
export function applicationProductEligibility(product: CoverageDefinition, applicant: CoverageApplicantId, values: Record<string, unknown>, deferUnansweredMembership = false) {
  const facts = requirementCoverageFacts(product, applicationApplicantFacts(values, applicant));
  const library = getPrototypeLibrary();
  const eligibilityResults = applicationApplicantFactSet(values, applicant, product.id).flatMap(fact => {
    const scoped = library ? resolveAssociationEligibility(library.site, product.id, applicant, fact) : null;
    if (scoped && scoped.result !== "eligible") return [scoped.result];
    const requirements = scoped?.replacesAgeBounds ? { ...product.requirements, eligibility: product.requirements?.eligibility?.map(rule => rule.applicantType !== applicant ? rule : { ...rule, minimumAgeDays: undefined, minimumAgeYears: undefined, maximumAgeYears: undefined, fullTimeStudentMaximumAgeYears: undefined }) } : product.requirements;
    return [evaluateEligibility(requirements, applicant, fact)];
  });
  const categoryPolicy = readCategoryEligibilityPolicy(getPrototypeLibrary()?.site.configuration.categoryEligibilityPolicies ?? []);
  eligibilityResults.push(requirementCoverageEligibility(product, applicant, facts));
  eligibilityResults.push(categoryEligibility(categoryPolicy, categoryPolicy ? values[categoryPolicy.fieldId] : undefined, product.categoryId, deferUnansweredMembership));
  return eligibilityResults.includes("ineligible") ? "ineligible" : eligibilityResults.includes("needs-information") ? "needs-information" : "eligible";
}

export function noEligibleProductsMessage(products: CoverageDefinition[], values: Record<string, unknown>) {
  const people = new Set(['member', ...(Array.isArray(values.dependents) ? values.dependents.map(String) : [])]);
  const candidates = products.flatMap(product => product.applicants.filter(applicant => people.has(applicant)).map(applicant => applicationProductEligibility(product, applicant, values)));
  if (candidates.some(result => result !== 'ineligible')) return undefined;
  const library = getPrototypeLibrary();
  if (!library) throw new Error('Missing fresh-start eligibility projection');
  const { phoneDisplay, phone } = applicantSupportPhone(library.client.support);
  const contact = [library.client.branding.name, phoneDisplay || phone, library.client.support.email, library.client.support.website].filter(Boolean).join(' · ');
  return requirementText('eligibility.no-eligible-products', { contact });
}

export function resolveApplicationCoverage(product: CoverageDefinition, applicant: CoverageApplicantId, values: Record<string, unknown>, products: CoverageDefinition[] = [product], options?: { deferUnansweredMembership?: boolean; purpose?: "quote"; library?: PrototypeLibrary }) {
  const facts = requirementCoverageFacts(product, applicationApplicantFacts(values, applicant));
  const library = options?.library ?? getPrototypeLibrary();
  const quote = options?.purpose === "quote";
  const eligibility = quote ? 'eligible' : applicationProductEligibility(product, applicant, values, options?.deferUnansweredMembership);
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
  const normalized = quote ? null : prototypeCoverageDecision(product.id, applicant, values, amounts);
  if (normalized) amounts = normalized.amounts;
  if (!quote) amounts = requirementCoverageAmounts(product, applicant, facts.ageYears, amounts, "new", library ? verifiedPortfolioAmount(library.client, values, applicant, [product.id]) : 0);
  const residencyMessage = quote ? undefined : requirementCoverageResidencyMessage(product, applicant, values);
  const amountControl = getCoverageAmountControl(product, applicant, amounts, library?.client.coverages ?? {}, values.coverageEntryScope);
  amounts = amountControl.choices;
  const relationshipErrors = quote ? [] : coverageRelationshipErrors(products, selections, library ? verifiedCoverageElections(library.client, library.products, values) : [], getResolvedApplicantLabels(library?.client.applicantLabels), library?.client.coverages.categoryNames);
  const messages = [
    ...(!product.applicants.includes(applicant) ? [requirementText("coverage.error.unsupported-applicant")] : []),
    ...(eligibility === "needs-information" ? [applicant === "child" ? requirementText("coverage.error.child-eligibility-information") : requirementText("coverage.error.applicant-eligibility-information")] : []),
    ...(eligibility === "ineligible" ? [requirementText("coverage.error.applicant-ineligible")] : []),
    ...(limit && limit.maximum === undefined ? [requirementText("coverage.error.income-employment-information")] : []),
    ...relationshipErrors,
    ...(residencyMessage ? [residencyMessage] : []),
    ...(normalized?.messages ?? []),
    ...(amounts.length === 0 && !normalized?.messages.length && (!limit || limit.maximum !== undefined) ? [requirementText("coverage.error.no-benefit-amount")] : []),
  ];
  const waitingOptions = normalized?.waitingPeriods?.map(p => ({ value: p.key, label: p.accidentDays === p.sicknessDays ? `${p.sicknessDays} days` : `${p.accidentDays}-day Accident / ${p.sicknessDays}-day Sickness`, days: p.sicknessDays })) ?? product.waitingPeriodOptionsByApplicant?.[applicant] ?? product.waitingPeriodOptions;
  const benefitOptions = normalized?.benefitPeriods ? (normalized.benefitPeriods.length ? normalized.benefitPeriods.map(value => ({ value, label: value.replaceAll("-", " ") })) : undefined) : product.maxBenefitPeriodOptionsByApplicant?.[applicant] ?? product.maxBenefitPeriodOptions;
  return {
    eligibility, limit, amounts, amountControl, messages, diagnostics: normalized?.diagnostics ?? [], notices: normalized?.notices ?? [], selectable: messages.length === 0,
    eligibilityStatus: (!product.requirements?.eligibility?.some(rule => rule.applicantType === applicant) ? "no-rule" : eligibility === "needs-information" ? "needs-information" : "resolved") as ResolutionStatus,
    benefitLimitStatus: (!limit ? "no-rule" : limit.maximum === undefined ? "needs-information" : "resolved") as ResolutionStatus,
    requirementsStatus: (product.requirements?.unresolved?.length ? "unresolved" : !product.requirements ? "no-rule" : eligibility === "needs-information" || (limit && limit.maximum === undefined) ? "needs-information" : "resolved") as ResolutionStatus,
    unresolvedRequirements: product.requirements?.unresolved ?? [],
    underwriting: quote ? { status: "no-rule" as const, underwritingType: product.underwritingType } : applicationUnderwriting(product, applicant, values),
    waitingPeriod: { requiredValue: (normalized ? undefined : limit?.requiredWaitingPeriod) ?? (waitingOptions?.length === 1 ? waitingOptions[0].value : undefined), options: waitingOptions },
    benefitPeriod: { requiredValue: (normalized ? undefined : limit?.requiredBenefitPeriod) ?? (benefitOptions?.length === 1 ? benefitOptions[0].value : undefined), options: benefitOptions },
  };
}

export function validateApplicationCoverages(products: CoverageDefinition[], values: Record<string, unknown>, options?: { deferProfileUnderwriting?: boolean; deferUnansweredMembership?: boolean; purpose?: "quote" }): string | undefined {
  const selected = Array.isArray(values.coverageSelections) ? values.coverageSelections : [];
  const applicants = selectedApplicationApplicants(values, products);
  if (!selected.length) return requirementText("coverage.error.select-product");
  for (const id of selected) {
    const product = products.find(p => p.id === id);
    if (!product) return requirementText("coverage.error.product-unavailable");
    if (!applicants[product.id]?.length) return requirementText("coverage.error.select-applicant");
    for (const applicant of applicants[product.id] ?? []) {
      const result = resolveApplicationCoverage(product, applicant, values, products, options);
      if (!result.selectable) return requirementText("coverage.error.product-validation", { product: product.name, message: result.messages[0] });
      const key = `${product.id}:${applicant}`;
      const amount = (values.coverageAmounts as Record<string, number> | undefined)?.[key];
      const standalone = selectedRiderOnly(product, applicant, values);
      if (standalone) {
        const riderKey = `${product.id}:${standalone.id}:${applicant}`;
        if (!(values.coverageRiders as Record<string, boolean> | undefined)?.[riderKey]) return requirementText("coverage.error.rider-only-selection", { product: product.name, rider: standalone.name });
        if (standalone.hasAmount) {
          const riderAmount = (values.coverageRiderAmounts as Record<string, number> | undefined)?.[riderKey];
          if (riderAmount === undefined || !getCoverageAmountChoices({ coverageAmounts: standalone.coverageAmounts }, applicant).includes(riderAmount)) return requirementText("coverage.error.rider-amount", { rider: standalone.name });
        }
      } else if (!amount || !result.amounts.includes(amount) || result.amountControl.locked && amount !== result.amountControl.defaultAmount) return requirementText("coverage.error.applicant-amount", { product: product.name, applicant });
      for (const rider of product.riders ?? []) {
        const riderKey = `${product.id}:${rider.id}:${applicant}`;
        if (!(values.coverageRiders as Record<string, boolean> | undefined)?.[riderKey]) continue;
        const riderOptions = applicationRiderOptions(product, rider, applicant, values, options);
        const riderAmount = (values.coverageRiderAmounts as Record<string, number> | undefined)?.[riderKey];
        if (!riderOptions.available || rider.hasAmount && (riderAmount === undefined || !riderOptions.choices.includes(riderAmount))) return requirementText("coverage.error.rider-amount", { rider: rider.name });
      }
      for (const [field, constraint] of standalone ? [] : [["coverageWaitingPeriods", result.waitingPeriod], ["coverageMaxBenefitPeriods", result.benefitPeriod]] as const) {
        const stored = values[field] as Record<string, string> | undefined;
        const value = stored?.[key] ?? stored?.[product.id] ?? constraint.requiredValue ?? constraint.options?.[0]?.value;
        if ((constraint.requiredValue && value !== constraint.requiredValue) || (constraint.options && !constraint.options.some(o => o.value === value))) return requirementText("coverage.error.applicant-options", { product: product.name, applicant });
      }
      if (result.underwriting.status === "unresolved") return requirementText("coverage.error.underwriting-unresolved", { product: product.name });
      if (result.underwriting.status === "needs-information" && !(options?.deferProfileUnderwriting && result.underwriting.missingFacts?.length && result.underwriting.missingFacts.every(fact => fact === "existingLifeAmount"))) return requirementText(result.underwriting.missingFacts?.includes("existingLifeAmount") ? "coverage.error.existing-life-information" : "coverage.error.age-benefit-information", { product: product.name });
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
