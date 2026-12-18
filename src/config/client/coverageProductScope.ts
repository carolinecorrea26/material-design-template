import type { CoverageDefinition } from "../../domain/coverage";
import type { EffectiveSite } from "../../domain/effectiveSite";
import { resolveCoverageJourneyPolicy } from "../../domain/coverageJourneyPolicy";
import { coverageCategoryParameter, invalidCoverageEntryPage } from './coverageCategoryScope';

const entryParameters = [["applicant", "coverage-applicant-scope"], ["category", "coverage-category-scope"], ["prods", "coverage-product-scope"], ["featured_prod", "coverage-featured-product"], ["amt", "coverage-amount-defaults"], ["dprods", "coverage-amount-locks"], ["preselect", "coverage-preselect"], ["firstCategory", "coverage-first-category"]] as const;

/** Preserve amount campaign controls across routes and saved-application resume. */
export function captureCoverageAmountParameters(siteKey: string) {
  const params = new URLSearchParams(window.location.search);
  if (coverageCategoryParameter(params) === null && !["prods", "amt", "dprods", "preselect"].some(key => params.has(key))) return;
  for (const [parameter, prefix] of entryParameters.filter(([parameter]) => parameter === "amt" || parameter === "dprods" || parameter === "preselect")) {
    if (params.has(parameter)) window.sessionStorage.setItem(`${prefix}:${siteKey}`, params.get(parameter)!);
    else window.sessionStorage.removeItem(`${prefix}:${siteKey}`);
  }
}

/** Campaign product IDs include captured Association variants. */
export function coverageEntryProductNumbers(product: CoverageDefinition, site?: EffectiveSite) {
  const identifiers: (string | null | undefined)[] = [product.gNumber?.primary, ...(product.gNumber?.scoped ?? []).map(row => row.value.primary)];
  if (site) for (const mapping of resolveCoverageJourneyPolicy(site, product.id)?.mappings ?? []) identifiers.push(...Object.values(mapping.identifiers.gNumber));
  return [...new Set(identifiers.flatMap(value => {
    const number = typeof value === "string" ? value.trim().toUpperCase() : "";
    return /^G-\d+(?:-\d+)+$/.test(number) ? [number] : [];
  }))];
}

export function restrictCoverageProducts(products: CoverageDefinition[], prods: string | null, site?: EffectiveSite) {
  if (prods === null) return products;
  const requested = new Set(prods.split(",").map(value => value.trim().toUpperCase()).filter(value => /^G-\d+(?:-\d+)+$/.test(value)));
  const matches = new Set<string>();
  const prerequisites = new Map<string, Set<CoverageDefinition['applicants'][number]>>();
  for (const product of products) {
    if (!coverageEntryProductNumbers(product, site).some(number => requested.has(number))) continue;
    matches.add(product.id);
    for (const rule of product.requirements?.dependencies ?? []) {
      if (!rule.requiredNewCoverage || !product.applicants.includes(rule.applicantType)) continue;
      const { productKey } = rule.requiredNewCoverage;
      const applicants = prerequisites.get(productKey) ?? new Set();
      applicants.add(rule.requiresApplicant);
      prerequisites.set(productKey, applicants);
    }
  }
  return products.flatMap(product => {
    if (matches.has(product.id)) return [product];
    const applicants = product.applicants.filter(applicant => prerequisites.get(product.id)?.has(applicant));
    return applicants.length ? [{ ...product, applicants }] : [];
  });
}

export function activeCoverageProductRestriction(siteKey: string) {
  const key = `coverage-product-scope:${siteKey}`, params = new URLSearchParams(window.location.search);
  if (params.has("prods")) {
    // A product-only entry must not reuse another campaign's stored category.
    const value = invalidCoverageEntryPage(params) ? "" : params.get("prods")!;
    window.sessionStorage.setItem(key, value); return value;
  }
  // An explicit category starts a new campaign; omitted products means all
  // currently available products in that category. Plain routes retain scope.
  if (coverageCategoryParameter(params) !== null) { window.sessionStorage.removeItem(key); return null; }
  return window.sessionStorage.getItem(key);
}

/** Presentation-only entry context; never enables products or changes elections. */
export function activeFeaturedProduct(siteKey: string) {
  const key = `coverage-featured-product:${siteKey}`, params = new URLSearchParams(window.location.search);
  if (params.has("featured_prod")) {
    const value = params.get("featured_prod") ?? ""; window.sessionStorage.setItem(key, value); return value;
  }
  if (coverageCategoryParameter(params) !== null || params.has("prods")) { window.sessionStorage.removeItem(key); return null; }
  return window.sessionStorage.getItem(key);
}

export function activeFirstCoverageCategory(siteKey: string) {
  const key = `coverage-first-category:${siteKey}`, params = new URLSearchParams(window.location.search);
  if (params.has("firstCategory")) {
    const value = params.get("firstCategory")!; window.sessionStorage.setItem(key, value); return value;
  }
  if (coverageCategoryParameter(params) !== null || params.has("prods")) { window.sessionStorage.removeItem(key); return null; }
  return window.sessionStorage.getItem(key);
}

export function capturedCoverageEntryScope(siteKey: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [parameter, prefix] of entryParameters) {
    const value = window.sessionStorage.getItem(`${prefix}:${siteKey}`);
    if (value !== null) result[parameter] = value;
  }
  return result;
}

export function withCapturedCoverageEntryScope<T extends Record<string, unknown>>(siteKey: string, values: T): T {
  const result: Record<string, unknown> = { ...values }, scope = capturedCoverageEntryScope(siteKey);
  if (Object.keys(scope).length) result.coverageEntryScope = scope;
  else delete result.coverageEntryScope;
  return result as T;
}

/** Restored applications retain their own campaign context, not the last link
 * opened for the same Site. Legacy saves have an unrestricted context. */
export function restoreCoverageEntryScope(siteKey: string, value: unknown) {
  const validObject = value !== null && typeof value === "object" && !Array.isArray(value);
  const original = validObject ? value as Record<string, unknown> : value === undefined || value === null ? {} : { category: "", prods: "" };
  const scope = Object.hasOwn(original, 'category') || !Object.hasOwn(original, 'categories') ? original : { ...original, category: original.categories };
  for (const [parameter, prefix] of entryParameters) {
    const key = `${prefix}:${siteKey}`;
    if (typeof scope[parameter] === "string") window.sessionStorage.setItem(key, scope[parameter]);
    else if (Object.hasOwn(scope, parameter)) window.sessionStorage.setItem(key, "");
    else window.sessionStorage.removeItem(key);
  }
  if (Object.hasOwn(scope, "prods") && !Object.hasOwn(scope, "category")) window.sessionStorage.setItem(`coverage-category-scope:${siteKey}`, "");
}
