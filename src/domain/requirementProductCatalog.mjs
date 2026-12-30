import { libraryMetadata } from './provenance.ts';
import { isDependentPolicy } from './dependentPolicyDefinition.ts';
import { recordSource } from './requirementModules.mjs';

const globalTables = new Set(['products', 'coverageCategories', 'riders', 'productIdentifiers', 'configurationDefinitions', 'configurationValues', 'urlParameters', 'urlParameterValues', 'features']);
const siteTables = new Set(['configurationValues', 'siteProducts', 'siteProductApplicants', 'productApplicantEligibility', 'underwritingBands', 'coverageDependencies', 'maximumPlanRules', 'aggregateLimits', 'benefitCaps', 'benefitPeriodOptions', 'productAmountRules', 'productIdentifiers', 'productRiders', 'siteRiders', 'riderAmountRules', 'coverageAmountPatterns', 'amountBands', 'amountOptions', 'siteUrlParameters', 'siteFeatures', 'sitePolicies']);
const identity = row => row.key ?? row.id;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/** The relational consumer contract is also the fresh-start product authoring
 * vocabulary. Definitions/defaults are global; enrolled Sites own assignments.
 * Keeping stable identities preserves saved applications and policy references. */
export function validateProductCatalog(catalog, scope) {
  if (!object(catalog)) throw new Error(`Invalid fresh-start ${scope} product catalog`);
  const tables = scope === 'global' ? globalTables : siteTables;
  for (const table of tables) if (!Array.isArray(catalog[table])) throw new Error(`Missing fresh-start ${scope} product table: ${table}`);
  for (const [table, rows] of Object.entries(catalog)) {
    if (!tables.has(table) || !Array.isArray(rows)) throw new Error(`Invalid fresh-start product table: ${table}`);
    const ids = new Set(), keys = new Set();
    for (const row of rows) {
      if (!object(row) || typeof row.id !== 'string' || !row.id || typeof identity(row) !== 'string' || !identity(row) || ids.has(row.id) || keys.has(identity(row))) throw new Error(`Invalid fresh-start product identity: ${table}`);
      ids.add(row.id); keys.add(identity(row));
      if (table === 'riders' && row.definition?.applicantDescriptions !== undefined && (!object(row.definition.applicantDescriptions) || Object.entries(row.definition.applicantDescriptions).some(([applicant, text]) => !['member', 'spouse', 'child'].includes(applicant) || typeof text !== 'string' || !text.trim()))) throw new Error(`Invalid rider applicant descriptions: ${identity(row)}`);
      if (table === 'underwritingBands' && row.evaluation !== undefined && (scope !== 'site' || row.evaluation !== 'age-and-amount')) throw new Error(`Invalid underwriting evaluation: ${identity(row)}`);
      if (table === 'coverageDependencies' && (row.minimumMonthlyBenefit !== undefined || row.existingBenefitField !== undefined || row.requiredNewCoverage !== undefined) &&
          (!Number.isSafeInteger(row.minimumMonthlyBenefit) || row.minimumMonthlyBenefit <= 0 || row.existingBenefitField !== undefined && (typeof row.existingBenefitField !== 'string' || !row.existingBenefitField.trim()) ||
          row.requiredNewCoverage !== undefined && (!object(row.requiredNewCoverage) || typeof row.requiredNewCoverage.productKey !== 'string' || !row.requiredNewCoverage.productKey.trim() ||
             typeof row.requiredNewCoverage.message !== 'string' || !row.requiredNewCoverage.message.trim() ||
             row.requiredNewCoverage.productKey === row.productKey || row.sameProduct || row.existingBenefitField !== undefined))) {
        throw new Error(`Invalid monthly coverage prerequisite: ${identity(row)}`);
      }
      if (scope === 'global' && (row.siteKey != null || row.siteId != null || row.hostingAssociationKey != null || row.scope && row.scope !== 'global')) throw new Error(`Site assignment in global product definitions: ${table}/${identity(row)}`);
      if (scope === 'site' && (row.siteKey != null && row.siteKey !== '{{site}}' || row.siteId != null && row.siteId !== '{{siteId}}' || row.hostingAssociationKey != null || row.scope && row.scope !== 'site')) throw new Error(`Invalid effective-Site product assignment: ${table}/${identity(row)}`);
    }
  }
  return catalog;
}

export function validateProductConfigurationValues(values, definitions) {
  const assignedKeys = new Set();
  const dependentProducts = new Set();
  for (const row of values) {
    if (assignedKeys.has(row.configurationKey)) throw new Error(`Ambiguous fresh-start product configuration: ${row.configurationKey}`);
    assignedKeys.add(row.configurationKey);
    const definition = definitions.get(row.configurationKey);
    if (!definition) throw new Error(`Missing fresh-start configuration definition: ${row.configurationKey}`);
    if (definition.target?.kind !== 'product-dependent-policy') continue;
    const { productKey } = definition.target;
    if (dependentProducts.has(productKey) || !isDependentPolicy(row.value)) {
      throw new Error(`Expected one valid dependent policy for ${productKey}: ${identity(row)}`);
    }
    dependentProducts.add(productKey);
  }
}

