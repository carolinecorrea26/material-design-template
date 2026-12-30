import library from "../../../../../requirements/global/admin/library.json";
import type { EffectiveSite } from "../../../../domain/effectiveSite";
import type { CoverageDefinition } from "../../../../domain/coverage";
import type { CoverageJourneyPolicy } from "../../../../domain/coverageJourneyPolicy";
import { isAmountCapPolicy } from "../../../../domain/amountCapPolicy";
import { isBenefitPolicy } from "../../../../domain/benefitPolicy";
import { isDependentPolicy, type DependentRule } from "../../../../domain/dependentPolicy";
import { isResidencyPolicy, usJurisdictions } from "../../../../domain/residencyPolicy";
import { isSelectionPolicy, type RiderAmount } from "../../../../domain/coverageSelectionPolicy";
import { getRiderOnlyOptions } from "../../../../domain/coverageRiderOnly";
import { quoteRiders } from "../../../../domain/pricing";
import { getSurfaceField } from "../../../../config/fields/storedSurfaces";
import { paymentFrequencyFieldValue, type PaymentFrequency } from "../../../../domain/paymentPolicy";
import { isAssociationEligibilityPolicy } from "../../../../domain/associationEligibilityPolicy";
import { formatUSD } from "../../../../utils/formatUSD";
import { requirementText } from "../../../../domain/requirementContent";
import { applicantDetail, applicantLabel as label, coverageAmountDetails, detailBlock, distinctLines, formatCoverageDetails, type CoverageDetail } from "./coverageDetails";
import { defaultDetail, humanize, readableValue } from "../shared/libraryRecordColumns";

type EffectiveProduct = EffectiveSite["configuration"]["products"][number];
const money = (value: number) => formatUSD(value, 0);
const percent = (value: number) => new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 2 }).format(value);
const ages = (from?: number | null, through?: number | null, days?: number | null): string => {
  if (days != null && from != null && from > 0) {
    return distinctLines([ages(from, through), days > 0 && `Minimum age ${days} days`]);
  }
  const minimum = days != null ? `${days} days` : from;
  if (minimum != null && through != null) return days != null ? `From ${days} days through age ${through}` : `Ages ${minimum}–${through}`;
  if (minimum != null) return `Ages ${minimum} and older`;
  return through != null ? `Through age ${through}` : "";
};

const eligibility = library.coverageEligibility;
const alternatives = new Intl.ListFormat("en-US", { type: "disjunction" });
const portfolioHealthDetails = {
  'fuw-disability-with-qd-life': 'Full-underwriting Disability uses TELE when the same adult elects QuickDecision Life.',
  'qd-life-with-fuw-disability': 'QuickDecision Life uses TELE when the same adult elects full-underwriting Disability.',
  'qd-life-with-disability': 'Disability uses DI SUPP when the same adult elects QuickDecision Life.',
};

function dependencyCoverage(dependency: EffectiveProduct["dependencies"][number]["value"] | undefined, categoryName: (key: string) => string) {
  if (dependency?.sameProduct) return eligibility.sameProductCoverage;
  return dependency?.categoryKey
    ? eligibility.categoryCoverage.replace("{category}", categoryName(dependency.categoryKey))
    : eligibility.coverage;
}

function dependencyRequirement(applicants: readonly string[], coverageFor: (key: string) => string, inApplication = false) {
  const scopes = new Map<string, string[]>();
  for (const key of applicants) {
    const coverage = coverageFor(key);
    const roles = scopes.get(coverage) ?? [];
    roles.push(label(key).toLowerCase());
    scopes.set(coverage, roles);
  }
  const options = Array.from(scopes, ([coverage, roles]) => eligibility.applicantCoverage
    .replace("{coverage}", coverage).replace("{applicants}", alternatives.format(roles)));
  return (inApplication ? eligibility.requiresInApplication : eligibility.requires).replace("{coverage}", alternatives.format(options));
}

function categoryPlanLimit(count: number, category: string) {
  return (count === 1 ? eligibility.categoryPlanLimit : eligibility.categoryPlanLimitPlural)
    .replace("{count}", String(count)).replace("{category}", category);
}

