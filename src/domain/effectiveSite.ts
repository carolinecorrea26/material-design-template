import { isCoverageJourneyPolicy } from "./coverageJourneyPolicy";
import { isBeneficiaryNotePolicy } from "./beneficiaryNotes";
import { isBeneficiaryParticipationPolicy } from "./beneficiaryParticipation";
import { isReviewPolicy } from './reviewPolicy';
import { validateEligibilityConstraint, validateUnderwritingBand, validateUnderwritingOverlap } from "./coveragePolicyValidation";
import { eligibilityFactSatisfied, eligibilityAgeMaximumSatisfied, isEligibilityFactRequirements, type EligibilityFactRequirement } from "./eligibilityFacts";
import { categoryEligibility, readCategoryEligibilityPolicy } from "./categoryEligibilityPolicy";
import { resolveAssociationEligibility } from "./associationEligibilityPolicy";
import { resolveEffectiveConfiguration, type EffectiveConfiguration, type EffectiveConfigurationData } from "./effectiveConfiguration";
import type { DatabaseSchema } from "../persistence/types";
import type { LibraryMetadata } from "./provenance";
import { asceBusinessDecisions, inspectAsceBusinessDecisions } from "./asceBusinessDecisions";
import { withFreshStartCatalog } from "./freshStartCatalog";
import { canonicalSiteKey } from "./siteIdentity.mjs";
import { compileRequirementCatalog, type RequirementCatalogSource } from './requirementCatalog.mjs';

import { resolveStoredFieldSurfaces, type ResolvedFieldSurface } from './fieldSurfaces';

export type EffectiveSiteData = EffectiveConfigurationData & Pick<DatabaseSchema, "sites" | "associationEntities" | "organizations" | "organizationProfiles" | "siteProducts" | "siteProductApplicants" | "eligibilityConstraints" | "underwritingBands" | "semanticRequirements" | "associations" | "siteAssociations" | "sitePolicies">;
export type RuleProvenance = Partial<LibraryMetadata> & { table: string; key: string; approvalKey?: string };
export type ResolvedValue<T> = { value: T; provenance: RuleProvenance[] };
export type EffectiveApplicant = {
  applicantKey: string;
  provenance: RuleProvenance[];
  eligibility: ResolvedValue<{ minimumAge: number; maximumAge: number }> | null;
  constraints: ResolvedValue<{ minimumAgeDays: number | null; minimumAgeYears: number | null; maximumAgeYears: number | null; studentMaximumAgeYears: number | null; minimumWorkHours: number | null }> | null;
  underwriting: ResolvedValue<{ minimumAge: number; maximumAge: number; minimumAmount: number; maximumAmount: number; minimumAmountExclusive: boolean; pathway: string }>[];
};
/** Phase 6B candidate. Unimplemented domains are explicit; this is not a browser configuration. */
export type EffectiveSite = {
  /** Retained policy references may name disabled, still-assigned Associations. */
  assignedAssociationKeys: string[];
  enabledAssociationKeys: string[];
  siteKey: string;
  hostingAssociationKey: string;
  name: ResolvedValue<string>;
  runtimeActivation: "pending-phase-6";
  resolution: { completeness: "partial"; implementedScopes: { productKey: string; applicantKey: string; decisions: ("eligibility" | "underwriting")[] }[] };
  provisionalDecisions: { key: string; value: import("../persistence/types").Json; provenance: RuleProvenance[] }[];
  configuration: EffectiveConfiguration;
  fieldSurfaces?: Record<string, ResolvedFieldSurface>;
  products: { productKey: string; provenance: RuleProvenance[]; applicants: EffectiveApplicant[] }[];
};
function provenance(table: string, row: { id: string; key?: string } & Partial<LibraryMetadata>, approvalKey?: string): RuleProvenance {
  return { table, key: row.key ?? row.id, displayId: row.displayId, providedBy: row.providedBy ?? null, sourceReference: row.sourceReference ?? null, ...(approvalKey ? { approvalKey } : {}) };
}
function unique<T>(rows: T[], key: (row: T) => string, label: string) {
  if (new Set(rows.map(key)).size !== rows.length) throw new Error(`Duplicate ${label}`);
}
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

/** Pure resolution over a persisted snapshot. No static fallback, extraction or writes. */
export function resolveEffectiveSite(data: EffectiveSiteData, siteKey: string, options: { freshStart?: boolean; requirements?: RequirementCatalogSource } = {}): EffectiveSite {
  if (options.freshStart !== false) data = options.requirements ? compileRequirementCatalog(data, options.requirements, siteKey) : withFreshStartCatalog(data, siteKey);
  return resolveSiteProjection(data, siteKey, options.freshStart === false);
}

