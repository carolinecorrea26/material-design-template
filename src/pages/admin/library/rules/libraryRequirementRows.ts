import { freshStartSource } from "../../../../domain/freshStartCatalog";
import { compileRequirementCatalog, type RequirementCatalogSource } from '../../../../domain/requirementCatalog.mjs';
import { ruleAuthority } from "../../../../domain/ruleAuthority";
import { organizeRule } from "../../../../domain/ruleOrganization";
import { compileLibraryCatalog, type LibraryCatalog } from '../../../../services/libraryCatalogService';
import type { ConfigurationDefinitionRow, SitePolicyRow } from '../../../../persistence/types';
import type { SnapshotTable } from '../../../../persistence/snapshot';
import { resolveCompiledEffectiveSite } from '../../../../domain/effectiveSite';
import { configurationOwner, configurationPath, flagOwner, primaryConfigurationDefinitions } from '../../../../domain/libraryOwnership';
import { compiledStoredLibraryRows, type StoredRow } from '../shared/storedLibraryModel';
import { humanize, readableValue, libraryEvidenceKeys } from '../shared/libraryRecordColumns';
import { confirmedRequirementBehaviors } from '../../../../domain/requirementBehaviors';
import { coverageConfigurationDefinitions, coveragePolicyConfigurationDefinitions, coverageRequirementAssignments } from '../../../../domain/requirementCoveragePolicy';
import { isBeneficiaryNotePolicy } from '../../../../domain/beneficiaryNotes';
import { isReviewPolicy } from '../../../../domain/reviewPolicy';
import { sharedPostApprovalRule, type ProjectState } from '../../../../domain/libraryProjectState';

const requirementFamilies: Record<string, [string, string]> = {
  'application-details': ['Application details', 'Profile, Contact and Beneficiary'],
  submission: ['Signing and submission', 'Review through Receipt paths'],
  payment: ['Payment', 'Collection and policy'],
  coverage: ['Coverage', 'Product selection'],
  'coverage-policy': ['Coverage', 'Eligibility, amounts and dependencies'],
  'product-presentation': ['Coverage', 'Product presentation'],
  eligibility: ['Eligibility', 'Applicant facts and verification'],
  address: ['Contact and location', 'Address and jurisdiction'],
  'advisor-resume': ['Advisor and Resume', 'Handoff, verification and recovery'],
  'advisor-entry': ['Advisor and Resume', 'Entry and validation'],
  applicants: ['Applicants', 'Participation and field placement'],
  beneficiary: ['Beneficiary', 'Participation and designation'],
  contact: ['Contact and location', 'Address and employment'],
  docusign: ['Signing and submission', 'Signing and handoff'],
  fields: ['Fields and forms', 'Field behavior'],
  forms: ['Fields and forms', 'Validation and navigation'],
  health: ['Health and Underwriting', 'Questionnaire participation and routing'],
  'health-underwriting': ['Health and Underwriting', 'Ordered Health and Underwriting paths'],
  home: ['Home and quoting', 'Entry and layout'],
  membership: ['Membership', 'Attestation, follow-ups and saved applications'],
  model: ['Model resolution', 'Global defaults and assignments'],
  navigation: ['Navigation and layout', 'Template and page transitions'],
  'page-help': ['Support and feedback', 'Page help'],
  profile: ['Profile', 'Household and underwriting details'],
  quoting: ['Home and quoting', 'Quote entry and handoff'],
  receipt: ['Receipt', 'Decisions, documents and confirmation'],
  recovery: ['Advisor and Resume', 'Recovery and operational feedback'],
  review: ['Review', 'Consent, disclosures and previews'],
  support: ['Support and feedback', 'Shared support and assistance'],
  'start-new-application': ['Navigation and layout', 'Start new application'],
};

const savedRuleTopics: Record<string, string> = {
  'Application flow': 'Navigation and layout', 'Progress/navigation': 'Navigation and layout', 'Form Template': 'Navigation and layout',
  'Landing Page': 'Home and quoting', 'Home / Quote tool': 'Home and quoting', 'Coverage cart': 'Coverage',
  'Read & Sign': 'Signing and submission', 'Application menu': 'Navigation and layout', Header: 'Navigation and layout',
  Feedback: 'Support and feedback', Persistence: 'Advisor and Resume',
};