function dependentEligibility(effective: EffectiveProduct, association: (key: string) => string, maximumPlans: (limit: NonNullable<DependentRule["maximumPlans"]>) => string, categoryName: (key: string) => string): CoverageDetail[] {
  return effective.dependentPolicies.flatMap(({ value }): CoverageDetail[] => {
    if (!isDependentPolicy(value)) return ["Dependent eligibility unresolved"];
    const format = (rules: typeof value.rules, scope = "") => rules.flatMap(rule => {
      const requirement = rule.requires && dependencyRequirement(rule.requires.applicantKeys, key => {
        const dependency = effective.dependencies.find(({ value }) => value.applicantTypeKey === rule.applicantKey && value.requiresApplicantKey === key)?.value;
        return dependencyCoverage(dependency, categoryName);
      }, rule.requires.mode === "selected");
      const details = [
        requirement,
        rule.requires?.existingCoverageQuestion,
        rule.maximumPlans && maximumPlans(rule.maximumPlans),
        rule.capByCoveredApplicants && `Limit based on the highest coverage held or requested by ${rule.capByCoveredApplicants.map(label).join(" or ")}`,
        rule.memberCapMultiplier !== undefined && !rule.memberCapRequiresVerifiedCoverage && `${rule.capBehavior === "notice" ? "Advisory limit" : "Limit"} of ${percent(rule.memberCapMultiplier)} of member coverage`,
        rule.derived && `${percent(rule.derived.multiplier)} of ${label(rule.derived.baseApplicantKey)} coverage${rule.derived.siblingApplicantKey && rule.derived.withSiblingMultiplier !== undefined ? `, or ${percent(rule.derived.withSiblingMultiplier)} when ${label(rule.derived.siblingApplicantKey)} also elects coverage` : ""}`,
      ];
      return scope ? [applicantDetail(rule.applicantKey, detailBlock(scope, ...details))]
        : details.map(detail => applicantDetail(rule.applicantKey, detail));
    });
    return [...format(value.rules), ...Object.entries(value.associationRules ?? {}).flatMap(([key, rules]) => format(rules, association(key)))];
  });
}

