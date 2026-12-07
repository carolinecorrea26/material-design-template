import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getPrototypeLibrary, installPrototypeLibrary, resolveCompiledPrototypeLibrary, resolvePrototypeLibrary } from "../domain/prototypeLibrary";
import { prototypeCatalogData, validateSharedCatalog } from "../persistence/sharedCatalog";
import {
  readMockEmailPreviews,
  sendReceiptMockEmail,
} from "./mockEmail";

const catalog = validateSharedCatalog(JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')));

describe("Site-keyed mock email previews", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/?site=isitrust");
    window.sessionStorage.clear();
    window.localStorage.clear();
  });
  afterEach(() => installPrototypeLibrary(null));

  it("stores the Site ID and resolves Association-aware copy", async () => {
    await sendReceiptMockEmail(
      {
        email: "applicant@example.com",
        membership: "akron-bar-association",
      },
      "CONF-TEST",
    );

    const receipt = readMockEmailPreviews("isitrust").find(
      (preview) => preview.type === "receipt" && preview.id !== "sample-receipt",
    );
    expect(receipt?.siteId).toBe("isitrust");
    expect(receipt?.clientId).toBe("isitrust");
    expect(receipt?.html).toContain("Akron Bar Association");
    const support = new DOMParser().parseFromString(receipt!.html, 'text/html');
    expect(support.body.textContent).toContain('Please include your confirmation ID for reference when contacting support: CONF-TEST');
  });

  it("generates Site-based resume links for either WAEPA Site", () => {
    const standard = readMockEmailPreviews("waepa").find(
      (preview) => preview.type === "autosave",
    );
    const gi = readMockEmailPreviews("waepagi").find(
      (preview) => preview.type === "autosave",
    );
    expect(standard?.html).toContain("/resume?site=waepa");
    expect(gi?.html).toContain("/resume?site=waepagi");
  });

  it("maps legacy persisted previews to their Site when read", () => {
    window.localStorage.setItem(
      "mockEmail:previews",
      JSON.stringify([
        {
          id: "legacy-waepagi",
          type: "receipt",
          clientId: "waepagi",
          fromName: "Test",
          fromEmail: "test@example.com",
          toEmail: "applicant@example.com",
          subject: "Legacy",
          createdAt: "2026-01-01T00:00:00.000Z",
          html: "<p>Legacy</p>",
        },
      ]),
    );

    expect(
      readMockEmailPreviews("waepagi").some(
        (preview) =>
          preview.id === "legacy-waepagi" && preview.siteId === "waepagi",
      ),
    ).toBe(true);
  });

  it('uses saved catalog aliases and preserves other Sites’ raw mock messages on save', async () => {
    const data = prototypeCatalogData(catalog);
    const scoped = resolvePrototypeLibrary(data, 'asce', 'asce-only', undefined, ['asce']);
    installPrototypeLibrary(scoped);
    const records = [
      { id: 'saved-client', clientId: 'catalog-waepa-gi', html: '<p>Old client key</p>' },
      { id: 'former-site', clientId: 'waepagi', siteId: 'waepa-gi', html: '<p>Old Site key</p>' },
      { id: 'unknown-client', clientId: 'unassigned-client', html: '<p>Await catalog match</p>' },
    ];
    const storageKey = 'mockEmail:previews';
    localStorage.setItem(storageKey, JSON.stringify(records));

    expect(readMockEmailPreviews('asce').some(preview => records.some(record => record.id === preview.id))).toBe(false);
    await sendReceiptMockEmail({ email: 'applicant@example.test' }, 'CONF-SCOPED');
    expect(JSON.parse(localStorage.getItem(storageKey)!).slice(1)).toEqual(records);

    const expandedData = structuredClone(data);
    expandedData.sites.find(site => site.key === 'waepagi')!.legacyClientId = 'catalog-waepa-gi';
    const expanded = resolveCompiledPrototypeLibrary(expandedData, 'asce', 'asce-and-waepagi');
    installPrototypeLibrary(expanded);
    expect(readMockEmailPreviews('waepagi').filter(preview => records.some(record => record.id === preview.id)).map(({ id, siteId }) => [id, siteId]))
      .toEqual([['saved-client', 'waepagi'], ['former-site', 'waepagi']]);
    expect(getPrototypeLibrary()).toBe(expanded);

    expandedData.sites.find(site => site.key === 'asce')!.legacyClientId = 'catalog-waepa-gi';
    installPrototypeLibrary(resolveCompiledPrototypeLibrary(expandedData, 'asce', 'duplicate-alias'));
    expect(readMockEmailPreviews('waepagi').some(preview => preview.id === 'saved-client')).toBe(false);
  });
});
