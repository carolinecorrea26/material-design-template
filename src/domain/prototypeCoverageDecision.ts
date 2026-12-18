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
import { buildPrototypeAmounts } from "./prototypeProductProjection";
import { getCoverageAmountChoices } from "../utils/coverageAmounts";
import { requirementCoverageFacts } from "./requirementCoveragePolicy";
import { coverageInForceAmount, coverageInForceLife, verifiedCoverageElections, verifiedPortfolioAmount } from "./tpaPortfolioAmounts";
import { selectedApplicationApplicants } from './applicantParticipation';
import { requirementText } from './requirementContent';
import type { ApplicantFacts } from './coverageRequirements';

export function applicationCoverageResidency(library: NonNullable<ReturnType<typeof getPrototypeLibrary>>, productKey: string, applicant: CoverageApplicantId, values: Record<string, unknown>) {
  const association = values.association ?? values.membership;
  const activeMilitary = values['active-military'] ?? values[`prototype-fact:${productKey}:member:activeMilitary`];
  return resolveNormalizedResidency(library.site, productKey, applicant, {
    jurisdiction: jurisdictionFromStateProvince(values['state-province'] ?? values.state),
    associationKey: typeof association === 'string' ? association : undefined,
    activeMilitary: activeMilitary === 'yes' ? true : activeMilitary === 'no' ? false : undefined,
  });
}

