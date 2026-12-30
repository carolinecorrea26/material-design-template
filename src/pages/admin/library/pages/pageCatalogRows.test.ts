import { describe, expect, it } from "vitest";
import { projectLibraryCatalog, type LibraryCatalog } from "../../../../services/libraryCatalogService";
import { orderFieldsByPages, pageCatalogRows } from "./pageCatalogRows";
import { fieldCatalogRows } from "../fields/fieldCatalogRows";
import { fieldSurfaceRows } from "../fields/fieldSurfaceRows";
import { approvalPage, libraryLayouts, pageApplications } from './pageLibraryPaths';
import { resolveIntakeFormFlow } from '../../../../config/formFlow';
import { matchesLibraryProject } from '../../../../domain/libraryProjectState';
import { applicationFormRows } from '../../../../domain/applicationForms';
import { resolvePageCatalog } from '../../../../domain/pageCatalog';
import { readSharedCatalogFile } from '../../../../test/sharedCatalogFile';

const catalog: LibraryCatalog = { ...readSharedCatalogFile(), revision: "test" };

describe("page table requirements and field references", () => {
  it("includes each page's available modal and drawer fields with explicit container labels", () => {
    const pages = pageCatalogRows(catalog, "asce");
    const groups = (page: string) => pages.find(row => row.key === page)!.fieldGroups;
    const keys = (page: string, label: string) => { const group = groups(page).find(group => group.label === label); expect(group, `${page}/${label}; available: ${groups(page).map(row => row.label).join(", ")}`).toBeDefined(); return group!.fields.map(field => field.key); };
    expect(keys("home", "On page")).toEqual(["birth-date", "zip-postal-code", "state-province", "gender"]);
    expect(keys("home", "Quote calculator drawer")).toEqual(expect.arrayContaining(["smoker", "quote-monthly-amount"]));
    expect(keys("home", "Quote calculator drawer")).not.toContain("birth-date");
    expect(keys("home", "Quote calculator drawer")).not.toContain("gender");
    expect(keys("eligibility", "On page")).toEqual(expect.arrayContaining(["gender", "spouse-gender"]));
    expect(keys("home", "Needs calculator drawer · Life Calculator · Income")).toContain("needs-annual-income");
    expect(groups("membership").some(group => group.label === "Quote calculator drawer")).toBe(false);
    expect(groups("profile").some(group => group.label === "Quote calculator drawer")).toBe(false);
    expect(keys("profile", "Needs calculator drawer · Life Calculator · Income")).toContain("needs-years-to-replace");
    expect(keys("eligibility", "Member verification modal")).toEqual(expect.arrayContaining(["verification-method", "sq-1", "sq-2", "sq-3"]));
    expect(keys("eligibility", "Add/edit child modal")).toContain("child-first-name");
    expect(keys("eligibility", "On page")).not.toEqual(expect.arrayContaining(["verification-method"]));
    expect(keys("eligibility", "On page")).not.toEqual(expect.arrayContaining(["child-first-name"]));
    expect(keys("beneficiary", "Add/edit beneficiary modal")).toEqual(expect.arrayContaining(["beneficiary-firstName", "beneficiary-trustName", "beneficiaryType"]));
    expect(keys("beneficiary", "On page")).toContain("beneficiary-information-opt-in");
    expect(keys("profile", "Member disability insurance details modal")).toContain("di-company-name");
    expect(keys("profile", "Spouse disability insurance details modal")).toContain("di-company-name");
    for (const page of pages) for (const group of page.fieldGroups) {
      expect(new Set(group.fields.map(field => field.key)).size).toBe(group.fields.length);
      for (const field of group.fields.filter(field => field.definitionKey)) expect(catalog.data.fields.some(saved => saved.key === field.definitionKey)).toBe(true);
    }
  });

  it("lists Profile inputs in section order with follow-ups and nested controls beside their questions", () => {
    const pages = pageCatalogRows(catalog, "asce");
    const profile = pages.find(page => page.key === "profile")!.fields.map(field => field.key);
    expect(profile.slice(0, 6)).toEqual(["height-feet", "height-inches", "weight-lbs", "weight-12-months-ago-lbs", "social-security-number", "marital-status"]);
    expect(profile.slice(profile.indexOf("has-drivers-license"), profile.indexOf("has-drivers-license") + 4))
      .toEqual(["has-drivers-license", "drivers-license-number", "drivers-license-state", "intend-live-outside-us"]);
    expect(profile.indexOf("physician-first-name")).toBeGreaterThan(profile.indexOf("travel-outside-us-country"));
    expect(profile.indexOf("has-other-life-insurance")).toBeGreaterThan(profile.indexOf("physician-first-name"));
    expect(profile.indexOf("spouse-height-feet")).toBeGreaterThan(profile.indexOf("has-other-life-insurance"));
    expect(profile.slice(profile.indexOf("has-disability-insurance") + 1, profile.indexOf("has-disability-insurance") + 5))
      .toEqual(["di-company-name", "di-company-monthly-benefit", "di-company-benefit-period", "di-company-waiting-period"]);
    const membership = pages.find(page => page.key === "membership")!.fields.map(field => field.key);
    expect(membership.slice(membership.indexOf("phone"), membership.indexOf("phone") + 2)).toEqual(["phone", "phone-type"]);
  });

  it("orders fields by their first appearance in Pages, retaining every definition once", () => {
    const usages = fieldSurfaceRows(catalog, "asce");
    const fields = fieldCatalogRows(catalog, "asce", usages);
    const pages = pageCatalogRows(catalog, "asce", usages);
    const ordered = orderFieldsByPages(fields, pages).map(field => field.key);
    const pageOrder = [...new Set(pages.flatMap(page => page.fields.map(field => field.key)))];
    expect(ordered.slice(0, pageOrder.length)).toEqual(pageOrder);
    expect(ordered.slice(0, 10)).toEqual(["birth-date", "zip-postal-code", "state-province", "gender", "membership", "first-name", "last-name", "email", "phone", "phone-type"]);
    expect(new Set(ordered).size).toBe(fields.length);
    expect(ordered).toHaveLength(fields.length);
    expect(ordered.indexOf("membership")).toBeLessThan(ordered.indexOf("social-security-number"));
    const reversed = orderFieldsByPages(fields, [...pages].reverse()).map(field => field.key);
    expect(reversed.indexOf("social-security-number")).toBeLessThan(reversed.indexOf("membership"));
  });
  it("resolves page requirements from the effective Site", () => {
    const rows = pageCatalogRows(catalog, "asce");
    expect(rows.length).toBeGreaterThan(20);
    expect(rows.filter(page => page.flow === "utility").map(page => page.key)).toEqual(["error-400", "error-404", "error-500", "session-expired", "technical-error", "maintenance"]);
    expect(rows.find(page => page.key === "health-si")).toMatchObject({ enabled: true, requirement: "required" });
    expect(rows.find(page => page.key === "health-cir")).toMatchObject({ enabled: true, requirement: "required" });
    expect(rows.find(page => page.key === "payment")).toMatchObject({ requirement: "optional" });
    expect(rows.filter(page => ["resume", "advisor"].includes(page.flow)).every(page => page.requirement === "required")).toBe(true);
    expect(rows.some(page => page.definition.type === "internal")).toBe(false);
  });

  it("lists page-owned fields and links only to saved definitions in the selected catalog", () => {
    const rows = pageCatalogRows(catalog, "asce");
    expect(rows.find(page => page.key === "home")!.fields.map(field => field.name)).toEqual(["Date of birth", "ZIP / postal code", "State / province", "Gender"]);
    const membership = rows.find(page => page.key === "membership")!.fields;
    expect(membership.map(field => field.name).slice(0, 6)).toEqual(["Membership attestation", "First name", "Last name", "Email", "Phone number", "Phone type"]);
    expect(membership.some(field => field.key === "active-military")).toBe(false);
    const definitions = new Set(fieldCatalogRows(catalog, "asce").map(field => field.key));
    for (const page of rows) for (const field of page.fields) expect(definitions.has(field.key), `${page.key}/${field.key}`).toBe(true);
    expect(rows.find(page => page.key === "health-tele")!.fields.length).toBeGreaterThan(0);
  });

  it("ignores superseded saved page requirements and rejects unknown Sites", () => {
    const changed = structuredClone(catalog);
    changed.data.sitePages.find(page => page.siteKey === "asce" && page.pageKey === "health-cir")!.requirement = "none";
    expect(pageCatalogRows(changed, "asce").find(page => page.key === "health-cir")).toEqual(pageCatalogRows(catalog, "asce").find(page => page.key === "health-cir"));
    expect(pageCatalogRows(catalog, "missing-site")).toEqual([]);
  });
});


