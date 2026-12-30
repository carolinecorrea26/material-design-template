import path from 'node:path';

const OUTCOMES = ['member', 'new-member', 'not-eligible'];
const SOURCES = ['site-defined', 'site-associations', 'product-defined', 'product-range', 'product-set', 'product-fixed'];
const peopleOf = field => field.people ?? ['self'];
const pagesOf = field => field.pages ?? [];

export function checkFields({ root, read, list, fail, kebab, PEOPLE, pageIds, pageList, pageComponents, componentFields, reachableComponents, fieldDetails, fieldSources, lists }) {
  const mappingFiles = list(`${root}/global/fields/placements/pages`);
  const mappings = new Map();
  for (const file of mappingFiles) {
    const mapping = read(file);
    if (!pageIds.has(mapping.page)) fail(file, `unknown page ${mapping.page}`);
    if (path.basename(file, '.json') !== mapping.page) fail(file, 'file name does not match the page id');
    if (mappings.has(mapping.page)) fail(file, `duplicate mapping for ${mapping.page}`);
    if (!Array.isArray(mapping.fields)) {
      fail(file, 'fields must be an array');
      continue;
    }
    mappings.set(mapping.page, mapping.fields);
  }
  const possiblePageFields = new Map();
  for (const [page, roots] of pageComponents) {
    const entries = [];
    for (const component of reachableComponents(roots)) {
      for (const row of componentFields.get(component) ?? []) entries.push({ ...row, component });
    }
    possiblePageFields.set(page, entries);
  }
  const sectionMappings = new Map();
  for (const file of list(`${root}/global/pages/sections`)) {
    const mapping = read(file);
    if (!pageIds.has(mapping.page)) fail(file, `unknown page ${mapping.page}`);
    if (path.basename(file, '.json') !== mapping.page) fail(file, 'file name does not match the page id');
    if (sectionMappings.has(mapping.page)) fail(file, `duplicate mapping for ${mapping.page}`);
    if (!Array.isArray(mapping.sections)) {
      fail(file, 'sections must be an array');
      continue;
    }
    const seen = new Set();
    for (const section of mapping.sections) {
      if (typeof section !== 'string' || !kebab.test(section)) fail(file, `invalid section id ${section}`);
      if (seen.has(section)) fail(file, `duplicate section ${section}`);
      seen.add(section);
    }
    sectionMappings.set(mapping.page, mapping.sections);
  }
  const fields = new Map();
  for (const field of structuredClone(fieldDetails.fields)) {
    const fieldsFile = fieldSources[field.id];
    field.pages = pageList.filter(({ id }) =>
      [...(mappings.get(id) ?? []), ...(possiblePageFields.get(id) ?? [])].some(entry => entry.field === field.id)
    ).map(({ id }) => id);
    if (fields.has(field.id)) fail(fieldsFile, `field ${field.id} is defined twice`);
    fields.set(field.id, field);
    if (!kebab.test(field.id)) fail(fieldsFile, `field id ${field.id} is not lowercase with hyphens`);
    if (!field.name) fail(fieldsFile, `field ${field.id} has no name`);
    if (field.configurations) {
      const defaults = Object.values(field.configurations).filter(c => c.default).length;
      if (defaults !== 1) fail(fieldsFile, `field ${field.id} needs exactly one default configuration`);
    } else for (const key of field.type === 'tabs' ? ['type'] : ['type', 'label']) if (!field[key]) fail(fieldsFile, `field ${field.id} has no ${key}`);
    for (const person of field.people ?? []) if (!PEOPLE.includes(person)) fail(fieldsFile, `field ${field.id} has unknown person ${person}`);
    if (field.required && typeof field.required === 'object') for (const page of Object.keys(field.required)) if (!pagesOf(field).includes(page)) fail(fieldsFile, `field ${field.id} has a required setting for ${page}, which it is not on`);
    if (field.defaultValue && typeof field.defaultValue === 'object' && !Array.isArray(field.defaultValue)) {
      for (const key of Object.keys(field.defaultValue)) if (key !== 'default' && !PEOPLE.includes(key) && !pagesOf(field).includes(key)) fail(fieldsFile, `field ${field.id} has a default value for unknown context ${key}`);
    }
    if (field.helperText && typeof field.helperText === 'object') for (const person of Object.keys(field.helperText)) if (!peopleOf(field).includes(person)) fail(fieldsFile, `field ${field.id} has helper text for ${person}, who it is not asked of`);
    const labels = [field.label, ...Object.values(field.configurations ?? {}).map(c => c.label)];
    for (const label of labels) if (label && typeof label === 'object') for (const key of Object.keys(label)) if (key !== 'default' && !peopleOf(field).includes(key) && !pagesOf(field).includes(key)) fail(fieldsFile, `field ${field.id} has a label for ${key}, which is neither a person it is asked of nor a page it is on`);
    if (!field.configurations && ['radio', 'dropdown', 'slider', 'searchable-select', 'checkbox-group', 'multi-select'].includes(field.type) && !field.options) fail(fieldsFile, `field ${field.id} is a ${field.type} with no options or option source`);
    if (field.options && !Array.isArray(field.options) && !lists[field.options.list] && !SOURCES.includes(field.options)) fail(fieldsFile, `field ${field.id} uses unknown list ${field.options.list}`);
    for (const [configId, config] of Object.entries(field.configurations ?? {})) {
      if (!kebab.test(configId)) fail(fieldsFile, `configuration ${configId} of ${field.id} is not lowercase with hyphens`);
      for (const key of ['type', 'label', 'options']) if (!config[key]) fail(fieldsFile, `configuration ${configId} of ${field.id} has no ${key}`);
      if (Array.isArray(config.options)) for (const option of config.options) if (!OUTCOMES.includes(option.outcome)) fail(fieldsFile, `configuration ${configId} option ${option.value} has no valid outcome`);
      if (config.optionOutcome !== undefined && !OUTCOMES.includes(config.optionOutcome)) fail(fieldsFile, `configuration ${configId} has no valid option outcome`);
    }
    for (const page of pagesOf(field)) if (!pageIds.has(page)) fail(fieldsFile, `field ${field.id} is on unknown page ${page}`);
  }
  function checkFieldMappings(file, entries) {
    const seen = new Set();
    for (const entry of entries) {
      const field = fields.get(entry.field);
      if (!field) fail(file, `unknown field ${entry.field}`);
      for (const key of Object.keys(entry)) if (!['field', 'people', 'default', 'replaces'].includes(key)) fail(file, `${entry.field} has unexpected property ${key}`);
      if (entry.replaces !== undefined && (!Array.isArray(entry.replaces) || !entry.replaces.length || new Set(entry.replaces).size !== entry.replaces.length || entry.replaces.some(id => !fields.has(id) || id === entry.field))) fail(file, `${entry.field} has invalid replacement fields`);
      if (entry.default !== undefined && entry.default !== 'off') fail(file, `${entry.field} default must be "off" (fields are on unless marked)`);
      if (seen.has(entry.field)) fail(file, `duplicate field ${entry.field}`);
      seen.add(entry.field);
      if (!Array.isArray(entry.people) || entry.people.length === 0) fail(file, `${entry.field} must have a non-empty people array`);
      const seenPeople = new Set();
      for (const person of Array.isArray(entry.people) ? entry.people : []) {
        if (!PEOPLE.includes(person)) fail(file, `unknown person ${person}`);
        else if (field && !peopleOf(field).includes(person)) fail(file, `${entry.field} is not available for ${person}`);
        if (seenPeople.has(person)) fail(file, `duplicate person ${person} for ${entry.field}`);
        seenPeople.add(person);
      }
    }
  }
  for (const [page, entries] of mappings) checkFieldMappings(`${root}/global/fields/placements/pages/${page}.json`, entries);
  for (const [component, entries] of componentFields) checkFieldMappings(`${root}/global/fields/placements/components/${component}.json`, entries);

  return { mappings, possiblePageFields, sectionMappings, fields };
}
