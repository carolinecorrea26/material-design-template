import presentation from '../../requirements/global/configurations/settings/presentation.json' with { type: 'json' };

/** Layout identities come from the shared application-template definition. */
import express from '../../requirements/global/express.json' with { type: 'json' };

const currentTemplates = presentation.configurations.find(row => row.id === 'form-template').options;
export const supportedRuleTemplates = [...currentTemplates, express.id];

export function validateRuleTemplates(templates) {
  if (templates === undefined) return;
  if (!Array.isArray(templates) || !templates.length || new Set(templates).size !== templates.length || templates.some(value => !supportedRuleTemplates.includes(value))) {
    throw new Error('Rule templates must be a nonempty, distinct subset of the supported application layouts');
  }
}

export function ruleAppliesToTemplate(rule, template) {
  if (!supportedRuleTemplates.includes(template)) throw new Error(`Unknown application layout: ${template}`);
  validateRuleTemplates(rule.templates);
  return rule.templates === undefined || rule.templates.includes(template)
    || (template === express.id && rule.templates.includes(express.baseTemplate));
}

const label = template => template === express.id ? express.name : template === 'single' ? 'Single page' : 'Multi page';
export function ruleTemplateFilterValues(rule) {
  validateRuleTemplates(rule.templates);
  return (rule.templates ?? currentTemplates).map(label);
}
export function ruleTemplateDisplay(rule) {
  const labels = ruleTemplateFilterValues(rule);
  return (!rule.templates || currentTemplates.every(template => rule.templates.includes(template))) ? 'All layouts' : labels.join(', ');
}