export function productEligibility(site: EffectiveSite, product: CoverageDefinition, effective: EffectiveProduct, journey: CoverageJourneyPolicy | null, productName: (key: string) => string, categoryName: (key: string) => string) {
  const association = (key: string) => journey?.associationChoices.find(choice => choice.key === key)?.label ?? humanize(key);
  const applicants = site.products.find(row => row.productKey === product.id)?.applicants ?? [];
  // A product list and a category limit share wording only when their plan sets match.
  const categoryProducts = new Set(site.configuration.products.filter(row => row.catalog?.value.categoryKey === product.categoryId).map(row => row.productKey));
  const maximumPlans = ({ count, productKeys }: NonNullable<DependentRule["maximumPlans"]>) =>
    categoryProducts.size === productKeys.length && productKeys.every(key => categoryProducts.has(key))
      ? categoryPlanLimit(count, categoryName(product.categoryId))
      : detailBlock(eligibility.listedPlanLimit.replace("{count}", String(count)), ...productKeys.map(productName));
  const details: CoverageDetail[] = [
    ...applicants.map(({ applicantKey, constraints }) => {
      const limits = constraints?.value;
      return applicantDetail(applicantKey, ages(limits?.minimumAgeYears, limits?.maximumAgeYears, limits?.minimumAgeDays),
        limits?.minimumWorkHours != null && `${limits.minimumWorkHours}+ hr/week`,
        limits?.studentMaximumAgeYears != null && `Full-time students through age ${limits.studentMaximumAgeYears}`);
    }),
    ...effective.eligibilityFacts.map(fact => applicantDetail(fact.applicantKey, readableValue(fact.value))),
    ...effective.associationEligibilityPolicies.flatMap(({ value }): CoverageDetail[] => !isAssociationEligibilityPolicy(value)
      ? ["Association eligibility unresolved"] : value.rules.map(rule => applicantDetail(rule.applicantKey, detailBlock(association(rule.associationKey),
        rule.eligible ? "Eligible" : "Ineligible",
        ages(rule.minimumAgeYears, rule.maximumAgeYears, rule.minimumAgeDays),
        rule.studentMaximumAgeYears !== undefined && `Full-time students through age ${rule.studentMaximumAgeYears}`,
        rule.ageBounds === "replace" && "Replaces the general age bounds")))),
    ...(product.requirementPolicy ?? []).flatMap(row => row.configuration === "coverage-minimum-annual-income" && typeof row.value === "number"
      ? [applicantDetail(row.applicants, `Minimum annual income ${money(row.value)}`)] : []),
    ...dependentEligibility(effective, association, maximumPlans, categoryName),
    ...effective.maximumPlans.map(({ value }) => applicantDetail(value.applicantTypeKey, categoryPlanLimit(value.count, categoryName(value.categoryKey)))),
    product.requirements?.exclusiveProducts?.length ? detailBlock("Cannot be combined with", ...product.requirements.exclusiveProducts.map(productName)) : "",
    journey?.membershipRequired ? "Membership required" : "",
    ...effective.selectionPolicies.flatMap(({ value }) => isSelectionPolicy(value) && value.childSchedule
      ? [applicantDetail("child", ages(undefined, value.childSchedule.maximumAgeYears))] : []),
    ...(journey?.dependentElections ?? []).map(election => applicantDetail(election.applicantKey, ages(undefined, election.maximumAgeYears))),
    ...effective.dependencies.filter(rule => !effective.dependentPolicies.some(policy => isDependentPolicy(policy.value)
      && policy.value.rules.some(dependency => dependency.applicantKey === rule.value.applicantTypeKey && dependency.requires)))
      .map(({ value }) => applicantDetail(value.applicantTypeKey, value.minimumMonthlyBenefit !== undefined
        ? requirementText('coverage.error.minimum-monthly-prerequisite', { amount: money(value.minimumMonthlyBenefit) })
        : dependencyRequirement([value.requiresApplicantKey], () => dependencyCoverage(value, categoryName)))),
  ];
  const covered = new Set(details.flatMap(detail => typeof detail === "string" || !detail.text ? [] : detail.applicants));
  return formatCoverageDetails([...details, ...applicants.filter(applicant => !covered.has(applicant.applicantKey))
    .map(applicant => applicantDetail(applicant.applicantKey, library.labels.emptyEligibility))]);
}

export function productResidency(product: CoverageDefinition, effective: EffectiveProduct, journey: CoverageJourneyPolicy | null) {
  const association = (key: string) => journey?.associationChoices.find(choice => choice.key === key)?.label ?? key;
  const residencyOverrides = product.requirementPolicy?.filter(row => row.configuration === "coverage-excluded-states") ?? [];
  const residency = effective.residencyPolicies.flatMap(({ value }): CoverageDetail[] => {
    if (!isResidencyPolicy(value)) return ["Product residency unresolved"];
    const allowed = new Set(value.allowedJurisdictions);
    const states = usJurisdictions.slice(0, usJurisdictions.indexOf("US-AS"));
    const statesSet = new Set(states);
    const excluded = states.filter(code => !allowed.has(code));
    const otherAllowed = value.allowedJurisdictions.filter(code => !statesSet.has(code));
    return [
      excluded.length === states.length ? "No U.S. states or D.C." : excluded.length
        ? `U.S. exclusions · ${excluded.map(code => code.slice(3)).join(", ")}` : "All U.S. states and D.C.",
      otherAllowed.length ? `Other eligible jurisdictions · ${otherAllowed.join(", ")}` : "No other eligible jurisdictions",
      ...Object.entries(value.applicantExcludedJurisdictions ?? {}).map(([applicant, jurisdictions]) => applicantDetail(applicant, `Excludes ${jurisdictions.join(", ")}`)),
      ...Object.entries(value.associationAllowedJurisdictions ?? {}).map(([key, jurisdictions]) => `${association(key)} · Allowed jurisdictions ${jurisdictions.join(", ")}`),
      ...(value.excludeActiveMilitary ? ["Active military excluded under product residency policy"] : []),
      ...(value.provisional ? ["Product residency · Provisional"] : []),
    ];
  });
  return formatCoverageDetails([...residency, ...residencyOverrides.map(row =>
    applicantDetail(row.applicants, `Excludes ${Array.isArray(row.value) ? row.value.join(", ") : readableValue(row.value)}`))]);
}

