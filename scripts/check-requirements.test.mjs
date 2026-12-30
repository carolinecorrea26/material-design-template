// @vitest-environment node
import { test } from 'vitest';
import { readRequirementModules, readRequirementSource } from './requirement-source.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const script = path.resolve('scripts/check-requirements.mjs');

test('rejects global inventory conflicts across topic files', () => withRequirements(dir => {
  const global = path.join(dir, 'requirements/global');
  for (const [file, edit, error] of [
    ['content/bindings/home.json', doc => { doc.bindings[0].key = 'coverage.title'; }, /Duplicate content binding/],
    ['analytics/events/coverage/cart.json', doc => { doc.analyticsTags[0].pageId = 'home'; }, /Incorrect analytics page/],
    ['components/registrations/frame.json', doc => { doc.components[1].position = doc.components[0].position; }, /Missing or duplicate position: components/],
    ['configurations/defaults/review/fraud.json', doc => { doc.consent = {}; }, /Duplicate inventory entry/],
  ]) {
    const target = path.join(global, file);
    const original = fs.readFileSync(target, 'utf8');
    const document = JSON.parse(original);
    edit(document);
    fs.writeFileSync(target, JSON.stringify(document));
    const result = check(dir);
    assert.equal(result.status, 1);
    assert.match(result.output, error);
    fs.writeFileSync(target, original);
  }
}));

test('enrolls a Site by identity, independently of its optional field overrides', () => withRequirements(dir => {
  const root = path.join(dir, 'requirements');
  const fields = path.join(root, 'sites/asce/fields/overrides.json');
  fs.unlinkSync(fields);
  const source = readRequirementSource(root);
  assert.equal(source.siteApplication.asce.records.sites[0].key, 'asce');
  assert.deepEqual(source.fields.sites.asce, { fields: {} });
  fs.writeFileSync(fields, '{"fields":[]}');
  assert.match(check(dir).output, /Invalid site field overrides: sites\/asce\/fields\/overrides.json/);
  fs.unlinkSync(path.join(root, 'sites/asce/overview/site.json'));
  assert.match(check(dir).output, /Invalid Site identity: sites\/asce\/overview\/site.json/);
}));

test('rejects obsolete files and embedded product catalogs that would hide assignments', () => withRequirements(dir => {
  const site = path.join(dir, 'requirements/sites/ama');
  for (const file of ['global/products.json', 'sites/ama/application.json', 'sites/ama/decisions.json', 'sites/ama/coverage/old.json']) {
    const legacy = path.join(dir, 'requirements', file);
    fs.writeFileSync(legacy, '{}');
    const result = check(dir);
    assert.equal(result.status, 1);
    assert.ok(result.output.includes(`Unexpected module: ${file}`));
    fs.unlinkSync(legacy);
  }
  const products = path.join(site, 'coverage/products.json');
  const document = JSON.parse(fs.readFileSync(products, 'utf8'));
  fs.writeFileSync(products, JSON.stringify({ ...document, catalog: {} }));
  const result = check(dir);
  assert.equal(result.status, 1);
  assert.match(result.output, /Expected product modules under sites\/ama\/coverage\/products\//);
}));

test('rejects shared rules and configuration definitions in Site application assignments', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/sites/ama/configurations/invalid.json');
  for (const table of ['rules', 'configurationDefinitions']) {
    fs.writeFileSync(file, JSON.stringify({ [table]: [{ id: 'site-definition' }] }));
    const result = check(dir);
    assert.equal(result.status, 1);
    assert.match(result.output, new RegExp(`Application definitions belong to the global template: ${table}`));
  }
}));

test('rejects a dependent policy missing its applicability status', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/sites/avmalifetrustgrad/coverage/products/policies/li-10yr.json');
  const document = JSON.parse(fs.readFileSync(file, 'utf8'));
  const policy = document.configurationValues.find(row => row.configurationKey === 'template.li-10yr.reviewed-dependent-policy');
  const original = structuredClone(policy.value);
  for (const invalidate of [
    value => { delete value.provisional; },
    value => { value.rules[0].applicantKey = ['child']; },
    value => { value.rules[0].requires.mode = ['selected']; },
  ]) {
    policy.value = structuredClone(original);
    invalidate(policy.value);
    fs.writeFileSync(file, JSON.stringify(document));
    const result = check(dir);
    assert.equal(result.status, 1);
    assert.match(result.output, /Expected one valid dependent policy for li-10yr/);
  }
}));

test('accepts documented content usages and rejects unknown inventory keys', () => withRequirements(dir => {
  assert.equal(check(dir).status, 0);
  const file = path.join(dir, 'requirements/global/content/inventory/home.json');
  const inventory = JSON.parse(fs.readFileSync(file, 'utf8'));
  inventory.placements[0].keys.push('missing.inventory-key');
  fs.writeFileSync(file, JSON.stringify(inventory));
  const result = check(dir);
  assert.equal(result.status, 1);
  assert.match(result.output, /content\/inventory\/: content missing\.inventory-key does not exist/);
}));

test('Review fields remain global including required acknowledgements and optional identity defaults', () => withRequirements(dir => {
  const pageFile = path.join(dir, 'requirements/sites/asce/pages/review.json');
  const fieldsFile = path.join(dir, 'requirements/sites/asce/fields/overrides.json');
  const page = JSON.parse(fs.readFileSync(pageFile, 'utf8'));
  const fields = JSON.parse(fs.readFileSync(fieldsFile, 'utf8'));
  for (const id of ['review-consent', 'dividend-first-name']) {
    fs.writeFileSync(pageFile, JSON.stringify({ ...page, hide: [id] }));
    assert.match(check(dir).output, /Required mapped field cannot be hidden/);
  }
  fs.writeFileSync(pageFile, JSON.stringify(page));
  for (const [id, override, error] of [
    ['review-consent', { required: false }, /Required mapped field cannot be optional/],
    ['review-consent', { label: 'Different consent' }, /Fixed mapped field property/],
    ['dividend-first-name', { required: true }, /Fixed mapped field property/],
    ['dividend-birth-date', { label: 'Different date' }, /Fixed mapped field property/],
  ]) {
    fs.writeFileSync(fieldsFile, JSON.stringify({ ...fields, fields: { ...fields.fields, [id]: override } }));
    assert.match(check(dir).output, error);
  }
}));

test('Profile keeps physician and questionnaire fields global and preserves personal controls and carrier labels', () => withRequirements(dir => {
  const pageFile = path.join(dir, 'requirements/sites/asce/pages/profile.json');
  const fieldsFile = path.join(dir, 'requirements/sites/asce/fields/overrides.json');
  const page = JSON.parse(fs.readFileSync(pageFile, 'utf8'));
  const fields = JSON.parse(fs.readFileSync(fieldsFile, 'utf8'));
  fs.writeFileSync(pageFile, JSON.stringify({ ...page, hide: ['has-drivers-license'], configurations: { 'physician-information': false } }));
  fs.writeFileSync(fieldsFile, JSON.stringify({ ...fields, fields: { ...fields.fields, 'height-feet': { required: false }, 'di-company-name': { label: 'Carrier name' } } }));
  assert.equal(check(dir).status, 0);
  for (const id of ['has-other-life-insurance', 'total-net-worth', 'di-company-name', 'physician-phone']) {
    fs.writeFileSync(pageFile, JSON.stringify({ ...page, hide: [id] }));
    assert.match(check(dir).output, /Required mapped field cannot be hidden/);
  }
  fs.writeFileSync(pageFile, JSON.stringify(page));
  for (const [id, override, error] of [
    ['has-disability-insurance', { required: false }, /Fixed mapped field property/],
    ['is-self-employed', { label: 'Different question' }, /Fixed mapped field property/],
    ['di-company-name', { required: false }, /Required mapped field cannot be optional/],
    ['social-security-number', { format: 'digits' }, /Fixed mapped field property/],
    ['physician-first-name', { label: 'Different physician question' }, /Fixed mapped field property/],
    ['physician-phone', { required: true }, /Fixed mapped field property/],
  ]) {
    fs.writeFileSync(fieldsFile, JSON.stringify({ ...fields, fields: { ...fields.fields, [id]: override } }));
    assert.match(check(dir).output, error);
  }
}));

