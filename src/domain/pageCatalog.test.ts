import { readFileSync } from "node:fs";
import { afterEach, expect, it } from "vitest";
import { resolvePageCatalog } from "./pageCatalog";
import { installPrototypeLibrary, resolveCompiledPrototypeLibrary, resolvePrototypeLibrary } from "./prototypeLibrary";
import { freshStartSource, withFreshStartCatalog } from "./freshStartCatalog";
import { validateSharedCatalog } from "../persistence/sharedCatalog";
import { getActiveProgressSteps } from "../config/progressSteps";
import { getConfiguredPages, getPagePath } from "../config/pages";
import { getActiveFormFlow, getResolvedFormFlow, getNextFormPageId, getPreviousFormPageId } from "../config/formFlow";
import type { FormTemplate } from "../config/template/resolveTemplate";
import express from "../../requirements/global/express.json";
import { storedApplicationPageRows } from "../pages/admin/library/storedLibraryModel";
import { getGlobalPages, getSiteDetailsPageOrder } from "../config/resolvers/resolveClientPages";
import { resolveSitePages } from "../data/resolvers";
import { getLibraryPages, getOrderedLibraryPages } from "../pages/admin/library/libraryInspection";
import { libraryRepository } from "../repositories/libraryRepository";
import { readSharedCatalogFile } from '../test/sharedCatalogFile';

const { data: baseline } = validateSharedCatalog(readSharedCatalogFile());
afterEach(() => {
  installPrototypeLibrary(null);
  sessionStorage.removeItem('activeFormTemplate');
  window.history.replaceState(null, '', '/');
});

it("keeps global routes and order authoritative across Library, prototype and navigation", () => {
  const data = structuredClone(baseline);
  const before = storedApplicationPageRows({ data, revision: 'before', analyticsTags: [] }, 'asce');
  data.pages.find(page => page.key === 'eligibility')!.definition.path = '/obsolete-eligibility';
  data.sitePages.find(page => page.siteKey === 'asce' && page.pageKey === 'contact')!.requirement = 'none';
  const catalog = { data, revision: 'test', analyticsTags: [] };
  expect(storedApplicationPageRows(catalog, 'asce')).toEqual(before);
  installPrototypeLibrary(resolvePrototypeLibrary(data, 'asce', 'test'));
  expect(getPagePath('eligibility')).toBe('/eligibility');
  expect(getConfiguredPages().find(page => page.id === 'eligibility')?.path).toBe('/eligibility');
  expect(getGlobalPages().find(page => page.id === 'eligibility')?.path).toBe('/eligibility');
  expect(getSiteDetailsPageOrder().slice(0, 3)).toEqual(['home', 'membership', 'eligibility']);
  expect(getOrderedLibraryPages().slice(0, 3).map(page => page.id)).toEqual(['home', 'membership', 'eligibility']);
  expect(libraryRepository.read('pages').find(page => page.id === 'eligibility')?.path).toBe('/eligibility');
  expect(resolveSitePages('asce').find(page => page.id === 'contact')?.effective.included).toBe(true);
  expect(getLibraryPages('effective', 'asce').some(page => page.id === 'contact')).toBe(true);
  expect(getResolvedFormFlow().slice(0, 3)).toEqual(['membership', 'eligibility', 'coverage']);
  expect(getNextFormPageId('membership')).toBe('eligibility');
  expect(getPreviousFormPageId('eligibility')).toBe('membership');
  expect(getActiveProgressSteps({}).find(step => step.id === 'getting-started')?.pageIds).toEqual(['membership', 'eligibility']);
});

it("restores shared-page availability from the global template despite removed saved assignments", () => {
  const data = structuredClone(baseline);
  data.sitePages = data.sitePages.filter(page => !(page.siteKey === 'asce' && page.pageKey === 'eligibility'));
  expect(storedApplicationPageRows({ data, revision: 'test', analyticsTags: [] }, 'asce').find(page => page.key === 'eligibility')).toBeDefined();
  installPrototypeLibrary(resolvePrototypeLibrary(data, 'asce', 'test'));
  expect(getPagePath('eligibility')).toBe('/eligibility');
});

it("matches authored page settings and intake order in all three templates across the enrolled Sites", () => {
  const source = freshStartSource();
  const data = withFreshStartCatalog(baseline);
  const sites = data.sites.filter(site => site.status === 'active');
  const pages = Object.values(source.pages)
    .filter(page => page.definition.flow === 'application' && page.definition.type !== 'home')
    .sort((first, second) => first.position - second.position);
  const postApproval = new Set(express.postApprovalPages.map(({ page }) => page));
  expect(sites).toHaveLength(13);
  for (const site of sites) {
    const resolved = resolveCompiledPrototypeLibrary(data, site.key, 'all-site-layout-audit');
    installPrototypeLibrary(resolved);
    const assignments = source.fields.sitePages?.[site.key] as Record<string, { requirement?: string }> | undefined;
    const settings = pages.map(page => {
      const id = page.consumerKey ?? page.page;
      const requirement = assignments?.[id]?.requirement ?? source.pageDefaults.pages[id].requirement;
      expect(resolved.site.configuration.pages.find(value => value.key === id)?.requirement, `${site.key}/${id}`).toBe(requirement);
      return { id, requirement };
    });
    const current = settings.filter(page => page.requirement !== 'none').map(page => page.id);
    for (const template of ['multi', 'single', 'express'] satisfies FormTemplate[]) {
      window.history.replaceState(null, '', `/?site=${site.key}&template=${template}`);
      const expected = template === 'express' ? current.filter(page => !postApproval.has(page)) : current;
      expect(getResolvedFormFlow(), `${site.key}/${template}`).toEqual(expected);
      expect(getNextFormPageId('membership')).toBe('eligibility');
      expect(getActiveFormFlow({})).toEqual(expect.arrayContaining(['membership', 'eligibility', 'coverage', 'review', 'docusign', 'receipt']));
      expect(getActiveFormFlow({}).some(page => page === 'payment' || page === 'beneficiary' || page.startsWith('health-'))).toBe(false);
    }
  }
}, 60000);

it("rejects ambiguous or invalid saved routes and page relationships", () => {
  const data = structuredClone(baseline);
  data.pages[1].definition.path = data.pages[0].definition.path;
  expect(() => resolvePageCatalog(data)).toThrow("Invalid stored page");
  data.pages[1].definition.path = "https://example.com";
  expect(() => resolvePageCatalog(data)).toThrow("Invalid stored page");
  const duplicate = structuredClone(baseline);
  duplicate.sitePages.find(page => page.siteKey === "asce" && page.pageKey === "membership")!.position = 0;
  expect(() => resolvePageCatalog(duplicate, "asce")).toThrow("Ambiguous stored page order");
});
