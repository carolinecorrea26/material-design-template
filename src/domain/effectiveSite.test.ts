import { webcrypto } from "node:crypto";
import { effectiveConfigurationTables } from "./effectiveConfiguration";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { DatabaseSchema } from "../persistence/types";
import { resolveCompiledEffectiveSite, resolveEffectiveSite, resolveEffectiveUnderwriting } from "./effectiveSite";
import { createEffectiveSiteRepository } from "../repositories/effectiveSiteRepository";
import { LocalStorageAdapter } from "../persistence/localAdapter";
import { journeyCatalog } from "../test/journeyFixtures";
import { withFreshStartCatalog } from "./freshStartCatalog";
import { asceBusinessDecisions } from "./asceBusinessDecisions";

// Guards run on the compiled shared catalog. Edits apply after compilation so the
// resolver sees them; resolveEffectiveSite would recompile from authored requirements.
let db: DatabaseSchema;
beforeAll(() => { vi.stubGlobal("crypto", webcrypto); db = withFreshStartCatalog(structuredClone(journeyCatalog.data), "asce"); }, 120000);
const resolve = (data: DatabaseSchema, siteKey = "asce") => resolveCompiledEffectiveSite(data, siteKey);
describe("Effective Site resolution and repository boundary", () => {
  it("is deterministic across row order and does not retain input references", () => {
    const expected = resolve(db);
    const reordered = { ...db, sites: [...db.sites].reverse(), siteProducts: [...db.siteProducts].reverse(), siteProductApplicants: [...db.siteProductApplicants].reverse(), underwritingBands: [...db.underwritingBands].reverse() };
    expect(resolve(reordered)).toEqual(expected);
    expected.products[0].productKey = "changed";
    expect(resolve(db).products[0].productKey).not.toBe("changed");
  });
  it("never defaults missing, invalid or unsupported facts to a pathway", () => {
    const site = resolve(db);
    for (const age of [undefined, NaN, Infinity, -1, 18.5]) expect(resolveEffectiveUnderwriting(site, "li-10yr", "member", age, 100000).status).toBe("needs-information");
    for (const amount of [undefined, NaN, Infinity, -1, 0]) expect(resolveEffectiveUnderwriting(site, "li-10yr", "member", 65, amount).status).toBe("needs-information");
    for (const [product, applicant] of [["li-10yr", "child"], ["li-15yr", "member"], ["missing", "member"]]) expect(resolveEffectiveUnderwriting(site, product, applicant, 65, 100000).status).toBe("unresolved");
  });
  it("rejects ambiguous rules and unsupported conditions", () => {
    const band = db.underwritingBands.find(r => r.key === "asce.li-10yr.0")!;
    expect(() => resolve({ ...db, underwritingBands: [...db.underwritingBands, { ...band, id: "extra", key: "extra" }] })).toThrow("Overlapping");
    expect(() => resolve({ ...db, underwritingBands: db.underwritingBands.map(r => r === band ? { ...r, conditionKey: "unknown" } : r) })).toThrow("Unsupported");
    const rule = db.eligibilityConstraints.find(r => r.key.includes("approved-eligibility"))!;
    expect(() => resolve({ ...db, eligibilityConstraints: [...db.eligibilityConstraints, { ...rule, key: "extra", id: "extra" }] })).toThrow("Ambiguous");
  });
  it("rejects unavailable Sites, missing hosting Associations and duplicate assignments", () => {
    expect(() => resolve(db, "missing")).toThrow("Unavailable Site");
    expect(() => resolve({ ...db, associationEntities: [] })).toThrow("Unavailable hosting Association");
    expect(() => resolve({ ...db, sites: db.sites.map(s => ({ ...s, status: "inactive" })) })).toThrow("Unavailable Site");
    expect(() => resolve({ ...db, siteProducts: [...db.siteProducts, db.siteProducts.find(p => p.siteId === "asce")!] })).toThrow("Duplicate");
  });
  it("reads only persisted normalized inputs, refreshes reads, propagates failures", async () => {
    const current = structuredClone(journeyCatalog.data);
    const adapter = new LocalStorageAdapter(current);
    const allowed = new Set([...effectiveConfigurationTables, "sites", "associationEntities", "organizations", "organizationProfiles", "associationEntities", "associationContacts", "siteProducts", "siteProductApplicants", "eligibilityConstraints", "underwritingBands", "semanticRequirements", "associations", "siteAssociations", "sitePolicies"]);
    const snapshot = adapter.readSnapshot.bind(adapter);
    adapter.readSnapshot = async tables => { for (const table of tables) if (!allowed.has(table)) throw new Error(`Forbidden: ${table}`); return snapshot(tables); };
    const repository = createEffectiveSiteRepository(adapter);
    expect(await repository.resolve("asce")).toEqual(resolveEffectiveSite(current, "asce"));
    const site = current.sites.find(s => s.key === "asce")!;
    await adapter.update("sites", site.id, { name: "Persisted name" });
    expect((await repository.resolve("asce")).name.value).toBe("Persisted name");
    const approval = current.semanticRequirements.find(r => r.key === `business-decision.${asceBusinessDecisions[0].key}`)!;
    await adapter.remove("semanticRequirements", approval.id);
    expect((await repository.resolve("asce")).siteKey).toBe("asce"); // Retired review receipts cannot override authored requirements.
    adapter.readSnapshot = async () => { throw new Error("transport failure"); };
    await expect(repository.resolve("asce")).rejects.toThrow("transport failure");
  });
});
