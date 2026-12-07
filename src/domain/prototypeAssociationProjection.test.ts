import { readFileSync } from "node:fs";
import { detachedSiteRepository } from "../repositories/staticSiteAdapter";
import { afterEach, expect, it, vi } from "vitest";
import { prototypeCatalogData, validateSharedCatalog } from "../persistence/sharedCatalog";
import { buildPrototypeAssociationContext } from "./prototypeAssociationProjection";
import type { ReviewPolicy } from "./reviewPolicy";
import { installPrototypeLibrary, resolveCompiledPrototypeLibrary } from "./prototypeLibrary";
import { getAssociation, getMemberAssociationsForHost, getAssociationsForSite, getHostingAssociation, getHostingAssociationForSite, getSite, getSiteAssociations, getSitesForHostingAssociation, getTpa, getTpaForAssociation } from "../repositories/sites";
import { resolveActiveAssociation } from "../data/associationSelection";
import { resolveEffectiveBranding } from "../data/resolvers";
import { getClientPageFields } from "../config/clientFields/getClientPageFields";

const data = prototypeCatalogData(validateSharedCatalog(JSON.parse(readFileSync('public/catalog/portal.json', 'utf8'))));
afterEach(() => { installPrototypeLibrary(null); vi.restoreAllMocks(); window.history.replaceState(null, "", "/"); window.sessionStorage.clear(); });

it("uses captured membership definitions and enablement without a static read", () => {
  const changed = structuredClone(data);
  const links = changed.siteAssociations.filter(row => row.siteKey === "isitrust");
  const association = changed.associations.find(row => row.key === links[0].associationKey)!;
  association.definition.name = "Stored membership organization";
  links[1].enabled = false;
  const review = changed.configurationValues.find(row => row.siteKey === 'isitrust' && row.configurationKey === 'shared.review-policy')!.value as ReviewPolicy;
  for (const block of review.blocks) if (block.when?.associationKeys) {
    block.when.associationKeys = block.when.associationKeys.filter(key => key !== links[1].associationKey);
  }
  const staticRead = vi.spyOn(detachedSiteRepository, "getAssociationsForSite");
  const installed = resolveCompiledPrototypeLibrary(changed, "isitrust", "captured");
  installPrototypeLibrary(installed);
  expect(getSite("isitrust")?.associationSelection?.mode).toBe("select");
  expect(getAssociationsForSite("isitrust")).toHaveLength(25);
  expect(resolveActiveAssociation("isitrust", { selectedAssociationId: association.key }).association?.name).toBe("Stored membership organization");
  expect(resolveActiveAssociation("isitrust", { selectedAssociationId: links[1].associationKey }).status).toBe("invalid");
  window.history.replaceState(null, "", "/membership?site=isitrust");
  expect(getClientPageFields("membership").find(field => field.id === "membership")?.options).toContainEqual({ value: association.key, label: "Stored membership organization", outcome: "member" });
  expect(staticRead).not.toHaveBeenCalled();
  association.definition.name = "Later mutation";
  const returned = getAssociationsForSite("isitrust");
  returned[0].name = "Consumer mutation";
  expect(resolveActiveAssociation("isitrust", { selectedAssociationId: association.key }).association?.name).toBe("Stored membership organization");
});

it.each(["waepa", "waepagi"])("preserves fixed Association selection for %s", siteKey => {
  installPrototypeLibrary(resolveCompiledPrototypeLibrary(data, siteKey, "fixed"));
  expect(resolveActiveAssociation(siteKey)).toMatchObject({ status: "resolved", association: { id: "waepa", hostingAssociationId: "waepa" } });
  if (siteKey === "waepa") expect(resolveActiveAssociation("waepa-standard").status).toBe("resolved");
});

it("uses stored URL policy and Association branding, including missing-logo fallback", () => {
  const changed = structuredClone(data);
  const policy = changed.sitePolicies.find(row => row.siteKey === "asce")!;
  policy.definition.associationSelection = { mode: "url-parameter", urlParameter: "association" };
  policy.definition.associationBranding = { useAssociationLogo: true };
  const link = changed.siteAssociations.find(row => row.siteKey === "asce")!;
  const association = changed.associations.find(row => row.key === link.associationKey)!;
  association.definition.logo = "/association/stored-logo.svg";
  association.definition.logoAlt = "Stored Association logo";
  installPrototypeLibrary(resolveCompiledPrototypeLibrary(changed, "asce", "url"));
  expect(resolveActiveAssociation("asce").status).toBe("missing");
  expect(resolveActiveAssociation("asce", { urlAssociationId: "foreign" }).status).toBe("invalid");
  expect(resolveActiveAssociation("asce", { urlAssociationId: association.key }).status).toBe("resolved");
  expect(resolveEffectiveBranding({ siteId: "asce", associationId: association.key })).toMatchObject({ logo: "/association/stored-logo.svg", logoAlt: "Stored Association logo" });
  delete association.definition.logo;
  const installed = resolveCompiledPrototypeLibrary(changed, "asce", "no-logo");
  installPrototypeLibrary(installed);
  expect(resolveEffectiveBranding({ siteId: "asce", associationId: association.key }).logo).toBe(installed.client.branding.logo);
});