export function validatePlannedProductRequirements(records = [], siteProducts = []) {
  if (!Array.isArray(records)) throw new Error('Planned product requirements must be a list');
  const ids = new Set();
  for (const record of records) {
    if (!object(record) || typeof record.id !== 'string' || !/^[a-z][a-z0-9-]+$/.test(record.id)
      || ids.has(record.id) || record.status !== 'planned'
      || (record.productKey !== undefined && !siteProducts.some(product => product.productKey === record.productKey))
      || [record.name, record.source, record.statement].some(value => typeof value !== 'string' || !value.trim())) {
      throw new Error(`Invalid planned product requirement: ${record?.id}`);
    }
    ids.add(record.id);
  }
}

const instantiate = (value, site) => {
  if (value === '{{lifeMaximum}}') {
    if (!Number.isSafeInteger(site.lifeMaximum)) throw new Error('Missing fresh-start Life maximum');
    return site.lifeMaximum;
  }
  if (typeof value === 'string') return value.replaceAll('{{site}}', site.key).replaceAll('{{siteId}}', site.id);
  if (Array.isArray(value)) return value.map(item => instantiate(item, site));
  if (object(value)) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, instantiate(item, site)]));
  return value;
};
const targetIdentity = definition => JSON.stringify(definition.target ? Object.entries(definition.target).sort(([a], [b]) => a.localeCompare(b)) : definition.path);

// Expand shared presentation slots before applying any Site assignments.
// Keep existing configuration identities and paths for saved references.
function presentationDefinitions(products, definitions) {
  const properties = products.presentationProperties;
  if (!Array.isArray(properties) || new Set(properties).size !== properties.length ||
      properties.some(property => typeof property !== 'string' || !/^[a-z][a-zA-Z]*$/.test(property))) {
    throw new Error('Invalid global product presentation properties');
  }
  const rows = [...definitions];
  for (const { id: productKey } of products.products) {
    for (const property of properties) {
      const target = { kind: 'product-presentation', productKey, property };
      const matches = rows.filter(row => row.definition.target?.kind === target.kind &&
        row.definition.target.productKey === productKey && row.definition.target.property === property);
      if (matches.length > 1) throw new Error(`Ambiguous product presentation binding: ${productKey}/${property}`);
      const path = ['products', 'presentation', productKey, property];
      const existing = matches[0];
      if (!existing) {
        const key = `requirements.${path.join('.')}`;
        rows.push({ id: key, key, position: rows.length, definition: { path, target } });
      } else if (!existing.definition.path) {
        rows[rows.indexOf(existing)] = { ...existing, definition: { ...existing.definition, path } };
      }
    }
  }
  return rows;
}

/** Replace owned records before page/policy compilation. Stale snapshot values
 * for the same target cannot compete with fresh-start authoring. */
