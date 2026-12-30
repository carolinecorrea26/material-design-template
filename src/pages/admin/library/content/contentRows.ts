import { presentContent } from './contentPresentation';
import { compileRequirementCatalog, type RequirementCatalogSource } from '../../../../domain/requirementCatalog.mjs';
import { compileLibraryCatalog, type LibraryCatalog } from '../../../../services/libraryCatalogService';
import { freshStartSource } from '../../../../domain/freshStartCatalog';
import { canonicalContentKey, resolveContentReferences } from '../../../../domain/contentReferences.mjs';
import { resolveCompiledEffectiveSite } from '../../../../domain/effectiveSite';
import { humanize } from '../shared/libraryRecordColumns';
import { homeStartupMessages } from '../../../../app/homeStartupMessages';
import { requirementText } from '../../../../domain/requirementContent';
import type { LibraryApplication } from '../../../../domain/libraryProjectState';

export type ContentUsage = { pageKey?: string; location: string; component?: string; when?: string; channel: string; projectState?: LibraryApplication['state']; templates?: LibraryApplication['templates'] };
export type ContentRow = { key: string; name: string; defaultValue: unknown; value: unknown; configurable: boolean; status: string; uses: string[]; references: string[]; usages: ContentUsage[]; sourceFile?: string; overrideFile?: string };

