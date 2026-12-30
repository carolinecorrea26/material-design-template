
type ComponentNode = { type: string; partOf?: string; mapping?: string; components?: ComponentNode[] };
type Page = { page: string; consumerKey?: string; components?: ComponentNode[] };
type Mapping = { component: string; pages?: string[]; rules?: string[]; workflows?: string[] };
type ComponentMapping = { component: string; calculators?: string[]; drawers?: string[]; menus?: string[] };
export type RequirementStep = string | { reference: string };
type Behavior = import("./ruleTemplates.mjs").RuleTemplateScope & { id: string; name: string; status: string; statement: string; source: string; pages?: string[]; steps?: RequirementStep[]; uses?: string[]; replaces?: string[]; appliesTo?: 'all-pages' };
const documents = <T,>(modules: Record<string, unknown>) => Object.entries(modules).map(([path, module]) => ({
  path: path.replace(/^.*\/requirements\//, "requirements/"),
  document: ((module as { default?: T }).default ?? module) as T,
}));

/** Page documentation includes explicitly placed shared components, even when rendered by a page template. */
export function declaredPageComponents(pageKey: string) {
  const pages = documents<Page>(import.meta.glob('../../requirements/global/pages/definitions/*.json', { eager: true }));
  const shared = documents<{ components: Array<{ id: string; implementation: string }> }>(import.meta.glob('../../requirements/global/components/shared.json', { eager: true }))[0].document.components;
  const names = new Set<string>();
  const visit = (nodes: ComponentNode[]) => nodes.forEach(node => {
    names.add(shared.find(component => component.id === (node.mapping ?? node.type))?.implementation ?? node.partOf ?? node.type);
    visit(node.components ?? []);
  });
  visit(pages.find(({ document }) => document.page === pageKey || document.consumerKey === pageKey)?.document.components ?? []);
  return names;
}

/** Library documentation of confirmed requirements; this does not execute rules or integrations. */
export function confirmedRequirementBehaviors(pageKeys?: string[]) {
  const pages = documents<Page>(import.meta.glob("../../requirements/global/pages/definitions/*.json", { eager: true }));
  const mappings = documents<Mapping>(import.meta.glob("../../requirements/global/rules/applicability/*.json", { eager: true }));
  const childrenByComponent = new Map(documents<ComponentMapping>(import.meta.glob("../../requirements/global/fields/placements/components/*.json", { eager: true }))
    .map(({ document }) => [document.component, [...(document.calculators ?? []), ...(document.drawers ?? []), ...(document.menus ?? [])]]));
  const definitions = [
    ...documents<{ rules: Behavior[] }>(import.meta.glob("../../requirements/global/rules/*.json", { eager: true })).flatMap(({ path, document }) => document.rules.map(record => ({ ...record, kind: "rule", path, family: path.split('/').at(-1)!.replace('.json', '') }))),
    ...documents<{ workflows: Behavior[] }>(import.meta.glob("../../requirements/global/flows/workflows/*.json", { eager: true })).flatMap(({ path, document }) => document.workflows.map(record => ({ ...record, kind: "workflow", path, family: path.split('/').at(-1)!.replace('.json', '') }))),
  ];
  const result = new Map<string, typeof definitions[number] & { pages: string[] }>();
  const selected = (pageKeys ?? pages.map(({ document }) => document.page)).filter(page => pages.some(({ document }) => document.page === page));
  // Template-wide contracts apply to current and future pages without copied mappings.
  if (selected.length) for (const record of definitions.filter(record => record.appliesTo === 'all-pages' && record.status === 'confirmed')) {
    result.set(record.id, { ...record, pages: [...new Set(selected)] });
  }
  for (const pageKey of selected.filter(page => pages.some(({ document }) => document.page === page))) {
    const components = new Set<string>();
    const includeComponent = (key: string) => {
      if (components.has(key)) return;
      components.add(key);
      for (const child of childrenByComponent.get(key) ?? []) includeComponent(child);
    };
    const visit = (nodes: ComponentNode[]) => nodes.forEach(node => {
      const key = node.mapping ?? (/^[a-z]/.test(node.type) ? node.type : undefined);
      if (key) includeComponent(key);
      visit(node.components ?? []);
    });
    visit(pages.find(({ document }) => document.page === pageKey)?.document.components ?? []);
    for (const { document: mapping } of mappings) {
      if (!components.has(mapping.component) && !mapping.pages?.includes(pageKey)) continue;
      for (const kind of ["rule", "workflow"] as const) for (const id of (kind === "rule" ? mapping.rules : mapping.workflows) ?? []) {
        const record = definitions.find(record => record.id === id && record.kind === kind);
        if (!record) throw new Error(`Missing ${kind} requirement: ${id}`);
        if (record.status !== "confirmed" || record.pages && !record.pages.includes(pageKey)) continue;
        const existing = result.get(id);
        if (existing) { if (!existing.pages.includes(pageKey)) existing.pages.push(pageKey); }
        else result.set(id, { ...record, pages: [pageKey] });
      }
    }
  }
  return [...result.values()];
}