export function productBenefitDetails(product: CoverageDefinition, effective: EffectiveProduct, journey: CoverageJourneyPolicy | null) {
  const periods: CoverageDetail[] = [];
  const details = effective.benefitPolicies.flatMap(({ value }): CoverageDetail[] => {
    if (!isBenefitPolicy(value)) return ["Benefit policy unresolved"];
    return value.applicants.map(rule => {
      const scopedClass = (...lines: Parameters<typeof distinctLines>[0]) =>
        rule.applicantClass ? detailBlock(humanize(rule.applicantClass), ...lines) : distinctLines(lines);
      periods.push(applicantDetail(rule.applicantKey, scopedClass(
        detailBlock("Waiting periods", ...rule.waitingPeriods.map(item => item.accidentDays === item.sicknessDays
          ? `${item.accidentDays} days` : `${item.accidentDays} days accident / ${item.sicknessDays} days sickness`)),
        detailBlock("Benefit periods", ...rule.benefitPeriods.map(humanize)),
        detailBlock("Permitted combinations", ...(rule.periodPairs?.map(pair => `${humanize(pair.waitingKey)} waiting / ${humanize(pair.benefitPeriod)} benefit`) ?? [])),
      )));
      return applicantDetail(rule.applicantKey, scopedClass(
        ...(rule.ageBands ?? []).map(band => `${ages(band.minimumAge, band.maximumAge)} · Maximum ${money(band.maximum)}`),
        rule.income && `Maximum ${percent(rule.income.fraction)} of monthly income${rule.income.subtractExisting ? " after existing benefits" : ""}`,
        ...(rule.income?.tiers ?? []).map(tier => `${percent(tier.fraction)} when monthly income is ${tier.inclusive ? "at or below" : "below"} ${money(tier.threshold)}`),
        rule.requireMemberCoverage && "Member coverage required",
        rule.memberBenefitMultiplier !== undefined && `Limit of ${percent(rule.memberBenefitMultiplier)} of member benefit`,
        rule.loanPaymentCap && "Capped by monthly loan payment",
        rule.expenseCap && "Capped by eligible expenses",
        rule.retirement && `Retirement benefit ${money(rule.retirement.minimum)}–${money(rule.retirement.maximum)}`,
        rule.selfEmployedOverride && `Self-employed under ${rule.selfEmployedOverride.lessThanYears} year(s) · ${money(rule.selfEmployedOverride.maximum)} maximum, ${rule.selfEmployedOverride.waitingDays} days waiting, ${humanize(rule.selfEmployedOverride.benefitPeriod)} benefit`,
      ));
    });
  });
  const underwriting = (product.underwritingBands ?? []).map(band => {
    const minimum = band.minimumAmountExclusive ? `Over ${money(band.minimumAmount)}` : `From ${money(band.minimumAmount)}`;
    const amount = band.maximumAmount === Number.MAX_SAFE_INTEGER
      ? (band.minimumAmount === 0 ? "Any permitted amount" : minimum)
      : band.minimumAmount === 0 ? `Up to ${money(band.maximumAmount)}` : `${minimum} up to ${money(band.maximumAmount)}`;
    return applicantDetail(band.scope?.applicantType, [band.underwritingType, ages(band.minimumAgeYears, band.maximumAgeYears), amount].filter(Boolean).join(" · "));
  });
  const ageCaps = effective.amountCapPolicies.flatMap(({ value }): CoverageDetail[] => {
    if (!isAmountCapPolicy(value)) return ["Amount cap policy unresolved"];
    return value.limitKeys.map(key => {
      const limit = effective.limits.find(row => row.key === key);
      if (limit?.status !== "resolved") return "Amount cap unresolved";
      return applicantDetail(limit.value.applicantTypeKey,
        limit.value.maximum != null && `Maximum ${money(limit.value.maximum)}`,
        ...limit.caps.map(({ value: cap }) => [ages(cap.minimumAgeYears, cap.maximumAgeYears), `Maximum ${money(cap.maximum)}`].filter(Boolean).join(" · ")));
    });
  });
  const childAmounts = effective.selectionPolicies.flatMap(({ value }) => {
    if (!isSelectionPolicy(value) || !value.childSchedule) return [];
    const schedule = value.childSchedule;
    const primary = schedule.primaryCoverageBasis === "member-or-spouse" ? "the higher of member or spouse coverage" : "member coverage";
    const amounts = schedule.transitionAgeMonths === undefined ? schedule.bands.map(band => `Age ${band.minimumAgeDays}–${band.maximumAgeDays} days · ${money(band.amount)}`) : [
      `Age ${schedule.bands[0].minimumAgeDays} days to under ${schedule.transitionAgeMonths} months · ${money(schedule.bands[0].amount)}`,
      `Age ${schedule.transitionAgeMonths} months${schedule.maximumAgeYears === undefined ? " and older" : ` through ${schedule.maximumAgeYears} years`} · ${money(schedule.bands[1].amount)}`,
    ];
    return [applicantDetail("child",
      ...amounts,
      `Maximum ${percent(schedule.memberMaximumFraction)} of ${primary}`,
    )];
  });
  return {
    amountDetails: [...details, ...ageCaps, ...childAmounts, ...(journey?.dependentElections ?? []).map(election =>
      applicantDetail(election.applicantKey, election.fixedAmount !== null ? money(election.fixedAmount) : distinctLines(election.amountChoices.map(money)),
        election.visitsPerYear !== null && `Up to ${election.visitsPerYear} visits per year`, defaultDetail(election.defaultSelected ? "Selected" : "Unselected")))],
    periods: formatCoverageDetails(periods.length ? periods : [
      detailBlock("Waiting periods", ...(product.waitingPeriodOptions ?? []).map(item => item.label)),
      detailBlock("Benefit periods", ...(product.maxBenefitPeriodOptions ?? []).map(item => item.label)),
      ...Object.entries(product.waitingPeriodOptionsByApplicant ?? {}).map(([applicant, items]) =>
        applicantDetail(applicant, detailBlock("Waiting periods", ...(items ?? []).map(item => item.label)))),
      ...Object.entries(product.maxBenefitPeriodOptionsByApplicant ?? {}).map(([applicant, items]) =>
        applicantDetail(applicant, detailBlock("Benefit periods", ...(items ?? []).map(item => item.label)))),
    ]),
    underwriting: formatCoverageDetails([
      defaultDetail(product.underwritingType),
      ...Object.entries(journey?.underwritingByApplicant ?? {}).map(([applicant, type]) => applicantDetail(applicant, type)),
      ...underwriting,
      journey?.healthPageForPortfolio ? portfolioHealthDetails[journey.healthPageForPortfolio.when] : '',
      ...(journey?.associationUnderwriting ?? []).map(({ associationKey, applicantKey, bands }) => applicantDetail(applicantKey,
        detailBlock(journey?.associationChoices.find(choice => choice.key === associationKey)?.label ?? humanize(associationKey),
          ...bands.map(band => readableValue(band))))),
    ]),
  };
}

