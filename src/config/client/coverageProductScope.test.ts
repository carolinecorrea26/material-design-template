import { afterEach, expect, it } from "vitest";
import { activeCoverageProductRestriction, capturedCoverageEntryScope, restoreCoverageEntryScope, withCapturedCoverageEntryScope } from "./coverageProductScope";
import { activeCoverageCategoryRestriction } from "./coverageCategoryScope";
import { getActiveClientCoverages } from "./getActiveClientCoverages";
import { installPrototypeLibrary } from "../../domain/prototypeLibrary";
import { journeyLibrary } from "../../test/journeyFixtures";
afterEach(() => { installPrototypeLibrary(null); window.sessionStorage.clear(); });
function entry(site: string, query: string) { window.history.replaceState(null, "", `/?site=${site}&${query}`); installPrototypeLibrary(journeyLibrary(site)); return getActiveClientCoverages(); }
it("supports comma-separated category/G-number lists without expanding the Site portfolio", () => {
  const library = journeyLibrary("ama");
  const products = [library.products.find(product => product.categoryId === "LI")!, library.products.find(product => product.categoryId === "DI")!];
  const prods = [...products.map(product => product.gNumber!.primary!), "G-31139-0"];
  const result = entry("ama", `category=li,di&prods=${encodeURIComponent(prods.join(", "))}`);
  expect(result.every(product => ["LI", "DI"].includes(product.categoryId))).toBe(true);
  for (const product of products) expect(result.map(row => row.id)).toContain(product.id);
  expect(result.some(product => product.id === "li-group-term")).toBe(false);
});
it("preserves a campaign across routes, resets on a new category entry and isolates Sites", () => {
  const products = entry("ama", "category=di"), identifier = products[0].gNumber!.primary!;
  const expected = entry("ama", `category=di&prods=${identifier}`).map(product => product.id);
  window.history.replaceState(null, "", "/coverage?site=ama");
  expect(getActiveClientCoverages().map(product => product.id)).toEqual(expected);
  expect(activeCoverageProductRestriction("abe")).toBeNull();
  expect(entry("ama", "category=di").length).toBeGreaterThan(expected.length);
  expect(entry("ama", `prods=${identifier}`)).toEqual([]);
  expect(entry("ama", "category=all")).toHaveLength(journeyLibrary("ama").products.length);
});
it("captures and restores each application's scope without altering its saved answers", () => {
  window.history.replaceState(null, "", "/?category=li&prods=G-31139-0");
  activeCoverageCategoryRestriction("isitrust"); activeCoverageProductRestriction("isitrust");
  const original = { membership: "association-of-texas-professional-educators", coverageAmounts: { "li-group-term:member": 100000 } }, saved = withCapturedCoverageEntryScope("isitrust", original);
  expect(saved).toMatchObject({ ...original, coverageEntryScope: { category: "li", prods: "G-31139-0" } });
  window.history.replaceState(null, "", "/?category=di"); activeCoverageCategoryRestriction("isitrust"); activeCoverageProductRestriction("isitrust");
  restoreCoverageEntryScope("isitrust", (saved as unknown as { coverageEntryScope: unknown }).coverageEntryScope);
  expect(capturedCoverageEntryScope("isitrust")).toEqual({ category: "li", prods: "G-31139-0" });
  expect(original).not.toHaveProperty("coverageEntryScope");
  restoreCoverageEntryScope("isitrust", undefined); expect(capturedCoverageEntryScope("isitrust")).toEqual({});
  restoreCoverageEntryScope("isitrust", { category: ["li"], prods: 42 }); expect(capturedCoverageEntryScope("isitrust")).toEqual({ category: "", prods: "" });
});
