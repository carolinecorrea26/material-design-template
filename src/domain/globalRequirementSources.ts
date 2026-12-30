import { assembleRequirementSource } from './requirementSource.mjs';

const modules = import.meta.glob([
  '../../requirements/global/**/*.json',
  '../../requirements/sites/*/**/*.json',
], { eager: true, import: 'default' });

export const authoredRequirements = assembleRequirementSource(Object.fromEntries(
  Object.entries(modules).map(([path, document]) => [path.replace('../../requirements/', ''), document]),
));
export const { components, contentInventory, contentBindings, contentBindingSources } = authoredRequirements;
export const { fieldIds, fieldDetails, fieldSources, optionLists } = authoredRequirements.fields;
