import { resolveHomePresentation } from "../config/homepagePresentation";
import { isCoverageProductOrder } from "./coveragePresentation";
import { isApplicantExperience } from "./applicantExperience";
import { projectCoverageAmounts, projectCoverageProduct, projectCoverageRiders } from "./coverageProductProjection";
import type { ClientConfig } from "./configuration";
import type { EffectiveSite, EffectiveSiteData } from "./effectiveSite";
import type { SiteContent } from "../content/types";
import { resolvePageCatalog } from "./pageCatalog";
import { resolveStoredFieldCollections } from "./fieldCollections";
import { resolveSharedFieldDefinition } from "./fieldDefinitionOwnership";
import { validatePhoneFieldBindings } from "./phoneFields";
import type { Tpa } from "./organizations";

type SiteConfigurationProjection = {
  client: ClientConfig;
  settings: Record<string, unknown>;
  clientIdentity: EffectiveSiteData["associationEntities"][number];
};

function put(root: Record<string, unknown>, path: string[], value: unknown) {
  if (!path.length || path.some(key => ['__proto__', 'constructor', 'prototype'].includes(key))) throw new Error('Unsafe Library path');
  let cursor = root;
  for (const key of path.slice(0, -1)) {
    if (!cursor[key] || typeof cursor[key] !== "object" || Array.isArray(cursor[key])) cursor[key] = {};
    cursor = cursor[key] as Record<string, unknown>;
  }
  cursor[path.at(-1)!] = structuredClone(value);
}
/** Legacy path assembly is confined here. These assertions describe compatibility
 * shapes; they do not validate the complete ClientConfig or SiteContent contracts.
 */
export function projectSiteConfiguration(data: EffectiveSiteData, site: EffectiveSite): SiteConfigurationProjection {
  const siteKey = site.siteKey;
  const root: Record<string, unknown> = { id: site.hostingAssociationKey, branding: {}, support: {}, pages: {}, fields: {}, coverages: {}, features: {}, flows: {} };
  for (const row of site.configuration.configurations) {
    const path = data.configurationDefinitions.find(d => d.key === row.key)?.definition.path;
    if (path) put(root, path, row.value);
  }
  if (!site.configuration.routing) throw new Error("Missing stored routing policy");
  root.routingGates = structuredClone(site.configuration.routing.definitions);
  root.branding = structuredClone(Object.fromEntries(site.configuration.branding.map(row => [row.key, row.value])));
  root.support = structuredClone(Object.fromEntries(site.configuration.support.map(row => [row.key, row.value])));
  const client = root as unknown as ClientConfig;
  if (client.coverages.productOrder !== undefined && !isCoverageProductOrder(client.coverages.productOrder, data.products.map(product => product.key))) throw new Error("Invalid configured product order");
  const identity = data.sites.find(s => s.key === siteKey);
  if (!identity) throw new Error(`Unavailable Site: ${siteKey}`);
  const clientIdentity = data.associationEntities.find(c => c.id === identity.hostingAssociationId);
  if (!clientIdentity) throw new Error(`Unavailable Client: ${identity.hostingAssociationId}`);
  client.features = { ...client.features, defaultTemplate: identity.templateType };
  if (client.applicantExperience !== undefined && !isApplicantExperience(client.applicantExperience)) throw new Error("Invalid applicant experience configuration");
  if (client.applicantExperience?.contact?.businessAddressProducts?.some(key => !site.products.some(product => product.productKey === key))) throw new Error("Invalid business-address product scope");
  if (site.configuration.pageParticipation.source === "sitePages") {
    const modes = data.pages.map(page => ({ id: page.definition.id, requirement: site.configuration.pages.find(assignment => assignment.key === page.key)?.requirement ?? "none" as const }));
    client.pages = { participationSource: "sitePages", requirements: Object.fromEntries(modes.map(page => [page.id, page.requirement])),
      excluded: modes.filter(page => page.requirement === "none").map(page => page.id),
      optional: modes.filter(page => page.requirement === "optional").map(page => page.id) };
  }
  client.coverages.enabled = site.products.map(p => p.productKey);
  client.coverages.coverageAmounts = Object.fromEntries(site.configuration.products.map(product => [product.productKey, projectCoverageAmounts(product)]));
  for (const product of site.configuration.products.filter(product => product.riderOwnership === "relational")) {
    client.coverages.overrides = { ...client.coverages.overrides, [product.productKey]: { ...client.coverages.overrides?.[product.productKey], riders: projectCoverageRiders(product) } };
  }
  client.reviewPolicy = site.configuration.reviewPolicies[0]?.value as ClientConfig['reviewPolicy'];
  const rates = site.configuration.ratePresentationPolicies[0]?.value as { praseConfigured: boolean; quoteToolEnabled: boolean };
  client.features = { ...client.features, homePageVariant: resolveHomePresentation(client.features.homePageVariant ?? 'default', rates, identity.templateType) };
  const toolSurfaces = Object.values(root.fieldSurfaces as Record<string, { kind?: string; pageKey: string; fields: Array<{ fieldKey: string }> }> ?? {}).filter(surface => surface.kind === 'tool' || surface.kind === 'controls');
  client.fields = Object.fromEntries(site.configuration.pages.map(page => [page.key, {
    hidden: page.fields.filter(field => !field.included).map(field => field.key),
    extra: site.configuration.siteStructureOwnership === "stored-structure"
      ? page.fields.filter(field => field.included && !toolSurfaces.some(surface => surface.pageKey === page.key && surface.fields.some(binding => binding.fieldKey === field.key)) && !data.pageFields.some(placement => placement.pageKey === page.key && placement.fieldKey === field.key)
        && !data.pageSectionFields.some(placement => placement.fieldKey === field.key && data.pageSections.some(section => section.key === placement.sectionKey && section.pageKey === page.key && !section.definition.collectionName))).map(field => field.key)
      : client.fields[page.key as keyof typeof client.fields]?.extra ?? [],
    overrides: Object.fromEntries(page.fields.map(field => [field.key, field.definition])),
  }]));
  return { client, settings: root, clientIdentity: structuredClone(clientIdentity) };
}

