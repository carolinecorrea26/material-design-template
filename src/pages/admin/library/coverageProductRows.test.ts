import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { isCoverageJourneyPolicy } from "../../../domain/coverageJourneyPolicy";
import { freshStartSource } from "../../../domain/freshStartCatalog";
import { freshStartLibraryData } from "../../../domain/freshStartLibraryData";
import type { FieldDefinition } from "../../../domain/fields";
import { resolvePrototypeLibrary } from "../../../domain/prototypeLibrary";
import { requirementCoverageMinimumAmounts } from "../../../domain/requirementCoveragePolicy";
import type { LibraryCatalog } from "../../../services/libraryCatalogService";
import { getCoverageAmountChoices } from "../../../utils/coverageAmounts";
import { coverageProductRows, coverageRiderRows } from "./coverageProductRows";
import { readSharedCatalogFile } from '../../../test/sharedCatalogFile';

const saved = () => (readSharedCatalogFile() as LibraryCatalog).data;

it("projects the same ASCE product schedules and riders as the prototype and effective-Site stories", () => {
  const input = saved();
  input.products = [];
  input.productIdentifiers = [];
  input.siteProducts = [];
  input.productAmountRules = [];
  input.productRiders = [];
  const data = freshStartLibraryData(input, undefined, ["asce"]);
  const rows = coverageProductRows(data, "asce");
  const story = resolvePrototypeLibrary(data, "asce", "storybook:effective-site");
  expect(rows.map(row => row.id).sort()).toEqual(story.products.map(product => product.id).sort());
  const term = rows.find(row => row.id === "li-term")!;
  const coverage = story.products.find(product => product.id === term.id)!;
  expect(term).toMatchObject({ applicants: ["Member", "Spouse", "Child"], riders: coverage.riders });
  for (const [applicant, label] of [["member", "Member"], ["spouse", "Spouse"]] as const) {
    const choices = requirementCoverageMinimumAmounts(coverage, applicant, getCoverageAmountChoices(coverage, applicant).filter(amount => amount > 0));
    expect(choices[0]).toBe(10_000);
    expect(term.amounts).toContain(`${label}:\n$10,000–$1,000,000 · $10,000 increments`);
  }
  expect(term.amounts.match(/^Member:/gm)).toHaveLength(1);
  expect(term.gNumbers.summary).toBe("G-10500-1");
  expect(term.planCodes.summary).toBe("101");
  expect(term.gNumbers.inline).toBe("G-10500-1");
  expect(term.brochureUrl).toMatch(/\.pdf$/);
  expect(term.eligibility).toMatch(/Child:\n[^\n]+(?:\n[^\n]+)*\nRequires Life coverage for the member\nUp to 1 Life plan(?:\n|$)/);
  expect(term.eligibility.match(/Up to 1 Life plan/g)).toHaveLength(1);
  expect(term.eligibility).not.toContain("of these plans");
  expect(term.eligibility).toContain("Membership required");
  expect(`${term.eligibility}\n${term.amounts}`).not.toMatch(/application options|\bnew\b|\bincreases?\b|verifi|rider-only/i);
  expect(term.aggregateDetails).toContain("$2,000,000");
  expect(term.riderDetails[0]?.residency).toBeTruthy();
  expect(term.riderDetails[0]?.notes).toContain("Member:\nThe Chronic Illness Rider starts with a life coverage amount of $100,000.");
  expect(term.riderDetails[0]?.notes).toContain("Spouse:\nThe Chronic Illness Rider starts with a life coverage amount of $50,000.");
  expect(term.amountControl).toContain("Member:\nDropdown\nDefault: $10,000");
  expect(term.amountControl).toContain("Child:\nDisplay only\nDefault: $10,000");
  expect(term.paymentMethods).toContain("Bank account\nDefault: Bank account");
  expect(term.paymentFrequencies).toContain("Monthly\nQuarterly\nSemiannually\nAnnually\nDefault: Monthly");
  expect(coverageRiderRows(data, rows, "asce")).toContainEqual(expect.objectContaining({
    name: "Chronic Illness Rider (CIR)",
    assignments: expect.arrayContaining([expect.objectContaining({ product: { id: term.id, name: term.name }, inclusion: "Optional" })]),
  }));
  expect(term.riders.map(rider => rider.name)).toContain("Chronic Illness Rider (CIR)");
});

