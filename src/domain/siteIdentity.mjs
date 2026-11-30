import aliases from './siteAliases.json' with { type: 'json' };
import renamedSites from './renamedSiteKeys.json' with { type: 'json' };

export function canonicalSiteKey(key) { return Object.hasOwn(renamedSites, key) ? renamedSites[key] : Object.hasOwn(aliases, key) ? aliases[key] : key; }
export function formerSiteKeys(key) {
  return Object.entries(renamedSites).filter(([, current]) => current === key).map(([former]) => former);
}

const evidenceFields = new Set(['sourceReference', 'source', 'rawValue', 'rawText', 'formulaText', 'workbookHash', 'checklistHash', 'hash', 'baseRevision', 'revision']);
const identityField = field => /(?:Key|Id|Keys|Ids|_key|_id)$/.test(field) || ['id', 'key', 'sites', 'site'].includes(field);
const siteDictionaries = new Set(['heads', 'releaseHeads', 'sitesByKey', 'siteDefaults', 'siteOverrides', 'bySite', 'bySiteKey']);
const siteFields = new Set(['site', 'sites', 'siteScope', 'siteId', 'siteKey', 'siteIds', 'siteKeys', 'site_id', 'site_key']);
const replacements = Object.entries(aliases).map(([oldKey, newKey]) => [new RegExp(`(^|[.:])${oldKey}(?=[.:]|--|$)`, 'g'), newKey]);
function identity(value) {
  if (aliases[value]) return aliases[value];
  for (const [pattern, newKey] of replacements) value = value.replace(pattern, (_, prefix) => prefix + newKey);
  return value;
}

/** Detached compatibility read. Keep evidence and revision labels verbatim; no storage is reset. */
export function normalizeSiteReferences(value, field = '') {
  if (evidenceFields.has(field)) return value;
  if (typeof value === 'string') return siteFields.has(field) ? canonicalSiteKey(value) : identityField(field) ? identity(value) : value;
  if (Array.isArray(value)) return value.map(item => normalizeSiteReferences(item, field));
  if (value && typeof value === 'object') {
    const dictionary = siteDictionaries.has(field);
    const site = value.siteKey ?? value.siteId ?? (field === 'sites' && (value.key ?? value.id));
    const newSite = typeof site === 'string' && Object.hasOwn(renamedSites, site) ? renamedSites[site] : null;
    // A retired Site key can still be an Association key. Rewrite only records
    // assigned to that Site and keep foreign keys to the shared Association.
    const siteIdentity = item => {
      if (item === site) return newSite;
      for (const prefix of ['', 'site:', 'client:', 'association-context.']) {
        const base = prefix + site;
        if (item === base || item.startsWith(`${base}.`) || item.startsWith(`${base}--`)) return prefix + newSite + item.slice(base.length);
      }
      return item;
    };
    const entries = Object.entries(value).map(([key, item]) => [
      dictionary ? canonicalSiteKey(key) : key,
      newSite && ['id', 'key', 'sourceLinkId'].includes(key) && typeof item === 'string' ? siteIdentity(item) : normalizeSiteReferences(item, key),
    ]);
    if (dictionary && new Set(entries.map(([key]) => key)).size !== entries.length) throw new Error('Conflicting old and current Site identities. Saved references require review.');
    return Object.fromEntries(entries);
  }
  return value;
}
