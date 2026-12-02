import { coverageUnlocksPage, getFlowGateDefinition, libraryFlowContext } from '../config/flowGates';
import type { PrototypeLibrary } from './prototypeLibrary';

/** Pages available for inspection follow the same effective preview products and route gates. */
export function applicablePrototypePages(library: PrototypeLibrary) {
  const routing = libraryFlowContext(library);
  return library.pages.filter(({ definition, enabled }) => enabled && definition.type !== 'internal'
    && (!(definition.healthGate || definition.id === 'payment' || getFlowGateDefinition(definition.id, routing))
      || library.products.some(product => coverageUnlocksPage(definition.id, product, routing))));
}
