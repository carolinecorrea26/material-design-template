import dayjs from "dayjs";
import { resolveCoverageJourneyPolicy } from "./coverageJourneyPolicy";
import { resolveScheduledChildren } from "./coverageJourney";
import { isSelectionPolicy } from "./coverageSelectionPolicy";
import { prototypeApplicantOperand } from './prototypeApplicantOperands';
import { getPrototypeLibrary } from './prototypeLibrary';
import type { CoverageApplicantId } from './coverage';
import { resolveNormalizedResidency, jurisdictionFromStateProvince } from './residencyPolicy';
import { resolveNormalizedBenefit, isBenefitPolicy } from './benefitPolicy';
import { resolveDependentCoverage } from './dependentPolicy';
import { applicationApplicantFacts, numericFact } from '../utils/applicantFacts';
import { resolveNormalizedAmountCap } from './amountCapPolicy';
import { resolveAssociationAmounts } from "./associationAmountPolicy";
import { projectCoverageAmounts } from "./coverageProductProjection";
import { getCoverageAmountChoices } from "../utils/coverageAmounts";
import { requirementCoverageFacts } from "./requirementCoveragePolicy";
import { coverageInForceAmount, coverageInForceLife, verifiedCoverageElections, verifiedPortfolioAmount } from "./tpaPortfolioAmounts";
import { selectedApplicationApplicants } from './applicantParticipation';
import { requirementText } from './requirementContent';

