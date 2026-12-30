import { compileRequirementComponents, validateRequirementComponentParts } from './requirementComponents.mjs';
import { validateRecoveryDefinition } from './recoveryDefinition.mjs';
import { validatePageNotes } from './pageNotes.mjs';
import { resumePolicy } from './resumePolicy.mjs';
import { compileCoveragePolicies } from "./requirementCoveragePolicies.mjs";
import { createMappedFieldResolver } from './requirementFieldDefinitions.mjs';
import { parseCoverageAssignments } from './requirementCoverageValidation.mjs';
import { compileProductCatalog } from './requirementProductCatalog.mjs';
import { compileApplicationCatalog, compileApplicationSiteIdentities } from './requirementApplicationCatalog.mjs';
import { validateRequirementPageAssignments } from './requirementPagePresentation.mjs';
import { row } from './requirementCatalogRows.mjs';
import { createConfigurationProjection } from './requirementConfigurationProjection.mjs';
import { createContentProjection, globalOnlyContentKeys, resolveRequirementContent, retirePageContent } from './requirementContentProjection.mjs';
import { createFieldProjection, retirePageFields } from './requirementFieldProjection.mjs';

export { globalOnlyContentKeys };

/** Compile reviewed requirements into the shared consumer contract. Legacy page
 * records are discarded, never used as defaults or to supply missing placement.
 * The generated records are projections, not another authoring source. */
