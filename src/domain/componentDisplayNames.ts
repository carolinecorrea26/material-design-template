import { components } from './globalRequirementSources';
import { createComponentLookup } from './requirementComponents.mjs';

/** Stable code identities and configured display names have separate purposes. */
export const configuredComponent = createComponentLookup(components);
export const componentDisplayName = (component: { name: string }) => configuredComponent(component.name).displayName;