export function prototypeCoverageDecision(productKey: string, applicant: CoverageApplicantId, values: Record<string, unknown>, choices: number[]) {
  const library = getPrototypeLibrary();
  if (!library) return null;
  const messages: string[] = [];
  const notices: string[] = [];
  const diagnostics: string[] = [];
  const result = (amounts: number[], waitingPeriods?: ReturnType<typeof resolveNormalizedBenefit>['waitingPeriods'], benefitPeriods?: string[]) => ({
    amounts, messages: [...new Set(messages)], notices, diagnostics, waitingPeriods, benefitPeriods,
  });
  const product = library.site.configuration.products.find(p => p.productKey === productKey);
  if (!product) {
    diagnostics.push('Product is unavailable in this Library revision.');
    messages.push(requirementText('coverage.error.product-unavailable'));
    return result([]);
  }
  const journey = resolveCoverageJourneyPolicy(library.site, productKey);
  const association = values.association ?? values.membership;
  if (journey?.associationChoices.length) {
    if (!journey.associationChoices.some(choice => choice.key === association)) {
      messages.push(requirementText(association ? 'coverage.error.association-unavailable' : 'coverage.error.association-required'));
      return result([]);
    }
  }
  const definition = library.products.find(product => product.id === productKey)!;
  const facts = requirementCoverageFacts(definition, applicationApplicantFacts(values, applicant));
  const amounts = values.coverageAmounts as Record<string, number> ?? {};
  const selections = selectedApplicationApplicants(values, library.products);
  const selectedProducts = Array.isArray(values.coverageSelections) ? values.coverageSelections.map(String) : [];
  const selectedAmount = (key: string, role: CoverageApplicantId) => selectedProducts.includes(key) && selections[key]?.includes(role) ? numericFact(amounts[`${key}:${role}`]) ?? 0 : 0;
  const scopedPeriod = (name: string) => (values[name] as Record<string, string> | undefined)?.[`${productKey}:${applicant}`] ?? (values[name] as Record<string, string> | undefined)?.[productKey];
  const selectedApplicants = (selections[productKey] ?? []).filter(a => selectedProducts.includes(productKey) && amounts[`${productKey}:${a}`] > 0);
  const prefix = applicant === 'member' ? '' : `${applicant}-`;
  const operand = (name: string) => prototypeApplicantOperand(library, productKey, applicant, values, name);
  const jurisdiction = String(values['state-province'] ?? values.state ?? '');
  const assignedAmounts = resolveAssociationAmounts(library.site, productKey, typeof association === "string" ? association : undefined);
  if (assignedAmounts.status !== "resolved") {
    diagnostics.push(assignedAmounts.reason!);
    messages.push(requirementText(assignedAmounts.status === 'needs-information' ? 'coverage.error.association-required' : 'coverage.error.policy-unavailable'));
    return result([]);
  }
  if (assignedAmounts.overridden) {
    choices = getCoverageAmountChoices({ ...definition, coverageAmounts: projectCoverageAmounts({ ...product, amounts: assignedAmounts.rules }) }, applicant);
  }
  const residency = resolveNormalizedResidency(library.site, productKey, applicant, { jurisdiction: jurisdictionFromStateProvince(jurisdiction), associationKey: typeof association === 'string' ? association : undefined, activeMilitary: (values['active-military'] ?? values[`prototype-fact:${productKey}:member:activeMilitary`]) === 'yes' ? true : (values['active-military'] ?? values[`prototype-fact:${productKey}:member:activeMilitary`]) === 'no' ? false : undefined });
  if (!residency.allowed) {
    diagnostics.push(residency.reason);
    messages.push(requirementText(residency.status === 'resolved' ? 'coverage.error.residency-ineligible' : residency.status === 'needs-information' ? 'coverage.error.residency-information' : 'coverage.error.policy-unavailable'));
  }
  const amountCap = resolveNormalizedAmountCap(library.site, productKey, applicant, facts.ageYears);
  if (amountCap.status !== 'resolved') {
    diagnostics.push(amountCap.reason ?? 'Coverage amount cap is unresolved.');
    messages.push(requirementText(amountCap.status === 'needs-information' ? 'coverage.error.amount-information' : 'coverage.error.policy-unavailable'));
    return result([]);
  }
  const inForceAmount = coverageInForceAmount(library.client, definition, applicant, values);
  const inForceLife = coverageInForceLife(library.site, library.client, library.products, applicant, values);
  const maximum = inForceAmount > 0
    ? Math.min(Math.max(...getCoverageAmountChoices(definition, applicant)), amountCap.maximum ?? Infinity) - inForceAmount
    : amountCap.maximum ?? Infinity;
  const lifeMaximum = inForceLife?.productKeys.includes(productKey) ? inForceLife.maximum - inForceLife.amount : Infinity;
  const capped = (amounts: number[]) => amounts.filter(amount => amount <= maximum && amount <= lifeMaximum);
  choices = capped(choices);
  const selectionPolicy = product.selectionPolicies[0]?.value;
  if (applicant === 'child' && isSelectionPolicy(selectionPolicy) && selectionPolicy.childSchedule) {
    const children = Array.isArray(values.children) && values.children.length ? values.children as Array<Record<string, unknown>> : [{ 'child-birth-date': values['child-birth-date'] }];
    const scheduled = resolveScheduledChildren(library.site, productKey, children.map((child, index) => ({ key: String(child.id ?? index), birthDate: typeof child['child-birth-date'] === 'string' ? child['child-birth-date'] : '' })), dayjs().format('YYYY-MM-DD'), { member: selectedAmount(productKey, 'member'), spouse: selectedAmount(productKey, 'spouse') });
    const amounts = [...new Set(scheduled.children.flatMap(child => child.allowed && child.amount !== null ? [child.amount] : []))];
    if (!scheduled.allowed) {
      diagnostics.push(...scheduled.children.filter(child => !child.allowed).map(child => child.reason).filter(Boolean));
      const childMessages = {
        'missing-information': 'coverage.error.child-eligibility-information',
        'age-ineligible': 'coverage.error.applicant-ineligible',
        'primary-required': 'coverage.error.dependent-primary',
        'amount-unavailable': 'coverage.error.dependent-amount',
      };
      messages.push(...scheduled.children.flatMap(child => child.issue ? [requirementText(childMessages[child.issue])] : []));
      if (!scheduled.children.length) messages.push(requirementText(scheduled.status === 'unresolved' ? 'coverage.error.dependent-policy-unavailable' : 'coverage.error.dependent-information'));
    }
    if (amounts.length > 1) messages.push(requirementText('coverage.error.child-scheduled-amount'));
    return result(scheduled.allowed && amounts.length === 1 ? capped(amounts) : []);
  }
  const policy = product.benefitPolicies[0]?.value;
  if (product.benefitPolicies.length) {
    const benefit = resolveNormalizedBenefit(library.site, productKey, applicant, {
      waitingPeriod: scopedPeriod('coverageWaitingPeriods'), ageYears: facts.ageYears, monthlyIncome: facts.averageMonthlyIncome, selfEmployed: facts.selfEmployed, selfEmployedYears: facts.yearsSelfEmployed,
      selfEmployedUnderOneYear: facts.selfEmployedUnderOneYear,
      verifiedInForceAmount: inForceAmount,
      applicantClass: typeof operand('applicantClass') === 'string' ? String(operand('applicantClass')) : undefined,
      existingMonthlyBenefit: numericFact(operand('existingMonthlyBenefit')), retirement: operand('retirement') === 'yes' ? true : operand('retirement') === 'no' ? false : undefined,
      monthlyLoanPayment: numericFact(operand('monthlyLoanPayment')), eligibleMonthlyExpenses: numericFact(values[`${prefix}monthly-business-expenses`]), eligibleExpenseFraction: numericFact(operand('eligibleExpenseFraction')),
      selectedProducts, memberCoverage: selectedApplicants.includes('member'), memberRequestedBenefit: selectedAmount(productKey, 'member'), memberTotalMonthlyBenefit: (isBenefitPolicy(policy) ? policy.aggregate?.productKeys ?? [productKey] : [productKey]).reduce((sum, key) => sum + selectedAmount(key, 'member'), 0),
      otherMonthlyBenefits: isBenefitPolicy(policy) ? Object.fromEntries((policy.aggregate?.productKeys ?? []).filter(key => key !== productKey).map(key => [key, selectedAmount(key, applicant) + (numericFact(prototypeApplicantOperand(library, key, applicant, values, 'existingMonthlyBenefit')) ?? 0)])) : undefined,
    });
    if (!benefit.allowed) {
      diagnostics.push(...benefit.errors, ...benefit.missingFacts);
      messages.push(...benefit.applicantMessageKeys.map(key => requirementText(key)));
      if (benefit.status === 'needs-information') messages.push(requirementText('coverage.error.benefit-information'));
      else if (benefit.status === 'unresolved') messages.push(requirementText('coverage.error.policy-unavailable'));
      else if (!benefit.applicantMessageKeys.length) messages.push(requirementText('coverage.error.no-benefit-amount'));
    }
    const benefitChoices: number[] = [];
    if (benefit.allowed && benefit.minimum !== undefined && benefit.maximum !== undefined && benefit.increment) for (let amount = benefit.minimum; amount <= benefit.maximum; amount += benefit.increment) benefitChoices.push(amount);
    return result(capped(benefitChoices.filter(amount => !benefit.amountChoices || benefit.amountChoices.includes(amount))), benefit.waitingPeriods, benefit.benefitPeriods);
  }
  if (applicant !== 'member' && product.dependentPolicies.length) {
    const existing = verifiedCoverageElections(library.client, library.products, values);
    const coveredApplicants = [...new Set([...selectedApplicants, ...existing.filter(row => row.productKey === productKey).map(row => row.applicant)])];
    for (const rule of definition.requirements?.dependencies ?? []) {
      if (rule.applicantType !== applicant) continue;
      if (library.products.some(candidate => candidate.categoryId === rule.categoryId && (!rule.sameProduct || candidate.id === productKey)
        && (selectedAmount(candidate.id, rule.requiresApplicant) > 0 || existing.some(row => row.productKey === candidate.id && row.applicant === rule.requiresApplicant)))) coveredApplicants.push(rule.requiresApplicant);
    }
    const dependent = resolveDependentCoverage(library.site, productKey, applicant, { verifiedMemberAmount: verifiedPortfolioAmount(library.client, values, 'member', [productKey]), verifiedExistingAmount: verifiedPortfolioAmount(library.client, values, applicant, [productKey]), associationKey: typeof association === "string" ? association : undefined, amount: numericFact(amounts[`${productKey}:${applicant}`]) ?? choices[0], selectedApplicants, coveredApplicants: [...new Set(coveredApplicants)], baseAmounts: Object.fromEntries(['member', 'spouse'].map(a => [a, selectedAmount(productKey, a as CoverageApplicantId) + verifiedPortfolioAmount(library.client, values, a as CoverageApplicantId, [productKey])])), selectedProductKeys: selectedProducts.filter(key => selections[key]?.includes(applicant)) });
    diagnostics.push(...dependent.errors);
    if (dependent.status === 'unresolved') {
      messages.push(requirementText('coverage.error.dependent-policy-unavailable'));
    } else {
      messages.push(...dependent.messages);
      const missing = dependent.missingFacts.filter(key => key !== 'amount');
      if (missing.length) {
        diagnostics.push(...missing);
        messages.push(requirementText('coverage.error.dependent-information'));
      }
    }
    notices.push(...dependent.notices);
    choices = dependent.derivedAmount !== null ? [dependent.derivedAmount] : choices.filter(amount => dependent.maximumAdvisory || dependent.maximum === null || amount <= dependent.maximum);
  }
  return result(capped(choices));
}