test('Contact preserves core owner collection and formats while allowing conditional overrides', () => withRequirements(dir => {
  const pageFile = path.join(dir, 'requirements/sites/asce/pages/contact.json');
  const fieldsFile = path.join(dir, 'requirements/sites/asce/fields/overrides.json');
  const page = JSON.parse(fs.readFileSync(pageFile, 'utf8'));
  const fields = JSON.parse(fs.readFileSync(fieldsFile, 'utf8'));
  fs.writeFileSync(pageFile, JSON.stringify({ ...page, hide: ['business-address-same-as-home', 'email'] }));
  fs.writeFileSync(fieldsFile, JSON.stringify({ ...fields, fields: { ...fields.fields, 'business-name': { required: false }, city: { label: 'Locality' } } }));
  assert.equal(check(dir).status, 0);
  fs.writeFileSync(pageFile, JSON.stringify({ ...page, hide: ['street-address'] }));
  assert.match(check(dir).output, /Required mapped field cannot be hidden/);
  fs.writeFileSync(pageFile, JSON.stringify(page));
  for (const [id, override, error] of [
    ['city', { required: false }, /Required mapped field cannot be optional/],
    ['business-zip-code', { format: 'digits' }, /Fixed mapped field property/],
  ]) {
    fs.writeFileSync(fieldsFile, JSON.stringify({ ...fields, fields: { ...fields.fields, [id]: override } }));
    assert.match(check(dir).output, error);
  }
}));

test('Beneficiary core collection and structural choices stay global', () => withRequirements(dir => {
  const pageFile = path.join(dir, 'requirements/sites/asce/pages/beneficiary.json');
  const fieldsFile = path.join(dir, 'requirements/sites/asce/fields/overrides.json');
  const page = JSON.parse(fs.readFileSync(pageFile, 'utf8'));
  const fields = JSON.parse(fs.readFileSync(fieldsFile, 'utf8'));
  fs.writeFileSync(pageFile, JSON.stringify({ ...page, hide: ['beneficiary-share'] }));
  assert.match(check(dir).output, /Required mapped field cannot be hidden/);
  fs.writeFileSync(pageFile, JSON.stringify(page));
  for (const [id, override, error] of [
    ['beneficiary-trust-date', { required: false }, /Required mapped field cannot be optional/],
    ['beneficiary-information-opt-in', { options: ['yes'] }, /Fixed mapped field property/],
  ]) {
    fs.writeFileSync(fieldsFile, JSON.stringify({ ...fields, fields: { ...fields.fields, [id]: override } }));
    assert.match(check(dir).output, error);
  }
}));

test('global application retirements cannot retain active rules or configurations', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/global/application.json');
  const original = JSON.parse(fs.readFileSync(file, 'utf8'));
  const rulesFile = path.join(dir, 'requirements/global/rules/records/routing.json');
  const rules = JSON.parse(fs.readFileSync(rulesFile, 'utf8'));
  const rule = { id: 'rule-retired-test', key: 'rule-retired-test' };
  fs.writeFileSync(file, JSON.stringify({ ...original, retiredRuleKeys: [rule.key] }));
  fs.writeFileSync(rulesFile, JSON.stringify({ ...rules, rules: [...rules.rules, rule] }));
  assert.match(check(dir).output, /Active retired application definition/);
  fs.writeFileSync(file, JSON.stringify(original));
  fs.writeFileSync(rulesFile, JSON.stringify(rules));
  const definitionsFile = path.join(dir, 'requirements/global/configurations/definitions/coverage.json');
  const definitions = JSON.parse(fs.readFileSync(definitionsFile, 'utf8'));
  const configuration = { id: 'retired-test', key: 'retired-test', definition: { path: ['coverages', 'allCategoriesExpanded'] } };
  fs.writeFileSync(definitionsFile, JSON.stringify({ configurationDefinitions: [...definitions.configurationDefinitions, configuration] }));
  assert.match(check(dir).output, /Active retired application definition/);
}));

test('Coverage assignments require a product/applicant-capable configuration definition', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/sites/asce/coverage/assignments.json');
  const document = JSON.parse(fs.readFileSync(file, 'utf8'));
  document.assignments[0] = { ...document.assignments[0], configuration: 'saved-application-retention-days', value: 10 };
  fs.writeFileSync(file, JSON.stringify(document));
  assert.match(check(dir).output, /does not support product\/applicant overrides/);
}));

test('Eligibility fixes member collection and validates person-scoped dependent participation', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/sites/asce/pages/eligibility.json');
  const original = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, JSON.stringify({ ...original, fieldParticipation: { spouse: { hide: ['birth-date'] }, child: { include: ['active-military'], hide: ['gender'] } } }));
  assert.equal(check(dir).status, 0);
  for (const [fieldParticipation, error] of [
    [{ self: { hide: ['birth-date'] } }, /Required mapped field cannot be hidden/],
    [{ spouse: { include: ['active-military'] } }, /Invalid scoped field participation/],
    [{ child: { hide: ['unknown'] } }, /Invalid scoped field participation/],
  ]) {
    fs.writeFileSync(file, JSON.stringify({ ...original, fieldParticipation }));
    assert.match(check(dir).output, error);
  }
}));

test('Membership configuration boundaries reject hidden core fields, relaxed contact validation and reordered entry', () => withRequirements(dir => {
  const pageFile = path.join(dir, 'requirements/sites/asce/pages/membership.json');
  const fieldsFile = path.join(dir, 'requirements/sites/asce/fields/overrides.json');
  const page = JSON.parse(fs.readFileSync(pageFile, 'utf8'));
  const fields = JSON.parse(fs.readFileSync(fieldsFile, 'utf8'));
  for (const [assignment, message] of [
    [{ hide: ['email'] }, /Required mapped field cannot be hidden/],
    [{ requirement: 'none' }, /Page participation is not configurable/],
    [{ position: 2 }, /Page order is global/],
  ]) {
    fs.writeFileSync(pageFile, JSON.stringify({ ...page, ...assignment }));
    assert.match(check(dir).output, message);
  }
  fs.writeFileSync(pageFile, JSON.stringify(page));
  for (const [override, message] of [
    [{ required: false }, /Required mapped field cannot be optional/],
    [{ format: 'digits' }, /Fixed mapped field property/],
  ]) {
    fs.writeFileSync(fieldsFile, JSON.stringify({ ...fields, fields: { ...fields.fields, email: override } }));
    assert.match(check(dir).output, message);
  }
  fs.writeFileSync(fieldsFile, JSON.stringify(fields));
  const coverageFile = path.join(dir, 'requirements/sites/asce/pages/coverage.json');
  const coverage = JSON.parse(fs.readFileSync(coverageFile, 'utf8'));
  fs.writeFileSync(coverageFile, JSON.stringify({ ...coverage, position: 0 }));
  assert.match(check(dir).output, /Page order is global/);
}));

