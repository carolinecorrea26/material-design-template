import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import Home from "./Home";
import ThemeConfigurationPreview from "../components/docs/ThemeConfigurationPreview";
import { homeDefaults } from "../content/defaults/home";
import { ApplicationSessionProvider } from "../app/ApplicationSessionContext";
import { installPrototypeLibrary, resolvePrototypeLibrary, type PrototypeLibrary } from "../domain/prototypeLibrary";
import { validateSharedCatalog } from "../persistence/sharedCatalog";
import { getSurfaceField } from '../config/fields/storedSurfaces';
import type { PageId } from "../types";
import { getApplyingWorksPresentation } from '../config/homepagePresentation';
import { readSharedCatalogFile } from '../test/sharedCatalogFile';
const resetValues = vi.hoisted(() => vi.fn());
vi.mock("../app/ApplicationFormContext", () => ({ useApplicationForm: () => ({ values: {}, activeAssociationId: undefined, resetValues }) }));
vi.mock("../app/workflows/QuoteCalculator", () => ({ default: ({ open, initialEligibility }: { open: boolean; initialEligibility?: unknown }) => open ? <output data-home-quote>{JSON.stringify(initialEligibility)}</output> : null }));
vi.mock("../app/SinglePageApplication", () => ({ default: () => <div>Inline application</div> }));
const catalog = validateSharedCatalog(readSharedCatalogFile());
let root: Root | undefined, container: HTMLDivElement;
afterEach(async () => { if (root) await act(async () => root!.unmount()); root = undefined; container?.remove(); installPrototypeLibrary(null); resetValues.mockClear(); vi.unstubAllGlobals(); window.sessionStorage.clear(); });
function Location() { return <output data-testid="location">{useLocation().pathname}</output>; }
async function render(notice?: string, query = "", configure?: (library: PrototypeLibrary) => void, site = 'asce', initialFormPageId?: PageId) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); window.history.replaceState(null, "", `/?site=${site}${query}`);
  const library = resolvePrototypeLibrary(catalog.data, site, 'home-notice');
  // A detached presentation fixture exercises the existing optional notice;
  // ASCE's effective source still has no landing notice assigned.
  if (notice) {
    library.client.features = { ...library.client.features, homeLandingNotice: true };
    library.content.home.landingNotice = { title: 'Entry information', text: notice };
  }
  configure?.(library);
  installPrototypeLibrary(library);
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
  await act(async () => root!.render(<ApplicationSessionProvider><MemoryRouter initialEntries={[`/?site=${site}${query}`]}><Home initialFormPageId={initialFormPageId} /><Location /></MemoryRouter></ApplicationSessionProvider>));
  return library;
}
const applyButton = () => [...container.querySelectorAll('button')].find(button => button.textContent === 'Start my application')!;
const dialogButton = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(button => button.textContent === label)!;
it('previews shared photos with the selected Site copy and restores its saved photo without changing the catalog', async () => {
  await render();
  const library = resolvePrototypeLibrary(catalog.data, 'waepa', 'image-preview');
  const original = structuredClone(library.content.home.hero);
  const preview = async (site: PrototypeLibrary) => act(async () => {
    root!.render(<ApplicationSessionProvider><MemoryRouter>
      <ThemeConfigurationPreview key={site.site.siteKey} library={site} />
    </MemoryRouter></ApplicationSessionProvider>);
  });
  await preview(library);
  const radios = () => [...container.querySelectorAll<HTMLInputElement>('[role="radiogroup"][aria-label="Hero image"] input')];
  const photo = () => container.querySelector<HTMLImageElement>('.HomeHero-root img')!;
  const choices = radios();
  expect(choices[0].checked).toBe(true);
  expect(choices[0].value).toBe(original.image.src);
  expect(choices[1].value).toBe(homeDefaults.hero.image.src);
  expect(choices.length).toBeGreaterThan(2);
  for (const option of [...choices.slice(1), choices[0]]) {
    await act(async () => option.click());
    expect(photo().getAttribute('src')).toBe(option.value);
    expect(photo().alt).toBe(option.getAttribute('aria-label'));
    expect(container.querySelector('.HomeHero-root h1')?.textContent).toBe(original.title);
    expect(container.querySelector('img[alt="' + library.client.branding.logoAlt + '"]')?.getAttribute('src')).toBe(library.client.branding.logo);
    expect(library.content.home.hero).toEqual(original);
  }
  const inherited = resolvePrototypeLibrary(catalog.data, 'asce', 'image-preview');
  await preview(inherited);
  expect(photo().getAttribute('src')).toBe(homeDefaults.hero.image.src);
  expect(radios().filter(option => option.value === homeDefaults.hero.image.src)).toHaveLength(1);
  expect(radios().some(option => option.value === original.image.src)).toBe(false);
});

