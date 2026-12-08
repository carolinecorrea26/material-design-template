import { act } from "react";
import { readFileSync } from "node:fs";
import { createRoot, type Root } from "react-dom/client";
import { Button, Link } from "@mui/material";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ThemeProvider } from "@mui/material/styles";
import { createAppTheme } from "../../app/theme";
import { MuiThemeOverrides } from "../../docs/foundations/ThemeOverrides";
import ThemeConfigurationPreview from "./ThemeConfigurationPreview";
import DesignSystem from "../../pages/DesignSystem";
import { resolveCompiledPrototypeLibrary, type PrototypeLibrary } from "../../domain/prototypeLibrary";
import { projectLibraryCatalog } from "../../services/libraryCatalogService";
import * as sharedCatalog from "../../persistence/sharedCatalog";
import { applicationTemplate, applicationTemplateOptions } from '../../domain/ruleTemplates.mjs';

vi.mock("../../pages/Home", () => ({ default: ({ preview }: { preview: { library: PrototypeLibrary } }) => <>
  <h1>{preview.library.content.home.hero.title}</h1>
  <span>{preview.library.client.branding.name}</span>
  <output data-preview-products>{preview.library.products.map(product => product.id).join(',')}</output>
  <Button variant="contained">Primary action</Button>
  <Button variant="contained" color="secondary">Secondary action</Button>
  <Button variant="contained" color="error">Delete</Button>
  <Button variant="contained" disabled>Disabled action</Button>
  <Link href="#">Example link</Link>
</> }));

let root: Root;
let container: HTMLDivElement;
const catalog = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8'));
const previewSite = (siteKey: string) => {
  const scoped = projectLibraryCatalog(catalog, [siteKey]);
  return resolveCompiledPrototypeLibrary(scoped.data, siteKey, scoped.revision);
};
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const button = (label: string) => [...container.querySelectorAll("button")].find(node => node.textContent === label)!;
const input = (label: string) => [...container.querySelectorAll("label")].find(node => node.textContent?.trim() === label)!.querySelector<HTMLInputElement>("input")!;

it("passes selected Site copy to the shared Home preview", async () => {
  const library = previewSite('ama');
  library.content.home.hero.title = 'Selected Site title';
  await act(async () => root.render(<ThemeConfigurationPreview library={library} />));
  expect(container.querySelector('h1')?.textContent).toBe('Selected Site title');
  const choices = container.querySelector(`[role="radiogroup"][aria-label="${applicationTemplate.name}"]`)!;
  expect([...choices.querySelectorAll('label')].map(label => label.textContent)).toEqual(applicationTemplateOptions.map(option => option.label));
});

it("previews WAEPA's button override while keeping other controls on its theme color", async () => {
  await act(async () => root.render(<ThemeConfigurationPreview library={previewSite('waepa')} />));
  const primary = button("Primary action");
  const secondary = button("Secondary action");
  expect(getComputedStyle(primary).backgroundColor).toBe("rgb(241, 180, 53)");
  expect(getComputedStyle(primary).color).toBe("rgb(53, 59, 72)");
  expect(getComputedStyle(secondary).getPropertyValue("--variant-containedBg")).toBe("#002c85");
  expect(getComputedStyle(button("Disabled action")).backgroundColor).not.toBe("rgb(241, 180, 53)");
  expect(getComputedStyle(button("Delete")).getPropertyValue("--variant-containedBg")).toBe("#ed0a0a");
  expect(getComputedStyle(container.querySelector("a")!).color).toBe("rgb(0, 44, 133)");
  expect(getComputedStyle(primary).borderRadius).toBe("8px");

  await act(async () => input("Pill").click());
  expect(getComputedStyle(primary).borderRadius).toBe("9999px");
  expect(getComputedStyle(secondary).borderRadius).toBe("9999px");
  await act(async () => input("Override button color").click());
  expect(getComputedStyle(primary).backgroundColor).not.toBe("rgb(241, 180, 53)");
  expect(getComputedStyle(primary).getPropertyValue("--variant-containedBg")).toBe("#002c85");
  expect(container.textContent).not.toContain("Secondary color tone");
  expect(container.textContent).not.toContain("Advanced colors");
});

it("starts AMA with pill buttons and lets standard shape inherit the shared radius", async () => {
  await act(async () => root.render(<ThemeConfigurationPreview library={previewSite('ama')} />));
  expect(input("Pill").checked).toBe(true);
  expect(getComputedStyle(button("Primary action")).borderRadius).toBe("9999px");
  await act(async () => input("Standard").click());
  expect(getComputedStyle(button("Primary action")).borderRadius).toBe("8px");
});

it("uses the blue theme for buttons unless an override is enabled", async () => {
  await act(async () => root.render(<ThemeConfigurationPreview library={previewSite('asce')} />));
  expect(input("Override button color").checked).toBe(false);
  expect(getComputedStyle(button("Primary action")).getPropertyValue("--variant-containedBg")).toBe("#0668ff");
  expect(getComputedStyle(container.querySelector("a")!).color).toBe("rgb(6, 104, 255)");
});

it("loads the shared template on the Design System theme tab in a restricted revision", async () => {
  const scoped = sharedCatalog.validateSharedCatalog({ ...catalog, siteScope: ['csea'] });
  const read = vi.spyOn(sharedCatalog, 'readSharedCatalog').mockResolvedValue({ ...scoped, revision: 'csea-theme-test' });
  await act(async () => root.render(<DesignSystem />));
  expect(read).not.toHaveBeenCalled();
  await act(async () => button('Theme Configuration').click());
  await act(() => vi.dynamicImportSettled());
  expect(read).toHaveBeenCalledOnce();
  expect(container.textContent).toContain('Example Association');
  expect(container.textContent).toContain('Theme color');
  expect(container.querySelector('[data-preview-products]')?.textContent).toBe('di-ltd,li-add');
});


it("compares the actual MUI ellipsis with the application's wrapping selected-option text", async () => {
  await act(async () => root.render(<ThemeProvider theme={createAppTheme()}><MuiThemeOverrides /></ThemeProvider>));
  const row = [...container.querySelectorAll('tbody tr')].find(row => row.querySelector('td')?.textContent?.startsWith('Selected option text'))!;
  const original = row.querySelector<HTMLElement>('[data-theme-example="mui-default"] .MuiSelect-select')!;
  const override = row.querySelector<HTMLElement>('[data-theme-example="application-override"] .MuiSelect-select')!;
  expect(original.textContent).toBe('Moving in/out of a bed or chair or wheel chair');
  expect(override.textContent).toBe(original.textContent);
  expect(getComputedStyle(original).whiteSpace).toBe('nowrap');
  expect(getComputedStyle(original).textOverflow).toBe('ellipsis');
  expect(getComputedStyle(override).whiteSpace).toBe('normal');
  expect(getComputedStyle(override).textOverflow).toBe('clip');
  const ids = [...container.querySelectorAll<HTMLElement>('[id]')].map(element => element.id);
  expect(new Set(ids).size).toBe(ids.length);
});
