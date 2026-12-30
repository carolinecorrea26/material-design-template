import { resolveAnswerKey } from './requirementFieldDefinitions.mjs';
import { requirementPageSections, validateRequirementOutcomeCondition } from './requirementPagePresentation.mjs';
import { requirementSurfaceFields } from './requirementSurfaceFields.mjs';
import { row, scoped } from './requirementCatalogRows.mjs';

const answerKey = (field, person) => person === 'self' ? field : `${person}-${field}`;

const sectionConditions = (when, fieldKey = answerKey) => {
  const clauses = when.all ?? [when];
  if (!Array.isArray(clauses) || !clauses.length || when.all && Object.keys(when).some(key => key !== 'all')) throw new Error('Invalid fresh-start section condition');
  return clauses.map(clause => {
    const operators = ['equals', 'notEquals', 'includes', 'oneOf'].filter(operator => Object.hasOwn(clause ?? {}, operator));
    if (!clause || typeof clause.field !== 'string' || Object.keys(clause).some(key => !['field', 'of', ...operators].includes(key)) ||
        clause.of !== undefined && !['self', 'spouse', 'child', 'beneficiary'].includes(clause.of) || operators.length !== 1) throw new Error('Invalid fresh-start section condition');
    const [operator] = operators;
    return { fieldId: fieldKey(clause.field, clause.of ?? 'self'), operator, value: clause[operator] };
  });
};

export function retirePageFields({ source, pages, output }) {
  const retiredFields = new Set(pages.flatMap(page => {
    const keys = page.retiredFieldKeys ?? [];
    if (!Array.isArray(keys) || keys.some(key => typeof key !== 'string' || !/^[a-z][a-z0-9-]*$/.test(key) || source.fields.fieldIds.fields.some(field => field.id === key)) || new Set(keys).size !== keys.length) throw new Error(`Invalid retired page fields: ${page.page}`);
    return keys;
  }));
  output.fields = output.fields.filter(field => !retiredFields.has(field.key));
  for (const table of ['pageFields', 'pageSectionFields', 'siteFieldConfigurations', 'validationRules']) output[table] = output[table].filter(record => !retiredFields.has(record.fieldKey));
  return retiredFields;
}