it('renders the compiled section order and the selected hero asset without a client-path convention', async () => {
  const library = await render(undefined, '&variant=hero-image', fixture => {
    fixture.site.configuration.pages.find(page => page.key === 'home')!.sections.reverse();
    fixture.content.home.hero.image = { src: '/images/heroes/family-on-stairs.png', alt: 'Selected Site hero' };
  });
  const image = container.querySelector<HTMLImageElement>('img[alt="Selected Site hero"]')!;
  expect(image.getAttribute('src')).toBe('/images/heroes/family-on-stairs.png');
  expect(container.querySelector('input[name="home-birth-date"]')).toBeNull();
  const text = container.textContent!;
  expect(text.indexOf(library.content.home.nylCredentials.name)).toBeLessThan(text.indexOf(library.content.home.coverageOptions.title));
  expect(text.indexOf(library.content.home.coverageOptions.title)).toBeLessThan(text.indexOf(library.content.home.howApplyingWorks.title));
  expect(text.indexOf(library.content.home.howApplyingWorks.title)).toBeLessThan(text.indexOf(library.content.home.hero.title));
});
it.each(['ama-gi', 'csea', 'waepa-gi'])('shows the configured hero image above the single-page application for %s', async site => {
  const library = await render(undefined, '', undefined, site);
  const image = container.querySelector(`img[src="${library.content.home.hero.image.src}"]`);
  expect(image?.getAttribute('alt')).toBe(library.content.home.hero.image.alt);
  expect(image?.closest(".Home-split")).toBeTruthy();
  expect(container.querySelector(".HomeHero-root")?.textContent).not.toContain("Explore more");
  const application = [...container.querySelectorAll('div')].find(element => !element.children.length && element.textContent === 'Inline application')!;
  expect(application).toBeDefined();
  expect(image!.compareDocumentPosition(application) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(container.querySelector('input[name="home-birth-date"]')).toBeNull();
});
it.each(['multi', 'express'])('shows the main AMA introduction in the %s Home layout', async template => {
  await render(undefined, `&template=${template}`, undefined, 'ama');
  expect(container.textContent).toContain('Helping physicians protect what matters most');
  expect(container.textContent).toContain('AMA-sponsored insurance has helped protect physicians and their families.');
});
it('preserves single-page application deep links without adding the Home image', async () => {
  const library = await render(undefined, '', undefined, 'waepa-gi', 'contact');
  expect(container.querySelector(`img[src="${library.content.home.hero.image.src}"]`)).toBeNull();
  expect(container.textContent).toContain('Inline application');
});
it('shows the WAEPA family photo when the image variant is selected', async () => {
  await render(undefined, '&variant=hero-image', undefined, 'waepa');
  expect(container.querySelector('img[src="/images/heroes/family-on-stairs.png"]')).not.toBeNull();
  expect(container.querySelector('input[name="home-birth-date"]')).toBeNull();
});
it("opens a configured notice before Apply navigation, supports Cancel and then Continue", async () => {
  await render('Existing entry information');
  const apply = applyButton();
  expect(apply).toBeDefined(); expect(document.querySelector('[role="dialog"]')).toBeNull();
  await act(async () => apply.click());
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Existing entry information');
  expect(container.querySelector('output')?.textContent).toBe("/");
  await act(async () => { dialogButton("Cancel").click(); });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 250)); }); expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(resetValues).not.toHaveBeenCalled();
  await act(async () => apply.click()); await act(async () => dialogButton("Continue").click());
  expect(resetValues).toHaveBeenCalledTimes(1);
  expect(container.querySelector('output')?.textContent).toBe("/membership");
});
it("closes the Single-page notice on Continue and keeps the embedded draft", async () => {
  await render('Existing entry information', '&template=single');
  const notice = [...container.querySelectorAll('button')].find(button => button.textContent?.includes('Entry information'))!;
  await act(async () => notice.click());
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Existing entry information');
  await act(async () => dialogButton('Continue').click());
  expect(resetValues).not.toHaveBeenCalled();
  expect(container.querySelector('output')?.textContent).toBe('/');
  expect(container.textContent).toContain('Inline application');
});
it("uses the installed notice with quote-first presentation and preserves ASCE direct entry", async () => {
  await render('Captured entry information', '&variant=quoteFirst');
  await act(async () => applyButton().click());
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Captured entry information');
  await act(async () => root!.unmount()); container.remove(); root = undefined;
  await render(); await act(async () => applyButton().click());
  expect(document.querySelector('[role="dialog"]')).toBeNull(); expect(container.querySelector('output')?.textContent).toBe("/membership");
});

