import { getPrototypeLibrary, getRelatedPrototypeLibrary, type PrototypeLibrary } from '../domain/prototypeLibrary';
import { detachedSiteRepository } from "./staticSiteAdapter";
import type { Site } from "../domain/sites";
import { applicationTemplate } from '../domain/ruleTemplates.mjs';

function isHostingAssociation(library: PrototypeLibrary, id: string) {
  return id === library.clientIdentity.key || id === library.clientIdentity.id;
}

export function getHostingAssociation(id: string) {
  const active = getPrototypeLibrary();
  if (!active) return detachedSiteRepository.getHostingAssociation(id);
  return isHostingAssociation(active, id) ? getHostingAssociationForSite(active.site.siteKey) : undefined;
}
export function getTpa(id: string) {
  const active = getPrototypeLibrary();
  if (!active) return detachedSiteRepository.getTpa(id);
  return active.associationContext.tpa.id === id || active.associationContext.tpaKey === id ? structuredClone(active.associationContext.tpa) : undefined;
}
export function getTpaForAssociation(id: string) {
  const active = getPrototypeLibrary();
  if (!active) return detachedSiteRepository.getTpaForAssociation(id);
  return isHostingAssociation(active, id) ? structuredClone(active.associationContext.tpa) : undefined;
}
export function getAssociation(id: string) {
  const active = getPrototypeLibrary();
  const association = active?.associationContext.allAssociations.find(row => row.id === id);
  return active ? (association ? structuredClone(association) : undefined) : detachedSiteRepository.getAssociation(id);
}
export function getMemberAssociationsForHost(id: string) {
  const active = getPrototypeLibrary();
  if (!active) return detachedSiteRepository.getMemberAssociationsForHost(id);
  return isHostingAssociation(active, id) ? structuredClone(active.associationContext.allAssociations) : [];
}
export function getSiteAssociations(id: string) {
  if (!getPrototypeLibrary()) return detachedSiteRepository.getSiteAssociations(id);
  const library = getRelatedPrototypeLibrary(id);
  return library?.associationContext.links.filter(row => row.siteKey === library.site.siteKey)
    .map(row => ({ id: row.key, siteId: row.siteKey, associationId: row.associationKey, enabled: row.enabled })) ?? [];
}
export function getSitesForHostingAssociation(id: string): Site[] {
  const active = getPrototypeLibrary();
  if (!active) return detachedSiteRepository.getSitesForHostingAssociation(id);
  return isHostingAssociation(active, id)
    ? active.associationContext.sites.map(row => ({ id: row.key, hostingAssociationId: active.clientIdentity.key, name: row.name, templateType: row.templateType, status: row.status === 'active' ? 'active' : 'inactive' }))
    : [];
}

export function getSite(id: string): Site | undefined {
  if (!getPrototypeLibrary()) return detachedSiteRepository.getSite(id);
  const library = getRelatedPrototypeLibrary(id);
  if (!library) return undefined;
  const row = library.site;
  return {
    id: row.siteKey, hostingAssociationId: row.hostingAssociationKey, name: row.name.value,
    templateType: library.client.features?.defaultTemplate ?? applicationTemplate.default, status: 'active',
    associationSelection: structuredClone(library.associationContext.selection),
    associationBranding: structuredClone(library.associationContext.branding),
  };
}
export function getHostingAssociationForSite(id: string) {
  if (!getPrototypeLibrary()) return detachedSiteRepository.getHostingAssociationForSite(id);
  const library = getRelatedPrototypeLibrary(id);
  if (!library) return undefined;
  return structuredClone({ id: library.clientIdentity.key, tpaId: library.associationContext.tpa.id, name: library.clientIdentity.name, acronym: library.clientIdentity.acronym, branding: library.client.branding, support: library.client.support, configurationDefaults: library.client });
}

export function getEffectiveSiteConfig(id: string) {
  if (!getPrototypeLibrary()) return detachedSiteRepository.getEffectiveSiteConfig(id);
  const library = getRelatedPrototypeLibrary(id);
  if (!library) throw new Error(`Site is unavailable in the loaded catalog: ${id}`);
  return library.client;
}
export function getAssociationsForSite(id: string) {
  if (!getPrototypeLibrary()) return detachedSiteRepository.getAssociationsForSite(id);
  return structuredClone(getRelatedPrototypeLibrary(id)?.associationContext.associations ?? []);
}

export function getSiteCoverages(id: string) {
  if (!getPrototypeLibrary()) return detachedSiteRepository.getSiteCoverages(id);
  const library = getRelatedPrototypeLibrary(id);
  if (!library) return [];
  const siteId = library.site.siteKey;
  return library.products.map(product => ({ id: `${siteId}--${product.id}`, siteId, coverageId: product.id, enabled: true }));
}