it("lists effective product terms for every enrolled Site and preserves web brochures", () => {
  const data = freshStartLibraryData(saved());
  for (const site of data.sites) {
    const products = coverageProductRows(data, site.key);
    expect(products.map(product => product.id).sort(), site.key).toEqual(
      data.siteProducts.filter(assignment => assignment.siteId === site.id && assignment.enabled).map(assignment => assignment.productKey).sort(),
    );
    for (const product of products) {
      expect(product.eligibility, `${site.key}/${product.id}`).not.toMatch(/application options|^new$|^increase$|verifi|rider-only/im);
      expect(`${product.gNumbers.inline}\n${product.planCodes.inline}`).not.toMatch(/new coverage|coverage increases|rider-only/i);
    }
  }
  const gi = coverageProductRows(data, "ama-gi");
  expect(gi.every(row => row.brochureUrl?.startsWith("https://amainsure.com/"))).toBe(true);
  expect(gi.find(row => row.id === "li-term")?.aggregateDetails).toContain("Individual product limits only");
  const avma = coverageProductRows(data, "avmalifetrust");
  const avmaPackage = avma.find(row => row.id === "di-basic-protection")!;
  expect(avmaPackage.categoryKey).toBe("DI");
  expect(avmaPackage.gNumbers.inline).toMatch(/G-14884-8[^\n]*portal placeholder/i);
  expect(avmaPackage.gNumbers.inline).toMatch(/G-14884-0[^\n]*premium rating.*policy issuance/i);
  expect(avma.find(row => row.id === "sh-hospital-income")?.subtype).toBe("HI");
  expect(avma.find(row => row.id === "sh-critical-illness")?.subtype).toBe("CI");
  const avmaGroupLife = avma.find(row => row.id === "li-group-term")!;
  expect(avmaGroupLife.eligibility).toContain("Requires coverage for the member\nIs the AVMA member already insured under this Family Group Life plan?");
  expect(avmaGroupLife.eligibility).not.toContain("Requires coverage for the member or spouse");
  expect(avmaGroupLife.eligibility).toContain(`Choose up to 1 of these plans:\n${avmaGroupLife.name}`);
  expect(avmaGroupLife.riderOnlyPolicy).toContain("Rider-only policy · Member and Spouse");
  expect(avmaGroupLife.riderOnlyPolicy).toContain("No standalone rider option is currently offered");
  const amaHospital = coverageProductRows(data, "ama").find(row => row.id === "sh-hospital-income")!;
  expect(amaHospital.eligibility).toContain("Requires coverage for the member in this application");
  const waepa = coverageProductRows(data, "waepa").find(row => row.id === "li-group-term")!;
  expect(waepa.amounts).toContain("Ages 60–64 · Maximum $1,200,000");
  expect(waepa.amounts).toContain("Age 183");
  expect(waepa.amounts).toContain("Maximum 50% of the higher of member or spouse coverage");
  expect(waepa.amounts).not.toContain("$2,000–$25,000");
  expect(waepa.amountControl).toContain("Child:\nCalculated from the child benefit schedule");
  expect(waepa.riderDetails.every(rider => !rider.standaloneApplicants.length)).toBe(true);
  expect(waepa.aggregateDetails).toContain("Aggregate participation is provisional");
  const abe = coverageProductRows(data, "abe");
  expect(abe.find(row => row.id === "di-ltd")?.amounts).toContain("Retirement benefit $1,000–$3,500");
});

