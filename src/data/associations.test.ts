import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getClientPageFields, resolveAssociationMembershipField } from "../config/clientFields/getClientPageFields";
import { resolveMappedFields } from "../domain/requirementFields";
import {
  getAssociation,
  getMemberAssociationsForHost,
  getAssociationsForSite,
  getSite,
  getSiteAssociations,
  resolveActiveAssociation,
  resolveAssociationSelection,
  resolveBranding,
  type Association,
  type Site,
} from ".";
import { isitrustAssociationCount } from "./associations";
import { detachedSiteRepository } from "../repositories/staticSiteAdapter";
import { installPrototypeLibrary, resolveCompiledPrototypeLibrary } from '../domain/prototypeLibrary';
import { prototypeCatalogData, validateSharedCatalog } from '../persistence/sharedCatalog';
const { associationEntities, getSitesForAssociation, siteAssociationEntities, validateAssociationIntegrity } = detachedSiteRepository;

const membershipField = resolveMappedFields({ component: "membership" }, { includeAll: true }).find(field => field.id === "membership")!;

afterEach(() => installPrototypeLibrary(null));

const urlSite: Site = {
  id: "asce-url-proof",
  hostingAssociationId: "asce",
  name: "URL Association proof",
  templateType: "multi",
  status: "active",
  associationSelection: { mode: "url-parameter", urlParameter: "association" },
  associationBranding: { useAssociationLogo: true },
};

const urlAssociation: Association = {
  id: "url-proof-association",
  hostingAssociationId: "asce",
  name: "URL Proof Association",
  logo: "/association/url-proof.png",
  logoAlt: "URL Proof Association logo",
};