export function prototypeCoverageDecision(productKey: string, applicant: CoverageApplicantId, values: Record<string, unknown>, choices: number[], applicantFacts?: ApplicantFacts) {
  const library = getPrototypeLibrary();
  if (!library) return null;
  const product = library.site.configuration.products.find(p => p.productKey === productKey);
  if (!product) return { amounts: [], messages: ['Product is unavailable in this Library revision.'], waitingPeriods: undefined, benefitPeriods: undefined };
  const journey = resolveCoverageJourneyPolicy(library.site, productKey);
  if (journey?.associationChoices.length) {
    const association = values.association ?? values.membership;
    if (!journey.associationChoices.some(choice => choice.key === association)) return {
      amounts: [], applicantExcluded: !!association, messages: [association ? "This product is not available for the selected Association." : "Select an Association on Membership before continuing."], waitingPeriods: undefined, benefitPeriods: undefined,
    };
  }
  const definition = library.products.find(product => product.id === productKey)!;
  const facts = applicantFacts ?? requirementCoverageFacts(definition, applicationApplicantFacts(values, applicant));
  const amounts = values.coverageAmounts as Record<string, number> ?? {};
  const selections = selectedApplicationApplicants(values, library.products);
  const selectedProducts = Array.isArray(values.coverageSelections) ? values.coverageSelections.map(String) : [];
  const selectedAmount = (key: string, role: CoverageApplicantId) => selectedProducts.includes(key) && selections[key]?.includes(role) ? numericFact(amounts[`${key}:${role}`]) ?? 0 : 0;
  const scopedPeriod = (name: string) => (values[name] as Record<string, string> | undefined)?.[`${productKey}:${applicant}`] ?? (values[name] as Record<string, string> | undefined)?.[productKey];
  const selectedApplicants = (selections[productKey] ?? []).filter(a => selectedProducts.includes(productKey) && amounts[`${productKey}:${a}`] > 0);
  const prefix = applicant === 'member' ? '' : `${applicant}-`;
  const operand = (name: string) => prototypeApplicantOperand(library, productKey, applicant, values, name);
  const messages: string[] = [];
  let existingCoverageQuestion: ReturnType<typeof resolveDependentCoverage>["existingCoverageQuestion"];
  const notices: string[] = [];
  const diagnostics: string[] = [];
  const association = values.association ?? values.membership;
  const assignedAmounts = resolveAssociationAmounts(library.site, productKey, typeof association === "string" ? association : undefined);
  if (assignedAmounts.status !== "resolved") return { amounts: [], messages: [assignedAmounts.reason!], waitingPeriods: undefined, benefitPeriods: undefined };
  if (assignedAmounts.overridden) {
    const definition = library.products.find(product => product.id === productKey)!;
    choices = getCoverageAmountChoices({ ...definition, coverageAmounts: buildPrototypeAmounts({ ...product, amounts: assignedAmounts.rules }) }, applicant);
  }
  const residency = applicationCoverageResidency(library, productKey, applicant, values);
  const residencyExcluded = residency.status === 'resolved' && !residency.allowed;
  if (!residency.allowed) messages.push(residency.reason);
  const amountCap = resolveNormalizedAmountCap(library.site, productKey, applicant, facts.ageYears);
  if (amountCap.status !== 'resolved') return { amounts: [], messages: [...messages, amountCap.reason ?? 'Coverage amount cap is unresolved.'], residencyExcluded, waitingPeriods: undefined, benefitPeriods: undefined };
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
    const memberAmount = selectedAmount(productKey, 'member') + verifiedPortfolioAmount(library.client, values, 'member', [productKey]);
    const scheduled = facts.birthDate ? resolveScheduledChildren(library.site, productKey, [{ key: 'child', birthDate: facts.birthDate }], dayjs().format('YYYY-MM-DD'), { member: memberAmount, spouse: selectedAmount(productKey, 'spouse') }) : null;
    const decision = scheduled?.children[0];
    if (decision && !decision.allowed && decision.reason) messages.push(decision.reason);
    return { amounts: decision?.allowed && decision.amount !== null ? capped([decision.amount]) : [], messages, residencyExcluded, waitingPeriods: undefined, benefitPeriods: undefined };
  }
  const policy = product.benefitPolicies[0]?.value;
  if (product.benefitPolicies.length) {
    const benefit = resolveNormalizedBenefit(library.site, productKey, applicant, {
      waitingPeriod: scopedPeriod('coverageWaitingPeriods'), ageYears: facts.ageYears, monthlyIncome: facts.averageMonthlyIncome,
      workHoursPerWeek: facts.workHoursPerWeek, selfEmployed: facts.selfEmployed, selfEmployedYears: facts.yearsSelfEmployed,
      selfEmployedUnderOneYear: facts.selfEmployedUnderOneYear,
      verifiedInForceAmount: inForceAmount,
      applicantClass: typeof operand('applicantClass') === 'string' ? String(operand('applicantClass')) : undefined,
      existingMonthlyBenefit: numericFact(operand('existingMonthlyBenefit')), retirement: operand('retirement') === 'yes' ? true : operand('retirement') === 'no' ? false : undefined,
      monthlyLoanPayment: numericFact(operand('monthlyLoanPayment')), eligibleMonthlyExpenses: numericFact(values[`${prefix}monthly-business-expenses`]), eligibleExpenseFraction: numericFact(operand('eligibleExpenseFraction')),
      selectedProducts, memberCoverage: selectedApplicants.includes('member'), memberRequestedBenefit: selectedAmount(productKey, 'member'), memberTotalMonthlyBenefit: (isBenefitPolicy(policy) ? policy.aggregate?.productKeys ?? [productKey] : [productKey]).reduce((sum, key) => sum + selectedAmount(key, 'member'), 0),
      otherMonthlyBenefits: isBenefitPolicy(policy) ? Object.fromEntries((policy.aggregate?.productKeys ?? []).filter(key => key !== productKey).map(key => [key, selectedAmount(key, applicant) + (numericFact(prototypeApplicantOperand(library, key, applicant, values, 'existingMonthlyBenefit')) ?? 0)])) : undefined,
    });
    if (!benefit.allowed) messages.push(...benefit.errors, ...benefit.missingFacts.map(key => `Complete ${key} to determine available benefits.`));
    const benefitChoices: number[] = [];
    if (benefit.allowed && benefit.minimum !== undefined && benefit.maximum !== undefined && benefit.increment) for (let amount = benefit.minimum; amount <= benefit.maximum; amount += benefit.increment) benefitChoices.push(amount);
    return { amounts: capped(benefitChoices.filter(amount => !benefit.amountChoices || benefit.amountChoices.includes(amount))), messages, applicantExcluded: benefit.applicantExcluded, residencyExcluded, waitingPeriods: benefit.waitingPeriods, benefitPeriods: benefit.benefitPeriods };
  }
  if (applicant !== 'member' && product.dependentPolicies.length) {
    const existing = verifiedCoverageElections(library.client, library.products, values);
    const coveredApplicants = [...new Set([...selectedApplicants, ...existing.filter(row => row.productKey === productKey).map(row => row.applicant)])];
    for (const rule of definition.requirements?.dependencies ?? []) {
      if (rule.applicantType !== applicant) continue;
      if (library.products.some(candidate => candidate.categoryId === rule.categoryId && (!rule.sameProduct || candidate.id === productKey)
        && (selectedAmount(candidate.id, rule.requiresApplicant) > 0 || existing.some(row => row.productKey === candidate.id && row.applicant === rule.requiresApplicant)))) coveredApplicants.push(rule.requiresApplicant);
    }
    const dependent = resolveDependentCoverage(library.site, productKey, applicant, { answers: values, verifiedMemberAmount: verifiedPortfolioAmount(library.client, values, 'member', [productKey]), verifiedExistingAmount: verifiedPortfolioAmount(library.client, values, applicant, [productKey]), associationKey: typeof association === "string" ? association : undefined, amount: numericFact(amounts[`${productKey}:${applicant}`]) ?? choices[0], selectedApplicants, coveredApplicants: [...new Set(coveredApplicants)], baseAmounts: Object.fromEntries(['member', 'spouse'].map(a => [a, selectedAmount(productKey, a as CoverageApplicantId) + verifiedPortfolioAmount(library.client, values, a as CoverageApplicantId, [productKey])])), selectedProductKeys: selectedProducts.filter(key => selections[key]?.includes(applicant)) });
    existingCoverageQuestion = dependent.existingCoverageQuestion;
    if (dependent.status === 'unresolved') {
      diagnostics.push(...dependent.errors);
      messages.push(requirementText('coverage.error.dependent-policy-unavailable'));
    } else {
      messages.push(...dependent.errors.filter(error => error !== 'Derived amount must recalculate from primary coverage'));
      const missing = dependent.missingFacts.filter(key => key !== 'amount');
      if (missing.length) {
        diagnostics.push(...missing);
        messages.push(requirementText('coverage.error.dependent-information'));
      }
    }
    notices.push(...dependent.notices);
    choices = dependent.derivedAmount !== null ? [dependent.derivedAmount] : choices.filter(amount => dependent.maximumAdvisory || dependent.maximum === null || amount <= dependent.maximum);
  }
  return { amounts: capped(choices), messages, notices, diagnostics, existingCoverageQuestion, residencyExcluded, waitingPeriods: undefined, benefitPeriods: undefined };
}