/** One authoring item with all its placements. Storage projections are usages, not editable copies. */
export function contentRows(catalog: LibraryCatalog, siteKey: string, sourceOverride?: RequirementCatalogSource) {
  const source = sourceOverride ?? freshStartSource();
  const data = sourceOverride
    ? compileRequirementCatalog(catalog.data, sourceOverride, undefined, catalog.siteScope)
    : compileLibraryCatalog(catalog, 'all').data;
  const refs = source.contentReferences ?? {};
  const owner = (key: string) => canonicalContentKey(key, refs);
  const authored = resolveContentReferences(source.content, refs);
  const effective = siteKey === 'all' ? undefined : resolveCompiledEffectiveSite(data, siteKey);
  const effectiveValues = new Map(effective?.configuration.content.map(row => [row.key, row]));
  const disabledPages = new Set(effective?.configuration.pages.filter(page => page.requirement === 'none').map(page => page.key));
  const effectiveProducts = new Map(effective?.configuration.products.map(product => [product.productKey, product]));
  const savedValues = new Map(data.contentValues.map(value => [value.key, value]));
  const savedSettings = new Map(data.configurationValues.map(value => [value.key, value]));
  const resolutionPriority = new Map<string, number>();
  const rows = new Map<string, ContentRow>();
  const entryOwner = new Map(data.contentEntries.map(entry => [entry.key, owner(entry.definition.sourceKey ?? entry.key)]));
  const slots = new Set(Object.values(source.pages).flatMap(page => Object.keys(page.contentSlots ?? {})).map(owner));
  const add = (key: string, defaultValue: unknown, value: unknown): ContentRow => {
    let row = rows.get(key);
    if (!row) {
      row = { key, name: key.startsWith('people.') ? `Applicant label · ${humanize(key.slice(7))}` : humanize(key), defaultValue, value, configurable: slots.has(key) || key.startsWith('coverage.category.') && key.endsWith('.description'), status: siteKey === 'all' ? 'Global default' : 'Inherited', uses: [], references: [key], usages: [], sourceFile: source.contentSources[key] };
      rows.set(key, row);
    }
    return row;
  };
  const applyProductWording = (row: ContentRow, productKey: string, property: string) => {
    row.configurable = true;
    if (!effective) return;
    const product = effectiveProducts.get(productKey);
    const wording = product?.presentation.find(value => value.key === property);
    const winning = wording && savedSettings.get(wording.provenance.at(-1)?.key ?? '');
    row.value = wording?.value;
    row.status = 'Inherited';
    row.overrideFile = undefined;
    if (!product) row.status = 'Product not offered';
    else if (property === 'brochureUrl' && !wording?.value) row.status = 'No brochure configured';
    else if (winning && winning.scope !== 'global') {
      row.status = winning.scope === 'association' ? 'Association override' : 'Site override';
      row.overrideFile = winning.sourceReference ?? undefined;
    }
  };
  for (const [key, value] of Object.entries(source.content)) add(key, value, value);
  for (const [alias, target] of Object.entries(refs)) add(owner(target), authored[owner(target)], authored[owner(target)]).references.push(alias);
  for (const entry of data.contentEntries) {
    const key = entryOwner.get(entry.key)!;
    // A captured definition or a binding alone is not proof of displayed content.
    if (!Object.hasOwn(authored, key)) continue;
    const base = authored[key];
    const row = add(key, base, base);
    const resolved = effectiveValues.get(entry.key);
    const winning = resolved && savedValues.get(resolved.provenance.at(-1)?.key ?? '');
    if (resolved && winning) {
      // An inherited projection of shared wording must not replace an authored override.
      const priority = winning.authoringScope === 'site' ? 4
        : winning.scope === 'association' ? 3
        : JSON.stringify(resolved.value) !== JSON.stringify(base) ? 2 : 1;
      const overridden = priority > 1;
      if (priority > (resolutionPriority.get(key) ?? 0)) {
        resolutionPriority.set(key, priority);
        row.value = resolved.value;
        row.status = overridden ? winning.scope === 'association' ? 'Association override' : 'Site override' : 'Inherited';
        row.overrideFile = overridden ? winning.sourceReference ?? undefined : undefined;
      }
    }
    if (!row.references.includes(entry.key)) row.references.push(entry.key);
    if (entry.key !== key) row.uses.push(entry.key);
  }
  for (const placement of source.contentInventory.placements) for (const key of placement.keys) {
    const row = rows.get(owner(key));
    if (!row) continue;
    for (const pageKey of placement.pages ?? [undefined]) {
      row.usages.push({ pageKey, location: placement.location, component: placement.component, when: placement.when, channel: placement.channel, projectState: placement.projectState, templates: placement.templates });
      if (pageKey) row.uses.push(pageKey);
    }
  }
  for (const [pageKey, page] of Object.entries(source.pages)) {
    for (const key of [...Object.values(page.content ?? {}).flat(), ...Object.keys(page.contentSlots ?? {})]) {
      const row = rows.get(owner(key));
      if (row) {
        const consumer = page.consumerKey ?? pageKey;
        row.uses.push(consumer);
        const channel = key.startsWith('receipt.email.') ? 'Email' : 'Site';
        if (!row.usages.some(usage => usage.pageKey === consumer && usage.channel === channel)) row.usages.push({ pageKey: consumer, location: 'Page content', channel });
      }
    }
  }
  for (const [key, targets] of Object.entries(source.contentBindings)) {
    const row = rows.get(owner(key));
    if (row) row.uses.push(...[targets].flat());
  }
  for (const product of source.products.products) for (const [property, key] of Object.entries(product.content)) {
    const row = key && rows.get(owner(key));
    if (row) applyProductWording(row, product.id, property);
  }
  const documents = data.documentDefinitions;
  for (const document of documents) {
    const contentKey = document.definition.contentKey ?? document.key;
    const matching = data.contentEntries.filter(entry => entry.key === contentKey || entry.key.startsWith(`${contentKey}.`));
    if (matching.length) {
      for (const entry of matching) rows.get(entryOwner.get(entry.key)!)?.uses.push(`Document: ${document.key}`);
    } else if (document.definition.productKey) {
      const definition = data.configurationDefinitions.find(row => row.definition.target?.kind === 'product-presentation' && row.definition.target.productKey === document.definition.productKey && row.definition.target.property === 'brochureUrl');
      const base = (definition && data.configurationValues.find(row => row.configurationKey === definition.key && row.scope === 'global')?.value)
        ?? data.products.find(row => row.key === document.definition.productKey)?.definition.brochureUrl;
      const row = add(document.key, base, base);
      row.uses.push(`Product: ${document.definition.productKey}`);
      row.sourceFile = 'requirements/global/coverage/products.json';
      if (definition) row.references.push(definition.key);
      applyProductWording(row, document.definition.productKey, 'brochureUrl');
      row.usages.push({ location: `Product information › ${humanize(document.definition.productKey)} › Brochure link`, channel: 'Site', when: 'When this product offers a brochure', component: 'ProductCatalog' });
    }
  }
  const startup = rows.get('home.startup-messages');
  if (effective) {
    const branding = new Map(effective.configuration.branding.map(row => [row.key, row.value]));
    const name = branding.get('acronym') || branding.get('name');
    if (typeof name === 'string' && Array.isArray(startup?.value) && startup.value.every(message => typeof message === 'string')) {
      startup.value = homeStartupMessages(name, startup.value);
    }
    const quoteIntro = rows.get('home.quote-first.description');
    const acronym = branding.get('acronym');
    if (typeof quoteIntro?.value === 'string') {
      quoteIntro.value = requirementText(quoteIntro.key, { clientAcronym: typeof acronym === 'string' ? acronym : '' }, { [quoteIntro.key]: quoteIntro.value });
    }
  }
  const excluded = new Set(source.contentInventory.exclusions.flatMap(group => group.keys).map(owner));
  const pageIds = Object.values(source.pages).sort((a, b) => a.position - b.position).map(page => page.consumerKey ?? page.page);
  return [...rows.values()]
    .filter(row => !excluded.has(row.key) && row.usages.length)
    .map(row => ({
      ...row,
      uses: [...new Set(row.uses)].sort(),
      references: [...new Set(row.references)].sort(),
      usages: [...new Map(row.usages.map(usage => [JSON.stringify(usage), usage])).values()],
    }))
    .map(row => presentContent(row, pageIds, disabledPages))
    .sort((a, b) => a.order - b.order || (a.area === 'Shared' ? a.key.split('.')[0].localeCompare(b.key.split('.')[0]) || a.name.localeCompare(b.name) : a.priority - b.priority));
}