test('Eligibility validates ordered composition, dialog fixtures and lookup-field references', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/global/pages/definitions/eligibility.json');
  const page = JSON.parse(fs.readFileSync(file, 'utf8'));
  const invalid = structuredClone(page);
  invalid.surfaces.verificationQuestions.definition.fields[0].fieldKey = 'sq-unknown';
  fs.writeFileSync(file, JSON.stringify(invalid));
  assert.match(check(dir).output, /unmapped dialog field sq-unknown/);
  fs.writeFileSync(file, JSON.stringify(page));
  const mappingFile = path.join(dir, 'requirements/global/pages/sections/eligibility.json');
  const order = JSON.parse(fs.readFileSync(mappingFile, 'utf8'));
  fs.writeFileSync(mappingFile, JSON.stringify({ ...order, sections: ['self', 'spouse'] }));
  assert.match(check(dir).output, /Invalid fresh-start section order: eligibility/);
  fs.writeFileSync(mappingFile, JSON.stringify(order));
  const configFile = path.join(dir, 'requirements/global/configurations/settings/people.json');
  const definitions = JSON.parse(fs.readFileSync(configFile, 'utf8'));
  definitions.configurations.find(row => row.id === 'tpa-lookup-fields').default = ['unknown-field'];
  fs.writeFileSync(configFile, JSON.stringify(definitions));
  assert.match(check(dir).output, /invalid field-id default/);
}));

test('nested Membership composition and conditional content reject incomplete source contracts', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/global/pages/definitions/membership.json');
  const page = JSON.parse(fs.readFileSync(file, 'utf8'));
  const invalid = structuredClone(page);
  invalid.components[0].components.find(component => component.type === 'FieldGroup').components[1].fields.push('unmapped-field');
  fs.writeFileSync(file, JSON.stringify(invalid));
  assert.match(check(dir).output, /unmapped layout field unmapped-field/);
  page.shownWhen.sections['follow-up'].outcome = [];
  fs.writeFileSync(file, JSON.stringify(page));
  assert.match(check(dir).output, /Invalid fresh-start outcome condition/);
  const homeFile = path.join(dir, 'requirements/global/pages/definitions/home.json');
  const home = JSON.parse(fs.readFileSync(homeFile, 'utf8'));
  home.contentSlots['home.landing-notice'].requiredWhen.properties = ['unknown'];
  fs.writeFileSync(homeFile, JSON.stringify(home));
  assert.match(check(dir).output, /invalid conditional content requirement/);
}));

test('Home composition, tool placement and assets use validated fresh-start records', () => withRequirements(dir => {
  fs.cpSync('public/images/heroes', path.join(dir, 'public/images/heroes'), { recursive: true });
  fs.copyFileSync('public/logo.svg', path.join(dir, 'public/logo.svg'));
  const baseline = check(dir).output;
  assert.doesNotMatch(baseline, /image must use an asset from|image asset does not exist/);
  const file = path.join(dir, 'requirements/global/pages/definitions/home.json');
  const page = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, JSON.stringify({ ...page, layout: { ...page.layout, sectionOrder: 'missing' } }));
  assert.match(check(dir).output, /Invalid fresh-start section order/);
  fs.writeFileSync(file, JSON.stringify(page));
  const contentFile = path.join(dir, 'requirements/global/content/wording/home.json');
  const content = JSON.parse(fs.readFileSync(contentFile, 'utf8'));
  content['home.hero.image'].src = '/images/heroes/missing.svg';
  fs.writeFileSync(contentFile, JSON.stringify(content));
  assert.match(check(dir).output, /image asset does not exist: \/images\/heroes\/missing.svg/);
  content['home.hero.image'].src = '/client/asce/hero.png';
  fs.writeFileSync(contentFile, JSON.stringify(content));
  assert.match(check(dir).output, /image must use an asset from \/images\/heroes\//);
  content['home.hero.image'].src = '/images/heroes/family-at-home.png';
  fs.writeFileSync(contentFile, JSON.stringify(content));
  page.surfaces.quoteInputs.definition.fields.push({ fieldKey: 'member-id', valueKey: 'member-id' });
  fs.writeFileSync(file, JSON.stringify(page));
  assert.match(check(dir).output, /unmapped dialog field member-id/);
}));

test('global presentation lists reject unknown category codes and invalid or duplicate product IDs', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/global/configurations/settings/product-presentation.json');
  const original = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const [id, value, message] of [
    ['category-order', ['UNKNOWN'], /invalid category-code default/],
    ['product-order', ['li-term', 'li-term'], /duplicate product-id/],
    ['product-order', ['not a product ID'], /invalid product-id default/],
  ]) {
    const document = structuredClone(original);
    document.configurations.find(row => row.id === id).default = value;
    fs.writeFileSync(file, JSON.stringify(document));
    const result = check(dir);
    assert.notEqual(result.status, 0);
    assert.match(result.output, message);
  }
}));

test('Coverage policies reject invalid shared maxima and malformed residency', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/sites/asce/coverage/policies.json');
  const original = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const edit of [
    policy => { policy.lifeMaximum.maximum = 0; },
    policy => { policy.lifeMaximum.products.push(policy.lifeMaximum.products[0]); },
    policy => { policy.residency['di-ltd'].allowedJurisdictions = ['not-a-jurisdiction']; },
  ]) {
    const policy = structuredClone(original);
    edit(policy);
    fs.writeFileSync(file, JSON.stringify(policy));
    const result = check(dir);
    assert.notEqual(result.status, 0);
    assert.match(result.output, /Invalid coverage policies/);
  }
}));

test('reviewed layouts and consumer bindings reject stale or ambiguous sources', () => withRequirements(dir => {
  const pageFile = path.join(dir, 'requirements/global/pages/definitions/coverage.json');
  const page = JSON.parse(fs.readFileSync(pageFile, 'utf8'));
  page.layout.sections['self-work'].fields.push('not-a-mapped-field', 'hours-worked-per-week');
  page.controls.push('not-a-mapped-control');
  fs.writeFileSync(pageFile, JSON.stringify(page));
  const bindingFile = path.join(dir, 'requirements/global/content/bindings/coverage.json');
  const bindings = JSON.parse(fs.readFileSync(bindingFile, 'utf8'));
  bindings.bindings.find(row => row.key === 'coverage.title').target = bindings.bindings.find(row => row.key === 'coverage.subhead').target;
  fs.writeFileSync(bindingFile, JSON.stringify(bindings));
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /unmapped layout field not-a-mapped-field/);
  assert.match(result.output, /unmapped page control not-a-mapped-control/);
  assert.match(result.output, /duplicate layout field self:hours-worked-per-week/);
  assert.match(result.output, /duplicate consumer path/);
}));

function editRequirement(dir, kind, name, edit) {
  const file = path.join(dir, 'requirements/global', { configurations: 'configurations/settings', formulas: 'coverage/formulas', workflows: 'flows/workflows', validations: 'validations/checks', presentation: 'configurations/presentation' }[kind] ?? kind, `${name}.json`);
  const document = JSON.parse(fs.readFileSync(file, 'utf8'));
  edit(document);
  fs.writeFileSync(file, JSON.stringify(document));
}

test('Home review includes fresh-start settings, rules and validations with their status', () => withRequirements(dir => {
  const result = check(dir, '--page', 'home');
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /home-variant \[confirmed\]/);
  assert.match(result.output, /home-quote-entry-handoff \[confirmed\]/);
  assert.match(result.output, /date-value-format \[confirmed\]/);
  assert.match(result.output, /Age eligibility is a separate business check/);
}));

