import { getRelatedPrototypeLibrary, type PrototypeLibrary } from '../domain/prototypeLibrary';
import { getHostingAssociationForSite, getEffectiveSiteConfig, getTpaForAssociation } from '../repositories/sites';
import type { SiteId } from '../domain/sites';
import { applicationSupportReference, type ApplicationSupportIds } from '../domain/applicationSupportReference';
import { readSavedApplication } from '../services/applicantSaveService';
import { projectSiteSupportContact, type SiteSupportContact } from '../domain/configuration';
export type { SiteSupportContact } from '../domain/configuration';

export function resolveApplicationSupportReference(siteId: SiteId, ids: ApplicationSupportIds = {}) {
  const explicit = applicationSupportReference(ids);
  if (explicit) return explicit;
  const params = new URLSearchParams(window.location.search);
  return applicationSupportReference({ applicationId: params.get('site') === siteId ? params.get('applicationId') ?? undefined : undefined })
    ?? applicationSupportReference({ applicationId: readSavedApplication(siteId)?.applicationId });
}

/** One contact resolution for site cards and email HTML. Email visibility stays email-specific. */
export function resolveSiteSupportContact(siteId: SiteId, library: PrototypeLibrary | null = getRelatedPrototypeLibrary(siteId)): SiteSupportContact {
  const client = library?.clientIdentity ?? getHostingAssociationForSite(siteId);
  if (!client) throw new Error(`Unknown support Site: ${siteId}`);
  const configuration = library?.client ?? getEffectiveSiteConfig(siteId);
  const administrator = library?.associationContext.tpa ?? getTpaForAssociation(client.id);
  return projectSiteSupportContact(configuration, client, administrator);
}

export function supportPhoneHref(phone: string) { return `tel:${phone.replace(/[^\d+]/g, '')}`; }
export function supportWebsiteHref(website: string) {
  const value = website.trim();
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}