/** Pure consumer projection after the fresh-start compiler has run. The shared
 * Library boundary compiles once and supplies that exact projection to every
 * consumer; this does not select a saved/legacy fallback. */
export function resolveCompiledEffectiveSite(data: EffectiveSiteData, siteKey: string): EffectiveSite {
  return resolveSiteProjection(data, siteKey, false);
}

export function findActiveHostingAssociation(associations: EffectiveSiteData['associationEntities'], id: string) {
  const matches = associations.filter(row => row.id === id);
  return matches.length === 1 && matches[0].status === 'active' ? matches[0] : undefined;
}
function historicalUnderwritingScope(siteKey: string, productKey: string, applicantKey: string, bands: EffectiveSiteData['underwritingBands']) {
  return siteKey === 'asce' && ['li-10yr', 'li-20yr'].includes(productKey) && ['member', 'spouse'].includes(applicantKey)
    || canonicalSiteKey(siteKey) === 'waepagi' && productKey === 'li-group-term' && applicantKey === 'member' && bands.some(band => band.pathway === 'GI' && band.sourceReference === 'Main!O386/U386');
}

function resolveSiteProjection(data: EffectiveSiteData, siteKey: string, snapshot: boolean): EffectiveSite {
  const sites = data.sites.filter(s => s.key === siteKey);
  if (sites.length !== 1 || sites[0].deletedAt || sites[0].status !== "active") throw new Error(`Unavailable Site: ${siteKey}`);
  const site = sites[0];
  const hostingAssociation = findActiveHostingAssociation(data.associationEntities, site.hostingAssociationId);
  if (!hostingAssociation) throw new Error(`Unavailable hosting Association: ${site.hostingAssociationId}`);
  if (siteKey === "asce" && snapshot) {
    const invalid = inspectAsceBusinessDecisions(data).filter(d => !d.approved);
    if (invalid.length) throw new Error(`Unapproved ASCE rules: ${invalid.map(d => d.key).join(", ")}`);
  }
  const assignments = data.siteProducts.filter(p => p.siteId === site.id);
  unique(assignments, p => p.productKey, "Site product assignment");
  const products = assignments.filter(p => p.enabled).sort((a, b) => compare(a.productKey, b.productKey)).map(product => {
    const applicants = data.siteProductApplicants.filter(a => a.siteKey === siteKey && a.productKey === product.productKey);
    unique(applicants, a => a.applicantKey, "Site applicant assignment");
    if (!applicants.length) throw new Error(`Missing applicants: ${product.productKey}`);
    return { productKey: product.productKey, provenance: [provenance("siteProducts", product)], applicants: applicants.sort((a, b) => a.position - b.position || compare(a.key, b.key)).map(applicant => {
      const result: EffectiveApplicant = { applicantKey: applicant.applicantKey, provenance: [provenance("siteProductApplicants", applicant)], eligibility: null, constraints: null, underwriting: [] };
      const constraints = data.eligibilityConstraints.filter(r => r.siteKey === siteKey && r.productKey === product.productKey && r.applicantTypeKey === applicant.applicantKey);
      if (constraints.length > 1) throw new Error(`Ambiguous eligibility: ${product.productKey}/${applicant.applicantKey}`);
      if (constraints.length === 1) {
        const c = constraints[0];
        const { minimumAgeDays, minimumAgeYears, maximumAgeYears, studentMaximumAgeYears, minimumWorkHours } = c;
        validateEligibilityConstraint(c);
        result.constraints = { value: { minimumAgeDays, minimumAgeYears, maximumAgeYears, studentMaximumAgeYears, minimumWorkHours }, provenance: [provenance("eligibilityConstraints", c)] };
      }
      const inScope = (r: { siteKey: string | null; productKey: string; applicantTypeKey: string | null }) => (r.siteKey === siteKey || r.siteKey === null) && r.productKey === product.productKey && (r.applicantTypeKey === applicant.applicantKey || r.applicantTypeKey === null);
      const bands = data.underwritingBands.filter(inScope);
      // Detached historical snapshots retain their original evidence scope.
      const supported = snapshot
        ? historicalUnderwritingScope(siteKey, product.productKey, applicant.applicantKey, bands)
        : bands.some(band => band.evaluation === 'age-and-amount');
      if (!supported) return result;
      if (!snapshot && bands.some(band => band.evaluation !== 'age-and-amount')) {
        throw new Error(`Mixed underwriting evaluation: ${product.productKey}/${applicant.applicantKey}`);
      }
      const eligibility = data.eligibilityConstraints.filter(inScope);
      // No implicit global/site precedence or silent first-match selection.
      if (eligibility.length !== 1) throw new Error(`Ambiguous eligibility: ${product.productKey}/${applicant.applicantKey}`);
      const row = eligibility[0];
      const evidenceFor = (table: string, source: { id: string; key: string } & LibraryMetadata) => {
        const key = source.key;
        const decision = asceBusinessDecisions.find(d => d.targets.some(t => t.table === table && t.key === key));
        const evidence = decision && data.semanticRequirements.find(r => r.key === `business-decision.${decision.key}`);
        return [provenance(table, source, evidence?.key), ...(evidence ? [provenance("semanticRequirements", evidence)] : [])];
      };
      result.eligibility = { value: { minimumAge: row.minimumAgeYears!, maximumAge: row.maximumAgeYears! }, provenance: evidenceFor("eligibilityConstraints", row) };
      result.constraints!.provenance = result.eligibility.provenance;
      bands.sort((a, b) => compare(a.key, b.key));
      unique(bands, b => b.key, "underwriting rule");
      if (!bands.length) throw new Error(`Missing underwriting: ${product.productKey}`);
      result.underwriting = bands.map(b => {
        validateUnderwritingBand(b, siteKey, applicant.applicantKey);
        return { value: { minimumAge: b.minimumAge, maximumAge: b.maximumAge, minimumAmount: b.minimumAmount, maximumAmount: b.maximumAmount, minimumAmountExclusive: b.minimumAmountExclusive, pathway: b.pathway }, provenance: evidenceFor("underwritingBands", b) };
      });
      validateUnderwritingOverlap(result.underwriting.map(band => band.value), product.productKey, applicant.applicantKey);
      return result;
    }) };
  });
  const configuration = resolveEffectiveConfiguration(data, siteKey, hostingAssociation.key, site.id, products.map(p => p.productKey));
  readCategoryEligibilityPolicy(configuration.categoryEligibilityPolicies);
  const assignedProducts = new Set(data.siteProducts.filter(link => link.siteId === site.id).map(link => link.productKey));
  const assignedApplicant = (productKey: string, applicantKey: string) => data.siteProductApplicants.some(link => link.siteKey === siteKey && link.productKey === productKey && link.applicantKey === applicantKey);
  for (const policy of configuration.beneficiaryParticipationPolicies) if (isBeneficiaryParticipationPolicy(policy.value) && policy.value.rules.some(rule => !assignedProducts.has(rule.productKey))) throw new Error("Invalid beneficiary participation policy product scope");
  for (const policy of configuration.beneficiaryNotePolicies) if (isBeneficiaryNotePolicy(policy.value) && policy.value.notes.some(note => note.productKeys.some(key => !assignedProducts.has(key)))) throw new Error("Invalid beneficiary note policy product scope");
  for (const policy of configuration.beneficiaryParticipationPolicies) if (isBeneficiaryParticipationPolicy(policy.value) && policy.value.rules.some(rule => !assignedApplicant(rule.productKey, rule.applicantKey))) throw new Error('Invalid beneficiary participation policy applicant scope');
  for (const policy of configuration.beneficiaryNotePolicies) if (isBeneficiaryNotePolicy(policy.value) && policy.value.notes.some(note => note.productKeys.some(key => note.applicants.some(applicant => !assignedApplicant(key, applicant))))) throw new Error('Invalid beneficiary note policy applicant scope');
  for (const policy of configuration.beneficiaryParticipationPolicies) if (isBeneficiaryParticipationPolicy(policy.value) && policy.value.rules.some(rule => rule.associationKeys?.some(key => !data.siteAssociations.some(link => link.siteKey === siteKey && link.associationKey === key)))) throw new Error("Invalid beneficiary participation policy Association scope");
  // Historical snapshots retain their original broad Review selectors. Current
  // authored assignments must reference only supported product/applicant pairs.
  if (!snapshot) for (const { value: policy } of configuration.reviewPolicies) if (isReviewPolicy(policy)) {
    if (policy.blocks.some(block => block.when?.associationKeys?.some(key => !data.siteAssociations.some(link => link.siteKey === siteKey && link.enabled && link.associationKey === key)))) throw new Error('Invalid Review policy Association scope');
    const pairs = [...policy.blocks.flatMap(block => block.when?.applicant ? (block.when.products ?? []).map(product => ({ product, applicants: [block.when!.applicant!] })) : []), ...(policy.underwritingFlag?.rules.flatMap(rule => (rule.products ?? []).map(product => ({ product, applicants: rule.applicants }))) ?? []), ...(policy.consent?.underwrittenWhen.map(rule => ({ product: rule.productKey, applicants: rule.applicants })) ?? [])];
    if (pairs.some(pair => pair.applicants.some(applicant => !assignedApplicant(pair.product, applicant)))) throw new Error(`Invalid Review policy applicant scope: ${siteKey}/${pairs.filter(pair => pair.applicants.some(applicant => !assignedApplicant(pair.product, applicant))).map(pair => pair.product).join(',')}`);
  }
  const implementedScopes = products.flatMap(p => p.applicants.flatMap(a => {
    if (eligibilityExecution(configuration, p.productKey, a).reason) return [];
    const c = a.constraints!.value;
    const policy = configuration.products.find(product => product.productKey === p.productKey)!;
    // The underwriting API accepts age and amount only; additional eligibility facts cannot be supplied.
    const ageOnly = c.minimumAgeDays === null && c.studentMaximumAgeYears === null && c.minimumWorkHours === null
      && !policy.dependencies.some(r => r.value.applicantTypeKey === a.applicantKey)
      && !policy.maximumPlans.some(r => r.value.applicantTypeKey === a.applicantKey);
    const decisions: ("eligibility" | "underwriting")[] = ["eligibility"];
    if (a.underwriting.length && ageOnly) decisions.push("underwriting");
    return [{ productKey: p.productKey, applicantKey: a.applicantKey, decisions }];
  }));
  const provisionalDecisions = data.semanticRequirements.filter(decision => decision.domain === "provisional-source-decision" && decision.subjectTable === "sites" && decision.subjectKey === siteKey).sort((a, b) => compare(a.key, b.key)).map(decision => ({ key: decision.key, value: decision.value, provenance: [provenance("semanticRequirements", decision)] }));
  return structuredClone({ ...(!snapshot ? { fieldSurfaces: resolveStoredFieldSurfaces(data, { siteKey, hostingAssociationKey: hostingAssociation.key, configuration }) } : {}), assignedAssociationKeys: data.siteAssociations.filter(link => link.siteKey === siteKey).map(link => link.associationKey), enabledAssociationKeys: data.siteAssociations.filter(link => link.siteKey === siteKey && link.enabled).map(link => link.associationKey), provisionalDecisions, siteKey, hostingAssociationKey: hostingAssociation.key, name: { value: site.name, provenance: [provenance("sites", site)] }, runtimeActivation: "pending-phase-6", resolution: { completeness: "partial", implementedScopes }, configuration, products });
}