test('configuration defaults and options are checked', () => withRequirements(dir => {
  editRequirement(dir, 'configurations', 'presentation', document => {
    document.configurations[0].default = 'missing-variant';
    document.configurations[0].options.push('default');
  });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /default must be an authored option/);
  assert.match(result.output, /duplicate configuration option/);
}));

test('fresh-start references, review status and evidence are checked', () => withRequirements(dir => {
  editRequirement(dir, 'rules', 'address', document => {
    const entry = document.rules[0];
    entry.page = 'missing-page';
    entry.component = 'missing-component';
    entry.fields = ['missing-field', 'missing-field'];
    entry.status = 'approved';
    entry.source = '';
  });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  for (const message of [/unexpected property page/, /unexpected property component/,
    /unknown field missing-field/, /duplicate field reference/, /status must be draft or confirmed/,
    /source must be a non-empty string/]) assert.match(result.output, message);
}));

test('validation records reject duplicates, unknown checks and extra required settings', () => withRequirements(dir => {
  editRequirement(dir, 'validations', 'fields', document => {
    document.validations[0].check = 'unknown-check';
    document.validations[0].required = true;
    document.validations.push({ ...document.validations[0] });
  });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /duplicate validations id required-fields/);
  assert.match(result.output, /unknown validation check unknown-check/);
  assert.match(result.output, /unexpected property required/);
}));

test('fresh-start documents reject malformed record arrays and entries', () => withRequirements(dir => {
  editRequirement(dir, 'configurations', 'presentation', document => { document.configurations = null; });
  editRequirement(dir, 'rules', 'address', document => { document.rules = [null]; });
  editRequirement(dir, 'validations', 'fields', document => {
    document.validations[0].fields = 'birth-date';
    document.validations[0].statement = '';
  });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /configurations must be an array/);
  assert.match(result.output, /rules entry must be an object/);
  assert.match(result.output, /unexpected property fields/);
  assert.match(result.output, /statement must be a non-empty string/);
}));

function editRequirementMapping(dir, component, edit) {
  const file = path.join(dir, 'requirements/global/rules/applicability', `${component}.json`);
  const mapping = JSON.parse(fs.readFileSync(file, 'utf8'));
  edit(mapping);
  fs.writeFileSync(file, JSON.stringify(mapping));
}

test('one shared address rule is reviewed from Home and Eligibility without duplication', () => withRequirements(dir => {
  for (const page of ['home', 'eligibility']) {
    const result = check(dir, '--page', page);
    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /state-province-from-postal-code \[confirmed\]/);
    if (page === 'eligibility') {
      assert.doesNotMatch(result.output, /home-quote-entry-handoff/);
      assert.match(result.output, /page-validation-callback \[confirmed\]/);
    }
  }
  const homeRules = JSON.parse(fs.readFileSync(path.join(dir, 'requirements/global/rules/home.json'), 'utf8')).rules;
  assert.equal(homeRules.some(rule => rule.id === 'state-province-from-postal-code'), false);
}));

test('definitions need no page or component and validation fields belong to mappings', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/global/validations/checks/dates.json');
  const entry = JSON.parse(fs.readFileSync(file, 'utf8')).validations[0];
  for (const key of ['page', 'component', 'fields']) assert.equal(Object.hasOwn(entry, key), false);
  const result = check(dir, '--page', 'home');
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /date-value-format \[confirmed\][^\n]*\[home\]\n      fields: birth-date/);
  assert.match(result.output, /trigger: get-quote/);
}));

test('requirement mappings reject unknown references and duplicate bindings', () => withRequirements(dir => {
  editRequirementMapping(dir, 'home', mapping => {
    mapping.configurations.push('missing-setting', 'home-variant');
    mapping.rules.push('missing-rule');
    mapping.validations.push({ validation: 'missing-check', fields: ['birth-date'] });
  });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  for (const message of [/unknown configurations reference missing-setting/,
    /duplicate configurations reference home-variant/, /unknown rules reference missing-rule/,
    /unknown validations reference missing-check/]) assert.match(result.output, message);
}));

test('validation mappings reject unknown or unrelated fields and malformed bindings', () => withRequirements(dir => {
  editRequirementMapping(dir, 'home', mapping => {
    mapping.validations = [
      { validation: 'required-fields', fields: ['missing-field', 'email', 'email'], required: true },
      { validation: 'date-value-format', fields: [] },
      null,
    ];
  });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  for (const message of [/unknown field missing-field/, /field email is not mapped to component home/,
    /duplicate field reference/, /unexpected validation binding property required/,
    /validation binding fields must be a non-empty array/, /validation binding must be an object/,
    /validation trigger must be a lowercase hyphenated event id/]) assert.match(result.output, message);
}));

test('requirement mapping identity and list shapes are checked', () => withRequirements(dir => {
  editRequirementMapping(dir, 'home', mapping => {
    mapping.component = 'missing-component';
    mapping.page = 'home';
    mapping.rules = null;
  });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  for (const message of [/unknown component missing-component/, /file name does not match the component id/,
    /unexpected property page/, /rules must be an array/]) assert.match(result.output, message);
}));

test('duplicate definitions are rejected across subject files', () => withRequirements(dir => {
  editRequirement(dir, 'rules', 'coverage', document => {
    document.rules.push({
      id: 'state-province-from-postal-code', name: 'Duplicate', status: 'draft',
      statement: 'Duplicate definition.', source: 'test',
    });
  });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /duplicate rules id state-province-from-postal-code/);
}));

test('quoting requirements expand through the Home component reference only (CHG-003)', () => withRequirements(dir => {
  const membership = check(dir, '--page', 'membership');
  assert.equal(membership.status, 0, membership.output);
  assert.doesNotMatch(membership.output, /\[quote-calculator\]/);
  for (const page of ['home']) {
    const result = check(dir, '--page', page);
    assert.equal(result.status, 0, result.output);
    for (const id of ['coverage-question-participation', 'estimated-rate-states', 'quote-apply-carry-forward']) {
      assert.match(result.output, new RegExp(`${id} \\[confirmed\\][^\\n]*\\[quote-calculator\\]`));
    }
    assert.match(result.output, /estimated-rate-frequency-toggle \[draft\]/);
    assert.match(result.output, /default: false/);
    assert.match(result.output, /scope: visible-fields/);
    assert.match(result.output, /trigger: apply/);
  }
}));

test('quote mappings include applicant tobacco follow-ups and riders without dependent fields', () => withRequirements(dir => {
  const mapping = JSON.parse(fs.readFileSync(path.join(dir, 'requirements/global/fields/placements/components/quote-calculator.json'), 'utf8'));
  for (const id of ['tobacco-last-used', 'tobacco-products', 'rider', 'rider-amount']) {
    assert.deepEqual(mapping.fields.find(field => field.field === id)?.people, ['self']);
  }
  assert.ok(mapping.fields.every(field => field.people.every(person => person === 'self')));
  const coverage = JSON.parse(fs.readFileSync(path.join(dir, 'requirements/global/fields/placements/pages/coverage.json'), 'utf8'));
  for (const id of ['tobacco-last-used', 'tobacco-products']) {
    assert.deepEqual(coverage.fields.find(field => field.field === id)?.people, ['self', 'spouse']);
  }
  for (const page of ['home']) {
    const result = check(dir, '--page', page);
    assert.equal(result.status, 0, result.output);
    for (const id of ['tobacco-last-used', 'tobacco-products', 'rider', 'rider-amount']) {
      assert.match(result.output, new RegExp(`${id}\\s+[^\\n]*self\\s+\\[quote-calculator\\]`));
    }
  }
}));

