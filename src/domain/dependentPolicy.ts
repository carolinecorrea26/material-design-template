import { requirementText } from './requirementContent';
import type { EffectiveSite } from "./effectiveSite";
import { validateNormalizedCoverageAmount } from "./normalizedCoverageAmounts";
import { resolveCoverageJourneyPolicy } from "./coverageJourneyPolicy";

import { isDependentPolicy, isDistinctStringList, isNonnegativeNumber } from './dependentPolicyDefinition';

export { isDependentPolicy, type DependentPolicy, type DependentRule } from './dependentPolicyDefinition';

export type DependentFacts = {
  mode?: "new" | "increase";
  verifiedExistingAmount?: number;
  verifiedMemberAmount?: number;
  associationKey?: string;
  amount?: number;
  /** Same-product amounts for covered applicants. For caps, the caller supplies
   * the total requested/in-force amount, rather than only a new increase. */
  baseAmounts?: Record<string, number>;
  selectedApplicants?: string[];
  answers?: Record<string, unknown>;
  coveredApplicants?: string[];
  /** Product choices for this one dependent person, not all children combined. */
  selectedProductKeys?: string[];
};
export function resolveDependentCoverage(site: EffectiveSite, productKey: string, applicantKey: string, facts: DependentFacts = {}) {
  const policies = site.configuration.products.find(product => product.productKey === productKey)?.dependentPolicies ?? [];
  const provenance = policies.flatMap(policy => policy.provenance);
  const result = { existingCoverageQuestion: undefined as { key: string; label: string } | undefined, status: "unresolved" as "resolved" | "needs-information" | "unresolved", allowed: false, derivedAmount: null as number | null, maximum: null as number | null, maximumAdvisory: false, locked: false, missingFacts: [] as string[], errors: [] as string[], notices: [] as string[], applicationRole: "applicant" as "applicant" | "included-benefit", provenance, provisional: false, revisit: [] as string[] };
  if (policies.length !== 1 || !isDependentPolicy(policies[0].value)) return { ...result, errors: ["No unique valid dependent policy"] };
  const policy = policies[0].value;
  const mode = facts.mode ?? "new";
  result.provisional = policy.provisional;
  result.revisit = [...policy.revisit];
  if (policy.associationRules) {
    const journey = resolveCoverageJourneyPolicy(site, productKey);
    if (!journey || Object.keys(policy.associationRules).some(key => !journey.associationChoices.some(choice => choice.key === key))) return { ...result, errors: ["Dependent Association scope is invalid"] };
    if (!facts.associationKey) return { ...result, status: "needs-information" as const, missingFacts: ["associationKey"] };
    if (!journey.associationChoices.some(choice => choice.key === facts.associationKey)) return { ...result, errors: ["Association is unavailable for this product"] };
  }
  const rules = facts.associationKey && Object.hasOwn(policy.associationRules ?? {}, facts.associationKey) ? policy.associationRules![facts.associationKey] : policy.rules;
  const rule = rules.find(rule => rule.applicantKey === applicantKey);
  if (!["spouse", "child"].includes(applicantKey) || !site.products.find(product => product.productKey === productKey)?.applicants.some(applicant => applicant.applicantKey === applicantKey)) return { ...result, status: "resolved" as const, errors: ["Dependent is unavailable"] };
  if (!rule) {
    if (facts.amount === undefined) return { ...result, status: "needs-information" as const, missingFacts: ["amount"] };
    const numeric = validateNormalizedCoverageAmount(site, productKey, applicantKey, facts.amount, undefined, facts.associationKey, mode, facts.verifiedExistingAmount);
    return { ...result, status: numeric.status, allowed: numeric.allowed, errors: numeric.allowed ? [] : [numeric.reason] };
  }
  result.applicationRole = rule.applicationRole ?? "applicant";
  result.maximumAdvisory = rule.capBehavior === "notice";
  if (rule.requires) {
    const values = rule.requires.mode === "selected" ? facts.selectedApplicants : facts.coveredApplicants;
    if (!isDistinctStringList(values)) result.missingFacts.push(rule.requires.mode === "selected" ? "selectedApplicants" : "coveredApplicants");
    else if (!rule.requires.applicantKeys.some(applicant => values.includes(applicant))) {
      const label = rule.requires.existingCoverageQuestion;
      const key = `existing-primary-coverage:${site.siteKey}:${productKey}:${applicantKey}`;
      if (label) result.existingCoverageQuestion = { key, label };
      if (!label || facts.answers?.[key] !== 'yes') result.errors.push(requirementText("coverage.error.dependent-primary"));
    }
  }
  if (rule.maximumPlans) {
    if (!isDistinctStringList(facts.selectedProductKeys)) result.missingFacts.push("selectedProductKeys");
    else if (facts.selectedProductKeys.some(key => !site.configuration.products.some(product => product.productKey === key))) result.errors.push("Unknown selected product");
    else if (new Set([...facts.selectedProductKeys, productKey].filter(key => rule.maximumPlans!.productKeys.includes(key))).size > rule.maximumPlans.count) result.errors.push(requirementText("coverage.error.dependent-plan-count"));
  }
  if (rule.capByCoveredApplicants && isDistinctStringList(facts.coveredApplicants)) {
    const covered = rule.capByCoveredApplicants.filter(applicant => facts.coveredApplicants!.includes(applicant));
    const eligibleAmounts = covered.flatMap(applicant => {
      const amount = facts.baseAmounts?.[applicant];
      return isNonnegativeNumber(amount) ? [amount] : [];
    });
    if (covered.length !== eligibleAmounts.length) result.missingFacts.push("primaryCoverageAmount");
    else result.maximum = Math.max(0, ...eligibleAmounts);
  }
  if (rule.memberCapMultiplier !== undefined && (!rule.memberCapRequiresVerifiedCoverage || isNonnegativeNumber(facts.verifiedMemberAmount) && facts.verifiedMemberAmount > 0)) {
    const member = facts.baseAmounts?.member;
    if (!isNonnegativeNumber(member)) result.missingFacts.push("baseAmounts.member");
    else {
      const includesExisting = rule.memberCapBasis === 'total' || rule.memberCapRequiresVerifiedCoverage;
      const existing = includesExisting && mode === "new" && isNonnegativeNumber(facts.verifiedExistingAmount) ? facts.verifiedExistingAmount : 0;
      result.maximum = Math.max(0, member * rule.memberCapMultiplier - existing);
    }
  }
  if (rule.derived) {
    const base = facts.baseAmounts?.[rule.derived.baseApplicantKey];
    if (!isNonnegativeNumber(base) || base === 0) result.missingFacts.push(`baseAmounts.${rule.derived.baseApplicantKey}`);
    else {
      if (!validateNormalizedCoverageAmount(site, productKey, rule.derived.baseApplicantKey, base, undefined, facts.associationKey).allowed) result.errors.push("Primary amount is outside its normalized choices");
      let multiplier = rule.derived.multiplier;
      if (rule.derived.siblingApplicantKey !== undefined) {
        if (!isDistinctStringList(facts.selectedApplicants)) result.missingFacts.push("selectedApplicants");
        else if (facts.selectedApplicants.includes(rule.derived.siblingApplicantKey)) multiplier = rule.derived.withSiblingMultiplier!;
      }
      const amount = base * multiplier;
      if (!Number.isFinite(amount)) result.errors.push("Invalid derived benefit");
      else { result.derivedAmount = amount; result.locked = true; }
    }
  } else if (facts.amount === undefined) result.missingFacts.push("amount");
  else {
    const numeric = validateNormalizedCoverageAmount(site, productKey, applicantKey, facts.amount, undefined, facts.associationKey, mode, facts.verifiedExistingAmount);
    if (!numeric.allowed) result.errors.push(numeric.reason);
  }
  const amount = result.derivedAmount ?? facts.amount;
  if (amount !== undefined && result.maximum !== null && amount > result.maximum) {
    let message = requirementText("coverage.error.dependent-cap");
    if (rule.noticeContentKey) {
      const content = site.configuration.content.filter(content => content.key === rule.noticeContentKey);
      if (content.length !== 1 || typeof content[0].value !== "string" || !content[0].value.trim()) return { ...result, errors: ["Dependent advisory content is unavailable"] };
      message = content[0].value;
    }
    (rule.capBehavior === "notice" ? result.notices : result.errors).push(message);
  }
  if (rule.derived && facts.amount !== undefined && facts.amount !== result.derivedAmount) result.errors.push("Derived amount must recalculate from primary coverage");
  result.missingFacts = [...new Set(result.missingFacts)].sort();
  result.status = result.missingFacts.length ? "needs-information" : "resolved";
  result.allowed = result.status === "resolved" && result.errors.length === 0;
  return result;
}

export function reconcileDependentAmount(site: EffectiveSite, productKey: string, applicantKey: string, facts: DependentFacts) {
  const decision = resolveDependentCoverage(site, productKey, applicantKey, facts);
  const onlyStaleDerived = decision.errors.every(error => error === "Derived amount must recalculate from primary coverage");
  return { amount: decision.status === "resolved" && (decision.allowed || decision.locked && onlyStaleDerived) ? decision.derivedAmount ?? facts.amount ?? null : null, locked: decision.status === "resolved" && decision.locked && onlyStaleDerived, decision };
}