describe("canonical Association model", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    window.sessionStorage.clear();
  });

  it("represents one Client → one Site → one fixed Association", () => {
    expect(getAssociationsForSite("asce").map((entry) => entry.id)).toEqual([
      "american-society-of-civil-engineers",
    ]);
    expect(resolveActiveAssociation("asce").association?.name).toBe(
      "American Society of Civil Engineers",
    );
  });

  it("represents one Client → multiple Sites → the same Association", () => {
    expect(getSitesForAssociation("waepa").map((site) => site.id)).toEqual([
      "waepa",
      "waepagi",
    ]);
    expect(getMemberAssociationsForHost("waepa")).toHaveLength(1);
  });

  it("represents one Client → one Site → many Associations", () => {
    expect(getAssociationsForSite("isitrust")).toHaveLength(
      isitrustAssociationCount,
    );
    expect(isitrustAssociationCount).toBe(25);
  });

  it("keeps every Association and SiteAssociation foreign key valid", () => {
    expect(validateAssociationIntegrity()).toEqual([]);
    expect(new Set(associationEntities.map((entry) => entry.id)).size).toBe(
      associationEntities.length,
    );
    expect(new Set(siteAssociationEntities.map((entry) => entry.id)).size).toBe(
      siteAssociationEntities.length,
    );
    for (const relationship of siteAssociationEntities) {
      expect(getSite(relationship.siteId)?.hostingAssociationId).toBe(
        getAssociation(relationship.associationId)?.hostingAssociationId,
      );
    }
  });

  it("does not resolve an Association owned by another Client", () => {
    const foreignAssociation: Association = {
      id: "foreign-association",
      hostingAssociationId: "ama",
      name: "Foreign Association",
    };
    expect(
      resolveAssociationSelection(
        urlSite,
        [foreignAssociation],
        { urlAssociationId: foreignAssociation.id },
      ).status,
    ).toBe("invalid");
  });

  it("resolves fixed Associations deterministically", () => {
    expect(resolveActiveAssociation("waepa")).toMatchObject({
      status: "resolved",
      association: { id: "waepa" },
    });
    expect(resolveActiveAssociation("waepagi")).toMatchObject({
      status: "resolved",
      association: { id: "waepa" },
    });
  });

  it("resolves a valid association URL value against enabled canonical data", () => {
    expect(
      resolveAssociationSelection(urlSite, [urlAssociation], {
        urlAssociationId: urlAssociation.id,
      }),
    ).toMatchObject({ status: "resolved", association: urlAssociation });
  });

  it("returns explicit missing/invalid states without exposing arbitrary text", () => {
    expect(resolveAssociationSelection(urlSite, [urlAssociation]).status).toBe("missing");
    const invalid = resolveAssociationSelection(urlSite, [urlAssociation], {
      urlAssociationId: "<img src=x onerror=alert(1)>",
    });
    expect(invalid.status).toBe("invalid");
    expect(invalid.association).toBeUndefined();
    expect(invalid.message).not.toContain("<img");
  });

  it("uses the resolved URL Association in the membership attestation label", () => {
    const resolution = resolveAssociationSelection(urlSite, [urlAssociation], {
      urlAssociationId: urlAssociation.id,
    });
    expect(
      resolveAssociationMembershipField(
        membershipField,
        urlSite,
        [urlAssociation],
        resolution,
      ).label,
    ).toBe("Are you a member of URL Proof Association?");
  });

  it("can resolve a canonical URL-selected Association logo", () => {
    const asceBranding = getAssociation("american-society-of-civil-engineers")!;
    const effective = resolveBranding(
      {
        name: "ASCE Client",
        acronym: "ASCE",
        logo: "/client/asce/logo.png",
        logoAlt: "ASCE client logo",
      },
      urlSite,
      urlAssociation,
    );
    expect(asceBranding.logo).toBe("/client/asce/logo.png");
    expect(effective).toMatchObject({
      logo: "/association/url-proof.png",
      logoAlt: "URL Proof Association logo",
    });
  });

  it("generates select-mode options from canonical Site Associations", () => {
    const site = getSite("isitrust")!;
    const associations = getAssociationsForSite(site.id);
    const resolved = resolveAssociationMembershipField(
      membershipField,
      site,
      associations,
      { status: "unselected" },
    );
    expect(resolved.options).toEqual(
      associations.map((association) => ({
        label: association.name,
        value: association.id,
        outcome: "member",
      })),
    );
  });

  it("retains every ISITRUST Association choice after migration", () => {
    window.history.replaceState(null, "", "/?site=isitrust");
    const site = getSite("isitrust")!;
    const membership = resolveAssociationMembershipField(membershipField, site, getAssociationsForSite(site.id), { status: "unselected" });
    expect(membership).toMatchObject({
      label: membershipField.configurations!.association.label,
      inputType: "searchable-select",
    });
    expect(membership?.options).toHaveLength(25);
    expect(membership?.options?.[0]).toEqual({
      label: "Akron Bar Association",
      value: "akron-bar-association", outcome: "member",
    });
    expect(membership?.options?.at(-1)).toEqual({
      label: "USA Fencing",
      value: "usa-fencing", outcome: "member",
    });
  });

  it("keeps WAEPA's special membership behavior intact", () => {
    window.history.replaceState(null, "", "/?site=waepa");
    const membership = getClientPageFields("membership").find(
      (field) => field.id === "membership",
    );
    expect(membership).toMatchObject({
      label: "Are you a current WAEPA member, or are you becoming a new member?",
      inputType: "radio",
      options: [
        { label: "New Member", value: "new" },
        { label: "Current Member", value: "current" },
      ],
    });
  });

  it("keeps existing fixed single-Association client fields behaviorally intact", () => {
    const catalog = validateSharedCatalog(JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')));
    installPrototypeLibrary(resolveCompiledPrototypeLibrary(prototypeCatalogData(catalog), 'avmalifetrust', 'fixed-association-site'));
    window.history.replaceState(null, "", "/?site=avma");
    const membership = getClientPageFields("membership").find(
      (field) => field.id === "membership",
    );
    expect(membership?.label).toBe(
      "Are you a member of the American Veterinary Medical Association?",
    );
    expect(getSiteAssociations("avma")).toHaveLength(1);
  });
});
