import { homeQuoteFieldIds } from './homeQuoteFields';
import { BENEFICIARY_INDIVIDUAL_FIELDS, BENEFICIARY_TRUST_FIELDS, beneficiaryInfoOptInField } from './beneficiaryFields';
import lifePage from '../../../requirements/global/pages/definitions/health-tele.json';
import simplifiedPage from '../../../requirements/global/pages/definitions/health-si.json';
import disabilityPage from '../../../requirements/global/pages/definitions/health-di-supp.json';
import { healthPageSurfaceDefaults } from './healthPageFields';
import homePage from '../../../requirements/global/pages/definitions/home.json';
import { resolveMappedFields } from '../../domain/requirementFields';
import { requirementText } from '../../domain/requirementContent';
import { paymentDefaultSurfaces } from './paymentFields';
import { SECURITY_QUESTIONS } from './verificationFields';
import { fieldCatalog } from './compatibility';
import type { FieldDefinition } from '../../domain/fields';
import type { EffectiveSiteData } from '../../domain/effectiveSite';
import type { Json } from '../../persistence/types';
import { libraryMetadata } from '../../domain/provenance';

export type { FieldSurfaceDefinition } from '../../domain/fieldSurfaces';
import type { FieldSurfaceDefinition } from '../../domain/fieldSurfaces';

/** Catalog defaults are inserted only by export or explicit snapshot conversion. */
export function fieldSurfaceDefaults() {
  const fields: FieldDefinition[] = [];
  const surfaces: Record<string, FieldSurfaceDefinition> = {};
  const add = (name: string, pageKey: string, label: string, definitions: FieldDefinition[], maxItems?: number, prefix = '', grid: string[] = []) => {
    fields.push(...definitions.map(field => ({ ...field, id: prefix + field.id })));
    surfaces[name] = { pageKey, label, ...(maxItems ? { maxItems } : {}), fields: definitions.map(field => ({ fieldKey: prefix + field.id, valueKey: field.id, ...(grid.includes(field.id) ? { grid: true } : {}) })) };
  };
  add('beneficiaryIndividual', 'beneficiary', 'Beneficiary', BENEFICIARY_INDIVIDUAL_FIELDS, 10, 'beneficiary-', ['firstName', 'lastName']);
  add('beneficiaryTrust', 'beneficiary', 'Trust', BENEFICIARY_TRUST_FIELDS, 10, 'beneficiary-');
  add('beneficiaryControls', 'beneficiary', 'Beneficiary', [beneficiaryInfoOptInField, { id: 'beneficiaryType', label: 'Beneficiary Type', inputType: 'radio', options: [{ value: 'individual', label: 'Individual' }, { value: 'trust', label: 'Trust' }] }]);
  for (const page of [lifePage, simplifiedPage, disabilityPage]) {
    const defaults = healthPageSurfaceDefaults(page);
    fields.push(...defaults.fields); Object.assign(surfaces, defaults.surfaces);
  }
  const needsFields = resolveMappedFields({ component: 'needs-calculator' }, { page: 'home' });
  for (const [name, surface] of Object.entries(homePage.surfaces)) {
    if (surface.mapping.component !== 'needs-calculator') continue;
    const definition = surface.definition;
    surfaces[name] = { ...definition, kind: 'tool', pageKey: 'home', label: requirementText(definition.label) };
    for (const binding of definition.fields) {
      const field = needsFields.find(item => item.id === binding.fieldKey);
      if (!field) throw new Error(`Missing Needs Calculator field: ${binding.fieldKey}`);
      fields.push(field);
    }
  }
  add('quoteInputs', 'home', 'Quote calculator', [...homeQuoteFieldIds.map(id => fieldCatalog[id]),
    { id: 'quote-selection', label: 'Select for myself', inputType: 'checkbox' },
    { id: 'quote-amount', label: 'Benefit amount', inputType: 'dropdown' },
    { id: 'quote-monthly-amount', label: 'Monthly benefit amount', inputType: 'dropdown' },
    { id: 'quote-categories', label: 'Which coverage are you interested in?', inputType: 'checkbox-group', required: true },
    { id: 'quote-rate-frequency', label: 'Toggle between monthly and annual', inputType: 'radio', options: [{ value: 'monthly', label: 'Monthly' }, { value: 'annual', label: 'Annual' }] },
  ]);
  add('paymentControls', 'payment', 'Payment', paymentDefaultSurfaces.paymentControls);
  add('paymentBank', 'payment', 'Banking Information', paymentDefaultSurfaces.paymentBank);
  add('verificationControls', 'eligibility', 'Member verification', [{ id: 'verification-method', label: 'Choose how to provide verification', inputType: 'radio', required: true, options: [
    { value: 'text', label: 'Send text code' }, { value: 'voice', label: 'Send voice code' }, { value: 'security-questions', label: 'Answer security questions' }, { value: 'skip', label: 'Skip member verification and apply' },
  ] }]);
  add('verificationQuestions', 'eligibility', 'Security questions', SECURITY_QUESTIONS.map(question => ({ id: question.id, label: question.question, inputType: 'radio', required: true, options: question.options.map(value => ({ value, label: value })) })));
  return { fields, surfaces };
}
export function migrateFieldSurfaceData(data: EffectiveSiteData) {
  const { fields, surfaces } = fieldSurfaceDefaults();
  const changes: string[] = [];
  const meta = (table: string, key: string) => ({ id: key, key, ...libraryMetadata(table, key, 'Stored field surface upgrade') });
  for (const field of fields) if (!data.fields.some(row => row.key === field.id)) {
    data.fields.push({ ...meta('fields', field.id), position: data.fields.length, definition: structuredClone(field) }); changes.push(`fields:${field.id}`);
  }
  if (data.configurationDefinitions.some(row => row.definition.path?.join('.') === 'fieldSurfaces')) return changes;
  const key = 'field-surfaces';
  data.configurationDefinitions.push({ ...meta('configurationDefinitions', key), position: data.configurationDefinitions.length, definition: { path: ['fieldSurfaces'], metadata: null } });
  data.configurationValues.push({ ...meta('configurationValues', `global.${key}`), position: data.configurationValues.length, configurationKey: key, scope: 'global', hostingAssociationKey: null, siteKey: null, value: surfaces as unknown as Json });
  changes.push(`configurationDefinitions:${key}`, `configurationValues:global.${key}`);
  return changes;
}
