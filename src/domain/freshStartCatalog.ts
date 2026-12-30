import { authoredRequirements } from './globalRequirementSources';
import { compileRequirementCatalog, type RequirementCatalogSource } from './requirementCatalog.mjs';

export function freshStartSource(): RequirementCatalogSource {
  // Drafts replace the page assignment map on their own field source.
  return { ...authoredRequirements, fields: { ...authoredRequirements.fields } };
}

/** One entry boundary for all reviewed page consumers, including saved snapshots. */
export function withFreshStartCatalog<T>(data: T, siteKey?: string, siteScope?: readonly string[]) {
  return compileRequirementCatalog(data, freshStartSource(), siteKey, siteScope);
}