/** Historical extraction and ownership audits compare their captured snapshot.
 * Applicant, Library and Storybook consumers use resolveEffectiveSite instead. */
export function resolveSnapshotSite(data: EffectiveSiteData, siteKey: string): EffectiveSite {
  return resolveEffectiveSite(data, siteKey, { freshStart: false });
}

export type EffectiveDecision = { status: "resolved" | "needs-information" | "unresolved" | "ineligible"; eligible?: boolean; pathway?: string; reason?: string; provenance: RuleProvenance[] };
export type EligibilityPlan = { productKey: string; categoryKey: string; applicantKey: string };
export type EligibilityFacts = { ageYears?: number; ageDays?: number; fullTimeStudent?: boolean; workHoursPerWeek?: number; activeMilitary?: boolean; activelyAtWork?: boolean; associationMember?: boolean; membershipType?: string;
  associationKey?: string;
  honorablyDischargedServiceMember?: boolean;
  firmMemberCount?: number; averageMonthlyIncome?: number;
  selectedPlans?: EligibilityPlan[];
};
/** Shared structural eligibility gate for capability metadata and execution. */
function eligibilityExecution(configuration: EffectiveConfiguration, productKey: string, applicant?: EffectiveApplicant) {
  const product = configuration.products.find(p => p.productKey === productKey);
  const rules = product?.applicantRules.filter(r => r.value.applicantTypeKey === applicant?.applicantKey) ?? [];
  const dependencies = product?.dependencies.filter(r => r.value.applicantTypeKey === applicant?.applicantKey) ?? [];
  const maximumPlans = product?.maximumPlans.filter(r => r.value.applicantTypeKey === applicant?.applicantKey) ?? [];
  const facts = product?.eligibilityFacts.filter(rule => rule.applicantKey === applicant?.applicantKey) ?? [];
  const validFacts = facts.every(rule => isEligibilityFactRequirements(rule.value));
  const provenance = [...facts.flatMap(rule => rule.provenance), ...(applicant?.constraints?.provenance ?? applicant?.provenance ?? []), ...rules.flatMap(r => r.provenance), ...dependencies.flatMap(r => r.provenance), ...maximumPlans.flatMap(r => r.provenance)];
  const reason = !applicant?.constraints || !product ? "Unsupported product or applicant scope"
    : Object.values(applicant.constraints.value).every(v => v === null) ? "Empty eligibility constraint"
    : rules.length !== 1 || rules[0].value.conditionKey !== null ? "No unique unconditional applicant assignment"
    : !validFacts ? "Unsupported additional eligibility facts"
    : maximumPlans.some(r => !Number.isInteger(r.value.count) || r.value.count < 0) ? "Invalid maximum-plan requirement"
    : undefined;
  return { reason, provenance, rules, dependencies, maximumPlans, facts };
}
/** Evaluates only explicit persisted applicant constraints; missing constraints never imply approval. */
export function resolveEffectiveEligibility(site: EffectiveSite, productKey: string, applicantKey: string, ageOrFacts?: number | EligibilityFacts, verifiedExistingPlans: readonly EligibilityPlan[] = []): EffectiveDecision {
  const applicant = site.products.find(p => p.productKey === productKey)?.applicants.find(a => a.applicantKey === applicantKey);
  const execution = eligibilityExecution(site.configuration, productKey, applicant);
  if (execution.reason) return { status: "unresolved", reason: execution.reason, provenance: execution.provenance };
  const baseConstraints = applicant!.constraints!.value;
  const provenance = execution.provenance;
  const facts: EligibilityFacts = typeof ageOrFacts === "number" ? { ageYears: ageOrFacts } : ageOrFacts ?? {};
  const requiresAssociationChoice = site.configuration.products.find(product => product.productKey === productKey)?.journeyPolicies.some(row => isCoverageJourneyPolicy(row.value) && row.value.associationChoices.length > 0);
  if (requiresAssociationChoice && facts.associationKey && !site.enabledAssociationKeys.includes(facts.associationKey)) return { status: "unresolved", eligible: false, reason: "Association is unavailable in this Site", provenance };
  const association = resolveAssociationEligibility(site, productKey, applicantKey, facts);
  if (association.result !== "eligible") return { status: association.invalid ? "unresolved" : association.result === "needs-information" ? "needs-information" : "resolved", eligible: false, reason: association.reason ?? "Applicant does not satisfy association eligibility", provenance: [...provenance, ...(site.configuration.products.find(product => product.productKey === productKey)?.associationEligibilityPolicies ?? []).flatMap(policy => policy.provenance)] };
  const c = association.replacesAgeBounds ? { ...baseConstraints, minimumAgeDays: null, minimumAgeYears: null, maximumAgeYears: null, studentMaximumAgeYears: null } : baseConstraints;
  const categoryPolicy = readCategoryEligibilityPolicy(site.configuration.categoryEligibilityPolicies);
  const category = site.configuration.products.find(product => product.productKey === productKey)?.catalog?.value.categoryKey ?? "";
  const categoryDecision = categoryEligibility(categoryPolicy, facts.membershipType, category);
  if (categoryDecision !== "eligible") return { status: categoryDecision === "ineligible" ? "resolved" : "needs-information", eligible: false, reason: "Applicant type does not establish eligibility for this category", provenance: [...provenance, ...site.configuration.categoryEligibilityPolicies.flatMap(policy => policy.provenance)] };
  const incomeMinimum = site.configuration.coverageRequirements?.find(row => row.product === productKey && row.applicants.includes(applicantKey as "member" | "spouse" | "child") && row.configuration === "coverage-minimum-annual-income")?.value;
  if (typeof incomeMinimum === "number") {
    if (facts.averageMonthlyIncome === undefined || !Number.isFinite(facts.averageMonthlyIncome) || facts.averageMonthlyIncome < 0) return { status: "needs-information", reason: "Average monthly income is required", provenance };
    if (facts.averageMonthlyIncome * 12 < incomeMinimum) return { status: "resolved", eligible: false, reason: "Income is below the coverage minimum", provenance };
  }
  const valid = (n: unknown, integer = false): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && (!integer || Number.isInteger(n));
  const ageRequired = c.minimumAgeYears !== null || c.maximumAgeYears !== null || c.studentMaximumAgeYears !== null;
  if (ageRequired && !valid(facts.ageYears, true) || c.minimumAgeDays !== null && !valid(facts.ageDays, true) || c.minimumWorkHours !== null && !valid(facts.workHoursPerWeek)) return { status: "needs-information", provenance };
  let maximum = c.maximumAgeYears;
  if (c.studentMaximumAgeYears !== null && (maximum === null || facts.ageYears! > maximum)) {
    if (typeof facts.fullTimeStudent !== "boolean") return { status: "needs-information", provenance };
    if (facts.fullTimeStudent) maximum = c.studentMaximumAgeYears;
  }
  const maximumSatisfied = maximum === null ? true : eligibilityAgeMaximumSatisfied(facts.ageYears, maximum, execution.facts.flatMap(rule => rule.value as EligibilityFactRequirement[]), facts);
  if (maximumSatisfied === undefined) return { status: "needs-information", provenance };
  let eligible = (c.minimumAgeDays === null || facts.ageDays! >= c.minimumAgeDays) && (c.minimumAgeYears === null || facts.ageYears! >= c.minimumAgeYears) && maximumSatisfied && (c.minimumWorkHours === null || facts.workHoursPerWeek! >= c.minimumWorkHours);
  for (const rule of execution.facts) for (const requirement of rule.value as EligibilityFactRequirement[]) {
    if ("extendsMaximumAgeTo" in requirement) continue;
    const satisfied = eligibilityFactSatisfied(requirement, facts[requirement.fact]);
    if (satisfied === undefined) return { status: "needs-information", reason: `${requirement.fact} is required`, provenance };
    eligible &&= satisfied;
  }
  const { rules, dependencies, maximumPlans } = execution;
  const evidence = provenance;
  eligible = eligible && rules[0].value.eligible;
  if (eligible && (dependencies.length || maximumPlans.length)) {
    const { selectedPlans } = facts;
    if (!Array.isArray(selectedPlans)) return { status: "needs-information", reason: "Selected plans required", provenance: evidence };
    const coveredPlans = [...selectedPlans, ...verifiedExistingPlans];
    eligible = dependencies.every(({ value: r }) => coveredPlans.some(p => p.applicantKey === r.requiresApplicantKey && p.categoryKey === r.categoryKey && (!r.sameProduct || p.productKey === productKey)))
      && maximumPlans.every(({ value: r }) => selectedPlans.filter(p => p.applicantKey === applicantKey && p.categoryKey === r.categoryKey).length <= r.count);
  }
  return { status: "resolved", eligible, provenance: evidence };
}
export function resolveEffectiveUnderwriting(site: EffectiveSite, productKey: string, applicantKey: string, ageOrFacts?: number | EligibilityFacts, amount?: number): EffectiveDecision {
  const supported = site.products.find(p => p.productKey === productKey)?.applicants.find(a => a.applicantKey === applicantKey);
  if (!supported?.underwriting.length) return { status: "unresolved", reason: "Unsupported underwriting scope", provenance: supported?.provenance ?? [] };
  const facts = typeof ageOrFacts === "number" ? { ageYears: ageOrFacts } : ageOrFacts;
  const ageYears = facts?.ageYears;
  const eligibility = resolveEffectiveEligibility(site, productKey, applicantKey, facts);
  if (eligibility.status !== "resolved") return eligibility;
  if (!eligibility.eligible) return { ...eligibility, status: "ineligible" };
  if (amount === undefined || !Number.isFinite(amount) || amount <= 0) return { status: "needs-information", provenance: eligibility.provenance };
  const applicant = site.products.find(p => p.productKey === productKey)!.applicants.find(a => a.applicantKey === applicantKey)!;
  const bands = applicant.underwriting.filter(({ value: b }) => ageYears! >= b.minimumAge && ageYears! <= b.maximumAge && (b.minimumAmountExclusive ? amount > b.minimumAmount : amount >= b.minimumAmount) && amount <= b.maximumAmount);
  if (bands.length !== 1) return { status: "unresolved", reason: "No unique underwriting band", provenance: eligibility.provenance };
  return { status: "resolved", pathway: bands[0].value.pathway, provenance: [...eligibility.provenance, ...bands[0].provenance] };
}
