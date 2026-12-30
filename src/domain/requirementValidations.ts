import { requirementText } from './requirementContent';

type Definition = { id: string; name: string; level?: string; message?: string; statement: string };
type ValidationBinding = { validation: string; scope?: string; trigger: string; fields?: string[] };
type Mapping = { component: string; pages?: string[]; validations?: ValidationBinding[] };
type Component = { type: string; mapping?: string; components?: Component[] };
const unwrap = <T,>(module: unknown) => ((module as { default?: T }).default ?? module) as T;
const definitions = Object.values(import.meta.glob('../../requirements/global/validations/checks/*.json', { eager: true })).flatMap(module => unwrap<{ validations: Definition[] }>(module).validations);
const mappings = Object.values(import.meta.glob('../../requirements/global/rules/applicability/*.json', { eager: true })).map(module => unwrap<Mapping>(module));
const pages = Object.values(import.meta.glob('../../requirements/global/pages/definitions/*.json', { eager: true })).map(module => unwrap<{ page: string; components?: Component[] }>(module));

/** Checks reference copy by key; the rendered wording has one content owner. */
export function requirementValidationMessage(id: string, variables: Record<string, string> = {}) {
  const matches = definitions.filter(definition => definition.id === id);
  if (matches.length !== 1 || !matches[0].message) throw new Error(`Missing validation message reference: ${id}`);
  return requirementText(matches[0].message, variables);
}

export function requirementValidationPreview(id: string, variables: Record<string, string> = {}) {
  return requirementValidationMessage(id, {
    product: 'Selected product', coverageName: 'the selected product', applicant: 'the applying person', rider: 'Selected rider',
    message: 'the applicable election error', minimum: 'the configured minimum', maximum: 'the effective maximum',
    contact: 'the effective Site’s support contacts', label: 'participating collection', ...variables,
  });
}

/** The Library documents the same page checks and message references. */
export function requirementPageValidations(pageKey: string, order: 'definition' | 'binding' = 'definition') {
  const components = new Set<string>();
  const visit = (nodes: Component[]) => nodes.forEach(node => {
    const key = node.mapping ?? (/^[a-z]/.test(node.type) ? node.type : undefined);
    if (key) components.add(key);
    visit(node.components ?? []);
  });
  visit(pages.find(page => page.page === pageKey)?.components ?? []);
  const bindings = mappings.filter(mapping => mapping.pages?.includes(pageKey) || components.has(mapping.component))
    .flatMap(mapping => (mapping.validations ?? []).filter(binding => binding.scope === 'page'));
  return boundDefinitions(bindings, order, definition => definition.level === 'page');
}

/** Workflow-wide checks have one record even when invoked by several pages or actions. */
export function requirementWorkflowValidations(component: string) {
  const bindings = mappings.find(mapping => mapping.component === component)?.validations ?? [];
  return boundDefinitions(bindings.filter(binding => binding.scope === 'workflow' ||
    (component === 'form-route-page' && binding.validation === 'field-definition-checks')), 'binding');
}

export function requirementFieldValidationTriggers(component: string, field: string) {
  const bindings = mappings.find(mapping => mapping.component === component)?.validations ?? [];
  return [...new Set(bindings.filter(binding => binding.fields?.includes(field)).map(binding => binding.trigger))];
}

function boundDefinitions(bindings: ValidationBinding[], order: 'definition' | 'binding', include: (definition: Definition) => boolean = () => true) {
  const pageDefinitions = definitions.filter(definition => include(definition) && bindings.some(binding => binding.validation === definition.id));
  if (order === 'binding') {
    const ids = [...new Set(bindings.map(binding => binding.validation))];
    pageDefinitions.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  }
  return pageDefinitions
    .map(definition => ({
      ...definition,
      triggers: [...new Set(bindings.flatMap(binding => binding.validation === definition.id && binding.trigger ? [binding.trigger] : []))],
    }));
}