test('confirmed product selection validation applies on quote Apply', () => withRequirements(dir => {
  const validations = JSON.parse(fs.readFileSync(path.join(dir, 'requirements/global/validations/checks/quoting.json'), 'utf8')).validations;
  assert.deepEqual(validations.find(entry => entry.id === 'quote-apply-answers'), {
    id: 'quote-apply-answers', name: 'Correct the applicable quote answers before Apply', status: 'confirmed',
    check: 'page-check', level: 'page', message: 'home.quote.please-correct-the-quote-answers-before-applying',
    statement: 'On Apply, validate the visible quote answers before checking the selected estimates. Preserve invalid answers and keep the drawer open.',
    source: 'src/app/workflows/QuoteCalculator.tsx',
  });
  for (const page of ['home']) {
    const result = check(dir, '--page', page);
    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /quote-apply-answers \[confirmed\][^\n]*\[quote-calculator\]\n\s+trigger: apply\n\s+scope: workflow/);
    assert.match(result.output, /coverage-product-election \[confirmed\][^\n]*\[quote-calculator\]\n\s+trigger: apply\n\s+scope: workflow/);
    assert.match(result.output, /field-definition-checks \[confirmed\][^\n]*\[quote-calculator\]\n\s+trigger: apply\n\s+scope: applicable-quote-fields/);
  }
}));

test('validation bindings allow distinct triggers but reject duplicate triggers', () => withRequirements(dir => {
  editRequirementMapping(dir, 'quote-calculator', mapping => {
    mapping.validations.push({ validation: 'field-definition-checks', trigger: 'apply', scope: 'visible-fields' });
  });
  assert.match(check(dir).output, /duplicate validations reference field-definition-checks/);
}));

test('shared Next requirements are mapped once across form pages and not Home', () => withRequirements(dir => {
  for (const page of ['membership', 'eligibility', 'payment', 'docusign']) {
    const result = check(dir, '--page', page);
    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /form-next-save \[confirmed\][^\n]*\[form-route-page\]/);
    assert.match(result.output, /form-next-transition \[confirmed\][^\n]*\[form-route-page\]/);
    assert.match(result.output, /scope: registered-fields/);
    assert.match(result.output, /scope: page/);
    assert.match(result.output, /Validate registered fields first/);
  }
  const home = check(dir, '--page', 'home');
  assert.equal(home.status, 0, home.output);
  assert.doesNotMatch(home.output, /form-next-save/);
  const receipt = check(dir, '--page', 'receipt');
  assert.equal(receipt.status, 0, receipt.output);
  assert.doesNotMatch(receipt.output, /form-next-transition \[confirmed\]/);
}));

test('shared form applicability rejects unknown, duplicate and empty page lists', () => withRequirements(dir => {
  editRequirementMapping(dir, 'form-route-page', mapping => { mapping.pages = ['membership', 'membership', 'missing-page']; });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /duplicate page membership/);
  assert.match(result.output, /unknown page missing-page/);
  editRequirementMapping(dir, 'form-route-page', mapping => { mapping.pages = []; });
  assert.match(check(dir).output, /pages must be a non-empty array/);
}));

test('validation scopes reject unknown and ambiguous bindings', () => withRequirements(dir => {
  editRequirementMapping(dir, 'form-route-page', mapping => {
    mapping.validations[0].scope = 'all-data';
    mapping.validations[0].fields = ['birth-date'];
    delete mapping.validations[1].scope;
  });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /unknown validation scope all-data/);
  assert.match(result.output, /validation binding must declare fields or scope, not both/);
}));

test('boolean configurations reject string defaults and enum options', () => withRequirements(dir => {
  editRequirement(dir, 'configurations', 'quoting', document => {
    document.configurations[1].default = 'false';
    document.configurations[1].options = ['true', 'false'];
  });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /boolean default must be true or false/);
  assert.match(result.output, /boolean configuration must not declare options/);
}));

test('eligible-state settings are reusable across application and quote entry', () => withRequirements(dir => {
  for (const page of ['home', 'eligibility', 'contact']) {
    const result = check(dir, '--page', page);
    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /eligible-states-only \[confirmed\]/);
    assert.match(result.output, /eligible-states \[confirmed\]/);
    assert.match(result.output, /eligible-state-options \[confirmed\]/);
    assert.match(result.output, /filtered by eligible state codes/);
  }
}));

test('Coverage references shared quoting policies without calculator-only behavior', () => withRequirements(dir => {
  const result = check(dir, '--page', 'coverage');
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /coverage-page-stages \[confirmed\][^\n]*\[coverage\]/);
  for (const id of ['coverage-category-availability', 'coverage-question-participation', 'coverage-product-reveal', 'coverage-product-selection', 'estimated-rate-states', 'coverage-selection-policy', 'estimated-rate-frequency']) {
    assert.match(result.output, new RegExp(`${id} \\[${id === 'estimated-rate-frequency' ? 'draft' : 'confirmed'}\\][^\\n]*\\[coverage\\]`));
  }
  for (const id of ['calculator-question-and-reveal-details', 'quote-apply-carry-forward', 'home-quote-entry-handoff']) {
    assert.doesNotMatch(result.output, new RegExp(id));
  }
}));

test('Membership no longer offers the quote calculator (CHG-003)', () => withRequirements(dir => {
  for (const kind of ['fields/placements/components', 'rules/applicability']) {
    assert.equal(fs.existsSync(path.join(dir, `requirements/global/${kind}/membership-quote-helper.json`)), false);
  }
  const navigation = JSON.parse(fs.readFileSync(path.join(dir, 'requirements/global/flows/workflows/navigation.json'), 'utf8')).workflows;
  assert.equal(navigation.some(rule => rule.id === 'membership-estimate-helper'), false);
  const result = check(dir, '--page', 'membership');
  assert.equal(result.status, 0, result.output);
  assert.doesNotMatch(result.output, /quote-calculator|membership-quote-helper|zip-postal-code/);
}));

test('shared quoting definitions are classified and mapped separately from quote workflows', () => withRequirements(dir => {
  const rules = JSON.parse(fs.readFileSync(path.join(dir, 'requirements/global/rules/coverage.json'), 'utf8')).rules;
  const application = JSON.parse(fs.readFileSync(path.join(dir, 'requirements/global/application.json'), 'utf8'));
  const { records } = readRequirementModules(path.join(dir, 'requirements')).application;
  const retired = 'rule-home-quote-tool-apply-initializes-the-application';
  assert.ok(application.retiredRuleKeys.includes(retired));
  assert.ok(records.rules.every(rule => rule.key !== retired));
  for (const table of ['ruleAssignments', 'ruleActions']) assert.ok(records[table].every(row => row.ruleKey !== retired));
  const quoteWorkflows = JSON.parse(fs.readFileSync(path.join(dir, 'requirements/global/flows/workflows/quoting.json'), 'utf8')).workflows;
  assert.deepEqual(quoteWorkflows.map(rule => rule.id), [
    'home-quote-entry-handoff', 'quote-estimate-path', 'quote-apply-carry-forward',
  ]);
  assert.equal(quoteWorkflows[0].status, 'confirmed');
  assert.ok(quoteWorkflows[0].replaces.includes('quote-entry-open-calculator'));
  assert.ok(quoteWorkflows.slice(1).every(entry => entry.status === 'confirmed'));
  assert.match(quoteWorkflows[2].steps[1], /tobacco answers, products, amounts, benefit and waiting periods, and riders/);
  assert.deepEqual(quoteWorkflows[2].steps[2], { reference: 'reset-application-draft' });
  const core = ['coverage-category-availability', 'coverage-question-participation', 'coverage-selection-policy'];
  assert.equal(rules.some(rule => rule.id.startsWith('quote-')), false);
  for (const id of core) {
    const rule = rules.find(entry => entry.id === id);
    assert.ok(rule, id);
    assert.match(rule.statement, /configured|policy|product|category/i);
  }
  for (const component of ['coverage', 'quote-calculator']) {
    const mapping = JSON.parse(fs.readFileSync(path.join(dir, 'requirements/global/rules/applicability', `${component}.json`), 'utf8'));
    assert.deepEqual(mapping.rules.filter(id => core.includes(id)).sort(), [...core].sort());
    assert.deepEqual(mapping.workflows.filter(id => id.startsWith('coverage-')).sort(),
      component === 'coverage' ? ['coverage-application-next-checks', 'coverage-page-stages', 'coverage-product-reveal', 'coverage-product-selection'] : ['coverage-product-reveal', 'coverage-product-selection']);
    assert.ok(mapping.presentation.includes('estimated-rate-states'));
  }
  assert.equal(rules.some(entry => ['quote-rate-presentation', 'calculator-question-and-reveal-details'].includes(entry.id)), false);
  const result = check(dir);
  assert.equal(result.status, 0, result.output);
}));

