import { compileRequirementComponents, validateRequirementComponentParts } from '../../src/domain/requirementComponents.mjs';
import { resolveAnswerKey } from '../../src/domain/requirementFieldDefinitions.mjs';
import { requirementPageSections, validateRequirementOutcomeCondition } from '../../src/domain/requirementPagePresentation.mjs';
import path from 'node:path';
import { membershipFollowUpReferences } from '../../src/domain/membershipFollowUpPresentation.ts';
import { validatePageNotes } from '../../src/domain/pageNotes.mjs';

const pagesOf = field => field.pages ?? [];

export function checkPages({ root, read, list, fail, kebab, PEOPLE, pageIds, componentDefinitions, componentIds, fields, componentFields, mappings, sectionMappings, requirementRecords, editorBindings, contentBindingSources, content, useContent, checkImage }) {
  // Page types and steps (global/pages/defaults.json); order within a type is the order of global/pages/index.json.
  const PAGE_TYPES = ['form', 'entry', 'resume', 'advisor', 'error'];
  const pageMeta = read(`${root}/global/pages/defaults.json`).pages ?? {};
  for (const [id, meta] of Object.entries(pageMeta)) {
    if (!pageIds.has(id)) fail(`${root}/global/pages/defaults.json`, `unknown page ${id}`);
    if (!PAGE_TYPES.includes(meta.type)) fail(`${root}/global/pages/defaults.json`, `${id}: type must be one of ${PAGE_TYPES.join(', ')}`);
    if ((meta.type === 'form') !== (typeof meta.step === 'string' && meta.step.trim() !== '')) fail(`${root}/global/pages/defaults.json`, `${id}: form pages, and only form pages, name a step`);
  }
  // Component names a page's component tree may use.
  const componentNames = new Set(componentDefinitions.map(component => component.name));
  try { compileRequirementComponents([], componentDefinitions); } catch (error) { fail('components', error.message); }
  for (const component of componentDefinitions) if (!component.displayName?.trim()) fail('components', `missing display name for ${component.name}`);
  // Form inventory references the same page/component names and content owners.
  const formsFile = `${root}/global/forms/inventory.json`;
  const formIds = new Set();
  for (const form of read(formsFile).forms ?? []) {
    if (!form.id || formIds.has(form.id)) fail(formsFile, `duplicate or missing form id ${form.id}`);
    formIds.add(form.id);
    if (!['Internal', 'External'].includes(form.hosting)) fail(formsFile, `invalid hosting for ${form.id}`);
    if (Boolean(form.target?.page) === Boolean(form.target?.component)) fail(formsFile, `${form.id} must reference one page or component`);
    if (form.target?.page && !pageIds.has(form.target.page)) fail(formsFile, `unknown form page ${form.target.page}`);
    if (form.target?.component && !componentNames.has(form.target.component)) fail(formsFile, `unknown form component ${form.target.component}`);
    if (Boolean(form.description?.content) === Boolean(form.description?.component)) fail(formsFile, `${form.id} must reference one description definition`);
    if (form.description?.content) useContent(formsFile, form.description.content);
    if (form.description?.component && !componentNames.has(form.description.component)) fail(formsFile, `unknown description component ${form.description.component}`);
    if (form.name?.content) useContent(formsFile, form.name.content);
    if (!form.usedIn?.length) fail(formsFile, `missing containing relationship for ${form.id}`);
    for (const placement of form.usedIn ?? []) {
      if ([placement.page, placement.component, placement.parentsOf].filter(Boolean).length !== 1) fail(formsFile, `invalid containing relationship for ${form.id}`);
      if (placement.page && !pageIds.has(placement.page)) fail(formsFile, `unknown placement page ${placement.page}`);
      if (placement.component && !componentNames.has(placement.component)) fail(formsFile, `unknown placement component ${placement.component}`);
      if (placement.parentsOf && !componentIds.has(placement.parentsOf)) fail(formsFile, `unknown shared form component ${placement.parentsOf}`);
    }
  }
  const checkCondition = (where, condition) => {
    if (!condition || typeof condition !== 'object') return;
    if (Object.hasOwn(condition, 'outcome')) {
      try { validateRequirementOutcomeCondition(condition); } catch (error) { fail(where, error.message); }
    }
    if (condition.field && !fields.has(condition.field)) fail(where, `condition uses unknown field ${condition.field}`);
    if (condition.of && !PEOPLE.includes(condition.of)) fail(where, `condition uses unknown person ${condition.of}`);
    for (const nested of condition.any ?? []) checkCondition(where, nested);
  };

  // Bindings project one authored fact into the existing consumer contract.
  for (const [file, bindings, resolve] of [
    ['content/bindings/', editorBindings, id => useContent(contentBindingSources[id], id)],
    ['configuration-bindings.json', read(`${root}/global/configurations/bindings.json`), id => { if (!requirementRecords.get('configurations').some(row => row.id === id)) fail(`${root}/global/configurations/bindings.json`, `unknown configuration ${id}`); }],
  ]) {
    const targets = new Set();
    for (const [id, binding] of Object.entries(bindings)) {
      resolve(id);
      for (const target of file === 'content/bindings/' ? [binding].flat() : [binding]) {
        if (typeof target !== 'string' || !target.split('.').every(part => /^[a-zA-Z][a-zA-Z0-9-]*$/.test(part) && !['constructor', 'prototype', '__proto__'].includes(part))) fail(file, `invalid consumer path ${target}`);
        if (targets.has(target)) fail(file, `duplicate consumer path ${target}`);
        targets.add(target);
      }
    }
  }

  // Each page has one definition and layout.
  const pagesById = new Map();
  for (const file of list(`${root}/global/pages/definitions`)) {
    const page = read(file);
    if (Object.hasOwn(page, 'fieldBindings') || Object.hasOwn(page, 'looseFields')) fail(file, 'retired page field bindings are not supported');
    try { resolveAnswerKey('field', 'self', page.answerKeyPatterns); } catch (error) { fail(file, error.message); }
    if (!page.definition || !page.layout) fail(file, 'Missing page definition or layout');
    pagesById.set(page.page, page);
    if (page.definition && page.layout) {
      try { requirementPageSections(page, Object.fromEntries(sectionMappings), componentDefinitions); } catch (error) { fail(file, error.message); }
    }
    useContent(file, page.note);
    if (!pageIds.has(page.page)) { fail(file, `page ${page.page} is not in pages.json`); continue; }
    if (path.basename(file, '.json') !== page.page) fail(file, 'file name does not match the page id');

    for (const key of Object.values(page.content ?? {}).flat()) useContent(file, key);
    if (page.definition?.membershipFollowUp) {
      try {
        const references = membershipFollowUpReferences(page.definition.membershipFollowUp);
        for (const key of references.fields) if (!fields.has(key)) fail(file, `Membership follow-up references unknown field ${key}`);
        for (const key of references.content) useContent(file, key);
      } catch (error) { fail(file, error.message); }
    }
    for (const [key, slot] of Object.entries(page.contentSlots ?? {})) {
      useContent(file, key);
      if (!slot.name || !page.content?.wording?.includes(key)) fail(file, `invalid configurable content slot: ${key}`);
      if (slot.kind && !['image', 'notice', 'notes'].includes(slot.kind)) fail(file, `unknown content slot kind: ${key}`);
      if (slot.kind === 'notes') { try { validatePageNotes(content.get(key)); } catch (error) { fail(file, `${key}: ${error.message}`); } }
      if (slot.kind === 'image') {
        checkImage(`${file} (${key})`, content.get(key), slot.assetDirectory);
        for (const image of slot.imageOptions ?? []) checkImage(`${file} (${key} option)`, image, slot.assetDirectory);
      }
      if (slot.requiredWhen) {
        const { configuration, properties, equals = true } = slot.requiredWhen;
        const definition = requirementRecords.get('configurations').find(row => row.id === configuration);
        const validCondition = definition?.type === 'boolean' ? typeof equals === 'boolean' : definition?.type === 'enum' && definition.options?.includes(equals);
        const validShape = properties === undefined ? typeof content.get(key) === 'string' : Array.isArray(properties) && properties.length && properties.every(property => typeof property === 'string' && typeof content.get(key)?.[property] === 'string');
        if (!validCondition || !validShape) fail(file, `invalid conditional content requirement: ${key}`);
      }
    }
    for (const help of page.help ?? []) { useContent(file, help.chip ?? help); useContent(file, help.text); useContent(file, help.title); }

    try { validateRequirementComponentParts(page.components, componentDefinitions); } catch (error) { fail(file, error.message); }
    const checkComponents = list => { for (const component of list ?? []) {
      for (const fieldId of component.fields ?? []) if (!fields.has(fieldId)) fail(file, `component ${component.type} uses unknown field ${fieldId}`);
      // Lowercase types are field-mapping components (older drafts); named types come from global/components/.
      if (/^[A-Z]/.test(component.type ?? '') && !component.partOf && !componentNames.has(component.type)) fail(file, `component ${component.type} is not in global/components/registrations/`);
      if (component.mapping !== undefined && !componentIds.has(component.mapping)) fail(file, `component ${component.type} maps unknown component ${component.mapping}`);
      if (component.section !== undefined && !page.layout?.sections?.[component.section]) fail(file, `component ${component.type} is in unknown section ${component.section}`);
      if (component.dialog !== undefined && !page.layout?.dialogs?.[component.dialog]) fail(file, `component ${component.type} is in unknown dialog ${component.dialog}`);
      checkComponents(component.components);
    } };
    checkComponents(page.components);
    for (const [field, details] of Object.entries(page.questionDetails ?? {})) {
      if (!page.layout?.sections?.questions?.fields?.includes(field) || !page.surfaces?.[details.surface] || !['assistance', 'fall', 'condition', 'general'].includes(details.summary)) fail(file, `invalid health question details: ${field}`);
    }
    for (const [name, surface] of Object.entries(page.surfaces ?? {})) {
      if (!surface.definition) continue;
      const where = `${file} (${name})`;
      useContent(where, surface.definition.label);
      useContent(where, surface.definition.libraryGroup?.label);
      const person = surface.for ?? 'self';
      if (!PEOPLE.includes(person)) fail(where, `unknown surface person ${person}`);
      const mapping = surface.fixture === 'verification' ? read(`${root}/global/prototype-fixtures/verification.json`).questions.map(question => ({ field: question.id, people: ['self'] })) : surface.mapping?.component ? componentFields.get(surface.mapping.component) : mappings.get(surface.mapping?.page);
      if (!mapping) fail(where, 'unknown surface field mapping');
      if (surface.fixture && (surface.fixture !== 'verification' || surface.mapping)) fail(where, 'invalid surface fixture');
      if (surface.dialog && !page.layout?.dialogs?.[surface.dialog]) fail(where, 'unknown surface dialog');
      const placed = new Set([...(page.controls ?? []), ...Object.values(page.layout?.dialogs ?? {}).filter(group => (group.for ?? 'self') === person).flatMap(group => group.fields ?? [])]);
      if (surface.kind === 'tool' || surface.kind === 'controls' || surface.dialog) for (const field of mapping ?? []) if (field.people.includes(person)) placed.add(field.field);
      if (!Array.isArray(surface.definition.fields) || !surface.definition.fields.length) fail(where, 'surface must list fields');
      for (const binding of surface.definition.fields ?? []) {
        const canonical = surface.aliases?.[binding.fieldKey]?.field ?? binding.fieldKey;
        if (!mapping?.some(row => row.field === canonical && row.people.includes(person)) || !placed.has(canonical)) fail(where, `unmapped dialog field ${canonical}`);
      }
    }
    for (const [name, collection] of Object.entries(page.collections ?? {})) {
      const where = `${file} (${name})`;
      if (!page.surfaces?.[collection.surface]?.definition?.maxItems || !page.layout?.sections?.[collection.section]?.id) fail(where, 'collection must reuse a declared surface and section');
      if (!/^[a-zA-Z][a-zA-Z0-9-]*$/.test(collection.storageName ?? '') || ['constructor', 'prototype', '__proto__'].includes(collection.storageName)) fail(where, 'invalid collection storage name');
      useContent(where, collection.libraryGroup?.label);
      if (collection.libraryGroup?.applicant && !PEOPLE.includes(collection.libraryGroup.applicant)) fail(where, 'unknown collection applicant');
      if (collection.libraryGroup?.afterFieldKey && !fields.has(collection.libraryGroup.afterFieldKey.replace(/^(spouse|child)-/, ''))) fail(where, 'unknown collection placement field');
    }
    let sectionGroups = Object.entries(page.layout?.sections ?? {});
    if (page.definition && page.layout) {
      try { sectionGroups = requirementPageSections(page, Object.fromEntries(sectionMappings), componentDefinitions); } catch { /* Reported above. */ }
    }
    const groups = [...sectionGroups.map(([id, g]) => ({ id, g, kind: 'section' })), ...Object.entries(page.layout?.dialogs ?? {}).map(([id, g]) => ({ id, g, kind: 'dialog' }))];
    const placements = new Set();
    const fieldMapping = page.fieldMapping;
    const mapped = fieldMapping && (fieldMapping.component ? componentFields.get(fieldMapping.component) : mappings.get(fieldMapping.page));
    if (fieldMapping && !mapped) fail(file, 'unknown reviewed page field mapping');
    for (const id of [...(page.controls ?? []), ...Object.values(page.companions ?? {}).flat()]) {
      if (!mapped?.some(row => row.field === id && row.people.includes('self'))) fail(file, `unmapped page control ${id}`);
    }
    for (const { id, g, kind } of groups) {
      if (!kebab.test(id)) fail(file, `${kind} id ${id} is not lowercase with hyphens`);
      if (!PEOPLE.includes(g.for ?? 'self')) fail(file, `${kind} ${id} is for unknown person ${g.for}`);
      if (fieldMapping) {
        useContent(file, g.title);
        for (const field of g.fields ?? []) {
          if (!mapped?.some(row => row.field === field && row.people.includes(g.for ?? 'self'))) fail(file, `unmapped layout field ${field} for ${g.for ?? 'self'}`);
          const key = `${g.for ?? 'self'}:${field}`;
          if (placements.has(key)) fail(file, `duplicate layout field ${key}`);
          placements.add(key);
        }
        for (const [owner, companions] of Object.entries(g.companions ?? {})) {
          if (!(g.fields ?? []).includes(owner)) fail(file, `unplaced companion owner ${owner}`);
          if (!Array.isArray(companions) || !companions.length || new Set(companions).size !== companions.length) fail(file, `invalid companion list for ${owner}`);
          for (const field of Array.isArray(companions) ? companions : []) if (!mapped?.some(row => row.field === field && row.people.includes(g.for ?? 'self'))) fail(file, `unmapped companion ${field} for ${g.for ?? 'self'}`);
        }
        for (const condition of g.when ? g.when.all ?? [g.when] : []) {
          if (!fields.has(condition.field?.replace(/^(spouse|child)-/, ''))) fail(file, `unknown layout condition field ${condition.field}`);
          if (condition.of && !PEOPLE.includes(condition.of)) fail(file, `unknown layout condition person ${condition.of}`);
        }
        if (g.repeats) {
          useContent(file, g.repeats.item);
          useContent(file, g.repeats.libraryLabel);
          if (!requirementRecords.get('configurations').some(row => row.id === g.repeats.max && row.type === 'number')) fail(file, `unknown collection maximum ${g.repeats.max}`);
        }
      }
    }
    for (const [id, section] of Object.entries(page.sections ?? {})) {
      if (!page.layout?.sections?.[id]) fail(file, `section ${id} is not on the page`);
      useContent(file, section.title); useContent(file, section.applicantTitle); useContent(file, section.note);
      for (const key of section.content ?? []) useContent(file, key);
      for (const key of Object.values(section.feedback ?? {}).flat()) useContent(file, key);
    }
    for (const [id, dialog] of Object.entries(page.dialogs ?? {})) {
      if (!page.layout?.dialogs?.[id]) fail(file, `dialog ${id} is not on the page`);
      for (const key of [dialog.title, dialog.editTitle, dialog.message, dialog.confirm, dialog.cancel]) useContent(file, key);
    }
    const rules = page.shownWhen ?? {};
    for (const transition of Object.values(page.transitions ?? {})) {
      if (!transition.id || !transition.trigger || !Array.isArray(transition.fieldMappings)) { fail(file, 'invalid page transition'); continue; }
      for (const mapping of transition.fieldMappings) {
        if (!fields.has(mapping.source) || !mapped?.some(row => row.field === mapping.targetFieldId)) fail(file, `unmapped transition field ${mapping.source} → ${mapping.targetFieldId}`);
        if (!['always', 'if-empty'].includes(mapping.overwrite)) fail(file, `invalid transition overwrite ${mapping.overwrite}`);
      }
    }
    for (const [id, condition] of Object.entries(rules.sections ?? {})) {
      if (!page.layout?.sections?.[id]) fail(file, `rule for section ${id}, which is not on the page`);
      checkCondition(file, condition);
    }
    for (const [id, condition] of Object.entries(rules.dialogs ?? {})) {
      if (!page.layout?.dialogs?.[id]) fail(file, `rule for dialog ${id}, which is not on the page`);
      checkCondition(file, condition);
    }
    for (const rule of rules.fields ?? []) {
      if (!fields.has(rule.field)) fail(file, `rule for unknown field ${rule.field}`);
      else if (!pagesOf(fields.get(rule.field)).includes(page.page)) fail(file, `rule: ${rule.field} is not on page ${page.page}`);
      if (rule.section && !page.layout?.sections?.[rule.section]) fail(file, `rule for unknown section ${rule.section}`);
      if (rule.dialog && !page.layout?.dialogs?.[rule.dialog]) fail(file, `rule for unknown dialog ${rule.dialog}`);
      checkCondition(file, rule.shownWhen);
    }
  }


  return { pagesById };
}