export function productPayment(journey: CoverageJourneyPolicy | null, fieldSurfaces?: EffectiveSite["fieldSurfaces"]) {
  if (!journey || !fieldSurfaces) return { paymentMethods: "", paymentFrequencies: "", billing: "" };
  const { payment, billing } = journey;
  const methodOptions = getSurfaceField("paymentControls", "payment-method", { fieldSurfaces })?.options ?? [];
  const frequencyOptions = getSurfaceField("paymentControls", "payment-frequency", { fieldSurfaces })?.options ?? [];
  const methodLabel = (method: string) => methodOptions.find(option => option.value === method)?.label ?? method;
  const frequencyLabel = (frequency: PaymentFrequency) => {
    const value = paymentFrequencyFieldValue(frequency);
    return frequencyOptions.find(option => option.value === value)?.label ?? value;
  };
  const configuredMethods = new Map(payment.methods.map(option => [option.method as string, option]));
  const methods = methodOptions.flatMap(({ value, label }) => {
    const method = configuredMethods.get(value);
    const allowed = new Set(method?.frequencies.map(paymentFrequencyFieldValue));
    return method ? [{ label, frequencies: frequencyOptions.filter(option => allowed.has(option.value)).map(option => option.label) }] : [];
  });
  const options = new Set(methods.map(option => option.frequencies.join("\n")));
  const frequenciesVary = options.size > 1;
  const frequencies = frequenciesVary
    ? methods.map(({ label, frequencies }) => detailBlock(label, ...frequencies)).join("\n\n")
    : distinctLines(methods[0]?.frequencies ?? []);
  const defaultFrequency = payment.defaultFrequency && [
    frequencyLabel(payment.defaultFrequency),
    frequenciesVary && payment.defaultMethod ? `(${methodLabel(payment.defaultMethod)})` : "",
  ].filter(Boolean).join(" ");
  return {
    paymentMethods: distinctLines([
      ...methods.map(method => method.label),
      defaultDetail(payment.defaultMethod && methodLabel(payment.defaultMethod)),
      payment.collection === "none" ? "No collection" : `${humanize(payment.collection)} collection`,
    ]),
    paymentFrequencies: [frequencies, distinctLines([
      defaultDetail(defaultFrequency),
      payment.frequencyLocked ? "Frequency locked" : "",
      payment.collection !== "none" && payment.synchronizeAcrossProducts ? "One method and frequency for all collecting products" : "",
    ])].filter(Boolean).join(frequenciesVary ? "\n\n" : "\n"),
    billing: payment.collection === "none" ? "" : [
      `Annual credit · ${money(billing.annualCredit)}`,
      detailBlock("Annual factors", ...Object.entries(billing.annualFactors).map(([frequency, factor]) => `${frequencyLabel(frequency as PaymentFrequency)} · ${factor}`)),
      detailBlock("Fees per collection", ...Object.entries(billing.feePerCollection).map(([method, fee]) => `${methodLabel(method)} · ${money(fee)}`)),
    ].filter(Boolean).join("\n\n"),
  };
}

