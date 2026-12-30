import { validatePrototypeHandoffs } from './prototypeHandoffs.mjs';
import { resumePolicy } from './resumePolicy.mjs';
import { applicationSessionPolicy } from './applicationSessionPolicy.mjs';
import { row, scoped } from './requirementCatalogRows.mjs';

const projectedConfigurationValue = (configuration, value) => configuration.runtimeValues ? configuration.runtimeValues[value] : value;

export function createConfigurationProjection({ source, output, sites, pages, siteKeys, hostingAssociationKey, mappedFields }) {
  const configurationsById = new Map(source.configurations.map(configuration => [configuration.id, configuration]));
  const requirementConfigurationAssignment = (site, id) => {
    const definition = configurationsById.get(id);
    const sitePath = `requirements/sites/${site.key}`;
    const assignments = Object.entries(source.fields.sitePages?.[site.key] ?? {}).flatMap(([page, override]) =>
      Object.hasOwn(override.configurations ?? {}, id)
        ? [{ value: override.configurations[id], reference: `${sitePath}/pages/${page}.json#configurations/${id}` }]
        : []);
    const eligibility = source.siteEligibility[site.key];
    if (Object.hasOwn(eligibility?.configurations ?? {}, id)) assignments.push({ value: eligibility.configurations[id], reference: `${sitePath}/configurations/eligibility.json#configurations/${id}` });
    const target = source.configurationBindings[id];
    const tpaKey = target?.startsWith('tpaIntegration.') ? target.split('.').at(-1) : undefined;
    if (tpaKey && Object.hasOwn(eligibility?.tpa ?? {}, tpaKey)) assignments.push({ value: eligibility.tpa[tpaKey], reference: `${sitePath}/configurations/eligibility.json#tpa/${tpaKey}` });
    if (definition?.globalOnly && assignments.length) throw new Error(`Global-only configuration cannot be overridden: ${site.key}/${id}`);
    if (assignments.length > 1) throw new Error(`Duplicate fresh-start configuration assignment: ${site.key}/${id}`);
    return assignments[0];
  };
  const effectiveRequirementConfiguration = (site, id) => {
    const assignment = requirementConfigurationAssignment(site, id);
    return assignment ? assignment.value : configurationsById.get(id)?.default;
  };
  const setConfiguration = (site, path, value, reference) => {
    const matches = output.configurationDefinitions.filter(row => row.definition.path?.join('.') === path);
    if (matches.length > 1) throw new Error(`Ambiguous fresh-start configuration path: ${path}`);
    const key = matches[0]?.key ?? `requirements.${path}`;
    if (!matches.length) output.configurationDefinitions.push(row('configurationDefinitions', key, reference, { position: output.configurationDefinitions.length, definition: { path: path.split('.') } }));
    output.configurationValues = output.configurationValues.filter(value => value.configurationKey !== key || !(value.siteKey === site.key || value.scope === 'association' && value.hostingAssociationKey === hostingAssociationKey(site)));
    const valueKey = `requirements.${site.key}.${path}`;
    output.configurationValues.push(row('configurationValues', valueKey, reference, scoped(site.key, { configurationKey: key, value: structuredClone(value), position: 0 })));
  };
  const configurationValue = path => {
    const keys = new Set(output.configurationDefinitions.filter(row => row.definition.path?.join('.') === path).map(row => row.key));
    return output.configurationValues.find(row => keys.has(row.configurationKey) && row.scope === 'global')?.value ?? {};
  };

  function retireConfigurations() {
    const retiredConfigurations = new Set(source.configurations.flatMap(configuration => configuration.replaces ?? []));
    const currentPaths = new Set(Object.values(source.configurationBindings));
    const replacedPaths = [...retiredConfigurations];
    for (const record of output.configurationDefinitions) {
      const path = record.definition.path?.join('.');
      if (path && !currentPaths.has(path) && replacedPaths.some(replaced => path === replaced || path.startsWith(`${replaced}.`))) retiredConfigurations.add(record.key);
    }
    for (const record of output.configurationDefinitions) if (record.definition.path?.join('.') === 'features.defaultTemplate') retiredConfigurations.add(record.key);
    output.configurationDefinitions = output.configurationDefinitions.filter(record => !retiredConfigurations.has(record.key));
    output.configurationValues = output.configurationValues.filter(record => !retiredConfigurations.has(record.configurationKey));
  }

  function setCoverageQuestions() {
    const questionPath = 'coveragePolicy.questionRequirements';
    const questionDefinitions = output.configurationDefinitions.filter(record => record.definition.path?.join('.') === questionPath);
    if (questionDefinitions.length > 1) throw new Error('Ambiguous Coverage question configuration');
    const questionKey = questionDefinitions[0]?.key ?? `requirements.${questionPath}`;
    const questionReference = 'requirements/global/coverage/questions.json';
    if (!questionDefinitions.length) output.configurationDefinitions.push(row('configurationDefinitions', questionKey, questionReference, { definition: { path: questionPath.split('.') }, position: output.configurationDefinitions.length }));
    const authoredQuestionSites = new Set(sites.filter(site => [...(source.siteApplication[site.key]?.records.configurationValues ?? []), ...(source.siteProducts[site.key]?.catalog?.configurationValues ?? [])].some(value => value.configurationKey === questionKey)).map(site => site.key));
    output.configurationValues = output.configurationValues.filter(record => record.configurationKey !== questionKey || record.scope === 'site' && authoredQuestionSites.has(record.siteKey));
    output.configurationValues.push(row('configurationValues', `requirements.global.${questionPath}`, questionReference, { configurationKey: questionKey, scope: 'global', siteKey: null, hostingAssociationKey: null, value: structuredClone(source.coverageQuestions), position: 0 }));
  }

  function setHandoffs() {
    const handoffKey = 'prototype-handoffs';
    const handoffReference = 'requirements/global/prototype-fixtures/handoffs.json';
    const handoffDefaults = validatePrototypeHandoffs(source.prototypeHandoffs);
    const handoffDefinition = source.application.records.configurationDefinitions.find(entry => entry.key === handoffKey);
    if (handoffDefinition?.definition?.path?.join('.') !== 'prototypeHandoffs') throw new Error('Missing fresh-start prototype handoff definition');
    const handoffKeys = new Set(output.configurationDefinitions.filter(entry => entry.key === handoffKey || entry.definition.path?.join('.') === 'prototypeHandoffs').map(entry => entry.key));
    output.configurationDefinitions = output.configurationDefinitions.filter(entry => !handoffKeys.has(entry.key));
    output.configurationDefinitions.push(row('configurationDefinitions', handoffKey, 'requirements/global/configurations/definitions/prototype-handoffs.json#configurationDefinitions/prototype-handoffs', { position: handoffDefinition.position, definition: structuredClone(handoffDefinition.definition) }));
    output.configurationValues = output.configurationValues.filter(entry => !handoffKeys.has(entry.configurationKey));
    output.configurationValues.push(row('configurationValues', 'global.prototype-handoffs', handoffReference, { configurationKey: handoffKey, scope: 'global', siteKey: null, hostingAssociationKey: null, value: structuredClone(handoffDefaults), position: 0 }));
    for (const site of sites) {
      const overrides = source.sitePrototypeHandoffs[site.key];
      const sourceFile = overrides ? `requirements/sites/${site.key}/configurations/prototype-handoffs.json` : handoffReference;
      setConfiguration(site, 'prototypeHandoffs', { ...handoffDefaults, ...validatePrototypeHandoffs(overrides ?? {}, true) }, sourceFile);
    }
  }

  function setDefaults() {
    const recoveryDefinitions = { configurations: source.configurations.filter(configuration => configuration.policyKey) };
    resumePolicy(recoveryDefinitions);
    applicationSessionPolicy(source);
    // Shared configuration definitions/defaults exist even without an enrolled Site.
    for (const [id, target] of Object.entries(source.configurationBindings)) {
      const configuration = configurationsById.get(id);
      if (!configuration) throw new Error(`Missing fresh-start configuration: ${id}`);
      if (configuration.policyKey && (!Number.isSafeInteger(configuration.default) || configuration.default <= 0)) throw new Error(`Invalid fresh-start configuration default: ${id}`);
      const matches = output.configurationDefinitions.filter(record => record.definition.path?.join('.') === target);
      if (matches.length > 1) throw new Error(`Ambiguous fresh-start configuration path: ${target}`);
      const key = matches[0]?.key ?? `requirements.${target}`;
      const misplaced = output.configurationValues.find(record => record.scope === 'site' && siteKeys.has(record.siteKey)
        && (record.configurationKey === key || record.configurationKey === `requirements.${target}`));
      if (misplaced) throw new Error(`Bound configuration requires its declared Site assignment source: ${misplaced.siteKey}/${id}`);
      const { options: _retiredOptions, ...metadata } = matches[0]?.definition.metadata ?? {};
      output.configurationDefinitions = output.configurationDefinitions.filter(record => record.key !== key);
      output.configurationDefinitions.push(row('configurationDefinitions', key, 'requirements/global/configurations/bindings.json', { position: matches[0]?.position ?? output.configurationDefinitions.length, definition: {
        path: target.split('.'), metadata: { ...metadata, label: configuration.name, description: `Controls ${configuration.name.toLowerCase()}.`, scope: configuration.globalOnly ? 'Global template; Site overrides prohibited' : 'Global template', ...(configuration.globalOnly ? { globalOnly: true } : {}), defaultValue: configuration.default, ...(configuration.options ? { options: configuration.options.map(value => projectedConfigurationValue(configuration, value)) } : {}), sourcePath: 'requirements/global/configurations/bindings.json' },
      } }));
      output.configurationValues = output.configurationValues.filter(record => record.configurationKey !== key || !configuration.globalOnly && record.scope !== 'global');
      if (configuration.runtimeValues && (configuration.type !== 'enum' || configuration.options.some(value => typeof configuration.runtimeValues[value] !== 'string') || Object.keys(configuration.runtimeValues).some(value => !configuration.options.includes(value)))) throw new Error(`Invalid fresh-start configuration projection: ${id}`);
      output.configurationValues.push(row('configurationValues', `requirements.global.${target}`, 'requirements/global/configurations/bindings.json', { configurationKey: key, scope: 'global', siteKey: null, hostingAssociationKey: null, value: structuredClone(projectedConfigurationValue(configuration, configuration.default)), position: 0 }));
    }
    return recoveryDefinitions;
  }

  function setSiteConfigurations(site) {
    // Template mode has one stored consumer owner: Site.templateType. The
    // compatibility features.defaultTemplate property is derived by the adapter.
    const templateDefinition = source.configurations.find(configuration => configuration.id === 'form-template');
    const templateAssignments = Object.values(source.fields.sitePages?.[site.key] ?? {}).filter(page => page.configurations && Object.hasOwn(page.configurations, 'form-template'));
    const template = templateAssignments[0]?.configurations['form-template'] ?? templateDefinition?.default;
    if (templateAssignments.length > 1 || !templateDefinition?.options?.includes(template)) throw new Error(`Invalid fresh-start configuration assignment: ${site.key}/form-template`);
    output.sites = output.sites.map(record => record.key === site.key ? { ...record, templateType: template } : record);
    for (const [id, target] of Object.entries(source.configurationBindings)) {
      const configuration = configurationsById.get(id);
      const assignment = requirementConfigurationAssignment(site, id);
      if (configuration.globalOnly) continue;
      const value = assignment ? assignment.value : configuration.default;
      if (configuration.type === 'enum' && !configuration.options?.includes(value) || configuration.type === 'boolean' && typeof value !== 'boolean' || configuration.type === 'number' && !(value === null && configuration.default === null) && (typeof value !== 'number' || !Number.isFinite(value)) || configuration.type === 'string-list' && (!Array.isArray(value) || value.some(item => typeof item !== 'string' || !item.trim() || configuration.options && !configuration.options.includes(item)) || new Set(value).size !== value.length)) throw new Error(`Invalid fresh-start configuration assignment: ${site.key}/${id}`);
      if (configuration.policyKey && !Number.isSafeInteger(value)) throw new Error(`Invalid fresh-start configuration assignment: ${site.key}/${id}`);
      if (configuration.type === 'number' && (configuration.minimum !== undefined && value < configuration.minimum || configuration.maximum !== undefined && value > configuration.maximum)) throw new Error(`Invalid fresh-start configuration range: ${site.key}/${id}`);
      if (id === 'eligible-states' && (value.some(code => !source.fields.optionLists['states-provinces'].some(option => option.value === code)) || effectiveRequirementConfiguration(site, 'eligible-states-only') && !value.length)) throw new Error(`Invalid fresh-start eligible states: ${site.key}`);
      if (id === 'contact-business-address-products' && value.some(key => !output.siteProducts.some(product => product.siteId === site.id && product.productKey === key && product.enabled))) throw new Error(`Invalid Contact business product scope: ${site.key}`);
      if (id === 'tpa-lookup-fields') {
        if (!value.length || value.some(id => !source.fields.fieldIds.fields.some(field => field.id === id))) throw new Error(`Invalid fresh-start TPA lookup fields: ${site.key}`);
        if (effectiveRequirementConfiguration(site, 'tpa-integration') !== 'none') {
          const lookupPage = source.pages.eligibility;
          const available = new Set(pages.filter(page => page.definition.type === 'form' && page.definition.flow === lookupPage.definition.flow && page.position <= lookupPage.position)
            .flatMap(page => page.fieldMapping ? mappedFields(page.fieldMapping, { page: page.page, siteId: site.key, person: 'self' }) : []).map(field => field.id));
          if (value.some(field => !available.has(field))) throw new Error(`Unavailable fresh-start TPA lookup field: ${site.key}`);
          const signatures = new Set();
          for (const record of source.siteEligibility[site.key]?.tpa?.prototypeRecords ?? []) {
            if (value.some(field => typeof record.facts[field] !== 'string' || !record.facts[field].trim())) throw new Error(`Incomplete fresh-start TPA fixture: ${site.key}`);
            const signature = JSON.stringify(value.map(field => record.facts[field].trim().toLowerCase()));
            if (signatures.has(signature)) throw new Error(`Ambiguous fresh-start TPA fixture: ${site.key}`);
            signatures.add(signature);
          }
        }
      }
      if (assignment) setConfiguration(site, target, projectedConfigurationValue(configuration, value), assignment.reference);
    }
  }


  return { retireConfigurations, setCoverageQuestions, setHandoffs, setDefaults, setSiteConfigurations,
    setConfiguration, configurationValue, effectiveRequirementConfiguration };
}