test('new classifications reject wrong references, duplicates and invalid workflow fields', () => withRequirements(dir => {
  editRequirementMapping(dir, 'coverage', mapping => {
    mapping.rules.push('estimated-rate-states');
    mapping.presentation.push('estimated-rate-states', 'missing-display');
    mapping.workflows.push('missing-workflow');
  });
  editRequirement(dir, 'workflows', 'quoting', document => {
    document.workflows[0].fields = ['missing-field', 'missing-field'];
  });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  for (const message of [/unknown rules reference estimated-rate-states/,
    /duplicate presentation reference estimated-rate-states/, /unknown presentation reference missing-display/,
    /unknown workflows reference missing-workflow/, /unknown field missing-field/, /duplicate field reference/]) {
    assert.match(result.output, message);
  }
}));

test('requirement IDs cannot be duplicated across classifications', () => withRequirements(dir => {
  editRequirement(dir, 'presentation', 'coverage', document => {
    document.presentation[0].id = 'coverage-question-participation';
  });
  assert.match(check(dir).output, /duplicate requirement id coverage-question-participation/);
}));

test('state-code configurations reject invalid and duplicate codes', () => withRequirements(dir => {
  editRequirement(dir, 'configurations', 'address', document => {
    document.configurations[1].default = ['NY', 'ny', 'US-NY'];
  });
  assert.match(check(dir).output, /state-code default must be an array of two-letter uppercase codes/);
  editRequirement(dir, 'configurations', 'address', document => {
    document.configurations[1].default = ['NY', 'NY'];
    document.configurations[1].options = ['NY'];
  });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /duplicate state code/);
  assert.match(result.output, /string-list configuration must not declare options/);
}));

test('state-code configurations allow an unassigned list but reject invalid types and formats', () => withRequirements(dir => {
  let result = check(dir);
  assert.equal(result.status, 0, result.output);
  editRequirement(dir, 'configurations', 'address', document => {
    document.configurations[1].default = 'NY';
    document.configurations[1].format = 'unknown';
    document.configurations[0].format = 'state-code';
  });
  result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /state-code default must be an array/);
  assert.match(result.output, /string-list format must be state-code/);
  assert.match(result.output, /format is only supported on string-list configurations/);
}));

function withRequirements(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'requirements-check-'));
  try {
    fs.cpSync('requirements', path.join(dir, 'requirements'), { recursive: true });
    run(dir);
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
}

function check(dir, ...args) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: 'utf8' });
  if (result.error) throw result.error;
  return { status: result.status, output: result.stdout + result.stderr };
}

function editMapping(dir, page, edit) {
  const file = path.join(dir, 'requirements/global/fields/placements/pages', `${page}.json`);
  const mapping = JSON.parse(fs.readFileSync(file, 'utf8'));
  edit(mapping.fields);
  fs.writeFileSync(file, JSON.stringify(mapping));
}

test('shared component relationships preserve the quote entry points and menu', () => withRequirements(dir => {
  const expected = {
    home: { calculators: ['quote-calculator'] },
    eligibility: { drawers: ['member-verification', 'verification-address'] },
    'app-header': { menus: ['app-menu'] },
    'app-menu': { calculators: ['needs-calculator'] },
  };
  for (const [component, roles] of Object.entries(expected)) {
    const file = path.join(dir, 'requirements/global/fields/placements/components', `${component}.json`);
    const mapping = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(mapping.component, component);
    for (const [role, children] of Object.entries(roles)) assert.deepEqual(mapping[role], children);
    assert.equal(Object.hasOwn(mapping, 'components'), false);
  }
  const result = check(dir);
  assert.equal(result.status, 0, result.output);
}));

test('component mappings reject unknown, duplicate and cyclic relationships', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/global/fields/placements/components/app-menu.json');
  fs.writeFileSync(file, JSON.stringify({
    component: 'app-menu',
    calculators: ['needs-calculator', 'needs-calculator', 'missing-component'],
    menus: ['app-header'],
  }));
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /unknown component missing-component/);
  assert.match(result.output, /duplicate component needs-calculator/);
  assert.match(result.output, /component relationship cycle involving/);
}));

test('component mapping rejects an unknown parent and incorrect filename', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/global/fields/placements/components/app-menu.json');
  fs.writeFileSync(file, JSON.stringify({ component: 'unknown-parent', calculators: [] }));
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /unknown component unknown-parent/);
  assert.match(result.output, /file name does not match the component id/);
}));

test('one mapping can hold fields and role-based relationships', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/global/fields/placements/components/eligibility.json');
  const mapping = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(Object.hasOwn(mapping, 'field-groups'), false);
  assert.deepEqual(mapping.drawers, ['member-verification', 'verification-address']);
  assert.deepEqual(mapping.fields, [
    { field: 'membership', people: ['spouse'] },
    { field: 'first-name', people: ['spouse', 'child'] },
    { field: 'last-name', people: ['spouse', 'child'] },
    { field: 'birth-date', people: ['self', 'spouse', 'child'] },
    { field: 'zip-postal-code', people: ['self'] },
    { field: 'state-province', people: ['self'] },
    { field: 'dependents', people: ['self'] },
    { field: 'gender', people: ['child'] },
    { field: 'full-time-student', people: ['child'], default: 'off' },
    { field: 'active-military', people: ['child'], default: 'off' },
    { field: 'unmarried', people: ['child'], default: 'off' },
    { field: 'honorably-discharged-service-member', people: ['child'], default: 'off' },
  ]);
}));

test('component mapping rejects malformed optional lists and empty shape', () => withRequirements(dir => {
  const folder = path.join(dir, 'requirements/global/fields/placements/components');
  fs.writeFileSync(path.join(folder, 'home.json'), JSON.stringify({ component: 'home', calculators: null }));
  fs.writeFileSync(path.join(folder, 'membership.json'), JSON.stringify({ component: 'membership', fields: 'membership' }));
  fs.writeFileSync(path.join(folder, 'eligibility.json'), JSON.stringify({ component: 'eligibility' }));
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /calculators must be an array/);
  assert.match(result.output, /fields must be an array/);
  assert.match(result.output, /mapping must contain fields or role-based relationships/);
}));