it('uses a button for starting an application in the welcome-back layout', async () => {
  await render(undefined, '&variant=welcome-back');
  expect(container.querySelector('a.MuiButton-contained[href="/resume"]')?.textContent).toBe('Continue application');
  expect(applyButton().matches('.MuiButton-outlined')).toBe(true);
  await act(async () => applyButton().click());
  expect(container.querySelector('output')?.textContent).toBe('/membership');
});

it.each([
  ['default', 'single'],
  ['hero-image', 'multi'],
  ['welcome-back', 'multi'],
  ['hero-image', 'express'],
])('shows the configured photograph and preserves the %s Home actions in %s', async (variant, template) => {
  const library = await render(undefined, `&variant=${variant}&template=${template}`);
  const hero = container.querySelector('.HomeHero-root')!;
  expect(hero.querySelector(`img[src="${library.content.home.hero.image.src}"]`)?.getAttribute('alt')).toBe(library.content.home.hero.image.alt);
  expect(hero.textContent?.includes('Underwritten by')).toBe(variant === 'welcome-back');
  if (template !== 'single') {
    expect(container.textContent).toContain(library.content.home.nylCredentials.name);
    expect(container.querySelector(`img[src="${library.content.shared.insurerLogo.src}"]`)?.getAttribute('alt')).toBe(library.content.shared.insurerLogo.alt);
  }
  expect(hero.querySelector('input[name="home-birth-date"]')).toBeNull();
  expect(hero.querySelector('a.MuiButton-root[href="/resume"]') !== null).toBe(template !== 'single');
  expect(Boolean(applyButton())).toBe(template !== 'single');
});

it.each(["default", "hero-image"])("pairs the entry actions and explores the next section on %s Home", async variant => {
  const library = await render(undefined, `&variant=${variant}&template=multi`);
  const hero = container.querySelector(".HomeHero-root")!;
  expect(hero.querySelector('img')?.getAttribute('src')).toBe(library.content.home.hero.image.src);
  expect(hero.textContent).not.toContain("Already started an application?");
  expect(hero.querySelector(`img[src="${library.content.shared.insurerLogo.src}"]`)).toBeNull();
  const resume = applyButton().nextElementSibling!;
  expect(resume.matches('a.MuiButton-text[href="/resume"]')).toBe(true);
  expect(resume.textContent).toBe(library.content.home.hero.secondaryCtaLabel);
  for (const action of [applyButton(), resume]) expect(action.querySelector('.MuiButton-endIcon')).toBeTruthy();
  const steps = container.querySelector<HTMLElement>(".HomeHero-root + *")!;
  expect(steps.textContent).toContain("How does this process work?");
  steps.scrollIntoView = vi.fn();
  const explore = [...hero.querySelectorAll("button")].find(button => button.textContent === "Explore more")!;
  expect(hero.lastElementChild).toBe(explore);
  await act(async () => explore.click());
  expect(steps.scrollIntoView).toHaveBeenCalledOnce();
  expect(document.activeElement).toBe(steps);
});