export function createFieldProjection({ source, output, sites, pages, hostingAssociationKey, mappedFields }, retiredFields, configuration, text) {
  const { configurationValue, effectiveRequirementConfiguration } = configuration;
  const authoredFieldKeys = new Set(source.fields.mappings.flatMap(mapping => (mapping.fields ?? []).flatMap(field => field.people.map(person => answerKey(field.field, person)))));

  function setDefaults() {
    // Page-owned dialog surfaces use the same consumer contract as shared tools.
    // Materialize global placement before any Site configuration is composed, so
    // later pages cannot overwrite a previously compiled dialog with old defaults.
    const authoredSurfaces = pages.flatMap(page => Object.entries(page.surfaces ?? {}).filter(([, surface]) => surface.definition).map(([name, surface]) => ({ page, name, surface })));
    if (authoredSurfaces.length) {
      const definition = output.configurationDefinitions.find(row => row.definition.path?.join('.') === 'fieldSurfaces');
      const defaults = output.configurationValues.filter(row => row.configurationKey === definition?.key && row.scope === 'global');
      if (defaults.length !== 1) throw new Error('Missing or ambiguous fresh-start field surface defaults');
      const surfaces = structuredClone(defaults[0].value);
      const declared = new Set();
      for (const { page, name, surface } of authoredSurfaces) {
        if (declared.has(name)) throw new Error(`Duplicate fresh-start surface: ${name}`);
        declared.add(name);
        const person = surface.for ?? 'self';
        const placed = new Set([...(page.controls ?? []), ...Object.values(page.layout.dialogs ?? {}).filter(group => (group.for ?? 'self') === person).flatMap(group => group.fields ?? [])]);
        const fields = requirementSurfaceFields(surface, page.page, source);
        if (surface.dialog && !page.layout.dialogs?.[surface.dialog]) throw new Error(`Unknown fresh-start surface dialog: ${page.page}/${name}`);
        if (surface.kind === 'tool' || surface.kind === 'controls' || surface.dialog) for (const field of fields) placed.add(field.id);
        for (const binding of surface.definition.fields) {
          const id = surface.aliases?.[binding.fieldKey]?.field ?? binding.fieldKey;
          const field = fields.find(field => field.id === id);
          if (!field || !placed.has(id)) throw new Error(`Unmapped fresh-start ${surface.kind === 'tool' ? 'surface' : 'dialog'} field: ${page.page}/${name}/${id}`);
          output.fields = output.fields.filter(field => field.key !== binding.fieldKey);
          output.fields.push(row('fields', binding.fieldKey, `requirements/global/pages/definitions/${page.page}.json`, {
            definition: { ...field, id: binding.fieldKey, ...(surface.aliases?.[binding.fieldKey]?.label ? { label: text(surface.aliases[binding.fieldKey].label) } : {}) }, position: output.fields.length,
            ...(surface.fixture ? { sourceReference: 'requirements/global/prototype-fixtures/verification.json' } : {}),
          }));
          output.validationRules = output.validationRules.filter(rule => rule.fieldKey !== binding.fieldKey);
        }
        surfaces[name] = { ...structuredClone(surface.definition), pageKey: page.consumerKey ?? page.page,
          ...(surface.kind ? { kind: surface.kind } : {}),
          label: text(surface.definition.label),
          ...(surface.definition.libraryGroup ? { libraryGroup: { ...surface.definition.libraryGroup, label: text(surface.definition.libraryGroup.label) } } : {}) };
      }
      output.configurationValues = output.configurationValues.map(value => value === defaults[0] ? { ...value, value: surfaces } : value);
    }
    // Repeating sections declare their record storage once, independently of page identity.
    const repeatingSections = pages.flatMap(page => requirementPageSections(page, source.sectionOrders, source.components).filter(([, group]) => group.collection && group.repeats).map(([name, group]) => ({ page, name, group })));
    if (repeatingSections.length) {
      const definition = output.configurationDefinitions.find(row => row.definition.path?.join('.') === 'fieldCollections');
      const defaults = output.configurationValues.filter(row => row.configurationKey === definition?.key && row.scope === 'global');
      if (defaults.length !== 1) throw new Error('Missing fresh-start field collection defaults');
      const collections = structuredClone(defaults[0].value);
      for (const { page, group } of repeatingSections) {
        const person = group.for ?? 'self';
        const fields = mappedFields(page.fieldMapping, { person, page: page.page, includeAll: true }).filter(field => group.remaining || group.fields?.includes(field.id));
        const maxItems = source.configurations.find(configuration => configuration.id === group.repeats.max)?.default;
        if (!Number.isSafeInteger(maxItems) || maxItems < 1 || maxItems > 100) throw new Error('Invalid fresh-start repeated list maximum');
        const keyFor = id => resolveAnswerKey(id, person, page.answerKeyPatterns);
        collections[group.collection] = { pageKey: page.consumerKey ?? page.page, sectionId: group.id, storageName: group.collection, label: text(group.repeats.item), maxItems,
          fields: fields.map(field => ({ fieldKey: keyFor(field.id), valueKey: keyFor(field.id), grid: group.repeats.grid.includes(field.id) })),
          ...(group.repeats.libraryLabel ? { libraryGroup: { label: text(group.repeats.libraryLabel) } } : {}) };
        for (const field of fields) {
          const id = keyFor(field.id);
          output.fields = output.fields.filter(row => row.key !== id);
          output.fields.push(row('fields', id, `requirements/global/pages/definitions/${page.page}.json`, { definition: { ...field, id }, position: output.fields.length }));
          output.validationRules = output.validationRules.filter(row => row.fieldKey !== id);
        }
      }
      output.configurationValues = output.configurationValues.map(value => value === defaults[0] ? { ...value, value: collections } : value);
    }
    // Repeated record storage and shared dialog fields have separate ownership:
    // each collection reuses a declared surface instead of copying its fields.
    const authoredCollections = pages.flatMap(page => Object.entries(page.collections ?? {}).map(([name, collection]) => ({ page, name, collection })));
    if (authoredCollections.length) {
      const definition = output.configurationDefinitions.find(row => row.definition.path?.join('.') === 'fieldCollections');
      const defaults = output.configurationValues.filter(row => row.configurationKey === definition?.key && row.scope === 'global');
      if (defaults.length !== 1) throw new Error('Missing or ambiguous fresh-start field collection defaults');
      const collections = structuredClone(defaults[0].value);
      const declared = new Set();
      for (const { page, name, collection } of authoredCollections) {
        const surface = configurationValue('fieldSurfaces')[collection.surface];
        const section = page.layout.sections[collection.section];
        if (declared.has(name) || !page.surfaces?.[collection.surface]?.definition || !Number.isSafeInteger(surface?.maxItems) || surface.maxItems < 1 || surface.maxItems > 100 || !section?.id || !collection.storageName) throw new Error(`Invalid fresh-start collection: ${page.page}/${name}`);
        declared.add(name);
        collections[name] = { pageKey: page.consumerKey ?? page.page, sectionId: section.id, storageName: collection.storageName,
          label: surface.label, maxItems: surface.maxItems, ...(surface.minItems !== undefined ? { minItems: surface.minItems } : {}), fields: structuredClone(surface.fields),
          ...(collection.libraryGroup ? { libraryGroup: { ...collection.libraryGroup, label: text(collection.libraryGroup.label) } } : {}) };
      }
      output.configurationValues = output.configurationValues.map(value => value === defaults[0] ? { ...value, value: collections, sourceReference: [...repeatingSections.map(({ page, name }) => `requirements/global/pages/definitions/${page.page}.json#layout/sections/${name}`), ...authoredCollections.map(({ page }) => `requirements/global/pages/definitions/${page.page}.json#collections`)].filter((value, index, all) => all.indexOf(value) === index).join('; ') } : value);
    }
    const containers = new Set(output.configurationDefinitions.filter(record => ['fieldSurfaces', 'fieldCollections'].includes(record.definition.path?.join('.'))).map(record => record.key));
    output.configurationValues = output.configurationValues.filter(record => !containers.has(record.configurationKey) || record.scope === 'global' || !sites.some(site => record.siteKey === site.key || record.scope === 'association' && record.hostingAssociationKey === hostingAssociationKey(site)));
    return repeatingSections;
  }

  function setPageFields(page, pageKey, reference) {
    const requirementKey = page.page;
    const pageAnswerKey = (field, person) => resolveAnswerKey(field, person, page.answerKeyPatterns);
    const sectionKeys = new Set(output.pageSections.filter(section => section.pageKey === pageKey).map(section => section.key));
    output.pageFields = output.pageFields.filter(row => row.pageKey !== pageKey);
    output.pageSections = output.pageSections.filter(row => row.pageKey !== pageKey);
    output.pageSectionFields = output.pageSectionFields.filter(row => !sectionKeys.has(row.sectionKey));
    output.conditions = output.conditions.filter(row => !row.key.startsWith(`condition-requirements-${pageKey}-`));
    output.siteFieldConfigurations = output.siteFieldConfigurations.filter(row => row.pageKey !== pageKey || row.scope !== 'global');
    const outcomeCondition = (condition, key) => {
      validateRequirementOutcomeCondition(condition);
      const person = condition.of ?? 'self';
      const field = sharedByPerson[person]?.get(condition.field);
      if (!field) throw new Error(`Unmapped fresh-start outcome field: ${pageKey}/${condition.field}`);
      output.conditions.push(row('conditions', key, reference, { position: output.conditions.length, definition: { id: key, match: 'all', conditions: [{ fieldId: pageAnswerKey(condition.field, person), operator: 'outcome', value: [...condition.outcome] }] } }));
      return key;
    };
    const fieldConditions = new Map();

    // Global placement is compiled once; per-site definitions and inclusion follow
    // the page mapping and site file, never saved field overrides.
    const used = new Set();
    const groups = [];
    const sharedByPerson = Object.fromEntries(['self', 'spouse', 'child'].map(person => [person,
      new Map(page.fieldMapping ? mappedFields(page.fieldMapping, { page: requirementKey, person, includeAll: true }).map(field => [field.id, field]) : [])]));
    const allByPerson = Object.fromEntries(['self', 'spouse', 'child'].map(person => [person, [...sharedByPerson[person].values()]]));
    const pageGroups = requirementPageSections(page, source.sectionOrders, source.components);
    for (const rule of page.shownWhen?.fields ?? []) {
      // Older descriptive shownWhen annotations are not executable contracts.
      // An explicit source field identifies the supported outcome predicate.
      if (!Object.hasOwn(rule.shownWhen ?? {}, 'outcome')) continue;
      const group = pageGroups.find(([name]) => name === rule.section)?.[1];
      const owner = Object.entries(page.companions ?? {}).find(([, fields]) => fields.includes(rule.field))?.[0];
      if (!sharedByPerson.self.has(rule.field) || !group || !group.remaining && !(group.fields ?? []).includes(owner ?? rule.field) || fieldConditions.has(rule.field)) throw new Error(`Invalid fresh-start field visibility: ${pageKey}/${rule.field}`);
      const key = outcomeCondition(rule.shownWhen, `condition-requirements-${pageKey}-field-${rule.field}`);
      fieldConditions.set(rule.field, key);
      output.siteFieldConfigurations.push(row('siteFieldConfigurations', `requirements.global.${pageKey}.${rule.field}`, reference, { scope: 'global', siteKey: null, hostingAssociationKey: null, pageKey, fieldKey: rule.field, include: null, hidden: null, values: { visibilityConditionId: key }, position: fieldConditions.size }));
    }
    for (const binding of page.fieldVisibility ?? []) {
      const group = page.layout.sections[binding.section];
      const person = group?.for ?? 'self';
      const id = pageAnswerKey(binding.field, person);
      if (!group || !sharedByPerson[person].has(binding.field) || !(group.fields ?? []).includes(binding.field) || fieldConditions.has(id)) throw new Error(`Invalid fresh-start field visibility: ${pageKey}/${id}`);
      const key = `condition-requirements-${pageKey}-field-${id}`;
      const predicates = [...(group.when ? sectionConditions(group.when, pageAnswerKey) : []), ...sectionConditions(binding.when, pageAnswerKey)];
      if (predicates.some(predicate => !authoredFieldKeys.has(predicate.fieldId))) throw new Error(`Unmapped fresh-start field predicate: ${pageKey}/${id}`);
      output.conditions.push(row('conditions', key, reference, { position: output.conditions.length, definition: { id: key, match: 'all', conditions: predicates } }));
      fieldConditions.set(id, key);
      output.siteFieldConfigurations.push(row('siteFieldConfigurations', `requirements.global.${pageKey}.${id}`, reference, { scope: 'global', siteKey: null, hostingAssociationKey: null, pageKey, fieldKey: id, include: null, hidden: null, values: { visibilityConditionId: key }, position: fieldConditions.size }));
    }
    for (const [name, group] of pageGroups) {
      if (!group.id) continue;
      const person = group.for ?? 'self';
      const mapping = page.fieldMapping ? source.fields.mappings.find(mapping => page.fieldMapping.component ? mapping.component === page.fieldMapping.component : mapping.page === page.fieldMapping.page) : undefined;
      if (!mapping && (group.remaining || group.fields?.length)) throw new Error(`Missing fresh-start field mapping: ${requirementKey}`);
      for (const id of group.fields ?? []) if (!mapping?.fields.some(field => field.field === id && field.people.includes(person))) throw new Error(`Unmapped fresh-start field: ${pageKey}/${name}/${id}`);
      const fields = group.remaining ? allByPerson[person].filter(field => !used.has(pageAnswerKey(field.id, person)) && !Object.values(page.companions ?? {}).flat().includes(field.id))
        : (group.fields ?? []).flatMap(id => allByPerson[person].filter(field => field.id === id));
      const ids = fields.map(field => pageAnswerKey(field.id, person));
      if (ids.some(id => retiredFields.has(id))) throw new Error(`Retired page field is still placed: ${pageKey}`);
      for (const base of fields) {
        const id = pageAnswerKey(base.id, person);
        output.fields = output.fields.filter(field => field.key !== id);
        output.fields.push(row('fields', id, source.fields.fieldSources[base.id], { position: output.fields.length, definition: { ...(sharedByPerson[person].get(base.id) ?? base), id } }));
        output.validationRules = output.validationRules.filter(rule => rule.fieldKey !== id);
        if (!group.collection && !output.pageFields.some(field => field.pageKey === pageKey && field.fieldKey === id)) output.pageFields.push(row('pageFields', `${pageKey}.${id}`, reference, { pageKey, fieldKey: id, position: output.pageFields.filter(field => field.pageKey === pageKey).length }));
      }
      if (ids.some(id => used.has(id))) throw new Error(`Duplicate fresh-start field placement: ${pageKey}/${name}`);
      ids.forEach(id => used.add(id));
      const sectionKey = `${pageKey}.${group.id}`;
      const outcomeWhen = Object.hasOwn(page.shownWhen?.sections?.[name] ?? {}, 'outcome') ? page.shownWhen.sections[name] : undefined;
      const conditionKey = group.when ? `condition-requirements-${pageKey}-${name}` : outcomeWhen ? outcomeCondition(outcomeWhen, `condition-requirements-${pageKey}-${name}`) : undefined;
      if (group.when) {
        output.conditions = output.conditions.filter(row => row.key !== conditionKey);
        output.conditions.push(row('conditions', conditionKey, reference, { position: output.conditions.length, definition: { id: conditionKey, match: 'all', conditions: sectionConditions(group.when, pageAnswerKey) } }));
      }
      const definition = { id: group.id, pageId: pageKey, applicant: person, fieldIds: ids,
        ...(group.applicantParticipation ? { applicantParticipation: group.applicantParticipation } : {}),
        ...(group.role ? { role: group.role } : {}),
        ...(group.components ? { components: group.components } : {}),
        ...(group.composition ? { composition: group.composition.map(function project(component) { return { ...component, ...(component.fieldIds ? { fieldIds: component.fieldIds.map(id => pageAnswerKey(id, person)) } : {}), ...(component.components ? { components: component.components.map(project) } : {}) }; }) } : {}),
        ...(group.display ? { display: structuredClone(group.display) } : {}),
        ...(group.coverageCategories ? { coverageCategories: structuredClone(group.coverageCategories) } : {}),
        ...(group.enabledByConfiguration ? { enabledByConfiguration: group.enabledByConfiguration } : {}),
        ...(group.title ? { description: text(group.title) } : {}),
        ...(group.collection ? { collectionName: group.collection } : {}),
        ...(conditionKey ? { visibilityConditionId: conditionKey } : {}),
        ...(group.presentation ? { presentation: group.presentation } : {}) };
      output.pageSections.push(row('pageSections', sectionKey, reference, { pageKey: pageKey, definition, position: groups.length }));
      groups.push({ name, group, fields, sectionKey });
      for (const [position, id] of ids.entries()) output.pageSectionFields.push(row('pageSectionFields', `${sectionKey}.${id}`, reference, { sectionKey, fieldKey: id, position }));
    }

    for (const id of Object.values(page.companions ?? {}).flat().filter(id => fieldConditions.has(id))) {
      output.fields = output.fields.filter(row => row.key !== id);
      output.fields.push(row('fields', id, reference, { definition: sharedByPerson.self.get(id), position: output.fields.length }));
      output.pageFields.push(row('pageFields', `${pageKey}.${id}`, reference, { pageKey, fieldKey: id, position: output.pageFields.filter(row => row.pageKey === pageKey).length }));
    }
    if (page.hideFollowupsWhenQuestionHidden !== undefined && typeof page.hideFollowupsWhenQuestionHidden !== 'boolean') throw new Error(`Invalid fresh-start follow-up availability: ${pageKey}`);
    const visibilityDependencies = conditionId => page.hideFollowupsWhenQuestionHidden && conditionId
      ? [...new Set((output.conditions.find(condition => condition.key === conditionId)?.definition.conditions ?? []).map(clause => clause.fieldId).filter(id => used.has(id)))]
      : [];

    function setSiteFields(site, sitePage, siteReference) {
      output.siteFieldConfigurations = output.siteFieldConfigurations.filter(row => row.pageKey !== pageKey || !(row.siteKey === site.key || row.scope === 'association' && row.hostingAssociationKey === hostingAssociationKey(site)));
      const coveredPeople = effectiveRequirementConfiguration(site, 'site-people');
      if (!Array.isArray(coveredPeople) || !coveredPeople.includes('self') || coveredPeople.some(person => !['self', 'spouse', 'child'].includes(person))) throw new Error(`Invalid fresh-start covered people: ${site.key}`);
      const available = Object.fromEntries(['self', 'spouse', 'child'].map(person => [person, new Map(page.fieldMapping ? mappedFields(page.fieldMapping, { page: requirementKey, person, siteId: site.key }).filter(() => requirementKey !== 'eligibility' || coveredPeople.includes(person)).flatMap(field => { const resolved = field.id === 'dependents' ? { ...field, options: field.options.filter(option => coveredPeople.includes(option.value)) } : field; return field.id === 'dependents' && !resolved.options.length ? [] : [[field.id, resolved]]; }) : [])]));
      const scopedVisibility = new Map();
      for (const { field, when } of sitePage.fieldVisibility ?? []) {
        if (!used.has(field) || scopedVisibility.has(field)) throw new Error(`Invalid Site field visibility: ${site.key}/${pageKey}/${field}`);
        const predicates = sectionConditions(when, pageAnswerKey);
        if (predicates.some(predicate => !authoredFieldKeys.has(predicate.fieldId))) throw new Error(`Unmapped Site field predicate: ${site.key}/${pageKey}/${field}`);
        scopedVisibility.set(field, predicates);
      }
      for (const { name, group, fields } of groups) for (const base of fields) {
        const person = group.for ?? 'self', id = pageAnswerKey(base.id, person);
        if (group.enabledByConfiguration && source.configurations.find(configuration => configuration.id === group.enabledByConfiguration)?.type !== 'boolean') throw new Error(`Invalid fresh-start section configuration: ${pageKey}/${name}`);
        const sectionEnabled = !group.enabledByConfiguration || effectiveRequirementConfiguration(site, group.enabledByConfiguration) === true;
        let visibilityConditionId = fieldConditions.get(id) ?? base.visibilityConditionId ?? output.pageSections.find(section => section.key === `${pageKey}.${group.id}`)?.definition.visibilityConditionId;
        if (scopedVisibility.has(id)) {
          const inherited = output.conditions.find(condition => condition.key === visibilityConditionId)?.definition;
          if (visibilityConditionId && inherited?.match !== 'all') throw new Error(`Unsupported inherited Site field visibility: ${site.key}/${pageKey}/${id}`);
          visibilityConditionId = `condition-requirements-${site.key}-${pageKey}-field-${id}`;
          output.conditions = output.conditions.filter(condition => condition.key !== visibilityConditionId);
          output.conditions.push(row('conditions', visibilityConditionId, siteReference, { position: output.conditions.length, definition: { id: visibilityConditionId, match: 'all', conditions: [...(inherited?.conditions ?? []), ...scopedVisibility.get(id)] } }));
        }
        const dependencies = visibilityDependencies(visibilityConditionId);
        const definition = { ...(available[person].get(base.id) ?? base), id, ...(visibilityConditionId ? { visibilityConditionId } : {}), ...(dependencies.length ? { visibilityDependencies: dependencies } : {}) };
        output.fields = output.fields.filter(field => field.key !== id);
        output.fields.push(row('fields', id, source.fields.fieldSources[base.id], { position: output.fields.length, definition: { ...(sharedByPerson[person].get(base.id) ?? base), id } }));
        output.validationRules = output.validationRules.filter(rule => rule.fieldKey !== id);
        if (!group.collection && !output.pageFields.some(field => field.pageKey === pageKey && field.fieldKey === id)) output.pageFields.push(row('pageFields', `${pageKey}.${id}`, reference, { pageKey: pageKey, fieldKey: id, position: output.pageFields.filter(field => field.pageKey === pageKey).length }));
        output.siteFieldConfigurations.push(row('siteFieldConfigurations', `requirements.${site.key}.${pageKey}.${id}`, siteReference, scoped(site.key, { pageKey: pageKey, fieldKey: id, include: sectionEnabled && available[person].has(base.id), hidden: !sectionEnabled || !available[person].has(base.id), values: definition, position: output.siteFieldConfigurations.filter(field => field.pageKey === pageKey).length })));
      }
      for (const { name, group } of groups) {
        const person = group.for ?? 'self';
        for (const [owner, companions] of Object.entries(group.companions ?? {})) {
          if (!(group.fields ?? []).includes(owner)) throw new Error(`Unplaced companion owner: ${pageKey}/${name}/${owner}`);
          for (const fieldId of companions) {
            const id = pageAnswerKey(fieldId, person);
            const shared = sharedByPerson[person].get(fieldId);
            if (!shared) throw new Error(`Missing mapped page companion: ${pageKey}/${person}/${fieldId}`);
            const selected = available[person].get(fieldId);
            const condition = group.when ? { visibilityConditionId: `condition-requirements-${pageKey}-${name}` } : {};
            output.fields = output.fields.filter(field => field.key !== id);
            output.fields.push(row('fields', id, reference, { definition: { ...shared, id }, position: output.fields.length }));
            output.validationRules = output.validationRules.filter(rule => rule.fieldKey !== id);
            if (!output.pageFields.some(field => field.pageKey === pageKey && field.fieldKey === id)) output.pageFields.push(row('pageFields', `${pageKey}.${id}`, reference, { pageKey, fieldKey: id, position: output.pageFields.filter(field => field.pageKey === pageKey).length }));
            output.siteFieldConfigurations.push(row('siteFieldConfigurations', `requirements.${site.key}.${pageKey}.${id}`, siteReference,
              scoped(site.key, { pageKey, fieldKey: id, include: !!selected && available[person].has(owner), hidden: !selected || !available[person].has(owner), values: { ...(selected ?? shared), id, ...condition }, position: output.siteFieldConfigurations.filter(field => field.pageKey === pageKey && field.siteKey === site.key).length })));
          }
        }
      }
      for (const id of [...Object.values(page.companions ?? {}).flat(), ...(page.controls ?? [])]) {
        const definition = available.self.get(id);
        if (!definition) throw new Error(`Missing mapped page control ${id}`);
        output.fields = output.fields.filter(field => field.key !== id);
        output.fields.push(row('fields', id, source.fields.fieldSources[id], { definition: sharedByPerson.self.get(id) ?? definition, position: output.fields.length }));
        output.validationRules = output.validationRules.filter(rule => rule.fieldKey !== id);
        if (fieldConditions.has(id)) {
          const owner = Object.entries(page.companions ?? {}).find(([, fields]) => fields.includes(id))?.[0];
          const included = !owner || available.self.has(owner);
          output.siteFieldConfigurations.push(row('siteFieldConfigurations', `requirements.${site.key}.${pageKey}.${id}`, siteReference, scoped(site.key, { pageKey, fieldKey: id, include: included, hidden: !included, values: { ...definition, visibilityConditionId: fieldConditions.get(id) }, position: output.siteFieldConfigurations.length })));
        }
      }
      for (const [name, surface] of Object.entries(page.surfaces ?? {})) {
        const fields = new Map(requirementSurfaceFields(surface, requirementKey, source, surface.definition ? undefined : site.key).map(field => [field.id, field]));
        const effective = surface.definition && !surface.fixture ? new Map(requirementSurfaceFields(surface, requirementKey, source, site.key).map(field => [field.id, field])) : undefined;
        const bindings = configurationValue('fieldSurfaces')[name]?.fields;
        if (!bindings) throw new Error(`Missing fresh-start field surface: ${name}`);
        for (const binding of bindings) {
          const alias = surface.aliases?.[binding.fieldKey];
          const field = fields.get(alias?.field ?? binding.fieldKey);
          if (!field) throw new Error(`Unmapped fresh-start surface field: ${name}/${binding.fieldKey}`);
          const definition = { ...field, id: binding.fieldKey, ...(alias?.label ? { label: text(alias.label) } : {}) };
          output.fields = output.fields.filter(field => field.key !== definition.id);
          output.fields.push(row('fields', definition.id, surface.fixture ? 'requirements/global/prototype-fixtures/verification.json' : reference, { definition, position: output.fields.length }));
          output.validationRules = output.validationRules.filter(rule => rule.fieldKey !== definition.id);
          if (effective) {
            const selected = effective.get(alias?.field ?? binding.fieldKey);
            const identity = `requirements.${site.key}.${pageKey}.${binding.fieldKey}`;
            const existing = output.siteFieldConfigurations.find(record => record.key === identity);
            output.siteFieldConfigurations = output.siteFieldConfigurations.filter(record => record.key !== identity);
            output.siteFieldConfigurations.push(row('siteFieldConfigurations', identity, siteReference,
              scoped(site.key, { pageKey, fieldKey: binding.fieldKey, include: existing?.include ?? null, hidden: selected ? existing?.hidden ?? false : true,
                values: selected ? { ...existing?.values, ...selected, id: binding.fieldKey, ...(alias?.label ? { label: text(alias.label) } : {}) } : {}, position: existing?.position ?? output.siteFieldConfigurations.filter(field => field.pageKey === pageKey && field.siteKey === site.key).length })));
          }
        }
      }
    }
    return setSiteFields;
  }

  return { setDefaults, setPageFields };
}
