import { readFileSync } from "node:fs";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { projectLibraryCatalog, type LibraryCatalog } from "../../services/libraryCatalogService";
import { PortalUserContext } from "../../admin/AccountContext";
import { persistence } from "../../persistence/client";
import { foundationRepositories } from "../../repositories/foundations";
import { siteBuilderService } from "../../services/siteBuilderService";
import { siteService } from "../../services/siteService";
import SiteBuilderWorkspace from "./SiteBuilderWorkspace";
import SitesWorkspace from "./SitesWorkspace";
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';

const mocks = vi.hoisted(() => ({ database: false, readPortalSites: vi.fn(), readLibraryCatalog: vi.fn(), readLibraryIdentities: vi.fn() }));
vi.mock("../../services/libraryCatalogService", async importOriginal => ({
  ...await importOriginal<typeof import("../../services/libraryCatalogService")>(),
  readLibraryCatalog: mocks.readLibraryCatalog,
  readLibraryIdentities: mocks.readLibraryIdentities,
}));
vi.mock("../../services/portalClient", async importOriginal => ({
  ...await importOriginal<typeof import("../../services/portalClient")>(),
  get portalDatabaseEnabled() { return mocks.database; },
  readPortalSites: mocks.readPortalSites,
}));

const catalog = readSharedCatalogFile() as LibraryCatalog;
const projection = projectLibraryCatalog({ ...catalog, data: { ...catalog.data, siteEnvironmentLinks: [] } });

async function withWorkspace(check: (container: HTMLDivElement) => void | Promise<void>, children: ReactNode = <SitesWorkspace />) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={["/admin-center/sites"]}>{children}</MemoryRouter>));
    await check(container);
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
}

async function withSitesTable(check: (table: HTMLTableElement) => void | Promise<void>) {
  mocks.readLibraryCatalog.mockResolvedValue(projection);
  await withWorkspace(container => check(container.querySelector("table")!));
}

it("retries a failed catalog load and displays the recovered sites", async () => {
  mocks.readLibraryCatalog.mockReset()
    .mockRejectedValueOnce(new Error("Catalog temporarily unavailable"))
    .mockResolvedValue(projection);
  await withWorkspace(async container => {
    expect(container.textContent).toContain("Catalog temporarily unavailable");
    expect(container.textContent).not.toContain("No sites match these filters");
    const retry = [...container.querySelectorAll("button")].find(button => button.textContent === "Retry");
    expect(retry).toBeDefined();
    await act(async () => retry!.click());
    expect(container.querySelector('table[aria-label="Portal sites"]')).not.toBeNull();
    expect(container.textContent).not.toContain("Catalog temporarily unavailable");
    expect(mocks.readLibraryCatalog).toHaveBeenCalledTimes(2);
  });
});

it("opens the new Site Builder from Create site for an editor", async () => {
  const { sites, associationEntities, organizations, organizationProfiles, siteEnvironmentLinks } = projection.data;
  vi.stubEnv("VITE_MOCK_PLATFORM_ENABLED", "true");
  const spies = [
    vi.spyOn(siteService, "getSites").mockResolvedValue(sites),
    vi.spyOn(foundationRepositories.associationEntities, "list").mockResolvedValue(associationEntities),
    vi.spyOn(foundationRepositories.organizations, "list").mockResolvedValue(organizations),
    vi.spyOn(foundationRepositories.siteEnvironmentLinks, "list").mockResolvedValue(siteEnvironmentLinks),
    vi.spyOn(persistence, "list").mockResolvedValue(organizationProfiles),
    vi.spyOn(siteBuilderService, "getDrafts").mockResolvedValue([]),
  ];
  mocks.readLibraryIdentities.mockResolvedValue({ sites, associationEntities, organizations, organizationProfiles });
  try {
    await withWorkspace(async container => {
      const create = container.querySelector<HTMLAnchorElement>('a[href="/admin-center/site-builder?view=new"]');
      expect(create?.textContent).toBe("Create site");
      await act(async () => create!.click());
      const selectedTab = container.querySelector('[role="tab"][aria-selected="true"]');
      expect(selectedTab?.textContent).toBe("Build new site");
      const start = [...container.querySelectorAll("button")].find(button => button.textContent === "Start site build");
      expect(start?.disabled).toBe(false);
    }, <PortalUserContext.Provider value={{ id: "editor", email: "editor@example.invalid", displayName: "Editor", roleKey: "portal-admin", siteKeys: [] }}>
      <Routes>
        <Route path="/admin-center/sites" element={<SitesWorkspace />} />
        <Route path="/admin-center/site-builder" element={<SiteBuilderWorkspace />} />
      </Routes>
    </PortalUserContext.Provider>);
  } finally {
    mocks.readLibraryIdentities.mockReset();
    spies.forEach(spy => spy.mockRestore());
    vi.unstubAllEnvs();
  }
});

