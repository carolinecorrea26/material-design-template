import { describe, expect, it } from "vitest";
import { journeySite as site, journeyLibrary, journeyAssignment, syntheticJourneySource } from "./freshStartJourneyFixtures";
import { createCoverageJourneyFixture } from "./coverageJourneyExceptionAcceptance";
import { resolveCoverageJourneyPolicy } from "../domain/coverageJourneyPolicy";
import { evaluateCoverageHousehold } from "../domain/coverageHousehold";
import { createMockPolicyVerificationService, type VerifiedPolicy } from "../domain/policyVerification";
const policies = createMockPolicyVerificationService([]);

describe("captured household reconciliation", () => {
  it("submits AVMA Basic Protection without an amount when the member meets the Disability Income prerequisite", async () => {
    const s = site("avmalifetrust");
    const productKey = "di-basic-protection";
    const dimensions = { applicantKey: "member", mode: "new" } as const;
    const fixture = createCoverageJourneyFixture(s, productKey, dimensions).input;
    const household = (inputs: typeof fixture[]) => [{ personKey: "member", applicantKey: "member" as const, inputs }];
    const reported = (amount: number) => ({ ...fixture, answers: { ...fixture.answers, "existing-disability-monthly-benefit": amount } });
    expect(await evaluateCoverageHousehold(s, household([reported(999)]), { policies })).toMatchObject({ allowed: false, submissions: null });
    expect(await evaluateCoverageHousehold(s, household([reported(1000)]), { policies })).toMatchObject({
      allowed: true, submissions: [{ productKey, amount: 0, underwritingPathway: "NA" }],
    });
    expect(await evaluateCoverageHousehold(s, household([{ ...reported(1000), amount: 1000 }]), { policies })).toMatchObject({ allowed: false, submissions: null });

    const disability = createCoverageJourneyFixture(s, "di-ltd", dimensions).input;
    expect(await evaluateCoverageHousehold(s, household([reported(0), { ...disability, amount: 1000 }]), { policies })).toMatchObject({
      allowed: true, submissions: [{ productKey, amount: 0 }, { productKey: "di-ltd", amount: 1000 }],
    });
    const existing: VerifiedPolicy = {
      policyId: "mock-avma-existing-di", ownerReference: "mock-owner", siteKey: s.siteKey, productKey: "di-ltd",
      applicantKey: "member", status: "active", amount: 1000, riders: [], permittedChanges: ["increase"],
      billing: { method: "bill-me", frequency: "monthly" }, effectiveDate: "2026-12-01", expiresAt: Date.UTC(2030, 0, 1),
    };
    const verified = createMockPolicyVerificationService([existing]);
    expect(await evaluateCoverageHousehold(s, household([reported(0)]), { policies: verified }, [existing])).toMatchObject({
      allowed: true, submissions: [{ productKey, amount: 0 }],
    });
  });

  it("recalculates primary/dependent relationships and prevents spoofed member amounts", async () => {
    const s = site("waepa");
    const member = createCoverageJourneyFixture(s, "li-group-term", { applicantKey: "member", mode: "new" }).input;
    const child = createCoverageJourneyFixture(s, "li-group-term", { applicantKey: "child", mode: "new" }).input;
    const household = [{ personKey: "member", applicantKey: "member" as const, inputs: [member], existingLifeAmount: 0 }, { personKey: "child-1", applicantKey: "child" as const, inputs: [child], existingLifeAmount: 0 }];
    const accepted = await evaluateCoverageHousehold(s, household, { policies });
    expect(accepted, JSON.stringify({ errors: accepted.errors, missing: accepted.missingFacts })).toMatchObject({ allowed: true });
    expect(accepted.submissions).toHaveLength(2);
    const orphan = await evaluateCoverageHousehold(s, household.slice(1), { policies });
    expect(orphan.allowed).toBe(false);
    expect(orphan.submissions).toBeNull();
    const twoChildren = await evaluateCoverageHousehold(s, [...household, { ...household[1], personKey: "child-2" }], { policies });
    expect(twoChildren.allowed).toBe(true);
    expect(twoChildren.submissions).toHaveLength(3);
  });
  it("accepts child-only requests only with service-verified existing primary coverage", async () => {
    const s = site("waepa"), input = createCoverageJourneyFixture(s, "li-group-term", { applicantKey: "child", mode: "new" }).input;
    const record: VerifiedPolicy = { policyId: "mock-primary", ownerReference: "mock-owner", siteKey: s.siteKey, productKey: "li-group-term", applicantKey: "member", status: "active", amount: 100000, permittedChanges: ["increase"], billing: { method: "bank-account", frequency: "monthly" }, effectiveDate: "2026-01-01", expiresAt: Date.UTC(2030, 0, 1), riders: [] };
    const people = [{ personKey: "child-1", applicantKey: "child" as const, inputs: [input], existingLifeAmount: 0 }];
    const accepted = await evaluateCoverageHousehold(s, people, { policies: createMockPolicyVerificationService([record]) }, [record]);
    expect(accepted, JSON.stringify({ errors: accepted.errors, missing: accepted.missingFacts })).toMatchObject({ allowed: true });
    expect(await evaluateCoverageHousehold(s, people, { policies }, [record])).toMatchObject({ allowed: false, submissions: null });
  });
  it("enforces synchronized billing across different people", async () => {
    const s = site("ama");
    const member = createCoverageJourneyFixture(s, "li-term", { applicantKey: "member", mode: "new" }).input;
    const spouse = createCoverageJourneyFixture(s, "li-term", { applicantKey: "spouse", mode: "new" }).input;
    const people = [{ personKey: "member", applicantKey: "member" as const, inputs: [member], existingLifeAmount: 0 }, { personKey: "spouse", applicantKey: "spouse" as const, inputs: [spouse], existingLifeAmount: 0 }];
    expect((await evaluateCoverageHousehold(s, people, { policies })).allowed).toBe(true);
    const changed = [{ ...people[0] }, { ...people[1], inputs: [{ ...spouse, payment: { method: "bill-me" as const, frequency: "semiannual" as const } }] }];
    const result = await evaluateCoverageHousehold(s, changed, { policies });
    expect(result, JSON.stringify(result)).toMatchObject({ allowed: false, submissions: null, errors: ["Household payment method and frequency must match"] });
  });
  it("blocks cross-person exclusions and invalid household identities", async () => {
    const source = syntheticJourneySource();
    journeyAssignment<{ exclusiveProducts: string[] }>(source, 'example', 'di-ltd', 'product-benefit-policy').exclusiveProducts = ['li-term'];
    const s = journeyLibrary('example', source).site;
    const a = createCoverageJourneyFixture(s, "di-ltd", resolveCoverageJourneyPolicy(s, "di-ltd")!.mappings.find(mapping => mapping.when.applicantKey === "member" && mapping.when.mode === "new")!.when).input;
    const b = createCoverageJourneyFixture(s, "li-term", { applicantKey: "spouse", mode: "new" }).input;
    const people = [{ personKey: "member", applicantKey: "member" as const, inputs: [a] }, { personKey: "spouse", applicantKey: "spouse" as const, inputs: [b] }];
    const rejected = await evaluateCoverageHousehold(s, people, { policies });
    expect(rejected).toMatchObject({ allowed: false, submissions: null });
    expect(rejected.errors).toContain("Mutually exclusive household products selected");
    expect((await evaluateCoverageHousehold(s, [people[0], people[0]], { policies })).allowed).toBe(false);
    expect((await evaluateCoverageHousehold(s, [{ ...people[0], applicantKey: "unknown" as "member", inputs: [{ ...a, applicantKey: "unknown" }] }], { policies })).allowed).toBe(false);
  });
});
