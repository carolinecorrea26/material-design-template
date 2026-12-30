import type { RequirementCatalogSource } from './requirementCatalog.mjs';
import type { assembleFields } from './requirementModules.mjs';

type Documents = Record<string, unknown>;
export function assembleGlobalInventories(documents: Documents): ReturnType<typeof assembleFields> &
  Pick<RequirementCatalogSource, 'components' | 'contentInventory' | 'contentBindings' | 'contentBindingSources'> & {
    optionLists: Record<string, Array<{ value: string; label: string }>>;
  };
export function assembleRequirementSource(documents: Documents): RequirementCatalogSource & {
  fields: ReturnType<typeof assembleFields> & Pick<ReturnType<typeof assembleGlobalInventories>, 'optionLists'>;
};
