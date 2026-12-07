import { libraryApplicantLabel } from "./libraryApplicants";

export function legacyCoverageLibraryHref(domain: string | undefined, search: URLSearchParams): string | undefined {
  const dataset = search.get("dataset");
  const view = search.get("view");
  const coverageView = search.get("coverageView");
  const recordType = search.get("recordType");
  const legacyPolicies = domain === "rules" && view === "coverage-policies";
  const coverageDomain = domain === "coverage" || domain === "products";
  const configurationCoverage = domain === "configurations" && view === "coverage";
  const oldCoverage = configurationCoverage && coverageView === "products" || coverageDomain && (
    domain === "products" || dataset || recordType || coverageView || view === "records" || search.has("section") || search.get("table") === "rules"
  );
  const riders = /^rider/i.test(dataset ?? recordType ?? "") || dataset === "productRiders" || view === "riders"
    || (legacyPolicies && (/rider/i.test(search.get("q") ?? "") || search.get("section") === "riders"));
  let destination: [domain: string, view: string | null] | undefined;

  if (domain === "formulas" || domain === "rules" && view === "calculations") destination = ["rules", null];
  else if (domain === "coverage-review" || (coverageDomain || configurationCoverage) && coverageView === "review") destination = ["rules", "review"];
  else if ((coverageDomain || configurationCoverage) && coverageView === "settings") destination = ["configurations", "coverage"];
  else if (oldCoverage || legacyPolicies) destination = ["coverage", riders ? "riders" : null];
  if (!destination) return;

  const [nextDomain, nextView] = destination;
  const next = new URLSearchParams(search);
  for (const key of ["coverageView", "dataset", "recordType", "section", "filter.scope"]) next.delete(key);
  if (nextView) next.set("view", nextView);
  else next.delete("view");
  if (nextDomain === "coverage") {
    if (next.has("table")) next.set("table", riders ? "riders" : "products");
    const applicant = next.get("applicant");
    if (applicant) next.set("applicant", libraryApplicantLabel(applicant) ?? applicant);
  }
  if (nextDomain === "rules" && nextView === "review" && next.has("table")) next.set("table", "semanticRequirements");
  return `/admin-center/library/${nextDomain}?${next}`;
}