test('rejects duplicate relationships across roles and generic child lists', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/global/fields/placements/components/home.json');
  fs.writeFileSync(file, JSON.stringify({
    component: 'home',
    calculators: ['quote-calculator'],
    drawers: ['quote-calculator'],
    components: ['quote-calculator'],
    'field-groups': ['quote-calculator'],
  }));
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /duplicate component quote-calculator/);
  assert.match(result.output, /unexpected property components/);
  assert.match(result.output, /unexpected property field-groups/);
}));

test('page mappings validate and print each person', () => withRequirements(dir => {
  const result = check(dir, '--page', 'coverage');
  assert.equal(result.status, 0, result.output);
  for (const person of ['self', 'spouse', 'child']) {
    assert.match(result.output, new RegExp(`coverage-amount\\s+\\S+\\s+\\S+\\s+${person}\\b`));
  }
  assert.match(result.output, /gender\s+\S+\s+\S+\s+self\b/);
  assert.match(result.output, /gender\s+\S+\s+\S+\s+spouse\b/);
}));

test('maps review, payment, resume and advisor fields', () => withRequirements(dir => {
  const expected = {
    coverage: ['rate-frequency'],
    review: ['dividend-acknowledgement', 'dividend-first-name', 'dividend-last-name', 'dividend-birth-date'],
    payment: ['payment-information-opt-in', 'payment-method', 'payment-frequency', 'payment-shared-method', 'payment-shared-frequency', 'bank-name-on-account', 'bank-institution', 'bank-routing-number', 'bank-account-number', 'bank-authorization'],
    resume: ['resume-email'],
    'resume-method': ['resume-delivery-method'],
    'resume-code': ['resume-security-code'],
    'advisor-login': ['advisor-flow-type', 'advisor-email', 'advisor-phone', 'advisor-code', 'applicant-email'],
  };
  for (const [page, fields] of Object.entries(expected)) {
    const file = path.join(dir, 'requirements/global/fields/placements/pages', `${page}.json`);
    const mapping = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const field of fields) {
      assert.deepEqual(mapping.fields.find(row => row.field === field), { field, people: ['self'] }, `${page}: ${field}`);
    }
  }
}));

test('component fields derive possible home and membership fields without including app-menu fields', () => withRequirements(dir => {
  const home = JSON.parse(fs.readFileSync(path.join(dir, 'requirements/global/pages/definitions/home.json'), 'utf8'));
  const needsFields = Object.values(home.surfaces)
    .filter(surface => surface.mapping.component === 'needs-calculator')
    .flatMap(surface => surface.definition.fields.map(binding => binding.fieldKey));
  assert.equal(needsFields.length, 27);
  const expected = {
    home: ['birth-date', 'zip-postal-code', 'state-province'],
    'needs-calculator': needsFields,
    'quote-calculator': ['birth-date', 'zip-postal-code', 'state-province', 'coverage-categories', 'gender', 'smoker', 'tobacco-last-used', 'tobacco-products', 'average-monthly-income', 'hours-worked-per-week', 'actively-at-work', 'monthly-business-expenses', 'business-expense-responsibility', 'add-coverage', 'rider', 'rider-amount', 'coverage-amount', 'monthly-benefit-amount', 'rate-frequency', 'self-employed-under-one-year'],
    membership: ['membership', 'title', 'first-name', 'last-name', 'email', 'phone', 'phone-type', 'member-id'],
  };
  for (const [component, ids] of Object.entries(expected)) {
    const file = path.join(dir, 'requirements/global/fields/placements/components', `${component}.json`);
    const mapping = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (component === 'membership') assert.deepEqual(mapping.fields.slice(0, ids.length).map(row => row.field), ids);
    else assert.deepEqual(mapping.fields.map(row => row.field), ids);
    assert.equal(new Set(mapping.fields.map(row => row.field)).size, mapping.fields.length);
    for (const row of mapping.fields) assert.deepEqual(row.people, ['self']);
  }
  for (const page of ['home', 'membership']) {
    assert.equal(fs.existsSync(path.join(dir, 'requirements/global/fields/placements/pages', `${page}.json`)), false);
    const result = check(dir, '--page', page);
    assert.equal(result.status, 0, result.output);
    assert.doesNotMatch(result.output, /needs-annual-income/);
    if (page === 'home') {
      for (const field of ['birth-date', 'zip-postal-code', 'state-province']) {
        assert.match(result.output, new RegExp(`${field}\\s+.*self\\s+\\[home\\]`));
      }
      assert.match(result.output, /monthly-benefit-amount\s+.*self\s+\[quote-calculator\]/);
    } else {
      assert.match(result.output, /member-id\s+.*self\s+\[membership\]/);
      assert.doesNotMatch(result.output, /zip-postal-code|quote-calculator/);
    }
  }
}));

test('Eligibility derives its page and verification address fields from components', () => withRequirements(dir => {
  const expected = {
    membership: ['spouse'], 'first-name': ['spouse', 'child'], 'last-name': ['spouse', 'child'],
    'zip-postal-code': ['self'], 'state-province': ['self'], 'birth-date': ['self', 'spouse', 'child'],
    dependents: ['self'], gender: ['child'], 'full-time-student': ['child'], 'active-military': ['child'], 'verification-method': ['self'],
    unmarried: ['child'], 'honorably-discharged-service-member': ['child'],
    'street-address': ['self'], 'apt-suite': ['self'], city: ['self'], state: ['self'], 'zip-code': ['self'],
  };
  const result = check(dir, '--page', 'eligibility');
  assert.equal(result.status, 0, result.output);
  const rows = [...result.output.matchAll(/^\s+(\S+)\s+\S+\s+(?:required|optional)\s+(\S+)\s+\[([^\]]+)\](?:\s+default off)?$/gm)];
  const actual = {};
  for (const [, field, person] of rows) (actual[field] ??= []).push(person);
  for (const people of Object.values(actual)) people.sort();
  for (const people of Object.values(expected)) people.sort();
  assert.deepEqual(actual, expected);
  assert.match(result.output, /verification-method\s+.*self\s+\[member-verification\]/);
  assert.doesNotMatch(result.output, /\bsq-[123]\b/);
  assert.match(result.output, /full-time-student\s+.*child\s+\[eligibility\]\s+default off/);
  assert.match(result.output, /asce: includes full-time-student/);
  assert.doesNotMatch(result.output, /child-unmarried/);
  assert.equal(fs.existsSync(path.join(dir, 'requirements/global/fields/placements/pages/eligibility.json')), false);
}));

test('component field mappings reject invalid people and unknown fields or components', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/global/fields/placements/components/home.json');
  const mapping = JSON.parse(fs.readFileSync(file, 'utf8'));
  mapping.fields.find(row => row.field === 'zip-postal-code').people.push('child');
  mapping.fields.push({ field: 'unknown-field', people: ['self'] });
  fs.writeFileSync(file, JSON.stringify(mapping));
  const other = path.join(dir, 'requirements/global/fields/placements/components/unknown.json');
  fs.writeFileSync(other, JSON.stringify({ component: 'unknown', fields: [] }));
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /zip-postal-code is not available for child/);
  assert.match(result.output, /unknown field unknown-field/);
  assert.match(result.output, /unknown component unknown/);
}));

test('section mappings preserve home order and report unmapped sections separately', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/global/pages/sections/home.json');
  const home = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(home.sections, ['hero', 'how-applying-works', 'coverage-options', 'about']);
  const result = check(dir, '--page', 'home');
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /sections\s+hero\s+how-applying-works\s+coverage-options\s+about/);
  fs.unlinkSync(path.join(dir, 'requirements/global/pages/sections/resume.json'));
  const unmapped = check(dir, '--page', 'resume');
  assert.equal(unmapped.status, 0, unmapped.output);
  assert.match(unmapped.output, /sections not yet mapped/);
}));

