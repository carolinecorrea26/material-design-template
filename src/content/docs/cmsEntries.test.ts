import { describe, expect, it } from "vitest";
import { homeDefaults } from "../defaults";
import { cmsEntries } from "./cmsEntries";
import { siteEntities } from "../../data";
import { installPrototypeLibrary, resolvePrototypeLibrary } from "../../domain/prototypeLibrary";
import { validateSharedCatalog } from "../../persistence/sharedCatalog";
import { readSharedCatalogFile } from "../../test/sharedCatalogFile";

describe("cmsEntries", () => {
  it("represents each legal document as a single CMS item", () => {
    const legalDocuments = cmsEntries.filter(
      (entry) => entry.componentType === "Legal document" && entry.page === "Global",
    );

    expect(legalDocuments).toHaveLength(2);
    expect(legalDocuments.map((entry) => entry.component)).toEqual([
      "Terms of Use Document",
      "Privacy Notice Document",
    ]);
    expect(legalDocuments[0].globalValue).toContain("System Requirements");
    expect(legalDocuments[1].globalValue).toContain("Our Information Practices");
  });

  it("keeps experience pages and excludes every internal documentation page", () => {
    const internalPageIds = [
      "mock-email-preview",
      "site-features",
      "site-details",
      "design-system",
      "portal-admin",
      "cms",
      "portal-template-project",
      "portal-requirements-project",
    ];

    expect(cmsEntries.some((entry) => entry.page === "Advisor Portal")).toBe(true);
    for (const pageId of internalPageIds) {
      expect(cmsEntries.some((entry) => entry.id.startsWith(`managed-pages-${pageId}-`))).toBe(
        false,
      );
    }
  });

  it("excludes page registry metadata that is not rendered in the experience", () => {
    const excludedIds = [
      "managed-pages-home-title",
      "managed-pages-home-navtitle",
      "managed-pages-coverage-navtitle",
      "managed-pages-docusign-navtitle",
      "managed-pages-health-li-navtitle",
      "managed-pages-receipt-subhead",
      "managed-pages-receipt-navtitle",
      "managed-pages-resume-method-subhead",
      "managed-pages-resume-code-subhead",
      "managed-pages-advisor-login-navtitle",
    ];

    for (const id of excludedIds) {
      expect(cmsEntries.some((entry) => entry.id === id)).toBe(false);
    }

    expect(cmsEntries.some((entry) => entry.id === "managed-pages-membership-navtitle")).toBe(true);
    expect(cmsEntries.some((entry) => entry.id === "managed-pages-advisor-login-title")).toBe(true);
  });

  it("groups component copy without adding field-name prefixes", () => {
    const applicationReviewDrawer = cmsEntries.filter(
      (entry) => entry.component === "Application Review Drawer",
    );
    const membershipTransition = cmsEntries.filter(
      (entry) => entry.component === "Membership Page Transition Messages",
    );

    expect(applicationReviewDrawer).toHaveLength(1);
    expect(applicationReviewDrawer[0].globalValue).toContain("Depending on your application, additional requirements may include:");
    expect(applicationReviewDrawer[0].globalValue).not.toMatch(/(^|\n)(Title|Content):/);
    expect(membershipTransition).toHaveLength(1);
    expect(membershipTransition[0].globalValue).toContain("Saving your membership information");
    expect(membershipTransition[0].globalValue).not.toContain("1:");
  });

  it("keeps independent controls as separate, clearly named rows", () => {
    const homeButtons = cmsEntries.filter(
      (entry) => entry.page === "Home" && entry.componentType === "Button",
    );

    expect(homeButtons.map((entry) => entry.globalValue)).toEqual([
      homeDefaults.hero.ctaLabel,
      homeDefaults.hero.secondaryCtaLabel,
      homeDefaults.reviewProcessLinkLabel,
    ]);
    expect(homeButtons.map((entry) => entry.component)).toEqual([
      "Primary Hero Button",
      "Secondary Hero Button",
      "Review Process Link",
    ]);
  });

  it("uses only rendered asset values for conditional client content", () => {
    const heroImage = cmsEntries.find((entry) => entry.id === "home-hero-image");

    expect(heroImage?.globalValue).toBe(homeDefaults.hero.image.src);
    expect(heroImage?.effectiveValue("demo")).toBe(homeDefaults.hero.image.src);
    const catalog = validateSharedCatalog(readSharedCatalogFile());
    installPrototypeLibrary(resolvePrototypeLibrary(catalog.data, "asce", "cms-hero"));
    try {
      expect(heroImage?.overridden("asce")).toBe(false);
      expect(heroImage?.effectiveValue("ama")).toBe("/images/heroes/clinician-with-stethoscope.png");
      expect(heroImage?.effectiveValue("isitrust")).toBe("/images/heroes/family-at-home.png");
    } finally {
      installPrototypeLibrary(null);
    }
    expect(cmsEntries.some((entry) => entry.globalValue.includes("enabled per client"))).toBe(false);
  });

  it("includes product brochures, preserves supplied URLs and labels missing URLs with placeholders", () => {
    const brochure = cmsEntries.find((entry) => entry.id === "coverage-product-brochure-li-term")!;
    expect(brochure.globalValue).toBe("https://example.com/brochures/li-term.pdf");
    expect(brochure.effectiveValue("asce")).toBe("https://asceinsurance.com/Downloads/ASCE/brochures/ASCE-Term-Life-Brochure.pdf");
    expect(cmsEntries.some((entry) => entry.effectiveValue("csea").includes("/client/csea/li-clerical.pdf"))).toBe(true);
    expect(cmsEntries.find((entry) => entry.id === "coverage-brochure")?.effectiveValue("demo")).not.toContain("/client/demo/brochure.pdf");
  });

  it("resolves every CMS entry for every canonical Site", () => {
    for (const site of siteEntities) {
      for (const entry of cmsEntries) {
        expect(typeof entry.effectiveValue(site.id)).toBe("string");
        expect(typeof entry.overridden(site.id)).toBe("boolean");
      }
    }
  });
});
