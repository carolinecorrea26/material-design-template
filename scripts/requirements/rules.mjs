import { validateRuleTemplates } from '../../src/domain/ruleTemplates.mjs';
import fs from 'node:fs';
import { pricingFormulas } from '../../src/domain/pricingFormulas.mjs';
import path from 'node:path';

import { checkConfiguration } from './configurations.mjs';
import { checkCoverageNeedsFormula } from './formulas.mjs';

export function checkRules({ root, read, list, fail, kebab, fields, lists, componentFields, componentIds, application, pageIds, mappings, reachableComponents }) {
  // Fresh-start requirements are declarative records, not executable expressions.
  const requirementRecords = new Map();
  const requirementKinds = ['configurations', 'rules', 'validations', 'presentation', 'workflows', 'formulas'];
  // Type-specific keys for formula records; values are checked by the shared evaluator.
  const formulaTypeKeys = {
    'category-rates': ['minimumMonthly', 'default', 'categories'],
    'rider-factor': ['amount'],
    'frequency-factors': ['factors'],
    'coverage-needs': ['roundToDollars', 'life', 'disability'],
  };
  const allRequirementIds = new Set();
  const validationMessages = [];
  const errorCodes = new Set(fs.existsSync(`${root}/global/validations/error-codes.json`) ? read(`${root}/global/validations/error-codes.json`).codes : []);
  const requirementFolders = {
    configurations: 'configurations/settings', validations: 'validations/checks',
    presentation: 'configurations/presentation', workflows: 'flows/workflows', formulas: 'coverage/formulas',
  };
  for (const kind of requirementKinds) {
    const ids = new Set();
    const records = [];
    requirementRecords.set(kind, records);
    for (const file of list(`${root}/global/${requirementFolders[kind] ?? kind}`)) {
      const document = read(file);
      if (!document || typeof document !== 'object' || Array.isArray(document)) {
        fail(file, `${kind} document must be an object`);
        continue;
      }
      if (Object.keys(document).some(key => key !== kind)) fail(file, `unexpected document property for ${kind}`);
      if (!Array.isArray(document[kind])) {
        fail(file, `${kind} must be an array`);
        continue;
      }
      if (kind === 'formulas' && path.basename(file) === 'pricing.json') {
        try { pricingFormulas(document); } catch (error) { fail(file, error.message); }
      }
      for (const entry of document[kind]) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
          fail(file, `${kind} entry must be an object`);
          continue;
        }
        records.push(entry);
        const where = `${file} (${entry.id})`;
        const allowed = ['id', 'name', 'status', 'source',
          ...(kind === 'configurations' ? ['type', 'options', 'default', 'format', 'replaces', 'runtimeValues', 'policyKey', 'minimum', 'maximum', 'productApplicantOverrides', 'contentProperty', 'globalOnly'] : ['statement']),
          ...(['rules', 'workflows'].includes(kind) ? ['fields', 'templates', 'pages', 'steps', 'replaces'] : []),
          ...(kind === 'rules' ? ['uses', 'appliesTo'] : []),
          ...(kind === 'validations' ? ['check', 'level', 'message', 'code'] : []),
          ...(kind === 'formulas' ? ['authority', 'type', ...(formulaTypeKeys[entry.type] ?? [])] : [])];
        for (const key of Object.keys(entry)) if (!allowed.includes(key)) fail(where, `unexpected property ${key}`);
        if (typeof entry.id !== 'string' || !kebab.test(entry.id)) fail(where, 'invalid requirement id');
        if (ids.has(entry.id)) fail(where, `duplicate ${kind} id ${entry.id}`);
        ids.add(entry.id);
        if (allRequirementIds.has(entry.id)) fail(where, `duplicate requirement id ${entry.id}`);
        allRequirementIds.add(entry.id);
        for (const key of ['name', 'source', ...(kind === 'configurations' ? [] : ['statement'])]) {
          if (typeof entry[key] !== 'string' || !entry[key].trim()) fail(where, `${key} must be a non-empty string`);
        }
        if (entry.replaces !== undefined && (!Array.isArray(entry.replaces) || !entry.replaces.length || new Set(entry.replaces).size !== entry.replaces.length || entry.replaces.some(key => typeof key !== 'string' || !(kind === 'configurations' ? /^[a-zA-Z][a-zA-Z0-9.-]*$/.test(key) : kebab.test(key)) || key === entry.id))) fail(where, 'replaces must list distinct retired requirement IDs');
        if (!['draft', 'confirmed'].includes(entry.status)) fail(where, 'status must be draft or confirmed');
        if (['rules', 'workflows'].includes(kind)) { try { validateRuleTemplates(entry.templates); } catch (error) { fail(where, error.message); } }
        if (entry.appliesTo !== undefined && entry.appliesTo !== 'all-pages') fail(where, 'appliesTo must be all-pages');
        if (entry.pages !== undefined && (entry.appliesTo || !Array.isArray(entry.pages) || !entry.pages.length || new Set(entry.pages).size !== entry.pages.length || entry.pages.some(page => !pageIds.has(page)))) fail(where, 'pages must list distinct known pages for mapped behavior');
        if (['rules', 'workflows'].includes(kind) && /\b(prototype|storybook)\b/i.test(`${entry.name} ${entry.statement}`)) fail(where, 'System requirements must not contain project implementation commentary; keep it in project documentation');
        if (kind === 'configurations') {
          checkConfiguration({ entry, where, fail, kebab, fields });
        } else {
          if (['rules', 'workflows'].includes(kind) && Object.hasOwn(entry, 'fields')) {
            if (!Array.isArray(entry.fields) || !entry.fields.length) fail(where, 'fields must be a non-empty array');
            else {
              if (new Set(entry.fields).size !== entry.fields.length) fail(where, 'duplicate field reference');
              for (const id of entry.fields) if (!fields.has(id)) fail(where, `unknown field ${id}`);
            }
          }
          if (kind === 'formulas') {
            if (!['mock', 'requirement'].includes(entry.authority)) fail(where, 'authority must be mock or requirement');
            if (!Object.hasOwn(formulaTypeKeys, entry.type)) fail(where, `unknown formula type ${entry.type}`);
            if (entry.type === 'coverage-needs') checkCoverageNeedsFormula({ entry, where, fail, fields, lists, componentFields });
          }
          if (kind === 'validations' && entry.level !== undefined && !['field', 'page'].includes(entry.level)) fail(where, 'level must be field or page');
          if (kind === 'validations' && entry.code !== undefined && !errorCodes.has(entry.code)) fail(where, `unknown error code ${entry.code} (see global/validations/error-codes.json)`);
          if (kind === 'validations' && entry.message !== undefined) validationMessages.push([where, entry.message]);
          if (kind === 'validations' && !['required-fields', 'date-format', 'postal-code-format', 'field-definition', 'page-check', 'category-selection', 'product-selection'].includes(entry.check)) fail(where, `unknown validation check ${entry.check}`);
        }
      }
    }
  }

  const requirementMappings = new Map();
  const behaviorRecords = [...requirementRecords.get('rules'), ...requirementRecords.get('workflows')];
  const confirmedBehaviorIds = new Set(behaviorRecords.filter(record => record.status === 'confirmed').map(record => record.id));
  for (const { key, definition } of application.records.emailTemplates ?? []) {
    const where = `global/emails/templates.json#emailTemplates/${key}`;
    if (!confirmedBehaviorIds.has(definition.trigger?.rule) || !definition.trigger?.view) fail(where, 'Email needs a confirmed trigger and ordered path');
    const recipients = definition.recipientVariants ?? [definition.recipient];
    if (!recipients.includes(definition.recipient) || new Set(recipients).size !== recipients.length || recipients.some(recipient => !['Applicant', 'Advisor'].includes(recipient))) fail(where, 'Invalid email recipients');
    if (definition.supportComponent === 'site-support' && recipients.includes('Advisor')) {
      fail(where, 'Advisor emails must omit the Questions box');
    }
  }
  for (const { id, steps } of behaviorRecords) {
    if (steps === undefined) continue;
    if (!Array.isArray(steps) || !steps.length) {
      fail(id, 'steps must be a non-empty ordered list');
      continue;
    }
    for (const step of steps) {
      if (typeof step === 'string' && step.trim()) continue;
      if (!step || typeof step !== 'object' || Object.keys(step).length !== 1 || !confirmedBehaviorIds.has(step.reference) || step.reference === id) {
        fail(id, 'each step must contain text or reference another confirmed behavior');
      }
    }
  }
  const reusableRuleIds = new Set([...requirementRecords.get('rules').map(rule => rule.id), ...application.records.rules.map(rule => rule.key)]);
  for (const rule of requirementRecords.get('rules')) {
    if (rule.uses !== undefined && (!Array.isArray(rule.uses) || new Set(rule.uses).size !== rule.uses.length)) fail('global/rules', `${rule.id}: invalid shared rule references`);
    for (const reference of Array.isArray(rule.uses) ? rule.uses : []) if (!reusableRuleIds.has(reference)) fail('global/rules', `${rule.id}: unknown shared rule ${reference}`);
  }
  const requirementPageBindings = new Map();
  for (const file of list(`${root}/global/rules/applicability`)) {
    const mapping = read(file);
    if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping)) {
      fail(file, 'requirement mapping must be an object');
      continue;
    }
    const kinds = requirementKinds;
    for (const key of Object.keys(mapping)) if (!['component', 'pages', ...kinds].includes(key)) fail(file, `unexpected property ${key}`);
    if (!componentIds.has(mapping.component)) fail(file, `unknown component ${mapping.component}`);
    if (path.basename(file, '.json') !== mapping.component) fail(file, 'file name does not match the component id');
    if (requirementMappings.has(mapping.component)) fail(file, `duplicate requirement mapping for ${mapping.component}`);
    if (!kinds.some(kind => Object.hasOwn(mapping, kind))) fail(file, 'mapping must contain requirement references');
    if (Object.hasOwn(mapping, 'pages')) {
      if (!Array.isArray(mapping.pages) || !mapping.pages.length) fail(file, 'pages must be a non-empty array');
      else {
        const seenPages = new Set();
        for (const page of mapping.pages) {
          if (!pageIds.has(page)) fail(file, `unknown page ${page}`);
          if (seenPages.has(page)) fail(file, `duplicate page ${page}`);
          seenPages.add(page);
          const components = requirementPageBindings.get(page) ?? new Set();
          components.add(mapping.component);
          requirementPageBindings.set(page, components);
        }
      }
    }
    const bound = new Map();
    requirementMappings.set(mapping.component, bound);
    const availableFields = new Set([...reachableComponents([mapping.component])]
      .flatMap(component => (componentFields.get(component) ?? []).map(row => row.field)));
    const pageValidationFields = new Set((Array.isArray(mapping.pages) ? mapping.pages : []).flatMap(page => (mappings.get(page) ?? []).map(entry => entry.field)));
    for (const kind of kinds) {
      if (!Object.hasOwn(mapping, kind)) continue;
      if (!Array.isArray(mapping[kind])) {
        fail(file, `${kind} must be an array`);
        continue;
      }
      const seen = new Set();
      const bindings = [];
      bound.set(kind, bindings);
      for (const reference of mapping[kind]) {
        if (kind === 'validations' && (!reference || typeof reference !== 'object' || Array.isArray(reference))) {
          fail(file, 'validation binding must be an object');
          continue;
        }
        const id = kind === 'validations' ? reference.validation : reference;
        const record = requirementRecords.get(kind).find(entry => entry.id === id);
        if (typeof id !== 'string' || !record) fail(file, `unknown ${kind} reference ${id}`);
        const bindingKey = kind === 'validations' ? `${id}:${reference.trigger}` : id;
        if (seen.has(bindingKey)) fail(file, `duplicate ${kind} reference ${id}`);
        seen.add(bindingKey);
        let boundFields = Array.isArray(record?.fields) ? record.fields : [];
        if (kind === 'validations') {
          for (const key of Object.keys(reference)) if (!['validation', 'trigger', 'fields', 'scope'].includes(key)) fail(file, `unexpected validation binding property ${key}`);
          if (typeof reference.trigger !== 'string' || !kebab.test(reference.trigger)) fail(file, 'validation trigger must be a lowercase hyphenated event id');
          const hasFields = Object.hasOwn(reference, 'fields');
          const hasScope = Object.hasOwn(reference, 'scope');
          if (hasFields === hasScope) fail(file, 'validation binding must declare fields or scope, not both');
          if (hasScope && !['visible-fields', 'registered-fields', 'page', 'workflow', 'quote-entry-fields', 'applicable-quote-fields'].includes(reference.scope)) fail(file, `unknown validation scope ${reference.scope}`);
          if (hasFields && (!Array.isArray(reference.fields) || !reference.fields.length)) {
            fail(file, 'validation binding fields must be a non-empty array');
            continue;
          }
          boundFields = hasFields ? reference.fields : [];
          if (new Set(boundFields).size !== boundFields.length) fail(file, 'duplicate field reference');
        }
        for (const field of boundFields) {
          if (!fields.has(field)) fail(file, `unknown field ${field}`);
          else if (!availableFields.has(field) && !(kind === 'validations' && pageValidationFields.has(field))) {
            fail(file, `field ${field} is not mapped to component ${mapping.component} or a declared validation page`);
          }
        }
        if (record) bindings.push({ record, fields: boundFields,
          trigger: kind === 'validations' ? reference.trigger : undefined,
          scope: kind === 'validations' ? reference.scope : undefined });
      }
    }
  }

  return { requirementRecords, requirementMappings, requirementPageBindings, behaviorRecords, validationMessages };
}