function riderAmount(amount: RiderAmount) {
  if (amount.kind === "none") return "No separate amount";
  if (amount.kind === "fixed") return money(amount.value);
  if (amount.kind === "choices") {
    const values = [...amount.values].sort((a, b) => a - b);
    const increment = values[1] - values[0];
    if (values.length > 2 && values.slice(1).every((value, index) => value - values[index] === increment)) {
      return `${money(values[0])}–${money(values[values.length - 1])} · ${money(increment)} increments`;
    }
    return distinctLines(values.map(money));
  }
  return `${percent(amount.multiplier)} of base coverage, up to ${money(amount.maximum)}`;
}

export function productRiders(product: CoverageDefinition, effective: EffectiveProduct, journey: CoverageJourneyPolicy | null) {
  const selection = effective.selectionPolicies.length === 1 ? effective.selectionPolicies[0].value : undefined;
  const selectionPolicy = isSelectionPolicy(selection) ? selection : undefined;
  const policies = selectionPolicy?.riders ?? [];
  const quoteOptions = quoteRiders(product);
  const names = new Map(effective.riders.map(rider => [rider.key, rider.definition?.value.name ?? rider.key]));
  return (product.riders ?? []).map(rider => {
    const key = effective.riders.find(row => row.enabled && row.definition?.value.id === rider.id)?.key;
    const policy = policies.find(item => item.key === key);
    const underwriting = policy?.underwritingLimits;
    const name = (key: string) => names.get(key) ?? key;
    const amountsByApplicant = policy?.amountByApplicant ?? {};
    const defaultApplicants = policy?.applicants.filter(applicant => !Object.hasOwn(amountsByApplicant, applicant)) ?? [];
    const amountDetail = (applicants: readonly string[], amount: RiderAmount) =>
      applicantDetail(applicants, riderAmount(amount), amount.kind === "choices" && defaultDetail(money(amount.default)));
    const amounts = policy
      ? [
        ...(defaultApplicants.length ? [amountDetail(defaultApplicants, policy.amount)] : []),
        ...Object.entries(amountsByApplicant).map(([applicant, amount]) => amountDetail([applicant], amount)),
      ]
      : coverageAmountDetails(rider.coverageAmounts);
    const codes = new Map<string, CoverageDetail[]>();
    for (const mapping of journey?.mappings ?? []) {
      const code = key && mapping.riderCodes[key];
      if (!code) continue;
      const { applicantKey, associationKey, mode: _mode, ...conditions } = mapping.when;
      void _mode;
      const scopes = codes.get(code) ?? [];
      scopes.push(applicantDetail(applicantKey, code,
        associationKey ? `Association: ${journey?.associationChoices.find(choice => choice.key === associationKey)?.label ?? associationKey}` : "",
        ...Object.entries(conditions).map(([dimension, value]) => `${humanize(dimension)}: ${humanize(value)}`),
      ));
      codes.set(code, scopes);
    }
    const inclusion = (policy?.included ?? rider.included) ? "Included" : "Optional";
    return {
      id: rider.id,
      key: key ?? `${product.id}.${rider.id}`,
      name: rider.name,
      description: rider.description,
      inclusion,
      quoteApplicant: quoteOptions.includes(rider),
      standaloneApplicants: selectionPolicy?.modes.includes("rider-only")
        ? product.applicants.filter(applicant => selectionPolicy.riderOnlyApplicants.includes(applicant) && getRiderOnlyOptions(product, applicant).includes(rider)).map(label)
        : [],
      applicants: (policy?.applicants ?? rider.applicants ?? []).map(label),
      codes: formatCoverageDetails(codes.size > 1 ? [...codes.values()].flat() : [...codes.keys()]),
      amounts: formatCoverageDetails(amounts),
      residency: policy?.excludedJurisdictions.join(", ") ?? "",
      eligibility: formatCoverageDetails([
        policy ? ages(policy.minimumAge, policy.maximumAge) : "",
        ...(policy?.minimumBaseByApplicant ? policy.applicants.map(applicant => {
          const minimum = policy.minimumBaseByApplicant?.[applicant] ?? policy.minimumBase;
          return minimum > 0 ? applicantDetail(applicant, `Minimum base coverage ${money(minimum)}`) : "";
        }) : [policy && policy.minimumBase > 0 ? `Minimum base coverage ${money(policy.minimumBase)}` : ""]),
        policy?.maximumBase !== undefined ? `Maximum base coverage ${money(policy.maximumBase)}` : "",
        policy?.amountCap?.baseFraction !== undefined ? `Rider capped at ${percent(policy.amountCap.baseFraction)} of applicable base coverage` : "",
        policy?.amountCap?.combinedMaximum !== undefined ? `Combined maximum ${money(policy.amountCap.combinedMaximum)}` : "",
        underwriting ? `Guaranteed acceptance · Up to ${money(underwriting.guaranteedMaximum)} for the rider and ${money(underwriting.guaranteedCombinedMaximum)} combined` : "",
        underwriting ? `Full underwriting · At least ${money(underwriting.underwrittenMinimum)} for the rider and ${underwriting.minimumWorkHours}+ work hours per week` : "",
        policy?.requires.length ? `Requires ${policy.requires.map(name).join(", ")}` : "",
        policy?.incompatible.length ? `Incompatible with ${policy.incompatible.map(name).join(", ")}` : "",
      ]),
      notes: formatCoverageDetails([
        ...Object.entries(rider.applicantDescriptions ?? {}).map(([applicant, description]) => applicantDetail(applicant, description)),
        rider.defaultSelected !== undefined ? defaultDetail(rider.defaultSelected ? "Selected" : "Unselected") : "",
        !policy && rider.defaultAmount !== undefined ? defaultDetail(money(rider.defaultAmount)) : "",
        rider.referenceRateTable?.title ?? "",
        ...(rider.referenceRateTable?.notes ?? []),
      ]),
    };
  });
}
