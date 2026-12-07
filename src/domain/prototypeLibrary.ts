import type { DatabaseSchema } from '../persistence/types';
import { resolvePageCatalog } from "./pageCatalog";
import { findActiveHostingAssociation, resolveCompiledEffectiveSite, type EffectiveSite, type EffectiveSiteData } from './effectiveSite';
import { hasLibraryDraftSnapshot } from './libraryDraft';
import { projectSiteRequirements } from "./siteRequirements";
import { buildPrototypeAssociationContext } from "./prototypeAssociationProjection";
import { canonicalSiteKey, siteKeyForLegacyClient } from "./siteIdentity.mjs";
import { withFreshStartCatalog } from "./freshStartCatalog";
import { installFieldDefinitions } from './fields';
import { compileRequirementCatalog, type RequirementCatalogSource } from './requirementCatalog.mjs';
import { siteUsesRequirementFields } from './requirementFields';

export type PrototypeLibrary = ReturnType<typeof resolvePrototypeLibrary>;
let active: PrototypeLibrary | null = null;
const catalogSources = new WeakMap<object, { data: EffectiveSiteData; requirements?: RequirementCatalogSource; related: Map<string, PrototypeLibrary> }>();
const isEnrolledSite = (site: EffectiveSiteData['sites'][number], requirements?: RequirementCatalogSource) =>
  site.status === 'active' && !site.deletedAt && siteUsesRequirementFields(site.key, requirements?.fields);

function availablePrototypeSites(library: PrototypeLibrary) {
  const source = catalogSources.get(library);
  if (!source) return [];
  return source.data.sites.flatMap(site => {
    if (site.key !== library.site.siteKey && !isEnrolledSite(site, source.requirements)) return [];
    const association = findActiveHostingAssociation(source.data.associationEntities, site.hostingAssociationId);
    return association ? [{ site, association }] : [];
  });
}

/** List switch targets within the loaded revision, including the open Site. */
export function getPrototypeSiteOptions(library: PrototypeLibrary) {
  return availablePrototypeSites(library).map(({ site, association }) => ({ key: site.key, name: site.displayName || site.name, associationName: association.name }));
}

/** Old client identifiers apply only when exactly one Site in this revision owns the alias. */
export function getPrototypeSiteForLegacyClient(alias: string, library: PrototypeLibrary) {
  return siteKeyForLegacyClient(availablePrototypeSites(library).map(({ site }) => site), alias);
}

export function getPrototypeLibrary(siteKey?: string) {
  return active && (siteKey === undefined || canonicalSiteKey(active.site.siteKey) === canonicalSiteKey(siteKey)) ? active : null;
}
/** Cross-Site inspection resolves the same captured source without installing it
 * or borrowing the open prototype's Site-specific decisions. */
export function getRelatedPrototypeLibrary(siteKey: string): PrototypeLibrary | null {
  if (!active) return null;
  const current = getPrototypeLibrary(siteKey);
  if (current) return current;
  const key = canonicalSiteKey(siteKey);
  const source = catalogSources.get(active);
  const site = source?.data.sites.find(row => row.key === key);
  if (!source || !site || !isEnrolledSite(site, source.requirements)
    || !findActiveHostingAssociation(source.data.associationEntities, site.hostingAssociationId)) return null;
  if (!source.related.has(key)) source.related.set(key, resolvePrototypeLibrary(source.data, key, active.revision, source.requirements));
  return source.related.get(key)!;
}

/** Unscoped reads show the template. Named Site reads require its effective projection. */
export function getPrototypePageCatalog(siteKey?: string) {
  if (!active) return null;
  if (siteKey !== undefined) return getRelatedPrototypeLibrary(siteKey)?.pages ?? null;
  return resolvePageCatalog(active.pageData);
}

export function installPrototypeLibrary(library: PrototypeLibrary | null) { active = library; installFieldDefinitions(library?.fields ?? null); }
/** Presentation adapter for the existing applicant components. All inputs come
 * from the persisted reviewed revision; no catalog imports or extraction. */
export function resolvePrototypeLibrary(data: EffectiveSiteData, siteKey: string, revision: string, requirements?: RequirementCatalogSource, siteScope?: readonly string[]) {
  siteKey = canonicalSiteKey(siteKey);
  const projected = requirements ? compileRequirementCatalog(data, requirements, siteKey, siteScope) : withFreshStartCatalog(data, siteKey, siteScope);
  return resolveCompiledPrototypeLibrary(projected, siteKey, revision, requirements);
}

/** All consumers of a compiled requirements revision project that same value. */
export function resolveCompiledPrototypeLibrary(data: EffectiveSiteData & Pick<DatabaseSchema, 'components'>, siteKey: string, revision: string, requirements?: RequirementCatalogSource) {
  const site = resolveCompiledEffectiveSite(data, siteKey);
  return projectPrototypeLibrary(data, site, revision, requirements);
}

/** Shared presentation projection. The caller supplies a resolved, validated
 * Site; the application entry points above always compile fresh-start source. */
export function projectPrototypeLibrary(data: EffectiveSiteData & Pick<DatabaseSchema, 'components'>, site: EffectiveSite, revision: string, requirements?: RequirementCatalogSource) {
  const siteKey = site.siteKey;
  const associationContext = buildPrototypeAssociationContext(data, siteKey);
  const identity = data.sites.find(row => row.key === siteKey);
  const sourceSiteKey = data.sites.find(row => row.legacyClientId === identity?.legacyClientId && !row.id.startsWith('build-site-'))?.key ?? siteKey;
  const library = {
    ...projectSiteRequirements(data, site), components: data.components, pageData: { pages: data.pages, sitePages: data.sitePages },
    sourceSiteKey, revision, associationContext,
  };
  catalogSources.set(library, { data, requirements, related: new Map() });
  return library;
}
/** A scoped preview can add its explicitly selected Site Builder record. */
export function prototypeDraftSiteScope(data: Pick<EffectiveSiteData, 'sites'>, siteKey: string, siteScope?: readonly string[]) {
  if (!siteScope || siteScope.includes(siteKey) || siteUsesRequirementFields(siteKey)) return siteScope;
  return data.sites.some(site => site.key === siteKey && site.id === `build-site-${siteKey}`) ? [...siteScope, siteKey] : siteScope;
}

export function validatePrototypeEnvelope(value: unknown, siteKey: string, siteScope?: readonly string[]) {
  const envelope = value as { mode: string; revision: string; payload: unknown };
  if (envelope?.mode !== 'mock' || typeof envelope.revision !== 'string' || !hasLibraryDraftSnapshot(envelope.payload) || envelope.payload.siteKey !== siteKey) throw new Error('Invalid persisted prototype Library');
  const data = envelope.payload.data;
  return resolvePrototypeLibrary(data, siteKey, envelope.revision, undefined, prototypeDraftSiteScope(data, siteKey, siteScope));
}
