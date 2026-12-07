import { coverageUnlocksPage, getFlowGateDefinition, libraryFlowContext } from '../config/flowGates';
import type { SiteRequirements } from './siteRequirements';

/** Applicable pages follow the assigned products and route requirements. */
export function applicableSitePages(library: Pick<SiteRequirements, 'site' | 'client' | 'pages' | 'products'>) {
  const routing = libraryFlowContext(library);
  return library.pages.filter(({ definition, enabled }) => enabled && definition.type !== 'internal'
    && (!(definition.healthGate || definition.id === 'payment' || getFlowGateDefinition(definition.id, routing))
      || library.products.some(product => coverageUnlocksPage(definition.id, product, routing))));
}