export function compileProductCatalog(data, source, sites) {
  const output = { ...data };
  const merge = (table, records, document) => {
    // Domain-only snapshots omit Library URL tables; keep their contract intact.
    if (!Array.isArray(output[table])) return;
    const keys = new Set(records.map(identity));
    output[table] = [...output[table].filter(row => !keys.has(identity(row))), ...records.map((record, index) => {
      const original = document.catalog[table][index];
      const reference = original ? recordSource(document, table, original, record) : 'requirements/global/coverage/products.json#presentationProperties';
      const sourceReference = [reference, record.sourceReference].filter(Boolean).join('; ');
      return { ...libraryMetadata(table, identity(record)), ...structuredClone(record), sourceReference };
    })];
  };
  const catalog = validateProductCatalog(source.products.catalog, 'global');
  const global = { ...catalog, configurationDefinitions: presentationDefinitions(source.products, catalog.configurationDefinitions) };
  const urlParameters = new Set(global.urlParameters.map(row => row.parameter));
  const errorPages = new Set(Object.values(source.pages).filter(page => page.definition?.type === 'error').map(page => page.consumerKey ?? page.page));
  for (const { parameter, entryValidation } of global.urlParameters) {
    if (entryValidation === undefined && parameter !== 'prods') continue;
    const { requiredParameter, alias, errorPage } = entryValidation ?? {};
    if (!object(entryValidation) || !urlParameters.has(requiredParameter) || !urlParameters.has(alias)
      || new Set([parameter, requiredParameter, alias]).size !== 3 || !errorPages.has(errorPage)) {
      throw new Error(`Invalid fresh-start URL entry validation: ${parameter}`);
    }
  }
  // The one global template owns URL definitions and value contracts in full.
  // Superseded contracts cannot survive as additional saved-catalog records.
  for (const table of ['urlParameters', 'urlParameterValues']) if (Array.isArray(output[table])) output[table] = [];
  const definitions = new Map(global.configurationDefinitions.map(row => [row.key, row.definition]));
  // Declared presentation definitions replace older aliases for the same
  // product/property, so saved catalogs cannot create competing copy bindings.
  const presentationTargets = new Set(global.configurationDefinitions.filter(row => row.definition.target?.kind === 'product-presentation').map(row => targetIdentity(row.definition)));
  const retiredPresentation = new Set(output.configurationDefinitions.filter(row => {
    if (definitions.has(row.key) || row.definition.target?.kind !== 'product-presentation') return false;
    return row.key.startsWith('requirements.products.presentation.') || presentationTargets.has(targetIdentity(row.definition));
  }).map(row => row.key));
  output.configurationDefinitions = output.configurationDefinitions.filter(row => !retiredPresentation.has(row.key));
  output.configurationValues = output.configurationValues.filter(row => !retiredPresentation.has(row.configurationKey));
  const globalProducts = new Set(global.products.map(row => row.key));
  for (const product of source.products.products) if (!globalProducts.has(product.id)) throw new Error(`Missing fresh-start product definition: ${product.id}`);
  validateProductConfigurationValues(global.configurationValues, definitions);
  for (const [table, rows] of Object.entries(global)) {
    const records = rows.map(row => {
      if (table === 'coverageCategories') {
        const option = source.fields.optionLists['coverage-categories'].find(option => option.value === row.key);
        if (!option) throw new Error(`Missing fresh-start category option: ${row.key}`);
        return { ...row, definition: { ...row.definition, label: option.label, ...(option.shortLabel ? { shortLabel: option.shortLabel } : {}) } };
      }
      if (table === 'products') {
        const product = source.products.products.find(product => product.id === row.key);
        if (product) return { ...row, categoryKey: product.category, definition: { ...row.definition, categoryId: product.category } };
      }
      return row;
    });
    merge(table, records, source.products);
  }
  for (const site of sites) {
    const siteSource = source.siteProducts[site.key];
    const authored = siteSource?.catalog;
    if (!authored) throw new Error(`Missing fresh-start product assignments: ${site.key}`);
    validatePlannedProductRequirements(siteSource.plannedRequirements, authored.siteProducts);
    const catalog = instantiate(validateProductCatalog(authored, 'site'), { ...site, lifeMaximum: source.siteCoveragePolicies[site.key]?.lifeMaximum?.maximum });
    for (const { existingBenefitField, requiredNewCoverage, productKey, requiresApplicantKey, categoryKey } of catalog.coverageDependencies) {
      if (existingBenefitField && !source.pages.coverage.controls?.includes(existingBenefitField)) throw new Error(`Unmapped existing benefit control: ${site.key}/${existingBenefitField}`);
      if (!requiredNewCoverage) continue;
      const packageProduct = output.products.find(product => product.key === productKey);
      if (packageProduct?.definition.benefitAmountElection !== false || !catalog.siteProducts.some(product => product.productKey === productKey && product.enabled)) {
        throw new Error(`New coverage prerequisites require an offered product with no separate benefit election: ${site.key}/${productKey}`);
      }
      const requiredNewProductKey = requiredNewCoverage.productKey;
      const required = output.products.find(product => product.key === requiredNewProductKey);
      if (required?.categoryKey !== categoryKey || required?.definition.benefitAmountElection === false ||
          !catalog.siteProducts.some(product => product.productKey === requiredNewProductKey && product.enabled) ||
          !catalog.siteProductApplicants.some(row => row.productKey === requiredNewProductKey && row.applicantKey === requiresApplicantKey)) {
        throw new Error(`Unavailable required new coverage: ${site.key}/${requiredNewProductKey}`);
      }
    }
    validateProductConfigurationValues(catalog.configurationValues, definitions);
    for (const assignment of catalog.siteProducts) if (!globalProducts.has(assignment.productKey)) throw new Error(`Missing fresh-start product definition: ${assignment.productKey}`);
    const hostingAssociationKey = data.associationEntities.find(client => client.id === site.hostingAssociationId)?.key;
    const productKeys = new Set(catalog.siteProducts.map(row => row.productKey));
    for (const [table, rows] of Object.entries(catalog)) {
      if (!Array.isArray(output[table])) continue;
      if (table === 'configurationValues') {
        const owned = new Set(rows.map(row => targetIdentity(definitions.get(row.configurationKey) ?? output.configurationDefinitions.find(definition => definition.key === row.configurationKey)?.definition ?? {})));
        const ownedKeys = new Set(output.configurationDefinitions.filter(row => owned.has(targetIdentity(row.definition))).map(row => row.key));
        output[table] = output[table].filter(row => !ownedKeys.has(row.configurationKey) || !(row.siteKey === site.key || row.scope === 'association' && row.hostingAssociationKey === hostingAssociationKey));
        output.configurationDefinitions = output.configurationDefinitions.filter(row => !ownedKeys.has(row.key) || definitions.has(row.key) || output.configurationValues.some(value => value.configurationKey === row.key));
      } else {
        // Site tables are complete sets for the assigned products, including
        // empty applicant/underwriting sets. Additional stale rows cannot leak in.
        output[table] = output[table].filter(row => !(row.siteKey === site.key || row.siteId === site.id || row.scope === 'association' && row.hostingAssociationKey === hostingAssociationKey) || row.productKey && !productKeys.has(row.productKey));
      }
      merge(table, rows, siteSource);
    }
  }
  return output;
}
