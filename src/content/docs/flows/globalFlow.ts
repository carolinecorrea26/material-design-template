import { freshStartSource } from '../../../domain/freshStartCatalog';
import { flowDefinition } from '../../../domain/flowDefinitions.mjs';
import type { FlowId } from './types';

export function globalFlow(id: FlowId) {
  return flowDefinition(freshStartSource().application.records, `global:*.${id}`);
}