it("reads authored payment labels and keeps frequency differences scoped to their methods", () => {
  const source = structuredClone(freshStartSource());
  const frequency = (source.fields.fieldDetails as { fields: FieldDefinition[] }).fields.find(field => field.id === "payment-frequency")!;
  frequency.options!.find(option => option.value === "monthly")!.label = "Every month";
  const data = freshStartLibraryData(saved(), source, ["asce"]);
  const assignment = data.configurationValues.find(row => row.key === "asce.li-term.journey-policy");
  if (!isCoverageJourneyPolicy(assignment?.value)) throw new Error("Missing ASCE Term Life journey");
  const method = assignment.value.payment.methods.find(method => method.method === "bill-me")!;
  method.frequencies = ["annual"];
  const term = coverageProductRows(data, "asce").find(row => row.id === "li-term")!;
  expect(term.paymentFrequencies).toContain("Bill me:\nAnnually");
  expect(term.paymentFrequencies).toContain("Bank account:\nEvery month\nQuarterly\nSemiannually\nAnnually\n\nDefault: Every month (Bank account)");
});

it("labels different plan codes with the applicant scope that changes the code", () => {
  const data = freshStartLibraryData(saved(), undefined, ["asce"]);
  const assignment = data.configurationValues.find(row => row.key === "asce.li-term.journey-policy");
  if (!isCoverageJourneyPolicy(assignment?.value)) throw new Error("Missing ASCE Term Life journey");
  for (const mapping of assignment.value.mappings.filter(row => row.when.applicantKey === "spouse")) {
    mapping.identifiers.planCode = { display: "102", rating: "102", issue: "102", xml: "102", pdf: "102", portalDummy: null };
  }
  const term = coverageProductRows(data, "asce").find(row => row.id === "li-term")!;
  expect(term.planCodes.inline).toContain("Spouse:\n102");
  expect(term.planCodes.varies).toBe(true);
  expect(term.planCodes.inline).not.toMatch(/new coverage|coverage increases|rider-only/i);
});

it("rebuilds ISI Trust's association schedules from authored assignments", () => {
  const input = saved();
  input.coverageAmountPatterns = [];
  input.amountBands = [];
  input.amountOptions = [];
  const data = freshStartLibraryData(input, undefined, ["isitrust"]);
  const products = coverageProductRows(data, "isitrust");
  const term = products.find(row => row.id === "li-group-term")!;
  expect(term.gNumbers.summary.split("\n").sort()).toEqual(["G-31136-0", "G-31139-0"]);
  const overrides = term.associationAmounts.find(row => row.includes("USA Fencing"))!;
  expect(overrides).toContain("US Equestrian Federation");
  expect(overrides.match(/\$50,000–\$500,000 · \$10,000 increments/g)).toHaveLength(1);
  expect(overrides).toContain("Member:\n$50,000–$500,000 · $10,000 increments");
  expect(products.filter(row => row.associationAmounts.length)).toHaveLength(7);
  expect(products.flatMap(row => row.associationAmounts).join("\n")).not.toMatch(/unavailable or invalid/i);
});

it("retains shared definitions and isolates an assigned product name on a synthetic Site", () => {
  const source = structuredClone(freshStartSource());
  source.fields.sites.example = structuredClone(source.fields.sites.asce);
  source.fields.sitePages!.example = structuredClone(source.fields.sitePages!.asce);
  source.siteProducts.example = structuredClone(source.siteProducts.asce);
  source.siteProducts.example.products["li-term"] = { ...source.siteProducts.example.products["li-term"], name: "Example Term Life" };
  source.siteCoveragePolicies.example = { ...(source.siteCoveragePolicies.asce as object), site: "example" };
  source.siteCoverage.example = { ...(source.siteCoverage.asce as object), site: "example" };
  const input = saved();
  input.sites.push({ ...input.sites.find(site => site.key === "asce")!, key: "example", id: "example" });
  const data = freshStartLibraryData(input, source, ["asce", "example"]);

  const findTerm = (siteKey: string) => coverageProductRows(data, siteKey).find(row => row.id === "li-term")!;
  const global = findTerm("all"), asce = findTerm("asce"), example = findTerm("example");
  expect(global).toMatchObject({ gNumbers: { summary: "Unassigned" }, amounts: "Set by Site", riders: [] });
  expect(global.name).not.toBe("Example Term Life");
  expect(asce.name).not.toBe("Example Term Life");
  expect(example).toMatchObject({ name: "Example Term Life", amounts: asce.amounts, riders: asce.riders });
});
