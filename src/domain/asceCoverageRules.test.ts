import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { validateSharedCatalog } from "../persistence/sharedCatalog";
import { resolvePrototypeLibrary, installPrototypeLibrary } from "./prototypeLibrary";
import { coverageLifeMaximumError } from "./coverageSubmitValidation";
import { resolveApplicationCoverage, validateApplicationCoverages } from "./coverageRuntime";
import { resolveNormalizedResidency } from "./residencyPolicy";
import { freshStartSource } from "./freshStartCatalog";
import { compileRequirementCatalog } from "./requirementCatalog.mjs";
import { buildGlobalTemplate } from "../dev/storybook/globalTemplate";
import { getCoverageAmountChoices } from "../utils/coverageAmounts";
import { readSharedCatalogFile } from '../test/sharedCatalogFile';

const catalog = { ...validateSharedCatalog(readSharedCatalogFile()), revision: "test:asce-next-rules", siteScope: ["asce"] };
const library = resolvePrototypeLibrary(catalog.data, "asce", catalog.revision);
const base = { membership: "yes", "birth-date": "1990-01-01", "spouse-birth-date": "1990-01-01", "state-province": "NY", dependents: ["spouse"], gender: "male", smoker: "no", "spouse-gender": "female", "spouse-smoker": "no" };
const life = (a: number, b: number) => ({ ...base, coverageSelections: ["li-10yr", "li-20yr"], productApplicants: { "li-10yr": ["member"], "li-20yr": ["member"] }, coverageAmounts: { "li-10yr:member": a, "li-20yr:member": b } });
beforeEach(() => { vi.setSystemTime(new Date("2026-11-08T17:00:00Z")); installPrototypeLibrary(library); });
afterEach(() => { vi.useRealTimers(); installPrototypeLibrary(null); });