it('lists the shared Error, Maintenance and Expired routes without separate unavailable/outcome pages', () => {
  for (const siteKey of ['all', ...catalog.data.sites.map(site => site.key)]) {
    const rows = pageCatalogRows(catalog, siteKey);
    expect(rows.some(row => ['application-unavailable', 'outcome-unknown', 'link-expired'].includes(row.key))).toBe(false);
    for (const key of ['error-400', 'error-404', 'error-500', 'technical-error', 'maintenance', 'session-expired']) {
      expect(rows.find(row => row.key === key)).toMatchObject({ enabled: true, flow: 'utility', fields: [], definition: { type: 'error' } });
      expect(catalog.data.components.some(component => component.definition.examples?.some(example => example.pageKey === key && example.storyId.startsWith('pages-error-pages--')))).toBe(true);
    }
  }
}, 60000);

it('keeps page, form and field references aligned with each enrolled Site and layout', () => {
  const projected = projectLibraryCatalog(catalog);
  const forms = applicationFormRows();
  for (const site of projected.data.sites) {
    const usages = fieldSurfaceRows(projected, site.key);
    const rows = pageCatalogRows(projected, site.key, usages);
    const fields = new Set(fieldCatalogRows(projected, site.key, usages).map(field => field.key));
    expect(new Set(rows.map(row => row.key)).size).toBe(rows.length);
    for (const layout of libraryLayouts) {
      const intake = resolveIntakeFormFlow(layout, resolvePageCatalog(projected.data, site.key));
      for (const row of rows.filter(row => row.definition.flow === 'application' && row.definition.type !== 'home')) {
        const placement = { projectApplications: pageApplications(row.key) };
        const inIntake = matchesLibraryProject(placement, { state: 'Current', template: layout });
        expect(inIntake && row.enabled, `${site.key}/${layout}/${row.key}`).toBe(intake.includes(row.definition.id));
        expect(matchesLibraryProject(placement, { state: 'Future', template: layout })).toBe(layout === 'express' && !!approvalPage(row.key));
        if (approvalPage(row.key)) expect(forms.filter(form => form.id === row.key)).toHaveLength(1);
        for (const group of row.fieldGroups) for (const field of group.fields) {
          if (field.definitionKey) expect(fields.has(field.definitionKey), `${site.key}/${row.key}/${field.key}`).toBe(true);
        }
      }
    }
  }
}, 60000);