export type LibraryRequirementRow = import("../../../../domain/ruleTemplates.mjs").RuleTemplateScope & {
  id: string; key: string; dataset: SnapshotTable; name: string; behavior: string; categories: string[];
  sequence: number; dependsOn: string[]; source: string; site: string; product: string; applicant: string; status: string; implementation?: string; hierarchy?: string[]; pages?: string[]; requirementsJson?: boolean; businessAssignment?: boolean; projectState?: ProjectState;
  expressPostApproval?: boolean;
  allPages?: boolean;
  workflow?: boolean;
  previousKeys?: string[];
  assignmentScope?: 'Global default' | 'Inherited global default' | 'Site assignment' | 'Association assignment';
};

export const businessDatasets = [
  ['productApplicantEligibility', 'Availability'], ['eligibilityConstraints', 'Eligibility'], ['residencyRules', 'Eligibility'],
  ['productAmountRules', 'Coverage amounts'], ['riderAmountRules', 'Coverage amounts'], ['planAmountRules', 'Coverage amounts'],
  ['aggregateLimits', 'Coverage limits'], ['maximumPlanRules', 'Coverage limits'], ['coverageDependencies', 'Coverage dependencies'],
  ['benefitPeriodOptions', 'Benefit periods'], ['planBenefitPeriods', 'Benefit periods'], ['underwritingBands', 'Underwriting'],
  ['productRateTables', 'Rates'], ['rateTablePresentations', 'Rates'], ['sitePolicies', 'Payment & membership'],
] as const satisfies ReadonlyArray<readonly [SnapshotTable, string]>;

/** Null remains visible: absent source information must not become a fabricated default. */
export function requirementValue(value: unknown): string {
  if (value === null || value === undefined) return 'Not specified';
  if (Array.isArray(value)) return value.map(requirementValue).join('\n') || 'None recorded';
  if (typeof value === 'object') return Object.entries(value).filter(([key]) => !libraryEvidenceKeys.has(key)).map(([key, item]) => `${humanize(key)}: ${requirementValue(item)}`).join('\n');
  return readableValue(value);
}
const metadata = new Set(['id', 'key', 'displayId', 'providedBy', 'sourceReference', 'createdAt', 'updatedAt', 'deletedAt', 'position', 'scope', 'siteKey', 'siteId', 'hostingAssociationKey', 'clientId', 'productKey', 'riderKey', 'applicantTypeKey', 'applicantKey', 'definition']);

export function configurationCategory(row: ConfigurationDefinitionRow): string {
  const kind = row.definition.target?.kind ?? configurationPath(row);
  if (/residency|eligibility|applicants/.test(kind)) return 'Eligibility';
  if (/^coverages\.(enabled|categories)/.test(kind)) return 'Availability';
  if (/rate|rating/.test(kind)) return 'Rates';
  if (/benefit|aggregate|amount-cap|coverageAmounts|coveragePolicy|ranges|PeriodOptions/.test(kind)) return 'Coverage amounts & benefits';
  if (/dependent|selection|requirements/.test(kind)) return 'Coverage dependencies';
  if (/underwriting|coverageQuestions/.test(kind)) return 'Underwriting';
  if (/tpaIntegration/.test(kind)) return 'Verification & integrations';
  if (/payment/.test(kind)) return 'Payment';
  if (/review/.test(kind)) return 'Review & disclosures';
  return 'Application behavior';
}