describe("ASCE confirmed Coverage Next and residency rules", () => {
  it.each([
    ["li-term", [10000, 1000000, 10000], [10000, 1000000, 10000], [10000]],
    ["li-10yr", [100000, 2000000, 10000], [100000, 2000000, 10000], [10000]],
    ["li-20yr", [100000, 2000000, 10000], [100000, 2000000, 10000], [10000]],
    ["li-add", [50000, 500000, 50000], [50000, 250000, 50000], [10000]],
    ["di-ltd", [150, 8550, 150], [500], []],
  ] as const)("projects the confirmed offering amounts for %s", (key, member, spouse, child) => {
    const product = library.products.find(row => row.id === key)!;
    for (const [role, schedule] of [["member", member], ["spouse", spouse], ["child", child]] as const) {
      const [minimum, maximum, increment] = schedule;
      const expected = schedule.length === 3 ? Array.from({ length: (maximum - minimum) / increment + 1 }, (_, index) => minimum + index * increment) : [...schedule];
      expect(getCoverageAmountChoices(product, role)).toEqual(expected);
    }
  });
  it("rejects combined selections over the MCR ceiling on Coverage Next", () => {
    const values = life(1500000, 1500000);
    expect(validateApplicationCoverages(library.products, values, { deferProfileUnderwriting: true })).toBeUndefined();
    expect(coverageLifeMaximumError(library.site, library.products, values)).toContain("$2,000,000");
    expect(coverageLifeMaximumError(library.site, library.products, life(1000000, 1000000))).toBeUndefined();
    expect(coverageLifeMaximumError(library.site, library.products, life(1000000, 1010000))).toContain("$2,000,000");
  });

  it("checks each person separately and ignores unselected amounts and later Profile answers", () => {
    const values = { ...life(1000000, 1000000), productApplicants: { "li-10yr": ["member", "spouse"], "li-20yr": ["member", "spouse"] }, coverageAmounts: { ...life(1000000, 1000000).coverageAmounts, "li-10yr:spouse": 1000000, "li-20yr:spouse": 1000000, "li-term:member": 1000000 }, "has-other-life-insurance": "yes", "existing-life-insurance-amount": "9000000" };
    expect(coverageLifeMaximumError(library.site, library.products, values)).toBeUndefined();
    const error = coverageLifeMaximumError(library.site, library.products, { ...values, coverageAmounts: { ...values.coverageAmounts, "li-20yr:spouse": 1010000 } });
    expect(error).toContain("Your Spouse");
    expect(error).toContain("$2,000,000");
  });

  it("derives level-Life upper choices and the aggregate from one authored maximum", () => {
    const source = structuredClone(freshStartSource());
    (source.siteCoveragePolicies.asce as { lifeMaximum: { maximum: number } }).lifeMaximum.maximum = 2500000;
    const compiled = compileRequirementCatalog(catalog.data, source, "asce");
    const aggregate = compiled.configurationValues.filter(row => row.siteKey === "asce" && compiled.configurationDefinitions.find(definition => definition.key === row.configurationKey)?.definition.target?.kind === "site-life-aggregate");
    expect(aggregate).toHaveLength(1);
    expect(aggregate[0].value).toMatchObject({ groups: [{ maximum: 2500000 }] });
    for (const product of ["li-10yr", "li-20yr"]) for (const person of ["member", "spouse"]) {
      const rule = compiled.productAmountRules.find(row => row.siteKey === "asce" && row.productKey === product && row.applicantTypeKey === person)!;
      expect(compiled.amountBands.filter(row => row.amountPatternKey === rule.amountPatternKey).at(-1)?.maximum).toBe(2500000);
      expect(Math.max(...compiled.underwritingBands.filter(row => row.siteKey === "asce" && row.productKey === product && row.applicantTypeKey === person && row.pathway === "FUW").map(row => row.maximumAmount ?? 0))).toBe(2500000);
    }
    const tli = compiled.productAmountRules.find(row => row.siteKey === "asce" && row.productKey === "li-term" && row.applicantTypeKey === "member")!;
    expect(compiled.amountBands.find(row => row.amountPatternKey === tli.amountPatternKey)?.maximum).toBe(1000000);
  });

  it.each(["member", "spouse"] as const)("offers Disability in PR and Canada except Quebec for %s", person => {
    const product = library.products.find(product => product.id === "di-ltd")!;
    const values = { ...base, "hours-worked-per-week": "30", "spouse-hours-worked-per-week": "30", "average-monthly-income": "5000", "spouse-average-monthly-income": "1000", "self-employed-under-one-year": "no", coverageSelections: ["di-ltd"], productApplicants: { "di-ltd": ["member", "spouse"] }, coverageAmounts: { "di-ltd:member": 1500, "di-ltd:spouse": 500 } };
    for (const [state, jurisdiction, expected] of [["PR", "US-PR", true], ["ON", "CA-ON", true], ["CA-BC", "CA-BC", true], ["QC", "CA-QC", false], ["NC", "US-NC", false], ["VT", "US-VT", false], ["WA", "US-WA", false], ["GU", "US-GU", false], ["VI", "US-VI", false], ["NH", "US-NH", person === "member"]] as const) {
      expect(resolveNormalizedResidency(library.site, product.id, person, { jurisdiction }).allowed, `${person}/${jurisdiction}`).toBe(expected);
      expect(resolveApplicationCoverage(product, person, { ...values, "state-province": state }, library.products).selectable, `${person}/${state}`).toBe(expected);
    }
  });

  it.each([
    { monthly: 1666, hours: 30, short: "no", maximum: 0 },
    { monthly: 1667, hours: 30, short: "no", maximum: 900 },
    { monthly: 10000, hours: 29, short: "no", maximum: 0 },
    { monthly: 10000, hours: 30, short: "no", maximum: 6000 },
    { monthly: 10000, hours: 30, short: "yes", maximum: 1050 },
    { monthly: 30000, hours: 30, short: "no", maximum: 8550 },
  ])("checks DI at $monthly monthly, $hours hours, self-employed under one year $short", ({ monthly, hours, short, maximum }) => {
    const product = library.products.find(row => row.id === "di-ltd")!;
    const result = resolveApplicationCoverage(product, "member", {
      ...base, dependents: [], "hours-worked-per-week": String(hours), "average-monthly-income": String(monthly),
      "self-employed-under-one-year": short,
    }, library.products);
    expect(result.selectable).toBe(maximum > 0);
    if (maximum) {
      expect(result.amounts.at(-1)).toBe(maximum);
      expect(result.amounts).not.toContain(0);
    }
    if (short === "yes") {
      expect(result.waitingPeriod.requiredValue).toBe("90-days");
      expect(result.benefitPeriod.requiredValue).toBe("5-years");
    }
  });

  it.each(["spouse", "child"] as const)("blocks %s Term Life when the member has no qualifying coverage", applicant => {
    const values = {
      ...base, dependents: [applicant], children: [{ "child-birth-date": "2015-04-15" }],
      coverageSelections: ["li-term"], productApplicants: { "li-term": [applicant] },
      coverageAmounts: { [`li-term:${applicant}`]: applicant === "child" ? 10000 : 50000 },
    };
    const error = validateApplicationCoverages(library.products, values, { deferProfileUnderwriting: true });
    expect(error).toMatch(applicant === "spouse" ? /no benefit amount is available/i : /requires|required primary/i);
    expect(validateApplicationCoverages(library.products, {
      ...values, productApplicants: { "li-term": ["member", applicant] },
      coverageAmounts: { ...values.coverageAmounts, "li-term:member": 100000 },
    }, { deferProfileUnderwriting: true })).toBeUndefined();
  });

  it("shows the same source policies in the Storybook template", () => {
    const story = buildGlobalTemplate(catalog, "multipleTerms");
    expect(story.site.configuration.lifeAggregates).toEqual(library.site.configuration.lifeAggregates);
    expect(story.site.configuration.products.find(product => product.productKey === "di-ltd")?.residencyPolicies).toEqual(library.site.configuration.products.find(product => product.productKey === "di-ltd")?.residencyPolicies);
  });
});
