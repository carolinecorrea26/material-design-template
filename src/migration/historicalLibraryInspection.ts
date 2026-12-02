import { libraryRepository } from "./historicalLibraryRepository";
import { getSiteDetailsPageOrder } from "../config/resolvers/resolveClientPages";
import { conditionDefinitions } from "../config/conditions";
import { getConditionVisibilityTargets } from "../config/conditions/conditionTargets";
import type { RuleDefinition } from "../domain/rules";

export const getOrderedLibraryPages = () => getSiteDetailsPageOrder().flatMap(id => {
  const page = libraryRepository.read("pages").find(p => p.id === id);
  return page ? [page] : [];
});
export type LibraryRelation = { domain: string; key: string; filter: string };
/** Only executable condition IDs and their modeled targets establish these links. */
const relationCache = new WeakMap<RuleDefinition, LibraryRelation[]>();
export function ruleRelations(rule: RuleDefinition): LibraryRelation[] {
  const cached = relationCache.get(rule);
  if (cached) return cached;
  const relations: LibraryRelation[] = [];
  for (const id of rule.conditionIds ?? []) {
    for (const clause of conditionDefinitions.find(c => c.id === id)?.conditions ?? []) relations.push({ domain: "fields", key: clause.fieldId, filter: "q" });
    for (const target of getConditionVisibilityTargets(id)) {
      relations.push({ domain: "pages", key: target.pageId, filter: "q" });
      if (target.type === "show-fields") for (const field of target.fieldIds) relations.push({ domain: "fields", key: field, filter: "q" });
    }
  }
  const result = [...new Map(relations.map(r => [`${r.domain}:${r.key}`, r])).values()];
  relationCache.set(rule, result);
  return result;
}
/** Display classification only; runtime execution is untouched. */
export function ruleDisplayType(rule: RuleDefinition) {
  if (rule.conditionIds?.length) return "Visibility / Inclusion";
  const types: Record<string, string> = { "Application flow": "Navigation / Flow", "Progress/navigation": "Navigation / Flow", Validation: "Validation", Persistence: "Persistence", Autosave: "Persistence" };
  return types[rule.area] ?? "Unclassified";
}