export function libraryRequirementRows(catalog: LibraryCatalog, siteKey: string, sourceOverride?: RequirementCatalogSource): LibraryRequirementRow[] {
  const sourceModel = sourceOverride ?? freshStartSource();
  catalog = sourceOverride
    ? { ...catalog, data: compileRequirementCatalog(catalog.data, sourceOverride, siteKey === "all" ? undefined : siteKey, catalog.siteScope) }
    : compileLibraryCatalog(catalog, siteKey);
  const { data } = catalog;
  const associationNames = new Map(data.associations.map(row => [row.key, row.definition.name]));
  const associationName = (key: string) => associationNames.get(key) ?? 'Association not recorded';
  const site = siteKey === 'all' ? null : data.sites.find(row => row.key === siteKey);
  if (siteKey !== 'all' && !site) return [];
  const resolved = site ? resolveCompiledEffectiveSite(data, siteKey) : null;
  const configuredValues = new Map(data.configurationValues.map(value => [value.key, value]));
  const products = new Set(resolved ? resolved.products.map(row => row.productKey) : data.products.map(row => row.key));
  const riders = new Set(compiledStoredLibraryRows(catalog, 'riders', siteKey).map(row => String(row.key)));
  const plans = new Set(data.productCoveragePlans.filter(row => products.has(row.productKey)).map(row => row.planKey));
  const variants = new Set(data.coveragePlanVariants.filter(row => plans.has(row.planKey)).map(row => row.key));
  const source = (row: { sourceReference?: string | null }) => row.sourceReference ?? 'Source not recorded';
  const scope = (row: StoredRow) => String(row.siteKey ?? row.hostingAssociationKey ?? row.scope ?? 'Global');
  const rows: LibraryRequirementRow[] = [];
  for (const effective of site ? [site] : data.sites) {
    for (const record of sourceModel.siteProducts[effective.key]?.plannedRequirements ?? []) rows.push({
      id: `requirements:${effective.key}:planned:${record.id}`, key: record.id, dataset: 'rules',
      name: record.name, behavior: record.statement, hierarchy: ['requirements', 'coverage'],
      categories: ['Coverage requirements'], sequence: 6000, dependsOn: [], source: record.source,
      site: effective.key, product: record.productKey ?? '', applicant: '', status: 'Planned', requirementsJson: true,
    });
  }
  for (const assignment of data.siteProducts.filter(row => !site || row.siteId === site.id)) {
    const assignedSite = data.sites.find(row => row.id === assignment.siteId);
    const applicants = data.siteProductApplicants.filter(row => row.siteKey === assignedSite?.key && row.productKey === assignment.productKey);
    const product = data.products.find(row => row.key === assignment.productKey);
    rows.push({ id: `siteProducts:${assignment.id}`, key: assignment.key ?? assignment.id, dataset: 'siteProducts', name: `${product?.definition.name ?? assignment.productKey} · Site availability`, behavior: `Offered on this site: ${assignment.enabled ? 'Yes' : 'No'}\nAssigned applicant roles: ${applicants.map(row => row.applicantKey).join(', ') || 'None recorded'}\nApplicant eligibility and coverage limits apply separately.`, categories: ['Availability'], sequence: 2000, dependsOn: [], source: assignment.sourceReference ?? 'Source not recorded', site: assignedSite?.key ?? assignment.siteId, product: assignment.productKey, applicant: '', status: assignment.enabled ? 'Enabled assignment' : 'Disabled assignment' });
  }
  const visible = new Set(compiledStoredLibraryRows(catalog, 'rules', siteKey).map(row => row.key));
  const rulePages = new Map<string, Set<string>>();
  for (const { definition: step } of data.flowSteps) {
    if (!step.pageId) continue;
    for (const key of step.ruleKeys ?? []) {
      const pages = rulePages.get(key) ?? new Set<string>();
      pages.add(step.pageId);
      rulePages.set(key, pages);
    }
  }
  for (const row of data.rules.filter(row => visible.has(row.key) && (row.definition.documentedIn ?? 'rules') === 'rules')) {
    const rule = row.definition;
    const authority = ruleAuthority(row);
    const assignments = data.ruleAssignments.filter(assignment => assignment.ruleKey === row.key && (!site || assignment.scope === 'global' || assignment.siteKey === siteKey || assignment.scope === 'association' && assignment.hostingAssociationKey === resolved?.hostingAssociationKey));
    const predicates = data.rulePredicates.filter(item => item.ruleKey === row.key);
    const actions = data.structuredRuleActions.filter(item => item.ruleKey === row.key);
    const conditions = data.ruleConditions.filter(item => item.ruleKey === row.key).map(item => item.conditionKey);
    const decisions = data.ruleFlags.filter(item => item.ruleKey === row.key).map(({ flagKey, operator, value }) => ({ condition: flagKey, operator, value }));
    rows.push({ id: `rules:${row.key}`, key: row.key, dataset: 'rules', name: rule.rule, templates: rule.templates, implementation: rule.ref, hierarchy: (rule.organization ?? organizeRule(rule)).path,
      behavior: [rule.behavior, ...(rule.execution ? [`Routing definition:\n${requirementValue(rule.execution)}`] : []), ...(conditions.length ? [`Conditions: ${conditions.join(', ')}`] : []), ...(decisions.length ? [`Decision inputs:\n${requirementValue(decisions)}`] : []), ...(predicates.length ? [`Inputs / conditions:\n${requirementValue(predicates.map(({ fact, operator, value }) => ({ fact, operator, value })))}`] : []), ...(actions.length ? [`Recorded outcomes (${authority.kind === 'source-pattern' || authority.kind === 'source-reference' ? 'reference model; not a running rule' : 'documentation'}):\n${requirementValue(actions.map(({ actionType, value }) => ({ actionType, value })))}`] : [])].join('\n\n'),
      categories: savedRuleTopics[rule.area] ? [savedRuleTopics[rule.area]] : rule.categories ?? [rule.area],
      pages: [...new Set([...(rulePages.get(row.key) ?? []), ...(rule.execution?.gates.map(gate => gate.pageId) ?? [])])],
      sequence: rule.sequence ?? row.position + 9000, dependsOn: rule.dependsOn ?? [], source: source(row) === 'Source not recorded' || row.sourceReference?.startsWith('prototype:') ? rule.ref : source(row),
      site: assignments.some(item => item.scope === 'global') ? 'Global template' : [...new Set(assignments.map(item => item.siteKey ?? item.hostingAssociationKey))].filter(Boolean).join(', ') || 'Unassigned', product: '', applicant: '', status: rule.documentationStatus === 'planned' ? 'Planned' : resolved?.configuration.routing?.ruleKeys.includes(row.key) ? 'Executable routing rule' : !resolved && rule.execution ? 'Routing definition; assignment required' : authority.kind === 'source-pattern' || authority.kind === 'source-reference' ? authority.label : 'Documented behavior',
    });
  }
  for (const [dataset, category] of businessDatasets) {
    // Site coverage sets are explicit in the resolver. Catalog rows are not inherited policies.
    let records = compiledStoredLibraryRows(catalog, dataset, siteKey);
    if (site && !['sitePolicies', 'riderAmountRules', 'planAmountRules', 'planBenefitPeriods', 'residencyRules'].includes(dataset)) records = records.filter(row => row.siteKey === siteKey);
    if (site && dataset === 'riderAmountRules') records = records.filter(row => riders.has(String(row.riderKey)) && (!row.baseProductKey || products.has(String(row.baseProductKey))));
    if (site && (dataset === 'planAmountRules' || dataset === 'planBenefitPeriods')) records = records.filter(row => variants.has(String(row.variantKey)));
    for (const row of records) {
      const criteria: Record<string, unknown> = Object.fromEntries(Object.entries(row).filter(([key]) => !metadata.has(key)));
      if (row.definition) Object.assign(criteria, row.definition);
      if (dataset === 'sitePolicies' && row.definition) {
        const selection = (row.definition as SitePolicyRow['definition']).associationSelection;
        if (selection) {
          const { fixedAssociationId, excludedMembershipAssociationIds, ...settings } = selection;
          criteria.associationSelection = {
            ...settings,
            ...(fixedAssociationId !== undefined && { fixedAssociation: associationName(fixedAssociationId) }),
            ...(excludedMembershipAssociationIds && { excludedMembershipAssociations: excludedMembershipAssociationIds.map(associationName) }),
          };
        }
      }
      if (dataset === 'residencyRules') criteria.jurisdictions = data.residencyJurisdictions.filter(item => item.residencyRuleKey === row.key).map(item => item.jurisdiction);
      if (row.amountPatternKey) {
        const pattern = data.coverageAmountPatterns.find(item => item.key === row.amountPatternKey);
        delete criteria.amountPatternKey;
        criteria.amountSchedule = pattern ? Object.fromEntries(Object.entries(pattern).filter(([key]) => !metadata.has(key) && key !== 'patternKey')) : 'Missing amount schedule';
        criteria.bands = data.amountBands.filter(item => item.amountPatternKey === row.amountPatternKey).map(item => ({ minimum: item.minimum, maximum: item.maximum, increment: item.increment, conditionKey: item.conditionKey }));
        criteria.options = data.amountOptions.filter(item => item.amountPatternKey === row.amountPatternKey).map(item => ({ value: item.value, label: item.label }));
      }
      if (dataset === 'aggregateLimits') {
        criteria.conditionalCaps = data.benefitCaps.filter(item => item.aggregateLimitKey === row.key)
          .map(cap => Object.fromEntries(Object.entries(cap).filter(([key]) => key !== 'aggregateLimitKey' && !metadata.has(key))));
      }
      if (row.conditionKey) criteria.condition = data.conditions.find(item => item.key === row.conditionKey)?.definition ?? 'Condition definition not recorded';
      const product = String(row.productKey ?? row.baseProductKey ?? '');
      const subject = data.products.find(item => item.key === product)?.definition.name ?? data.riders.find(item => item.key === row.riderKey)?.definition.name ?? (row.variantKey ? data.coveragePlanVariants.find(item => item.key === row.variantKey)?.name : null) ?? (product || 'Site');
      const overrides = ['productAmountRules', 'aggregateLimits', 'residencyRules'].includes(dataset) && site ? coverageRequirementAssignments(siteKey).filter(assignment => assignment.product === product) : [];
      if (overrides.length) criteria.reviewedSiteOverrides = `Apply the confirmed Coverage requirements from requirements/sites/${siteKey}/coverage/assignments.json after this base policy.`;
      rows.push({ id: `${dataset}:${row.key}`, key: String(row.key), dataset, name: `${subject} · ${category}`, behavior: requirementValue(criteria), categories: [category], sequence: 5000, dependsOn: [], source: source({ sourceReference: row.sourceReference as string | null }), site: scope(row), product, applicant: String(row.applicantTypeKey ?? row.applicantKey ?? ''), status: String(row.status ?? 'Stored policy') });
    }
  }
  const effective = resolved?.configuration.configurations ?? [];
  for (const definition of primaryConfigurationDefinitions(data.configurationDefinitions).filter(row => configurationOwner(row) === 'rules')) {
    const target = definition.definition.target;
    const product = target && 'productKey' in target ? target.productKey : /^coverages\.(?:coverageAmounts|ranges|overrides)\.([^.]+)/.exec(configurationPath(definition))?.[1] ?? '';
    if (site && product && !products.has(product)) continue;
    const values = site ? effective.filter(row => row.key === definition.key).map(row => ({ key: row.key, value: row.value, provenance: row.provenance, scope: siteKey })) : data.configurationValues.filter(row => row.configurationKey === definition.key).map(row => ({ key: row.key, value: row.value, provenance: [row], scope: row.siteKey ?? row.hostingAssociationKey ?? 'Global' }));
    for (const value of values) {
      const provenance = value.provenance.map(source).join('\n');
      const winning = configuredValues.get(value.provenance.at(-1)?.key ?? '');
      const inheritsDefault = sourceModel.siteApplication[value.scope]?.records.configurationValues?.some(record =>
        record.configurationKey === definition.key && typeof record.value === 'object' && record.value !== null &&
        '$default' in record.value && record.value.$default === true);
      const assignmentScope: LibraryRequirementRow['assignmentScope'] = winning?.scope === 'global'
        ? site ? 'Inherited global default' : 'Global default'
        : inheritsDefault ? 'Inherited global default' : winning?.scope === 'association' ? 'Association assignment' : 'Site assignment';
      const assignment = { key: definition.key, dataset: 'configurationValues' as const, sequence: 5000, dependsOn: [], site: value.scope, businessAssignment: true, assignmentScope };
      if (target?.kind === 'site-beneficiary-notes' && isBeneficiaryNotePolicy(value.value)) {
        for (const note of value.value.notes) for (const product of note.productKeys) {
          rows.push({ ...assignment, id: `beneficiary-note:${value.scope}:${product}:${note.applicants.join('-')}`, name: 'Beneficiary designation note',
            behavior: note.text, categories: ['Beneficiary'], pages: ['beneficiary'], source: note.sourceReferences.join('\n'), implementation: provenance,
            product, applicant: note.applicants.map(humanize).join(', '), status: 'Assigned', expressPostApproval: true });
        }
        continue;
      }
      if (target?.kind === 'site-review-policy' && isReviewPolicy(value.value) && value.value.importantNotice === null) {
        rows.push({ ...assignment, id: `pending-important-notice:${value.scope}`, name: 'Important Notice link',
          behavior: 'Show the configured references as disabled links while the document destination is pending.', categories: ['Review & disclosures'], pages: ['review'],
          source: provenance, implementation: 'src/domain/reviewPolicy.ts', product: '', applicant: '', status: 'Destination pending' });
      }
      const assignedSite = data.sites.find(row => row.key === value.scope);
      const normalizedAvailability = configurationPath(definition) === 'coverages.enabled' && assignedSite && data.siteProducts.some(row => row.siteId === assignedSite.id);
      // Legacy amount values are compatibility references when a normalized assignment exists.
      const normalizedAmounts = /^coverages\.(coverageAmounts|ranges)\./.test(configurationPath(definition)) && data.productAmountRules.some(row => row.productKey === product && row.siteKey === value.scope);
      const displayedValue = target?.kind === 'product-selection-policy' && value.value && typeof value.value === 'object'
        ? Object.fromEntries(Object.entries(value.value).filter(([key]) => !['modes', 'amountMeaning', 'existingPolicyRequired', 'skipPaymentForExisting'].includes(key)))
        : target?.kind === 'product-amount-cap-policy' && value.value && typeof value.value === 'object' && !Array.isArray(value.value) && 'limitKeys' in value.value && Array.isArray(value.value.limitKeys)
          ? { limits: data.aggregateLimits.filter(limit => (value.value as { limitKeys: unknown[] }).limitKeys.includes(limit.key)).map(limit => ({ applicant: limit.applicantTypeKey, ...Object.fromEntries(Object.entries(limit).filter(([key]) => !metadata.has(key))) })) }
          : value.value;
      rows.push({ ...assignment, id: `configurationValues:${value.key}:${value.scope}`, name: humanize(target?.kind ?? (configurationPath(definition) || definition.key)), behavior: normalizedAvailability ? 'Compatibility setting. Offered products are specified by the site availability assignments.' : normalizedAmounts ? 'Compatibility setting. Coverage amounts are specified by the normalized amount rules for this product and site.' : requirementValue(displayedValue), categories: [configurationCategory(definition)], pages: target?.kind === 'site-review-policy' ? ['review'] : undefined, source: provenance, product, applicant: target && 'applicantKey' in target ? target.applicantKey : '', status: normalizedAmounts || normalizedAvailability ? 'Compatibility reference' : 'Stored policy' });
    }
  }
  const conditionKeys = new Set(rows.flatMap(row => data.ruleConditions.filter(item => item.ruleKey === row.key).map(item => item.conditionKey)));
  if (resolved) {
    const pageKeys = new Set(resolved.configuration.pages.filter(page => page.requirement !== 'none').map(page => page.key));
    for (const page of resolved.configuration.pages.filter(page => page.requirement !== 'none')) for (const field of page.fields.filter(field => field.included)) if (field.definition.visibilityConditionId) conditionKeys.add(field.definition.visibilityConditionId);
    for (const section of data.pageSections.filter(section => pageKeys.has(section.pageKey))) if (section.definition.visibilityConditionId) conditionKeys.add(section.definition.visibilityConditionId);
  }
  for (const condition of data.conditions.filter(row => !site || conditionKeys.has(row.key))) {
    rows.push({ id: `conditions:${condition.key}`, key: condition.key, dataset: 'conditions', name: 'Shared condition', behavior: requirementValue(condition.definition), categories: ['Conditions & decision outputs'], sequence: 8000, dependsOn: [], source: source(condition), site: 'Shared definition', product: '', applicant: '', status: 'Condition definition' });
  }
  for (const flag of data.flagDefinitions.filter(row => flagOwner(row.persistence) === 'rules')) {
    rows.push({ id: `flagDefinitions:${flag.key}`, key: flag.key, dataset: 'flagDefinitions', name: flag.name, behavior: [flag.description, `Derivation: ${flag.derivation ?? 'Not recorded'}`, `Allowed values: ${requirementValue(flag.allowedValues ?? (flag.valueType === 'boolean' ? [true, false] : null))}`, ...data.flagRules.filter(row => row.flagKey === flag.key).map(row => `When ${row.conditionKey}: ${requirementValue(row.value)} (priority ${row.priority})`)].join('\n'), categories: ['Conditions & decision outputs'], sequence: 8000, dependsOn: [], source: source(flag), site: `${flag.level} · shared definition`, product: '', applicant: '', status: 'Definition; evaluated during the journey' });
  }
  const requirementSites = site ? [site] : data.sites;
  for (const currentSite of requirementSites.filter(site => Object.hasOwn(sourceModel.siteApplication, site.key))) {
    const current = site ? resolved! : resolveCompiledEffectiveSite(data, currentSite.key);
    for (const [index, assignment] of current.configuration.coverageRequirements.filter(assignment => current.products.some(product => product.productKey === assignment.product)).entries()) {
      const definition = coverageConfigurationDefinitions.find(row => row.id === assignment.configuration)!;
      rows.push({ id: `requirements:${currentSite.key}:coverage:${index}`, key: assignment.configuration, dataset: 'configurationValues', name: definition.name,
        behavior: requirementValue({ value: assignment.value, ...(assignment.minimumAgeYears === undefined ? {} : { minimumAgeYears: assignment.minimumAgeYears, maximumAgeYears: assignment.maximumAgeYears }) }),
        categories: ['Coverage requirements'], hierarchy: ['requirements', 'coverage'], sequence: 1000, dependsOn: [], source: assignment.source,
        site: currentSite.key, product: assignment.product, applicant: assignment.applicants.join(', '), status: 'Confirmed requirement; active',
        implementation: `requirements/sites/${currentSite.key}/coverage/assignments.json`, requirementsJson: true });
    }
  }
  for (const definition of coveragePolicyConfigurationDefinitions) rows.push({
    id: `requirements:global:configuration:${definition.id}`, key: definition.id, dataset: 'configurationDefinitions', name: definition.name,
    behavior: `Declared default: ${requirementValue(definition.default)}. Omitted product/applicant overrides preserve the assigned product policy.`,
    categories: ['Coverage requirements'], hierarchy: ['requirements', 'coverage'], sequence: 1000, dependsOn: [],
    source: 'requirements/global/configurations/settings/coverage-policy.json', site: 'Global template', product: '', applicant: '',
    status: 'Confirmed configuration definition', implementation: 'requirements/global/configurations/settings/coverage-policy.json', requirementsJson: true,
  });
  // Reusable behavior definitions belong to the template once. The loop above
  // owns effective-Site values; it must not relabel shared rules as Site rules.
  const behaviors = confirmedRequirementBehaviors();
  const behaviorNames = new Map(behaviors.map(record => [record.id, record.name]));
  for (const record of behaviors) {
    const family = requirementFamilies[record.family];
    rows.push({
      id: `requirements:global:${record.id}`, key: record.id, dataset: 'rules', name: record.name, templates: record.templates,
      behavior: [record.statement, ...(record.steps?.map((step, index) =>
        `${index + 1}. ${typeof step === 'string' ? step : behaviorNames.get(step.reference) ?? step.reference}`) ?? [])].join('\n'),
      categories: [family?.[0] ?? (record.appliesTo === 'all-pages' ? 'Model resolution' : 'Application behavior')],
      hierarchy: family ? ['application', family[0], record.kind === 'workflow' ? 'Workflows' : family[1]] : ['requirements', record.kind === 'workflow' ? 'workflows' : 'shared rules'],
      allPages: record.appliesTo === 'all-pages',
      workflow: record.kind === 'workflow',
      previousKeys: record.replaces,
      pages: [...new Set(record.pages.map(page => sourceModel.pages[page]?.consumerKey ?? page))],
      ...(sharedPostApprovalRule(record.id, record.pages) ? { expressPostApproval: true } : {}),
      sequence: 1000, dependsOn: [
        ...new Set([...(record.uses ?? []), ...(record.steps?.flatMap(step => typeof step === 'string' ? [] : [step.reference]) ?? [])]),
      ], source: record.source, site: 'Global template', product: '', applicant: '',
      status: 'Confirmed requirement; declarative', implementation: record.path, requirementsJson: true,
    });
  }
  return rows.sort((a, b) => a.sequence - b.sequence || a.id.localeCompare(b.id));
}