export function compileRequirementCatalog(data, source, selectedSite, siteScope) {
  data = compileApplicationSiteIdentities(data, source, selectedSite, siteScope);
  source = { ...source, content: resolveRequirementContent(source), fields: { ...source.fields, pageMappings: Object.fromEntries(Object.values(source.pages).filter(page => page.fieldMapping).map(page => [page.page, page.fieldMapping])) } };
  const mappedFields = createMappedFieldResolver(source.fields);
  validateRecoveryDefinition(source.recovery, source.content);
  if (Object.hasOwn(source.fields.fieldDetails, 'bindings')) throw new Error('Retired fresh-start field binding table is not supported');
  const sites = data.sites.filter(site => (!selectedSite || site.key === selectedSite) && Object.hasOwn(source.siteApplication, site.key));
  // Enrolled Sites reconstruct their complete configuration from authored
  // defaults and assignments. Saved client/Site configuration is superseded.
  const siteKeys = new Set(sites.map(site => site.key));
  const clientKeys = new Set(data.associationEntities.filter(client => sites.some(site => site.hostingAssociationId === client.id)).map(client => client.key));
  data = { ...data, configurationValues: data.configurationValues.filter(value => !(value.scope === 'site' && siteKeys.has(value.siteKey) || value.scope === 'association' && clientKeys.has(value.hostingAssociationKey))) };
  data = compileProductCatalog(data, source, sites);
  data = compileApplicationCatalog(data, source, sites);
  const pages = Object.values(source.pages).filter(page => page.definition && page.layout);
  const globalOnlyContent = globalOnlyContentKeys(source);
  validateRequirementPageAssignments(pages, source.pageDefaults, Object.fromEntries(sites.map(site => [site.key, source.fields.sitePages?.[site.key] ?? {}])));
  const output = { ...data, components: compileRequirementComponents(data.components, source.components) };
  for (const page of pages) {
    validateRequirementComponentParts(page.components, source.components);
    for (const [key, slot] of Object.entries(page.contentSlots ?? {})) if (slot.kind === 'notes') validatePageNotes(source.content[key], output.products.map(product => product.key));
  }
  const hostingAssociationKey = site => data.associationEntities.find(client => client.id === site.hostingAssociationId)?.key;
  const context = { source, output, sites, pages, siteKeys, mappedFields, hostingAssociationKey };
  for (const table of ['underwritingBands', 'coverageAmountPatterns', 'amountBands', 'amountOptions', 'productAmountRules', 'products', 'pages', 'sitePages', 'fields', 'pageFields', 'pageSectionFields', 'siteFieldConfigurations', 'conditions', 'contentEntries', 'contentValues', 'configurationDefinitions', 'configurationValues', 'validationRules', 'eligibilityConstraints']) output[table] = [...data[table]];
  const retiredDecisions = new Set(pages.flatMap(page => {
    const keys = page.retiredDecisionKeys ?? [];
    if (!Array.isArray(keys) || keys.some(key => typeof key !== 'string' || !key.trim()) || new Set(keys).size !== keys.length) throw new Error(`Invalid retired page decisions: ${page.page}`);
    return keys;
  }));
  // Decisions and rule-coverage reviews are authored requirements; saved rows are superseded.
  const decisionDomains = { approved: 'approved-business-decision', provisional: 'provisional-source-decision', coverageReviews: 'application-rule-coverage' };
  const decisionRows = document => Object.entries(decisionDomains).flatMap(([group, domain]) => (document?.[group] ?? [])
    .map(({ key, sourceReference, ...record }) => row('semanticRequirements', key, sourceReference, { domain, ...structuredClone(record) })));
  output.semanticRequirements = [...decisionRows(source.decisions), ...sites.flatMap(site => decisionRows(source.siteDecisions?.[site.key]))]
    .filter(record => !retiredDecisions.has(record.key));
  const retiredFields = retirePageFields(context);
  const globalPageKeys = new Set(pages.map(page => page.consumerKey ?? page.page));
  const retiredPages = new Set([...data.pages.filter(page => page.definition.type !== 'internal' && !globalPageKeys.has(page.key)).map(page => page.key), ...source.recovery.retiredPageKeys, ...pages.flatMap(page => {
    const keys = page.retiredPageKeys ?? [];
    if (!Array.isArray(keys) || keys.some(key => typeof key !== 'string' || !/^[a-z][a-z0-9-]*$/.test(key) || source.pages[key]) || new Set(keys).size !== keys.length) throw new Error(`Invalid retired page identities: ${page.page}`);
    return keys;
  })]);
  const retiredSections = new Set(output.pageSections.filter(record => retiredPages.has(record.pageKey)).map(record => record.key));
  output.pages = output.pages.filter(record => !retiredPages.has(record.key));
  for (const table of ['sitePages', 'pageFields', 'pageSections', 'siteFieldConfigurations']) output[table] = output[table].filter(record => !retiredPages.has(record.pageKey));
  output.pageSectionFields = output.pageSectionFields.filter(record => !retiredSections.has(record.sectionKey));
  retirePageContent(context, retiredPages);
  const retiredComponents = new Set([...source.recovery.retiredComponentKeys, ...pages.flatMap(page => {
    const keys = page.retiredComponentKeys ?? [];
    if (!Array.isArray(keys) || keys.some(key => typeof key !== 'string' || !/^component-[a-z0-9-]+$/.test(key)) || new Set(keys).size !== keys.length) throw new Error(`Invalid retired page components: ${page.page}`);
    return keys;
  })]);
  if (Array.isArray(output.components)) output.components = output.components.filter(record => !retiredComponents.has(record.key));

  const configuration = createConfigurationProjection(context);
  const { setConfiguration, configurationValue } = configuration;
  configuration.retireConfigurations();
  const content = createContentProjection(context, globalOnlyContent, configuration.effectiveRequirementConfiguration);
  const { text } = content;
  configuration.setCoverageQuestions();
  const fields = createFieldProjection(context, retiredFields, configuration, text);
  const repeatingSections = fields.setDefaults();
  configuration.setHandoffs();

  for (const page of pages) {
    if (Object.hasOwn(page, 'fieldBindings') || Object.hasOwn(page, 'looseFields')) throw new Error(`Retired fresh-start page bindings are not supported: ${page.page}`);
    const requirementKey = page.page;
    const pageKey = page.consumerKey ?? requirementKey;
    const reference = `requirements/global/pages/definitions/${requirementKey}.json`;
    for (const transition of Object.values(page.transitions ?? {})) {
      const mapping = source.fields.mappings.find(mapping => page.fieldMapping?.component ? mapping.component === page.fieldMapping.component : mapping.page === page.fieldMapping?.page);
      const targets = new Set();
      if (!transition.id || !transition.trigger || !Array.isArray(transition.fieldMappings)) throw new Error(`Invalid fresh-start page transition: ${pageKey}`);
      for (const field of transition.fieldMappings) {
        if (!source.fields.fieldIds.fields.some(entry => entry.id === field.source) || !mapping?.fields.some(entry => entry.field === field.targetFieldId) || targets.has(field.targetFieldId) || !['always', 'if-empty'].includes(field.overwrite)) throw new Error(`Invalid fresh-start transition field: ${pageKey}/${field.targetFieldId}`);
        targets.add(field.targetFieldId);
      }
    }
    content.clearPage(page, pageKey);
    output.pages = output.pages.filter(row => row.key !== pageKey);
    const help = page.help ?? [];
    if (!Array.isArray(help) || new Set(help.map(item => item?.id)).size !== help.length) throw new Error(`Invalid page help topics: ${pageKey}`);
    const resolvedHelp = help.map(item => {
      if (!item || typeof item.id !== 'string' || !item.id.trim() || Object.keys(item).some(key => !['id', 'chip', 'title'].includes(key))) throw new Error(`Invalid page help topic: ${pageKey}`);
      const label = text(item.chip), title = text(item.title);
      if (typeof label !== 'string' || !label.trim() || typeof title !== 'string' || !title.trim()) throw new Error(`Invalid page help wording: ${pageKey}`);
      return { id: item.id, label, title };
    });
    output.pages.push(row('pages', pageKey, reference, { definition: { ...structuredClone(page.definition), help: resolvedHelp }, position: page.position }));
    const setSiteFields = fields.setPageFields(page, pageKey, reference);
    for (const site of sites) {
      const override = source.fields.sitePages?.[site.key]?.[requirementKey];
      const sitePage = override ?? {};
      const siteReference = override ? `requirements/sites/${site.key}/pages/${requirementKey}.json` : reference;
      output.sitePages = output.sitePages.filter(row => row.siteKey !== site.key || row.pageKey !== pageKey);
      const participationSource = sitePage.requirement ? siteReference : 'requirements/global/pages/defaults.json';
      output.sitePages.push(row('sitePages', `${site.key}.${pageKey}`, participationSource, { siteKey: site.key, pageKey: pageKey, requirement: sitePage.requirement ?? source.pageDefaults.pages[requirementKey].requirement, position: page.position }));
      setSiteFields(site, sitePage, siteReference);
      content.setPageContent(site, page, pageKey, reference, sitePage, siteReference);
      for (const { group } of repeatingSections.filter(entry => entry.page.page === page.page)) {
        const assignments = Object.values(source.fields.sitePages?.[site.key] ?? {}).filter(page => Object.hasOwn(page.configurations ?? {}, group.repeats.max));
        const maxItems = assignments[0]?.configurations[group.repeats.max] ?? source.configurations.find(configuration => configuration.id === group.repeats.max)?.default;
        if (assignments.length > 1 || !Number.isSafeInteger(maxItems) || maxItems < 1 || maxItems > 100) throw new Error('Invalid fresh-start repeated list maximum');
        const collections = configurationValue('fieldCollections');
        if (maxItems !== collections[group.collection].maxItems) setConfiguration(site, 'fieldCollections', { ...collections, [group.collection]: { ...collections[group.collection], maxItems } }, reference);
      }
      if (pageKey === 'eligibility') {
        const settings = source.siteEligibility[site.key];
        {
          const tpa = settings?.tpa ?? {};
          const records = tpa.prototypeRecords ?? [];
          if (Object.keys(tpa).some(key => !['lookupFields', 'requireAddressBeforeVerification', 'prototypeRecords'].includes(key)) || !Array.isArray(records) || records.some(record => !record || !record.facts || !Object.keys(record.facts).length || Object.values(record.facts).some(value => typeof value !== 'string' || !value.trim()) || typeof record.activeCoverage !== 'boolean')) throw new Error(`Invalid fresh-start TPA fixture: ${site.key}`);
          setConfiguration(site, 'tpaIntegration.prototypeRecords', records, tpa.prototypeRecords ? `requirements/sites/${site.key}/configurations/eligibility.json` : reference);
        }
      }
    }
  }
  // Approved product constraints are materialized before any consumer resolves
  // eligibility. There is no later page-only age or work-hours override.
  const properties = { 'coverage-minimum-age-days': 'minimumAgeDays', 'coverage-minimum-age-years': 'minimumAgeYears', 'coverage-maximum-age-years': 'maximumAgeYears', 'coverage-student-maximum-age-years': 'studentMaximumAgeYears', 'coverage-minimum-work-hours': 'minimumWorkHours' };
  const recoveryDefinitions = configuration.setDefaults();
  const productPresentation = source.products.products.map(definition => {
    const product = output.products.find(row => row.key === definition.id);
    if (!product) throw new Error(`Missing product identity: ${definition.id}`);
    const copy = Object.fromEntries(Object.entries(definition.content).map(([property, key]) => [property, text(key)]));
    const base = { ...product.definition };
    for (const property of ['name', 'definition', 'description', 'brochureUrl']) delete base[property];
    const shared = { ...product, definition: { ...base, ...copy }, sourceReference: 'requirements/global/coverage/products.json' };
    const bindings = output.configurationDefinitions.filter(row =>
      row.definition.target?.kind === 'product-presentation' && row.definition.target.productKey === definition.id);
    const presentationKeys = new Set(bindings.filter(row => Object.hasOwn(copy, row.definition.target.property) ||
      row.definition.target.property === 'brochureUrl').map(row => row.key));
    return { shared, presentationKeys, bindings };
  });
  const sharedProducts = new Map(productPresentation.map(({ shared }) => [shared.key, shared]));
  output.products = output.products.map(row => sharedProducts.get(row.key) ?? row);
  for (const site of sites) {
    const authored = source.siteCoverage[site.key];
    const productApplicants = Object.fromEntries(output.siteProducts.filter(product => product.siteId === site.id && product.enabled)
      .map(product => [product.productKey, output.siteProductApplicants.filter(row => row.siteKey === site.key && row.productKey === product.productKey).map(row => row.applicantKey)]));
    const assignments = authored ? parseCoverageAssignments(authored, source.configurations, site.key, productApplicants) : [];
    resumePolicy(recoveryDefinitions, definition => configuration.effectiveRequirementConfiguration(site, definition.id));
    compileCoveragePolicies(output, source, site, row, setConfiguration, assignments);
    configuration.setSiteConfigurations(site);
    const categoryNames = Object.fromEntries(Object.entries(source.siteProducts[site.key]?.categories ?? {}).filter(([, value]) => value.name !== undefined).map(([id, value]) => [id, value.name]));
    setConfiguration(site, 'coverages.categoryNames', categoryNames, `requirements/sites/${site.key}/coverage/products.json#categories`);
    setConfiguration(site, 'coverages.categorySectionLabels', categoryNames, `requirements/sites/${site.key}/coverage/products.json#categories`);
    for (const { shared: definition, presentationKeys, bindings } of productPresentation) {
      output.configurationValues = output.configurationValues.filter(row => !presentationKeys.has(row.configurationKey) || !(row.scope === 'global' || row.siteKey === site.key || row.hostingAssociationKey === hostingAssociationKey(site)));
      // Site brochure links remain scoped values. A second enrolled site must
      // never overwrite the first site's product presentation in the shared row.
      for (const [property, value] of Object.entries(source.siteProducts[site.key]?.products[definition.id] ?? {})) {
        const reference = `requirements/sites/${site.key}/coverage/products.json`;
        if (['name', 'description', 'descriptionNotice', 'brochureUrl'].includes(property) && (typeof value !== 'string' || !value.trim()) || property === 'applicantNotes' && (!value || typeof value !== 'object' || Array.isArray(value) || Object.entries(value).some(([person, text]) => !['member', 'spouse', 'child'].includes(person) || typeof text !== 'string' || !text.trim()))) throw new Error(`Invalid product presentation: ${definition.id}/${property}`);
        if (property === 'groupPolicySitus' && (typeof value !== 'string' || !source.fields.optionLists['states-provinces'].some(option => option.value === value))) throw new Error(`Invalid policy situs: ${definition.id}/${value}`);
        if (property === 'productWarning' && (!value || !['info', 'warning'].includes(value.severity)
          || typeof value.message !== 'string' || !value.message.trim()
          || value.presentation !== undefined && value.presentation !== 'required-disclosure')) throw new Error(`Invalid product warning: ${definition.id}`);
        const binding = bindings.find(row => row.definition.target.property === property);
        if (!source.products.presentationProperties.includes(property) || !binding?.definition.path) {
          throw new Error(`Undeclared product presentation: ${definition.id}/${property}`);
        }
        setConfiguration(site, binding.definition.path.join('.'), value, reference);
      }
    }
    content.setSiteBindings(site);
    for (const [role, key] of [['member', 'self'], ['spouse', 'spouse'], ['child', 'child']]) {
      setConfiguration(site, `applicantLabels.${role}`, text(`people.${key}`), 'requirements/global/content/wording/people.json');
    }
    if (!authored) continue;
    setConfiguration(site, 'coverageRequirements', assignments, `requirements/sites/${site.key}/coverage/assignments.json`);
    const grouped = new Map();
    for (const assignment of assignments.filter(assignment => properties[assignment.configuration])) for (const applicant of assignment.applicants) {
      const key = `${assignment.product}:${applicant}`;
      if (!grouped.has(key)) grouped.set(key, { productKey: assignment.product, applicantTypeKey: applicant, minimumAgeDays: null, minimumAgeYears: null, maximumAgeYears: null, studentMaximumAgeYears: null, minimumWorkHours: null });
      grouped.get(key)[properties[assignment.configuration]] = assignment.value;
    }
    for (const value of grouped.values()) {
      const key = `${site.key}.${value.productKey}.approved-eligibility.${value.applicantTypeKey}`;
      output.eligibilityConstraints = output.eligibilityConstraints.filter(row => row.siteKey !== site.key || row.productKey !== value.productKey || row.applicantTypeKey !== value.applicantTypeKey);
      output.eligibilityConstraints.push(row('eligibilityConstraints', key, `requirements/sites/${site.key}/coverage/assignments.json`, { ...value, siteKey: site.key }));
    }
  }
  content.finish();
  return output;
}