test('all pages have section mappings', () => withRequirements(dir => {
  const pages = JSON.parse(fs.readFileSync(path.join(dir, 'requirements/global/pages/index.json'), 'utf8')).pages;
  for (const { id } of pages) {
    const file = path.join(dir, 'requirements/global/pages/sections', `${id}.json`);
    const mapping = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(mapping.page, id);
    assert.ok(Array.isArray(mapping.sections), id);
    if (!mapping.sections.length) {
      const page = JSON.parse(fs.readFileSync(path.join(dir, `requirements/global/pages/definitions/${id}.json`), 'utf8'));
      assert.deepEqual(page.layout.sections, {}, id);
    }
  }
}));

test('payment and receipt expose their section mappings', () => withRequirements(dir => {
  for (const [page, sections] of [
    ['payment', ['opt-in', 'payment-elections', 'banking-credit-card-information']],
    ['receipt', ['confirmation', 'coverage-decisions']],
  ]) {
    const file = path.join(dir, 'requirements/global/pages/sections', `${page}.json`);
    const mapping = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepEqual(mapping, { page, sections });
    const result = check(dir, '--page', page);
    assert.equal(result.status, 0, result.output);
    for (const section of sections) assert.match(result.output, new RegExp(`\\b${section}\\b`));
  }
}));

test('invalid and duplicate section IDs are rejected', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/global/pages/sections/home.json');
  const mapping = JSON.parse(fs.readFileSync(file, 'utf8'));
  mapping.sections.push('hero', 'Invalid ID');
  fs.writeFileSync(file, JSON.stringify(mapping));
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /duplicate section hero/);
  assert.match(result.output, /invalid section id Invalid ID/);
}));

test('section mappings must reference the correct page and contain an array', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/global/pages/sections/home.json');
  fs.writeFileSync(file, JSON.stringify({ page: 'missing-page', sections: 'hero' }));
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /unknown page missing-page/);
  assert.match(result.output, /file name does not match the page id/);
  assert.match(result.output, /sections must be an array/);
}));

test('people must be a non-empty array', () => withRequirements(dir => {
  editMapping(dir, 'coverage', rows => { rows[0].people = []; });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /gender must have a non-empty people array/);
}));

test('duplicate people and duplicate fields are rejected', () => withRequirements(dir => {
  editMapping(dir, 'coverage', rows => {
    const coverage = rows.find(row => row.field === 'coverage-amount');
    coverage.people.push('self');
    rows.push({ ...coverage, people: ['spouse'] });
  });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /duplicate person self for coverage-amount/);
  assert.match(result.output, /duplicate field coverage-amount/);
}));

test('unknown or unavailable people are rejected', () => withRequirements(dir => {
  editMapping(dir, 'coverage', rows => {
    rows.find(row => row.field === 'coverage-amount').people.push('unknown');
    rows.find(row => row.field === 'rider').people.push('child');
  });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /unknown person unknown/);
  assert.match(result.output, /rider is not available for child/);
}));

test('legacy placement properties and unknown fields are rejected', () => withRequirements(dir => {
  editMapping(dir, 'coverage', rows => {
    rows[0].section = 'self-personal';
    rows.push({ field: 'unknown-field', people: ['self'] });
  });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /gender has unexpected property section/);
  assert.match(result.output, /unknown field unknown-field/);
}));

test('change log entries are numbered in order with only a description and reason', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/changelog.json');
  const log = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok(log.changes.length >= 6);
  assert.equal(check(dir).status, 0);
  log.changes[1].id = 'CHG-009';
  log.changes[2].reason = ' ';
  log.changes[3].date = '2026-11-06';
  fs.writeFileSync(file, JSON.stringify(log));
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /entry 2 must have id CHG-002/);
  assert.match(result.output, /CHG-003 needs a reason/);
  assert.match(result.output, /CHG-004 has unexpected property date/);
}));

test('choice fields must name their options or an option source', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/global/fields/definitions/quote.json');
  const document = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete document.fields.find(field => field.id === 'monthly-benefit-amount').options;
  fs.writeFileSync(file, JSON.stringify(document));
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /monthly-benefit-amount is a dropdown with no options or option source/);
}));

test('formula records declare authority, a known type and valid values', () => withRequirements(dir => {
  editRequirement(dir, 'formulas', 'pricing', document => {
    document.formulas[0].authority = 'guess';
    document.formulas[1].type = 'surcharge';
    document.formulas[2].extra = true;
  });
  editRequirementMapping(dir, 'coverage', mapping => { mapping.formulas.push('missing-formula'); });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  for (const message of [/authority must be mock or requirement/, /Expected one rider-factor formula/, /unknown formula type surcharge/,
    /unexpected property extra/, /unknown formulas reference missing-formula/]) {
    assert.match(result.output, message);
  }
}));

test('site page files include only default-off fields and hide only default-on fields on that page', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/sites/asce/pages/eligibility.json');
  fs.writeFileSync(file, JSON.stringify({ page: 'eligibility', include: ['gender', 'nope'], hide: ['full-time-student'] }));
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /include names gender, which is already on by default/);
  assert.match(result.output, /include names nope, which is not on eligibility/);
  assert.match(result.output, /hide names full-time-student, which is already off by default/);
}));

test('a mapping default can only be off', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/global/fields/placements/components/eligibility.json');
  const mapping = JSON.parse(fs.readFileSync(file, 'utf8'));
  mapping.fields.find(row => row.field === 'gender').default = 'on';
  fs.writeFileSync(file, JSON.stringify(mapping));
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /gender default must be "off"/);
}));

test('validation codes must be established error codes', () => withRequirements(dir => {
  editRequirement(dir, 'validations', 'eligibility', document => {
    document.validations[0].code = 'NOT_A_CODE';
  });
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /unknown error code NOT_A_CODE/);
}));


test('recovery policy definitions validate numeric bounds and projection keys', () => withRequirements(dir => {
  const file = path.join(dir, 'requirements/global/configurations/settings/resume.json');
  const source = JSON.parse(fs.readFileSync(file, 'utf8'));
  source.configurations[0].default = 0;
  source.configurations[1].minimum = -1;
  source.configurations[2].policyKey = 'invalid-key';
  fs.writeFileSync(file, JSON.stringify(source));
  const result = check(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.output, /number default must be within its bounds/);
  assert.match(result.output, /minimum must be a non-negative whole number/);
  assert.match(result.output, /policyKey must be a numeric configuration projection key/);
}));

test('component registrations and owned parts reject ambiguous or unsupported placements', () => withRequirements(dir => {
  const pageFile = path.join(dir, 'requirements/global/pages/definitions/eligibility.json');
  const page = JSON.parse(fs.readFileSync(pageFile, 'utf8'));
  const flatten = nodes => nodes.flatMap(node => [node, ...flatten(node.components ?? [])]);
  const wrongOwner = structuredClone(page);
  flatten(wrongOwner.components).find(node => node.type === 'FieldGroup').partOf = 'PageHeader';
  fs.writeFileSync(pageFile, JSON.stringify(wrongOwner));
  assert.match(check(dir).output, /Invalid fresh-start component part: PageHeader\/FieldGroup/);
  fs.writeFileSync(pageFile, JSON.stringify(page));
  const file = path.join(dir, 'requirements/global/components/registrations/frame.json');
  const definitions = JSON.parse(fs.readFileSync(file, 'utf8'));
  definitions.components[0].registration.storyId = '';
  fs.writeFileSync(file, JSON.stringify(definitions));
  assert.match(check(dir).output, /Invalid fresh-start component registration/);
}));