export function projectSiteContent(data: EffectiveSiteData, site: EffectiveSite): SiteContent {
  const content: Record<string, unknown> = {};
  for (const value of site.configuration.content) {
    const path = data.contentEntries.find(entry => entry.key === value.key)?.definition.path;
    if (path) put(content, path, value.value);
  }
  return content as unknown as SiteContent;
}

export function resolveSiteAdministrator(data: Pick<EffectiveSiteData, "organizations" | "organizationProfiles">, organizationId: string) {
  if (!Array.isArray(data.organizations) || !Array.isArray(data.organizationProfiles)) throw new Error("TPA snapshot unavailable. Create a new draft/release with stored TPA tables.");
  const organizations = data.organizations.filter(row => row.id === organizationId);
  if (organizations.length !== 1 || !organizations[0].key || !organizations[0].name) throw new Error(`Missing or ambiguous TPA: ${organizationId}`);
  const organization = organizations[0];
  const profiles = data.organizationProfiles.filter(row => row.organizationKey === organization.key);
  if (profiles.length !== 1) throw new Error(`Missing or ambiguous TPA profile: ${organization.key}`);
  const tpa: Tpa = { ...structuredClone(profiles[0].definition), id: organization.id, name: organization.name };
  return { tpa, tpaKey: organization.key };
}

/** Resolve authored Site requirements without opening an application or installing a Site. */
export function projectSiteRequirements(data: EffectiveSiteData, site: EffectiveSite) {
  const { client, settings, clientIdentity } = projectSiteConfiguration(data, site);
  const products = site.configuration.products.map(product => projectCoverageProduct(data, site, client, product));
  const pages = resolvePageCatalog(data, site.siteKey);
  const fieldCollections = resolveStoredFieldCollections(data, site);
  const fieldSurfaces = site.fieldSurfaces;
  if (!fieldSurfaces) throw new Error("Missing effective field surfaces");
  const fields = data.fields.map(field => resolveSharedFieldDefinition(field, data.validationRules, site.configuration.fieldDefinitionOwnership).definition);
  if (new Set(fields.map(field => field.id)).size !== fields.length) throw new Error("Duplicate field binding ID");
  validatePhoneFieldBindings(fields);
  for (const page of site.configuration.pages) {
    const included = page.fields.filter(field => field.included);
    if (new Set(included.map(field => field.definition.id)).size !== included.length) throw new Error(`Duplicate field binding ID on page: ${page.key}`);
    const scoped = new Map(fields.map(field => [field.id, field]));
    for (const field of included) scoped.set(field.definition.id, field.definition);
    validatePhoneFieldBindings([...scoped.values()]);
  }
  return { site, pages, fields, fieldCollections, fieldSurfaces, client, settings, clientIdentity, products, content: projectSiteContent(data, site) };
}

export type SiteRequirements = ReturnType<typeof projectSiteRequirements>;