it('preserves alternate quote wording and the ABE quote hero content', async () => {
  const library = await render(undefined, '&variant=default&template=multi', fixture => {
    fixture.content.home.quoteSection.title = 'Compare available rates';
  }, 'abe');
  const hero = container.querySelector('.HomeHero-root')!;
  expect(hero.querySelector('h1')?.textContent).toBe(library.content.home.hero.title);
  expect(hero.querySelector('h2')?.textContent).toBe(library.content.home.quoteSection.title);
  expect(hero.querySelector('h2 span')).toBeNull();
  expect(hero.textContent).not.toContain(library.content.home.nylCredentials.name);
  const resume = hero.querySelector<HTMLAnchorElement>('a.MuiButton-text[href="/resume"]')!;
  expect(resume.textContent).toBe(library.content.home.hero.secondaryCtaLabel);
  await act(async () => resume.click());
  expect(container.querySelector('output')?.textContent).toBe('/resume');
  expect(resetValues).not.toHaveBeenCalled();
});

it.each([
  ['default', 'multi'],
  ['default', 'express'],
  ['quoteFirst', 'multi'],
  ['quoteFirst', 'express'],
])('renders %s Home on %s and opens the drawer with the landing quote entry values', async (variant, template) => {
  const library = await render(undefined, `&variant=${variant}&template=${template}`);
  expect(library.client.features?.homePageVariant).toBe('default');
  expect(applyButton().matches('.MuiButton-contained')).toBe(true);
  if (variant === "quoteFirst") {
    expect(applyButton().nextElementSibling?.matches('a.MuiButton-outlined[href="/resume"]')).toBe(true);
  } else {
    expect(container.querySelector('a.MuiButton-text[href="/resume"]')?.textContent).toBe(library.content.home.hero.secondaryCtaLabel);
  }
  expect(getApplyingWorksPresentation(library.client.features)).toBe('static');
  expect(library.client.features?.homeLandingNotice).toBe(false);
  expect(library.content.home.landingNotice).toEqual({ title: '', text: '' });
  expect(library.content.home.clientSection).toEqual({ tagline: '', paragraphs: [] });
  if (variant === 'default') expect(container.textContent).toContain(library.content.home.hero.title);
  expect(container.querySelector('.HomeHero-root')?.textContent ?? '').not.toContain('Underwritten by');
  expect(container.querySelector('h2 span')?.textContent).toBe(variant === 'default' ? 'instant' : undefined);
  for (const title of [library.content.home.howApplyingWorks.title, library.content.home.coverageOptions.title, library.content.home.nylCredentials.name]) expect(container.textContent).toContain(title);
  expect([...container.querySelectorAll('[data-analytics-field]')].map(field => field.getAttribute('data-analytics-field'))).toEqual(['home-birth-date', 'home-zip-postal-code', 'home-state-province', 'home-gender']);
  expect([...container.querySelectorAll('[role="tab"]')].map(tab => tab.getAttribute('aria-label'))).toEqual(['Group Life', 'Group AD&D (Accidental Death and Dismemberment)', 'Group Disability']);
  const quote = () => [...container.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Get my quote')!;
  await act(async () => quote().click());
  for (const id of ['zip-postal-code', 'state-province', 'birth-date', 'gender']) expect(container.textContent).toContain(`${getSurfaceField('quoteInputs', id)!.label} is required.`);
  expect(container.querySelector('[data-home-quote]')).toBeNull();
  const input = (id: string) => container.querySelector<HTMLInputElement>(`input[name="home-${id}"]`)!;
  const enter = async (id: string, value: string) => { await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input(id), value);
    input(id).dispatchEvent(new Event('input', { bubbles: true }));
  }); };
  await enter('zip-postal-code', '100011234');
  expect(input('state-province').value).toBe('New York');
  await enter('state-province', 'California');
  await act(async () => [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(option => option.textContent === 'California')!.click());
  await enter('birth-date', '05/14/1990');
  await act(async () => container.querySelector<HTMLInputElement>('input[name="home-gender"][value="female"]')!.click());
  expect(input('birth-date').autocomplete).toBe('bday');
  expect(input('state-province').value).toBe('California');
  await act(async () => quote().click());
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 650)); });
  expect(JSON.parse(container.querySelector('[data-home-quote]')!.textContent!)).toEqual({ birthday: '1990-05-14', zipCode: '10001-1234', state: 'CA', gender: 'female' });
});
