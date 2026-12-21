import { beforeAll, describe, expect, it } from "vitest";
import type { DatabaseSchema } from "../persistence/types";
import { journeyCatalog } from "../test/journeyFixtures";
import { withFreshStartCatalog } from "./freshStartCatalog";
import { resolveCompiledEffectiveSite, resolveEffectiveEligibility, resolveEffectiveUnderwriting } from "./effectiveSite";
import { effectiveConfigurationTables, resolveEffectiveAmount } from "./effectiveConfiguration";

// Guards run on the compiled shared catalog. Edits apply after compilation so the
// resolver sees them; resolveEffectiveSite would recompile from authored requirements.
let db: DatabaseSchema;
beforeAll(() => { db = withFreshStartCatalog(structuredClone(journeyCatalog.data), "asce"); }, 120000);
const resolve = (data: DatabaseSchema) => resolveCompiledEffectiveSite(data, "asce");
describe("Effective configuration resolver guards (compiled shared catalog)", () => {
  it("executes every advertised capability with its required facts", () => {
    const site = resolve(db);
    expect(site.resolution.implementedScopes.filter(s => s.decisions.includes("underwriting")).length).toBe(4);
    for (const scope of site.resolution.implementedScopes) {
      const applicant = site.products.find(p => p.productKey === scope.productKey)!.applicants.find(a => a.applicantKey === scope.applicantKey)!;
      const c = applicant.constraints!.value;
      const product = site.configuration.products.find(p => p.productKey === scope.productKey)!;
      const income = site.configuration.coverageRequirements?.find(r => r.product === scope.productKey && (r.applicants as string[]).includes(scope.applicantKey) && r.configuration === "coverage-minimum-annual-income")?.value;
      const facts = { ageYears: c.minimumAgeYears ?? 1, ageDays: c.minimumAgeDays ?? 365, fullTimeStudent: false, workHoursPerWeek: c.minimumWorkHours ?? 0, averageMonthlyIncome: typeof income === "number" ? income / 12 : undefined,
        selectedPlans: product.dependencies.filter(r => r.value.applicantTypeKey === scope.applicantKey).map(({ value: r }) => ({ productKey: scope.productKey, categoryKey: r.categoryKey, applicantKey: r.requiresApplicantKey })) };
      expect(resolveEffectiveEligibility(site, scope.productKey, scope.applicantKey, facts).status, `${scope.productKey}/${scope.applicantKey}`).toBe("resolved");
      if (scope.decisions.includes("underwriting")) {
        const band = applicant.underwriting[0].value;
        expect(resolveEffectiveUnderwriting(site, scope.productKey, scope.applicantKey, band.minimumAge, band.minimumAmount + (band.minimumAmountExclusive ? 1 : 0)).status).toBe("resolved");
      }
    }
  });
  it("withdraws capabilities for missing, conditional, duplicate applicant assignments and invalid plan limits", () => {
    for (const mutation of ["missing", "conditional", "duplicate", "maximum"] as const) {
      const changed = structuredClone(db);
      const row = changed.productApplicantEligibility.find(r => r.siteKey === "asce" && r.productKey === "li-10yr" && r.applicantTypeKey === "member")!;
      if (mutation === "missing") changed.productApplicantEligibility = changed.productApplicantEligibility.filter(r => r !== row);
      if (mutation === "conditional") row.conditionKey = "unsupported";
      if (mutation === "duplicate") changed.productApplicantEligibility.push({ ...row, key: "duplicate-assignment", id: "duplicate-assignment" });
      if (mutation === "maximum") changed.maximumPlanRules.push({ ...row, id: "invalid-limit", key: "invalid-limit", siteKey: "asce", productKey: "li-10yr", applicantTypeKey: "member", categoryKey: "LI", count: -1 });
      const site = resolve(changed);
      expect(site.resolution.implementedScopes.some(s => s.productKey === "li-10yr" && s.applicantKey === "member"), mutation).toBe(false);
      expect(resolveEffectiveEligibility(site, "li-10yr", "member", 30).status, mutation).toBe("unresolved");
    }
  });
  it("resolves semantic targets independently of legacy paths and definition keys", () => {
    // Path-addressed definitions (fieldSurfaces, coverageRequirements, routingGates) keep their paths.
    const changed = structuredClone(db);
    expect(changed.configurationDefinitions.some(row => row.definition.target)).toBe(true);
    changed.configurationDefinitions.forEach((row, index) => {
      const previous = row.key;
      row.key = `semantic-${index}`;
      if (row.definition.target) row.definition.path = ["irrelevant", "legacy", "path"];
      changed.configurationValues.filter(v => v.configurationKey === previous).forEach(v => { v.configurationKey = row.key; });
    });
    const products = (data: DatabaseSchema) => resolve(data).configuration.products.map(p => ({ presentation: p.presentation, riders: p.riders }));
    expect(products(changed)).toEqual(products(db));
  });
  it("is deterministic across every persisted table and detached from input", () => {
    const changed = structuredClone(db);
    for (const rows of Object.values(changed)) if (Array.isArray(rows)) rows.reverse();
    expect(resolve(changed)).toEqual(resolve(db));
    const site = resolve(changed);
    site.configuration.pages[0].fields[0].definition.label = "changed";
    expect(resolve(changed).configuration.pages[0].fields[0].definition.label).not.toBe("changed");
  });
  it("exposes conditional flow behavior explicitly", () => {
    const site = resolve(db);
    expect(site.configuration.issues.some(i => i.domain === "flows" && i.reason.includes("predicate"))).toBe(true);
    expect(site.runtimeActivation).toBe("pending-phase-6");
  });
  it("marks missing references unresolved and rejects ambiguous configuration values", () => {
    const changed = structuredClone(db);
    const rule = changed.productAmountRules.find(r => r.siteKey === "asce")!;
    rule.amountPatternKey = "missing-pattern";
    expect(resolve(changed).configuration.issues).toContainEqual(expect.objectContaining({ key: "missing-pattern" }));
    const value = changed.configurationValues.find(r => r.scope === "global")!;
    changed.configurationValues.push({ ...value, id: "duplicate", key: "duplicate" });
    expect(() => resolve(changed)).toThrow("Ambiguous configurationValues");
  });
  it("executes child age/day, student, and dependent coverage constraints", () => {
    const site = resolve(db);
    const product = site.products.find(p => p.applicants.some(a => a.applicantKey === "child" && a.constraints))!;
    const c = product.applicants.find(a => a.applicantKey === "child")!.constraints!.value;
    const facts = { ageDays: Math.max(c.minimumAgeDays ?? 0, 365), ageYears: c.minimumAgeYears ?? 1, fullTimeStudent: false, selectedPlans: [{ productKey: product.productKey, categoryKey: "LI", applicantKey: "member" }] };
    expect(resolveEffectiveEligibility(site, product.productKey, "child", facts)).toMatchObject({ status: "resolved", eligible: true });
    expect(resolveEffectiveEligibility(site, product.productKey, "child", { ...facts, selectedPlans: [] })).toMatchObject({ status: "resolved", eligible: false });
    expect(resolveEffectiveEligibility(site, product.productKey, "child")).toMatchObject({ status: "needs-information" });
    expect(c.minimumAgeDays).not.toBeNull();
    expect(resolveEffectiveEligibility(site, product.productKey, "child", { ...facts, ageDays: c.minimumAgeDays! - 1 })).toMatchObject({ status: "resolved", eligible: false });
    expect(c.maximumAgeYears).not.toBeNull(); expect(c.studentMaximumAgeYears).not.toBeNull();
    expect(resolveEffectiveEligibility(site, product.productKey, "child", { ...facts, ageYears: c.maximumAgeYears! + 1, fullTimeStudent: false })).toMatchObject({ status: "resolved", eligible: false });
    expect(resolveEffectiveEligibility(site, product.productKey, "child", { ...facts, ageYears: c.studentMaximumAgeYears!, fullTimeStudent: true })).toMatchObject({ status: "resolved", eligible: true });
  });
  it("evaluates explicit amount boundaries, rejects malformed patterns and never selects ambiguous scopes", () => {
    const configuration = resolve(db).configuration;
    for (const [amount, allowed] of [[99999, false], [100000, true], [100001, false], [2000000, true], [2000001, false]] as const) {
      expect(resolveEffectiveAmount(configuration, "li-10yr", { applicantKey: "member", amount })).toMatchObject({ status: "resolved", allowed });
    }
    expect(resolveEffectiveAmount(configuration, "li-10yr", { applicantKey: "member" }).status).toBe("needs-information");
    expect(resolveEffectiveAmount(configuration, "li-10yr", { applicantKey: "unknown", amount: 100000 }).status).toBe("unresolved");
    const changed = structuredClone(db);
    const rule = changed.productAmountRules.find(r => r.siteKey === "asce" && r.productKey === "li-10yr" && r.applicantTypeKey === "member")!;
    const band = changed.amountBands.find(r => r.amountPatternKey === rule.amountPatternKey)!;
    band.increment = 0;
    expect(resolveEffectiveAmount(resolve(changed).configuration, "li-10yr", { applicantKey: "member", amount: 100000 }).status).toBe("unresolved");
    band.increment = 10000;
    changed.productAmountRules.push({ ...rule, key: "ambiguous", id: "ambiguous" });
    expect(resolveEffectiveAmount(resolve(changed).configuration, "li-10yr", { applicantKey: "member", amount: 100000 }).status).toBe("unresolved");
  });
  it("resolves linked plan, question-set and page-section records with provenance", () => {
    const changed = structuredClone(db);
    const plan = changed.coveragePlanDefinitions[0];
    const questionSet = changed.questionSets[0];
    changed.productCoveragePlans.push({ ...plan, id: "test-plan-link", key: "test-plan-link", productKey: "li-10yr", planKey: plan.key, applicantTypeKey: "member" });
    changed.productQuestionSets.push({ ...questionSet, id: "test-question-link", key: "test-question-link", productKey: "li-10yr", questionSetKey: questionSet.key, applicantTypeKey: "member" });
    const configuration = resolve(changed).configuration;
    const product = configuration.products.find(p => p.productKey === "li-10yr")!;
    expect(product.plans.find(p => p.key === "test-plan-link")!.definition!.key).toBe(plan.key);
    expect(product.questionSets.find(p => p.key === "test-question-link")!.definition!.key).toBe(questionSet.key);
    expect(configuration.pages.some(p => p.sections.some(s => s.fields.length > 0))).toBe(true);
    changed.productQuestionSets.find(r => r.key === "test-question-link")!.questionSetKey = "missing";
    expect(resolve(changed).configuration.issues).toContainEqual(expect.objectContaining({ domain: "questionSets", key: "missing" }));
  });
  it("does not treat embedded catalog amount blobs as normalized policy", () => {
    const changed = structuredClone(db);
    const amounts = (data: DatabaseSchema) => resolve(data).configuration.products.find(p => p.productKey === "li-10yr")!.amounts;
    const before = amounts(changed);
    changed.products.find(p => p.key === "li-10yr")!.definition.coverageAmounts = [{ selections: [{ type: "range", min: 1, max: 2, increment: 1 }] }];
    expect(amounts(changed)).toEqual(before);
  });
  it("reads no compatibility or extraction table", () => {
    for (const table of effectiveConfigurationTables) expect(table).not.toMatch(/sourceRequirements|siteConfigurations|sourceWorkbook/);
  });
});
