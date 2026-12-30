import { canonicalContentKey, resolveContentReferences } from './contentReferences.mjs';
import { validatePageNotes } from './pageNotes.mjs';
import { isRequirementImage } from './requirementPagePresentation.mjs';
import { row, scoped } from './requirementCatalogRows.mjs';

export function globalOnlyContentKeys(source) {
  return new Set(Object.values(source.pages).flatMap(page => (page.content?.globalOnly ?? []).flatMap(key => {
    if (!Object.hasOwn(source.content, key) || Object.hasOwn(page.contentSlots ?? {}, key)) throw new Error(`Invalid global-only content: ${page.page}/${key}`);
    return [key, ...[source.contentBindings[key] ?? []].flat()];
  })));
}

export function resolveRequirementContent(source) {
  const content = resolveContentReferences(source.content, source.contentReferences);
  const validateDecisionCopy = (key, value) => {
    if (/^receipt\.decision-statuses\.[^.]+\.description$/.test(key) && (typeof value !== 'string' || /\{\{/.test(value))) throw new Error(`Receipt decision descriptions must be literal configured copy: ${key}`);
  };
  for (const [key, value] of Object.entries(content)) validateDecisionCopy(key, value);
  for (const pages of Object.values(source.fields.sitePages ?? {})) for (const page of Object.values(pages)) for (const [key, value] of Object.entries(page.content ?? {})) validateDecisionCopy(key, value);
  return content;
}

export function retirePageContent({ source, pages, output }, retiredPages) {
  const boundContent = new Set(Object.values(source.contentBindings).flat());
  const retiredContentKeys = new Set(pages.flatMap(page => {
    const keys = page.retiredContentKeys ?? [];
    if (!Array.isArray(keys) || keys.some(key => typeof key !== 'string' || !key.trim() || boundContent.has(key)) || new Set(keys).size !== keys.length) throw new Error(`Invalid retired page content: ${page.page}`);
    return keys;
  }));
  const retiredContentRoots = [...source.recovery.retiredContentRoots, ...[...retiredPages].map(page => `pages.${page}`)];
  const retiredContent = key => retiredContentKeys.has(key) || retiredContentRoots.some(root => key === root || key.startsWith(`${root}.`));
  output.contentEntries = output.contentEntries.filter(record => !retiredContent(record.key));
  output.contentValues = output.contentValues.filter(record => !retiredContent(record.contentKey));
}

export function createContentProjection({ source, output, sites, pages, hostingAssociationKey }, globalOnlyContent, effectiveRequirementConfiguration) {
  const siteContent = new Map();
  const siteContentSources = new Map();
  for (const site of sites.length ? sites : [{ key: undefined }]) {
    const overrides = {};
    const sources = {};
    for (const [pageKey, assignment] of Object.entries(source.fields.sitePages?.[site.key] ?? {})) {
      for (const [key, value] of Object.entries(assignment.content ?? {})) {
        if (!source.pages[pageKey]?.contentSlots?.[key]) throw new Error(`Undeclared Site content slot: ${pageKey}/${key}`);
        overrides[key] = value;
        sources[key] = `requirements/sites/${site.key}/pages/${pageKey}.json`;
      }
    }
    for (const [id, values] of Object.entries(source.siteProducts[site.key]?.categories ?? {})) {
      if (!source.fields.optionLists['coverage-categories'].some(option => option.value === id) || Object.keys(values).some(key => !['name', 'description'].includes(key))) throw new Error(`Invalid category presentation: ${id}`);
      if (values.description !== undefined) {
        const key = `coverage.category.${id.toLowerCase()}.description`;
        overrides[key] = values.description;
        sources[key] = `requirements/sites/${site.key}/coverage/products.json`;
      }
      if (values.name !== undefined && (typeof values.name !== 'string' || !values.name.trim())) throw new Error(`Invalid category name: ${id}`);
    }
    const sameShape = (base, value) => typeof base === 'string' ? typeof value === 'string'
      : Array.isArray(base) ? Array.isArray(value) && value.every(item => sameShape(base[0] ?? '', item))
      : base && typeof base === 'object' ? value && typeof value === 'object' && !Array.isArray(value) && Object.keys(base).length === Object.keys(value).length && Object.keys(base).every(key => Object.hasOwn(value, key) && sameShape(base[key], value[key]))
      : typeof base === typeof value;
    for (const [key, value] of Object.entries(overrides)) {
      const notes = pages.some(page => page.contentSlots?.[key]?.kind === 'notes');
      if (!Object.hasOwn(source.content, key) || !notes && !sameShape(source.content[key], value)) throw new Error(`Invalid Site content value: ${key}`);
      if (notes) validatePageNotes(value, output.siteProducts.filter(product => product.siteId === site.id).map(product => product.productKey));
    }
    for (const page of pages) for (const [key, slot] of Object.entries(page.contentSlots ?? {})) {
      const value = overrides[key] ?? source.content[key];
      if (slot.kind === 'image' && !isRequirementImage(value, slot.assetDirectory)) throw new Error(`Invalid fresh-start image: ${site.key}/${key}${slot.assetDirectory ? ` (use an asset from ${slot.assetDirectory})` : ''}`);
      if (slot.kind === 'notice' && (!value || typeof value.title !== 'string' || typeof value.text !== 'string')) throw new Error(`Invalid fresh-start notice: ${page.page}/${key}`);
      if (slot.requiredWhen) {
        const { configuration, properties, equals = true } = slot.requiredWhen;
        const definition = source.configurations.find(entry => entry.id === configuration);
        const validCondition = definition?.type === 'boolean' ? typeof equals === 'boolean' : definition?.type === 'enum' && definition.options?.includes(equals);
        const validShape = properties === undefined ? typeof source.content[key] === 'string' : Array.isArray(properties) && properties.length && properties.every(property => typeof property === 'string' && typeof source.content[key]?.[property] === 'string');
        if (!validCondition || !validShape) throw new Error(`Invalid conditional content requirement: ${page.page}/${key}`);
        const selected = effectiveRequirementConfiguration(site, configuration);
        if (selected === equals && (properties ? properties.some(property => !value?.[property]?.trim()) : !value?.trim())) throw new Error(`Missing enabled content: ${site.key}/${page.page}/${key}`);
      }
    }
    siteContent.set(site.key, overrides);
    siteContentSources.set(site.key, sources);
  }
  const text = (key, siteKey) => {
    const value = siteContent.get(siteKey)?.[key] ?? source.content[key];
    if (value === undefined) throw new Error(`Missing fresh-start content: ${key}`);
    return structuredClone(value);
  };

  const contentOwners = new Map(Object.entries(source.content).map(([key]) => [key, canonicalContentKey(key, source.contentReferences)]));
  for (const [key, targets] of Object.entries(source.contentBindings)) for (const target of [targets].flat()) contentOwners.set(target, canonicalContentKey(key, source.contentReferences));
  // setContent replaces one key at a time. Index the content tables by key so
  // an all-Site compile stays linear; flushContent() restores the plain arrays
  // before any code reads output.contentEntries or output.contentValues.
  let contentStore;
  const indexContent = (rows, keyOf) => {
    const index = new Map();
    rows.forEach((row, position) => index.set(keyOf(row), [...index.get(keyOf(row)) ?? [], position]));
    return { rows: [...rows], index, live: rows.length };
  };
  const replaceContent = (table, key, matches, record) => {
    const positions = table.index.get(key) ?? [];
    const kept = positions.filter(position => !matches(table.rows[position]));
    for (const position of positions) if (!kept.includes(position)) table.rows[position] = null;
    table.live -= positions.length - kept.length;
    table.index.set(key, [...kept, table.rows.length]);
    table.rows.push(record(table.live++));
  };
  const flushContent = () => {
    if (!contentStore) return;
    output.contentEntries = contentStore.entries.rows.filter(Boolean);
    output.contentValues = contentStore.values.rows.filter(Boolean);
    contentStore = undefined;
  };
  const setContent = (site, key, value, reference, owner = contentOwners.get(key), authoredOverride = false) => {
    if (globalOnlyContent.has(key)) return;
    if (owner) contentOwners.set(key, canonicalContentKey(owner, source.contentReferences));
    contentStore ??= { entries: indexContent(output.contentEntries, entry => entry.key), values: indexContent(output.contentValues, entry => entry.contentKey) };
    replaceContent(contentStore.entries, key, () => true, position => row('contentEntries', key, reference, { position, definition: { path: key.split('.') } }));
    const identity = `requirements.${site.key}.${key}`;
    replaceContent(contentStore.values, key, entry => entry.scope === 'global' || entry.siteKey === site.key || entry.scope === 'association' && entry.hostingAssociationKey === hostingAssociationKey(site),
      position => row('contentValues', identity, reference, scoped(site.key, { contentKey: key, value, ...(authoredOverride && { authoringScope: 'site' }), position })));
  };
  const globalContent = new Map();
  const setGlobalContent = (key, value, reference) => { globalContent.delete(key); globalContent.set(key, { value, reference }); };

  function clearPage(page, pageKey) {
    flushContent();
    for (const root of page.contentRoots ?? []) {
      output.contentValues = output.contentValues.filter(value => !value.contentKey.startsWith(`${root}.`) || !(value.scope === 'global' || sites.some(site => value.siteKey === site.key || value.scope === 'association' && value.hostingAssociationKey === hostingAssociationKey(site))));
      output.contentEntries = output.contentEntries.filter(value => !value.key.startsWith(`${root}.`));
    }
    // A reviewed page owns its whole content object, including the absence of an
    // old note. Unknown properties from an earlier snapshot cannot leak back in.
    output.contentValues = output.contentValues.filter(value => !value.contentKey.startsWith(`pages.${pageKey}.`) || !(value.scope === 'global' || sites.some(site => value.siteKey === site.key || value.scope === 'association' && value.hostingAssociationKey === hostingAssociationKey(site))));
    output.contentEntries = output.contentEntries.filter(value => !value.key.startsWith(`pages.${pageKey}.`));
  }

  function setPageContent(site, page, pageKey, reference, sitePage, siteReference) {
    const requirementKey = page.page;
    for (const key of Object.keys(source.content).filter(key => key.startsWith(`${requirementKey}.`))) {
      const sourcePath = siteContentSources.get(site.key)?.[key];
      setContent(site, key, text(key, site.key), sourcePath ?? reference, undefined, sourcePath !== undefined);
    }
    for (const [key, targets] of Object.entries(source.contentBindings)) if (key.startsWith(`${requirementKey}.`)) for (const target of [targets].flat()) setContent(site, target, text(key, site.key), reference);
    for (const [section, noteKey] of Object.entries(sitePage.notes ?? {})) {
      const group = page.layout.sections[section] ?? page.layout.sections[`${section}-personal`];
      const id = group?.id ?? section;
      setContent(site, `pages.${pageKey}.sectionNotes.${id === 'spouseCoverageQuestions' ? 'spouseSection' : id}`, text(noteKey, site.key), siteReference, noteKey);
    }
    for (const [section, settings] of Object.entries(page.sections ?? {})) if (settings.note) setContent(site, `pages.${pageKey}.sectionNotes.${page.layout.sections[section]?.id ?? section}`, text(sitePage.notes?.[section] ?? settings.note, site.key), reference, sitePage.notes?.[section] ?? settings.note);
    if (page.productNotes) {
      const configurationKey = page.productNotes.configuration;
      if (!output.configurationDefinitions.some(row => row.key === configurationKey && row.definition.target?.kind === 'site-beneficiary-notes')) throw new Error(`Invalid product note configuration: ${configurationKey}`);
      const notes = Object.entries(sitePage.productNotes ?? {}).map(([productKey, note]) => {
        if (!output.siteProducts.some(row => row.siteId === site.id && row.productKey === productKey) || !Array.isArray(note.applicants) || !note.applicants.length || note.applicants.some(applicant => !['member', 'spouse'].includes(applicant) || !output.siteProductApplicants.some(row => row.siteKey === site.key && row.productKey === productKey && row.applicantKey === applicant)) || new Set(note.applicants).size !== note.applicants.length || !Array.isArray(note.sourceReferences) || !note.sourceReferences.length || note.sourceReferences.some(value => typeof value !== 'string' || !value.trim())) throw new Error(`Invalid product note assignment: ${site.key}/${pageKey}/${productKey}`);
        const wording = text(note.content, site.key);
        if (typeof wording !== 'string' || !wording.trim()) throw new Error(`Invalid product note text: ${site.key}/${pageKey}/${productKey}`);
        return { productKeys: [productKey], applicants: [...note.applicants], text: wording, sourceReferences: [...note.sourceReferences] };
      });
      output.configurationValues = output.configurationValues.filter(value => value.configurationKey !== configurationKey || !(value.siteKey === site.key || value.scope === 'association' && value.hostingAssociationKey === hostingAssociationKey(site)));
      if (notes.length) output.configurationValues.push(row('configurationValues', `${site.key}.${pageKey}-notes`, siteReference, scoped(site.key, { configurationKey, value: { version: 1, notes }, position: 0 })));
    }
    if (sitePage.note ?? page.note) setContent(site, `pages.${pageKey}.infoNote`, text(sitePage.note ?? page.note, site.key), siteReference, sitePage.note ?? page.note);
  }

  function setSiteBindings(site) {
    for (const [key, targets] of Object.entries(source.contentBindings)) {
      const sourcePath = siteContentSources.get(site.key)?.[key];
      for (const target of [targets].flat()) setContent(site, target, text(key, site.key), sourcePath ?? source.contentBindingSources[key], undefined, sourcePath !== undefined);
    }
  }

  function finish() {
    for (const page of pages) for (const key of Object.keys(source.content).filter(key => key.startsWith(`${page.page}.`))) setGlobalContent(key, source.content[key], `requirements/global/pages/definitions/${page.page}.json`);
    for (const [key, targets] of Object.entries(source.contentBindings)) for (const target of [targets].flat()) setGlobalContent(target, source.content[key], source.contentBindingSources[key]);
    flushContent();
    output.contentEntries = output.contentEntries.filter(entry => !globalContent.has(entry.key));
    output.contentValues = output.contentValues.filter(entry => entry.scope === 'global'
      ? !globalContent.has(entry.contentKey)
      : !globalOnlyContent.has(entry.contentKey));
    for (const [key, { value, reference }] of globalContent) {
      output.contentEntries.push(row('contentEntries', key, reference, { position: output.contentEntries.length, definition: { path: key.split('.') } }));
      output.contentValues.push(row('contentValues', `requirements.global.${key}`, reference, { scope: 'global', siteKey: null, hostingAssociationKey: null, contentKey: key, value: structuredClone(value), position: output.contentValues.length }));
    }
    output.contentEntries = output.contentEntries.map(entry => contentOwners.has(entry.key)
      ? { ...entry, definition: { ...entry.definition, sourceKey: contentOwners.get(entry.key) } } : entry);
  }


  return { text, clearPage, setPageContent, setSiteBindings, finish };
}