it("shows the requested columns, site keys, association names, launch URLs and migration stages", async () => {
  await withSitesTable(table => {
    const scrollArea = table.closest<HTMLElement>('[role="region"]');
    expect(scrollArea?.tabIndex).toBe(0);
    expect(scrollArea?.getAttribute("aria-label")).toBe("Portal sites table scroll area");

    const headers = [...table.querySelectorAll("thead th")].map(cell => cell.textContent);
    expect(headers).toEqual(["Association", "Site", "Prototype", "UAT Sandbox", "UAT", "Pre-production", "Production", "Status"]);

    const groups = [...table.tBodies];
    const pearl = groups.find(body => body.querySelector('th[scope="rowgroup"]')?.textContent === "Pearl Insurance")!;
    expect(pearl.querySelector<HTMLTableCellElement>('th[scope="rowgroup"]')?.colSpan).toBe(headers.length);
    expect([...pearl.querySelectorAll('th[scope="row"]')].map(cell => cell.textContent)).toEqual([
      "asce", "asce-gi", "avmalifetrust", "avmalifetrustgrad",
    ]);
    const rows = new Map([...table.querySelectorAll('th[scope="row"]')].map(cell => [cell.textContent!, cell.closest("tr")!]));
    for (const site of projection.data.sites) {
      const association = projection.data.associationEntities.find(row => row.id === site.hostingAssociationId)!;
      const tpa = projection.data.organizations.find(row => row.id === association.organizationId)!;
      expect(rows.get(site.key)?.closest("tbody")?.querySelector('th[scope="rowgroup"]')?.textContent).toBe(tpa.name);
    }
    expect([...rows.keys()].sort()).toEqual(projection.data.sites.map(site => site.key).sort());
    const cell = (key: string, column: string) => rows.get(key)!.children[headers.indexOf(column)];
    const verifyUrl = (key: string, column: string, url: string) => {
      const links = [...cell(key, column).querySelectorAll("a")];
      expect(links.map(link => link.getAttribute("href"))).toEqual([url]);
      expect(links[0].textContent).toBe(url);
      expect(links[0].target).toBe("_blank");
    };

    verifyUrl("asce", "UAT Sandbox", "https://site1ux2preview.nylinsure2.com");
    verifyUrl("asce", "UAT", "https://asce.nylinsure2.com");
    verifyUrl("aafpins", "UAT Sandbox", "https://site2ux2preview.nylinsure2.com/");
    verifyUrl("aafpins", "UAT", "https://aafpinspreview.nylinsure2.com");
    verifyUrl("aafpins", "Pre-production", "https://aafpins.nylinsure2.com");
    verifyUrl("aafpins", "Production", "https://aafpins.nylinsure.com");

    const associationLines = (key: string) => [...cell(key, "Association").children].map(line => line.textContent);
    expect(associationLines("aafpins")).toEqual(["AAFP", "American Academy of Family Physicians"]);
    expect(associationLines("avmalifetrustgrad")).toEqual(["AVMA", "AVMA LIFE Trust"]);
    for (const key of rows.keys()) {
      const tag = cell(key, "Status").querySelector(".MuiChip-filled.MuiChip-sizeSmall");
      expect(tag?.textContent).toBe(["aafpins", "asce"].includes(key) ? "QA" : "Requirements");
      const prototype = cell(key, "Prototype").querySelector("a")!;
      expect(prototype.textContent).toBe(prototype.href);
      expect(prototype.origin).toBe(window.location.origin);
      expect(new URL(prototype.href).searchParams.get("site")).toBe(key);
    }
  });
});

it("limits the database-backed table to the sites allowed by the Portal API", async () => {
  mocks.database = true;
  mocks.readPortalSites.mockResolvedValue([{ key: "asce", migrationStage: "Requirements" }]);
  try {
    await withSitesTable(table => {
      expect([...table.querySelectorAll('tbody th[scope="row"]')].map(cell => cell.textContent)).toEqual(["asce"]);
      const prototype = table.querySelector<HTMLAnchorElement>('a[title="asce prototype"]')!;
      expect(new URL(prototype.href).searchParams.get("template")).toBe("multi");
      expect(table.textContent).toContain("QA");
      expect(table.textContent).not.toContain("Requirements");
    });
  } finally {
    mocks.database = false;
  }
});

it("resizes site columns with the keyboard and by dragging the shared handle", async () => {
  await withSitesTable(async table => {
    const handle = table.querySelector<HTMLElement>('[aria-label="Resize Association column"]')!;
    const column = table.querySelector("col")!;
    expect(column.style.width).toBe("224px");
    await act(async () => handle.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
    expect(column.style.width).toBe("232px");
    expect(handle.getAttribute("aria-valuenow")).toBe("232");

    handle.setPointerCapture = vi.fn();
    await act(async () => {
      handle.dispatchEvent(new PointerEvent("pointerdown", { clientX: 220, pointerId: 1, bubbles: true }));
      handle.dispatchEvent(new PointerEvent("pointermove", { clientX: 258, pointerId: 1, bubbles: true }));
      handle.dispatchEvent(new PointerEvent("lostpointercapture", { pointerId: 1, bubbles: true }));
    });
    expect(column.style.width).toBe("270px");
    expect(table.querySelector('a[href="https://site2ux2preview.nylinsure2.com/"]')?.textContent)
      .toBe("https://site2ux2preview.nylinsure2.com/");
  });
});