it("rejects missing tables, broken references, duplicate links and foreign ownership", () => {
  const missing = structuredClone(data);
  Reflect.deleteProperty(missing, "associations");
  expect(() => buildPrototypeAssociationContext(missing, "asce")).toThrow("Association snapshot unavailable");
  for (const mutation of ["missing", "duplicate", "foreign"] as const) {
    const changed = structuredClone(data);
    const link = changed.siteAssociations.find(row => row.siteKey === "asce")!;
    if (mutation === "missing") link.associationKey = "missing-association";
    if (mutation === "duplicate") changed.siteAssociations.push({ ...link, id: "duplicate", key: "duplicate" });
    if (mutation === "foreign") changed.associations.find(row => row.key === link.associationKey)!.hostingAssociationKey = "ama";
    expect(() => buildPrototypeAssociationContext(changed, "asce")).toThrow();
  }
});

it("keeps Association context attached to the installed Site and uses catalog mode when uninstalled", () => {
  installPrototypeLibrary(resolveCompiledPrototypeLibrary(data, "asce", "isolation"));
  expect(getAssociationsForSite("asce").every(row => row.hostingAssociationId === "asce")).toBe(true);
  expect(resolveActiveAssociation("asce", { selectedAssociationId: "waepa" }).association?.id).not.toBe("waepa");
  installPrototypeLibrary(null);
  expect(resolveActiveAssociation("waepa").status).toBe("resolved");
});

it("uses captured TPA and Association identity for template lookups even when IDs differ from keys", () => {
  const changed = structuredClone(data);
  const client = changed.associationEntities.find(row => row.key === "waepa")!;
  const organization = changed.organizations.find(row => row.id === client.organizationId)!;
  organization.id = "persisted-tpa-uuid";
  organization.name = "Captured administrator";
  const oldClientId = client.id;
  client.id = "persisted-association-uuid";
  client.organizationId = organization.id;
  client.name = "Captured hosting Association";
  for (const site of changed.sites.filter(row => row.hostingAssociationId === oldClientId)) site.hostingAssociationId = client.id;
  const profile = changed.organizationProfiles.find(row => row.organizationKey === organization.key)!;
  profile.definition.name = "Stale copied profile name";
  profile.definition.support = { email: "captured@example.test" };
  const association = changed.associations.find(row => row.key === "waepa")!;
  association.definition.name = "Captured membership Association";
  const tpaRead = vi.spyOn(detachedSiteRepository, "getTpaForAssociation");
  const associationRead = vi.spyOn(detachedSiteRepository, "getAssociation");
  installPrototypeLibrary(resolveCompiledPrototypeLibrary(changed, "waepagi", "captured-identity"));
  expect(getHostingAssociationForSite("waepagi")).toMatchObject({ id: "waepa", name: client.name, tpaId: organization.id });
  expect(getHostingAssociation("waepa")?.name).toBe(client.name);
  expect(getTpaForAssociation("waepa")).toMatchObject({ id: organization.id, name: organization.name, support: { email: "captured@example.test" } });
  expect(getTpa(organization.id)?.name).toBe(organization.name);
  expect(getSitesForHostingAssociation("waepa").map(row => row.id).sort()).toEqual(["waepa", "waepagi"]);
  expect(getSiteAssociations("waepagi").map(row => row.associationId)).toEqual(["waepa"]);
  expect(getAssociation("waepa")?.name).toBe(association.definition.name);
  expect(getMemberAssociationsForHost("waepa").map(row => row.name)).toContain(association.definition.name);
  expect(getAssociation("unknown")).toBeUndefined();
  expect(tpaRead).not.toHaveBeenCalled();
  expect(associationRead).not.toHaveBeenCalled();
  client.name = "Later source mutation";
  expect(getHostingAssociationForSite("waepagi")?.name).toBe("Captured hosting Association");
  getTpaForAssociation("waepa")!.support!.email = "mutated@example.test";
  expect(getTpaForAssociation("waepa")?.support?.email).toBe("captured@example.test");
});

it.each(["organizations", "organizationProfiles", "missing-tpa", "duplicate-profile"])("rejects an incomplete captured TPA context: %s", mutation => {
  const changed = structuredClone(data);
  if (mutation === "organizations" || mutation === "organizationProfiles") Reflect.deleteProperty(changed, mutation);
  else if (mutation === "missing-tpa") changed.associationEntities.find(row => row.key === "asce")!.organizationId = "unknown";
  else {
    const profile = changed.organizationProfiles.find(row => row.organizationKey === changed.organizations.find(row => row.id === changed.associationEntities.find(row => row.key === "asce")!.organizationId)!.key)!;
    changed.organizationProfiles.push({ ...profile, id: "duplicate", key: "duplicate" });
  }
  expect(() => resolveCompiledPrototypeLibrary(changed, "asce", "invalid-identity")).toThrow(/TPA/);
});
