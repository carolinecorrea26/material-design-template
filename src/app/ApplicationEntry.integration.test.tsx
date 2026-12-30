import * as devFixtures from "../dev/utils/generateFormData";
import * as applicantSaveService from "../services/applicantSaveService";
import { applicationRecovery } from "../content/applicationRecovery";
import { RATE_CALCULATION_DELAY_MS } from "../config/coverageConstants";
import { act, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { validateSharedCatalog } from "../persistence/sharedCatalog";
import { installPrototypeLibrary, resolvePrototypeLibrary } from "../domain/prototypeLibrary";
import { applicationStorageKey, type ApplicationFormValues } from "./ApplicationFormContext";
import { applicationSessionStorage } from "./applicationSessionStorage";
import { applicationTimeoutKey, timeoutMilliseconds } from "./applicationTimeout";
import asceEligibility from "../../requirements/sites/asce/configurations/eligibility.json";
import verificationFixture from "../../requirements/global/prototype-fixtures/verification.json";
import { requirementText } from "../domain/requirementContent";
import { candidateMockRatingService } from "../mock/client";
import { supportPhoneHref } from "../data/siteSupport";
import { applicantSupportPhone } from "../domain/configuration";
import { readSavedApplication, rememberSavedApplication, resumeSessionStorageKey } from "../services/applicantSaveService";
import { receiptConfirmationStorageKey } from "../domain/receiptConfirmation";
import { readSharedCatalogFile } from '../test/sharedCatalogFile';

let App: ComponentType;
let router: typeof import("./router")["router"];
let root: Root | undefined;
let container: HTMLDivElement;
const catalog = validateSharedCatalog(readSharedCatalogFile());
const library = resolvePrototypeLibrary(catalog.data, "asce", "test:entry-flow");
function browserStorage(): Storage {
  const values = new Map<string, string>();
  return { get length() { return values.size; }, clear: () => values.clear(), getItem: key => values.get(key) ?? null,
    key: index => [...values.keys()][index] ?? null, removeItem: key => { values.delete(key); }, setItem: (key, value) => { values.set(key, String(value)); } };
}

beforeAll(async () => {
  vi.stubGlobal("localStorage", browserStorage());
  window.history.replaceState(null, "", "/?site=asce");
  installPrototypeLibrary(library);
  App = (await import("./App")).default;
  router = (await import("./router")).router;
}, 120000);
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined;
  container?.remove();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
afterAll(() => { router?.dispose(); installPrototypeLibrary(null); });

async function navigate(path: string, options?: Parameters<typeof router.navigate>[1]) {
  await act(async () => {
    const navigation = router.navigate(path, options);
    await vi.advanceTimersByTimeAsync(0);
    await navigation;
  });
}

async function finishFormTransition() {
  await act(async () => vi.advanceTimersByTimeAsync(0));
}

async function open(path = "/?site=asce", expired = false, cookieAccepted = true, seedDraft?: () => void) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("localStorage", browserStorage());
  if (cookieAccepted) localStorage.setItem("cookieConsent", "accepted");
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  vi.useFakeTimers();
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => setTimeout(() => callback(Date.now()), 16));
  vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
  vi.setSystemTime(new Date("2026-11-08T17:00:00Z"));
  sessionStorage.clear();
  seedDraft?.();
  if (expired) {
    sessionStorage.setItem(applicationTimeoutKey("asce"), String(Date.now() - 1000));
    sessionStorage.setItem(applicationStorageKey("asce"), JSON.stringify({ email: "previous@example.test", "first-name": "Previous" }));
    applicationSessionStorage.writeReviewSubmitted(true);
    applicationSessionStorage.writeAdvisorApplicantFlow(true);
  }
  await navigate(path, { replace: true });
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
  await act(async () => root!.render(<App />));
}
async function clickLink(label: string) {
  const link = [...container.querySelectorAll<HTMLAnchorElement>("a")].find(link => link.textContent === label);
  expect(link, label).toBeTruthy();
  await act(async () => link!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 })));
}
async function clickStartApplication() {
  const label = requirementText('home.hero.cta-label');
  const button = [...container.querySelectorAll('button')].find(button => button.textContent === label);
  expect(button, label).toBeDefined();
  expect(getComputedStyle(button!).textDecoration).toBe('none');
  expect(getComputedStyle(button!).borderBottomWidth).not.toBe('2px');
  await act(async () => button!.click());
}
function expectMembership() {
  expect(router.state.location.pathname).toBe("/membership");
  expect(container.querySelector("#membership-form")).not.toBeNull();
  expect(container.textContent).not.toContain("Your session has timed out");
  const deadline = Number(sessionStorage.getItem(applicationTimeoutKey("asce")));
  expect(deadline).toBeGreaterThan(Date.now());
  expect(deadline).toBeLessThanOrEqual(Date.now() + timeoutMilliseconds);
}

it.each([360, 1280])('reserves space for the fixed cookie notice and keeps support in the assistant at %spx', async width => {
  vi.stubGlobal('matchMedia', (media: string) => ({
    media, matches: width < 600 && media === '(max-width:599.95px)',
    addEventListener() {}, removeEventListener() {},
  }));
  let noticeHeight = width === 360 ? 81 : 48;
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.querySelector('[aria-label="Close cookie banner"]') && this.getAttribute('role') === 'alert' ? noticeHeight : 0;
  });
  await open('/membership?site=asce', false, false);

  const header = container.querySelector('header')!;
  const dismissCookie = container.querySelector<HTMLButtonElement>('[aria-label="Close cookie banner"]')!;
  const notice = dismissCookie.closest('[role="alert"]')!;
  const shell = notice.parentElement!;
  const footer = shell.querySelector('footer')!;
  const { message, learnMoreLabel } = library.content.shared.cookieBanner;
  const { phone, phoneDisplay } = applicantSupportPhone(library.client.support);
  const callLabel = `Call ${phoneDisplay || phone}`;
  const ribbonCall = [...container.querySelectorAll('a')].find(link => link.textContent === callLabel);
  const launcher = container.querySelector<HTMLButtonElement>('[aria-label="Open help chat"]')!;

  expect(notice.textContent).toBe(`${message} ${learnMoreLabel}`);
  const privacyLink = notice.querySelector<HTMLAnchorElement>('a[aria-haspopup="dialog"]')!;
  expect(privacyLink.target).toBe('');
  expect(getComputedStyle(privacyLink).borderBottomStyle).not.toBe('solid');
  expect(getComputedStyle(privacyLink).textDecoration).toBe('none');
  expect(getComputedStyle(notice).position).toBe('fixed');
  expect(getComputedStyle(notice).bottom).toBe('0px');
  expect(footer.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(shell.style.getPropertyValue('--cookie-notice-height')).toBe(`${noticeHeight}px`);
  expect(document.documentElement.style.scrollPaddingBottom).toBe(`${noticeHeight}px`);
  expect(getComputedStyle(header.parentElement!).position).toBe('sticky');
  expect(header.querySelector('[aria-label="Overall application progress"]')).not.toBeNull();
  expect(notice.querySelector('img')).toBeNull();
  expect(ribbonCall).toBeUndefined();
  noticeHeight += 20;
  await act(async () => window.dispatchEvent(new Event('resize')));
  expect(shell.style.getPropertyValue('--cookie-notice-height')).toBe(`${noticeHeight}px`);

  privacyLink.focus();
  await act(async () => privacyLink.click());
  const privacyModal = document.getElementById(privacyLink.hash.slice(1))?.closest('[role="dialog"]');
  expect(privacyModal?.textContent).toContain(library.content.footer.privacyNoticeContent.title);
  expect(router.state.location.hash).toBe('');
  await act(async () => privacyModal?.querySelector<HTMLButtonElement>('button[aria-label="Close"]')?.click());
  expect(document.activeElement).toBe(privacyLink);
  expect(localStorage.getItem('cookieConsent')).toBeNull();

  await act(async () => launcher.click());
  const panel = document.getElementById(launcher.getAttribute('aria-controls')!)!;
  const support = panel.querySelector('section[aria-label="General support"]')!;
  const supportCall = support.querySelector('a[href^="tel:"]');
  const chat = [...support.querySelectorAll('button')].filter(button => button.textContent === 'Speak with a representative');
  expect(supportCall?.getAttribute('href')).toBe(supportPhoneHref(phone!));
  expect(supportCall?.textContent).toBe(phoneDisplay || phone);
  expect(support.querySelector('a[href^="mailto:"]')?.textContent).toBe(library.client.support.email);
  expect(panel.querySelector('header')?.textContent).toContain(library.client.support.phoneHours!);
  expect(support.firstElementChild?.textContent).toBe(library.client.branding.name);
  expect(chat).toHaveLength(1);

  await act(async () => dismissCookie.click());
  expect(container.querySelector('[aria-label="Close cookie banner"]')).toBeNull();
  expect(localStorage.getItem('cookieConsent')).toBe('accepted');
  expect(shell.style.getPropertyValue('--cookie-notice-height')).toBe('');
  expect(document.documentElement.style.scrollPaddingBottom).toBe('');
  expect(launcher.getAttribute('aria-expanded')).toBe('true');
});

it("keeps the application shell and replaces the form on Back without a placeholder", async () => {
  await open("/eligibility?site=asce");
  const main = container.querySelector("main")!;
  const progress = () => container.querySelector('[aria-label="Overall application progress"]')?.getAttribute("aria-valuenow");
  const before = progress();
  const animate = vi.fn(() => ({ cancel: vi.fn() }));
  Object.assign(main, {
    animate,
    getBoundingClientRect: () => ({ height: main.querySelector("#eligibility-form") ? 1800 : 620 }),
  });
  const placeholders: Element[] = [];
  const observer = new MutationObserver(() => placeholders.push(...main.querySelectorAll('[aria-label="Loading page"], .MuiSkeleton-root')));
  observer.observe(main, { childList: true, subtree: true });

  await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Go back"]')!.click());
  await finishFormTransition();
  observer.disconnect();
  expect(placeholders).toEqual([]);
  expect(container.querySelector("main")).toBe(main);
  expect(main.querySelector("#membership-form")).not.toBeNull();
  expect(progress()).not.toBe(before);
  expect(animate).toHaveBeenCalledWith(
    [expect.objectContaining({ height: "1800px" }), expect.objectContaining({ height: "620px" })],
    expect.objectContaining({ duration: 220 }),
  );
});

it.each(['eligibility', 'contact'])('shows shared resume feedback on %s and preserves route context', async page => {
  await open();
  await clickStartApplication();
  await navigate(`/${page}?site=asce&campaign=resumed#position`, {
    state: { resumeLoaded: true, retained: 'yes' },
  });
  expect(container.textContent).toContain('Saved application loaded successfully.');
  expect(router.state.location).toMatchObject({
    pathname: `/${page}`, search: '?site=asce&campaign=resumed', hash: '#position', state: { retained: 'yes' },
  });
  await act(async () => vi.advanceTimersByTimeAsync(4500));
  await act(async () => vi.advanceTimersByTimeAsync(300));
  expect(container.textContent).not.toContain('Saved application loaded successfully.');
});

it('clicks through external images and opens Receipt after signing', async () => {
  await open();
  await clickStartApplication();
  await navigate('/health-qd?site=asce');
  const image = () => document.querySelector<HTMLImageElement>('[role="dialog"] img');
  expect(image()?.getAttribute('src')).toBe('/prototype/qd-page-1.png');
  await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="Click to continue"]')!.click());
  expect(image()?.getAttribute('src')).toBe('/prototype/qd-page-2.png');
  expect(router.state.location.pathname).toBe('/health-qd');
  await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="Click to continue"]')!.click());
  await finishFormTransition();
  expect(router.state.location.pathname).not.toBe('/health-qd');
  await act(async () => applicationSessionStorage.writeReviewSubmitted(true));
  await navigate('/docusign?site=asce');
  expect(router.state.location.pathname).toBe('/docusign');
  expect(document.querySelector('[role="dialog"][aria-label="DocuSign signing screen"] img')?.getAttribute('src')).toBe('/prototype/docusign.png');
  await act(async () => document.querySelector<HTMLButtonElement>('[role="dialog"][aria-label="DocuSign signing screen"] [aria-label="Click to continue"]')!.click());
  await finishFormTransition();
  expect(router.state.location.pathname).toBe('/receipt');
  expect(container.textContent).toContain('Confirmation number:');
});

async function fill(name: string, value: string) {
  const input = document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  expect(input, name).not.toBeNull();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function submit(page: string) {
  await act(async () => container.querySelector(`#${page}-form`)!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  await finishFormTransition();
}

it("starts a fresh application from the real Home page", async () => {
  await open(); await clickStartApplication(); expectMembership();
});

it.each([["beneficiary", "/contact"], ["payment", "/docusign"]])("keeps Express %s outside intake and opens its continuation", async (deferred, destination) => {
  await open(`/${deferred}?site=asce&template=express`, false, true, () => {
    sessionStorage.setItem("activeFormTemplate", "express");
  });
  expect(router.state.location.pathname).toBe(destination);
  expect(container.querySelector(`#${deferred}-form`)).toBeNull();
});

it.each(["default", "quoteFirst"])("starts a new session from %s Home after the previous application expired", async variant => {
  await open(`/?site=asce&variant=${variant}`, true);
  await clickStartApplication();
  expectMembership();
  await act(async () => container.querySelector<HTMLInputElement>('input[name="membership"][value="yes"]')!.click());
  expect(container.querySelector<HTMLInputElement>('input[name="email"]')?.value).toBe("");
  expect(applicationSessionStorage.read()).toEqual({ reviewSubmitted: false, advisorApplicantFlow: false });
});

it("recovers through Start new application without returning to the expired-session loop", async () => {
  await open("/session-expired?site=asce", true);
  expect(container.textContent).toContain("Your session has timed out");
  await clickLink("Start new application");
  expect(router.state.location.pathname).toBe("/");
  await clickStartApplication(); expectMembership();
});

it("clears the draft and recovery state when starting again from the Receipt technical error", async () => {
  await open("/receipt?site=asce", false, true, () => {
    sessionStorage.setItem(applicationStorageKey("asce"), JSON.stringify({
      email: "previous@example.test", "first-name": "Previous", "birth-date": "1990-01-15",
      coverageSelections: ["li-10yr"], productApplicants: { "li-10yr": ["member"] }, coverageAmounts: { "li-10yr:member": 100000 },
    }));
    rememberSavedApplication({
      mode: "mock", applicationId: "previous-application", siteKey: "asce", recipient: "previous@example.test",
      revision: library.revision, writeCapability: "previous-write", expiresAt: Date.now() + 60000, requiresRevalidation: false,
    });
    applicationSessionStorage.writeReviewSubmitted(true);
    applicationSessionStorage.writeAdvisorApplicantFlow(true);
    sessionStorage.setItem(resumeSessionStorageKey("asce"), "{}");
    sessionStorage.setItem(receiptConfirmationStorageKey("asce"), '{"number":"APP-PREVIOUS"}');
  });
  expect(container.textContent).toContain("Uh-oh, we ran into an issue");
  await clickLink("Start new application");
  expect(router.state.location.pathname).toBe("/");
  expect(router.state.location.search).toBe("?site=asce");
  expect(JSON.parse(sessionStorage.getItem(applicationStorageKey("asce"))!)).toEqual({});
  expect(readSavedApplication("asce")).toBeNull();
  expect(sessionStorage.getItem(resumeSessionStorageKey("asce"))).toBeNull();
  expect(sessionStorage.getItem(receiptConfirmationStorageKey("asce"))).toBeNull();
  expect(applicationSessionStorage.read()).toEqual({ reviewSubmitted: false, advisorApplicantFlow: false });
});

it.each([["new", "/membership"], ["saved", "/resume"]])("opens the expected destination after resetting from Advisor Login in %s mode", async (mode, destination) => {
  const advisor = { "advisor-email": "advisor@example.test", "advisor-phone": "2125550123", "advisor-code": "EXAMPLE" };
  const lookup = { "applicant-email": "lookup@example.test" };
  await open("/advisor-login?site=asce", false, true, () => {
    const draft: ApplicationFormValues = { ...advisor, ...lookup, "advisor-flow-type": mode, "first-name": "Previous", email: "previous@example.test" };
    sessionStorage.setItem(applicationStorageKey("asce"), JSON.stringify(draft));
  });
  await submit("advisor-login");
  expect(router.state.location.pathname).toBe(destination);
  expect(JSON.parse(sessionStorage.getItem(applicationStorageKey("asce"))!)).toEqual({
    ...advisor, "advisor-flow-type": mode, applicantsApplying: ["member"], ...(mode === "saved" ? lookup : {}),
  });
});

it("prefills Advisor Login with only the advisor details after starting again from confirmation", async () => {
  const advisor = { "advisor-email": "advisor@example.test", "advisor-phone": "2125550123", "advisor-code": "EXAMPLE" };
  await open("/advisor-send-confirmation?site=asce", false, true, () => {
    sessionStorage.setItem(applicationStorageKey("asce"), JSON.stringify({
      ...advisor, "advisor-flow-type": "new", "first-name": "Previous", email: "previous@example.test",
    }));
  });
  const start = [...container.querySelectorAll("button")].find(button => button.textContent === "Start new application")!;
  await act(async () => start.click());
  await finishFormTransition();
  expect(router.state.location.pathname).toBe("/advisor-login");
  expect(container.querySelector<HTMLInputElement>('input[name="advisor-email"]')?.value).toBe(advisor["advisor-email"]);
  expect(JSON.parse(sessionStorage.getItem(applicationStorageKey("asce"))!)).toEqual({
    ...advisor, "advisor-flow-type": "new", applicantsApplying: ["member"],
  });
});

it("keeps Continue application on the resume path without renewing or clearing the expired draft", async () => {
  await open("/?site=asce", true);
  const deadline = sessionStorage.getItem(applicationTimeoutKey("asce"));
  const draft = sessionStorage.getItem(applicationStorageKey("asce"));
  await clickLink(library.content.home.hero.secondaryCtaLabel);
  expect(router.state.location.pathname).toBe("/resume");
  expect(sessionStorage.getItem(applicationTimeoutKey("asce"))).toBe(deadline);
  expect(sessionStorage.getItem(applicationStorageKey("asce"))).toBe(draft);
});

it.each([false, true])("continues through Membership and Eligibility to Coverage with campaign amount controls %s", async campaign => {
  await open(campaign ? "/?site=asce&amt=G-10500-1_200000&dprods=G-10500-1" : "/?site=asce", true);
  vi.spyOn(candidateMockRatingService, "quote").mockImplementation(async () => ({ mode: "mock", premiumCents: 12000, expiresAt: Date.now() + 60000, authority: "Synthetic test rates" }));
  await clickStartApplication();
  expectMembership();
  await act(async () => container.querySelector<HTMLInputElement>('input[name="membership"][value="yes"]')!.click());
  await fill("first-name", "Entry"); await fill("last-name", "Applicant");
  await fill("email", "entry@example.test"); await fill("phone", "2125550123");
  expect(container.querySelector<HTMLInputElement>('input[name="phone-type"]')?.value).toBe("mobile");
  await fill("member-id", "00123456");
  await submit("membership");
  expect(router.state.location.pathname, container.textContent ?? "").toBe("/eligibility");
  await fill("zip-postal-code", "10001");
  await fill("birth-date", "01/15/1990");
  await choose("gender", "male");
  await submit("eligibility");
  expect(router.state.location.pathname, container.textContent ?? "").toBe("/coverage");
  expect(container.querySelector("#coverage-form")).not.toBeNull();
  expect(container.querySelector('input[name="coverage-categories"][value="AD"]')).not.toBeNull();
  expect(container.textContent).not.toContain("Your session has timed out");
  if (campaign) {
    await act(async () => container.querySelector<HTMLInputElement>('input[name="coverage-categories"][value="LI"]')!.click());
    await act(async () => container.querySelector<HTMLInputElement>('input[name="smoker"][value="no"]')!.click());
    await act(async () => [...container.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent?.trim() === requirementText("coverage.reveal.button"))!.click());
    const amount = document.getElementById("li-term:member-amount") as HTMLInputElement;
    expect(amount).not.toBeNull();
    expect(amount.disabled || amount.getAttribute("aria-disabled") === "true").toBe(true);
    const saved = JSON.parse(sessionStorage.getItem(applicationStorageKey("asce"))!);
    expect(saved.coverageAmounts["li-term:member"]).toBe(200000);
    expect(saved.coverageSelections ?? []).not.toContain("li-term");
    expect(saved.coverageEntryScope).toMatchObject({ amt: "G-10500-1_200000", dprods: "G-10500-1" });
    const add = document.querySelector<HTMLInputElement>('input[name="li-term:member-selected"]');
    expect(add).not.toBeNull();
    await act(async () => add!.click());
    await act(async () => vi.advanceTimersByTimeAsync(RATE_CALCULATION_DELAY_MS));
    await submit("coverage");
    expect(router.state.location.pathname, container.textContent ?? "").toBe("/beneficiary");
  }
});

it.each(["passed", "failed", "skipped"] as const)("runs the existing-insured-member TPA flow and gates the portfolio after verification is %s", async outcome => {
  await startAsceApplication({ verification: outcome });
  const portfolio = [...container.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent?.trim() === requirementText("coverage.portfolio.button"));
  const saved = JSON.parse(sessionStorage.getItem(applicationStorageKey("asce"))!);
  expect(saved).toMatchObject({ "tpa-existing-member": true, "tpa-active-coverage": true, "tpa-verified": outcome === "passed", "tpa-portfolio-enabled": outcome === "passed" });
  if (outcome === "passed") {
    expect(portfolio).toBeDefined();
    await act(async () => portfolio!.click());
    expect(document.body.textContent).toContain(library.content.help.coveragePortfolio.title);
    expect(document.body.textContent).toContain("$250,000");
    expect(document.body.textContent).toContain("Term Life Insurance");
    await act(async () => document.querySelector<HTMLButtonElement>('button[aria-label="Close drawer"]')!.click());
  } else {
    expect(portfolio).toBeUndefined();
    expect(saved["tpa-submission-decision"]).toBe("manual-review");
  }
  await act(async () => container.querySelector<HTMLInputElement>('input[name="coverage-categories"][value="LI"]')!.click());
  await act(async () => container.querySelector<HTMLInputElement>('input[name="smoker"][value="no"]')!.click());
  const reveal = [...container.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent?.trim() === requirementText("coverage.reveal.button"))!;
  await act(async () => reveal.click());
  const amountSelect = document.getElementById("li-term:member-amount");
  expect(amountSelect, container.textContent ?? "").not.toBeNull();
  await act(async () => amountSelect!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })));
  const options = [...document.querySelectorAll<HTMLElement>('[role="option"]')].map(option => option.textContent?.trim());
  expect(options).toContain("$750,000");
  expect(options.includes("$1,000,000")).toBe(outcome !== "passed");
  const numeric = options.map(value => Number(value?.replace(/[$,]/g, ""))).filter(Number.isFinite);
  expect(Math.max(...numeric)).toBe(outcome === "passed" ? 750000 : 1000000);
});

type AsceHousehold = {
  verification?: "passed" | "failed" | "skipped";
  spouse?: boolean;
  child?: boolean;
  homePhone?: boolean;
};

async function choose(name: string, value?: string) {
  const selector = value ? `input[name="${name}"][value="${value}"]` : `input[name="${name}"]`;
  const input = document.querySelector<HTMLInputElement>(selector);
  expect(input, `${router.state.location.pathname}: ${selector}`).toBeTruthy();
  await act(async () => input!.click());
  expect(input!.checked).toBe(true);
}

async function clickButton(label: string, parent: ParentNode = document) {
  const button = [...parent.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent?.trim() === label);
  expect(button, label).toBeDefined();
  await act(async () => button!.click());
  await finishFormTransition();
}

async function startAsceApplication({ verification: outcome, spouse, child, homePhone }: AsceHousehold) {
  const facts = asceEligibility.tpa.prototypeRecords[0].facts;
  await open("/?site=asce");
  // Keep the separate synthetic-rating HTTP service deterministic while the
  // real application, verification, Coverage state and dropdowns run together.
  vi.spyOn(candidateMockRatingService, "quote").mockImplementation(async () => ({ mode: "mock", premiumCents: 12000, expiresAt: Date.now() + 60000, authority: "Synthetic test rates" }));
  await clickStartApplication();
  await act(async () => container.querySelector<HTMLInputElement>('input[name="membership"][value="yes"]')!.click());
  await fill("first-name", outcome ? facts["first-name"] : "Jordan"); await fill("last-name", facts["last-name"]);
  await fill("email", "verified.member@example.test"); await fill("phone", "2125550123");
  expect(container.querySelector<HTMLInputElement>('input[name="phone-type"]')?.value).toBe("mobile");
  if (homePhone) {
    await act(async () => document.getElementById("phone-type")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })));
    await act(async () => document.querySelector<HTMLElement>('[role="option"][data-value="home"]')!.click());
  }
  await fill("member-id", facts["member-id"]);
  await submit("membership");
  expect(router.state.location.pathname).toBe("/eligibility");
  await fill("zip-postal-code", "10001");
  const [year, month, day] = facts["birth-date"].split("-");
  await fill("birth-date", `${month}/${day}/${year}`);
  await choose("gender", "male");
  if (spouse) {
    await choose("dependents", "spouse");
    expect(container.textContent).toContain(requirementText("eligibility.note.spouse"));
    await choose("spouse-membership", child ? "yes" : "no");
    expect(container.querySelector('input[name="spouse-member-id"]')).toBeNull();
    await fill("spouse-first-name", "Casey");
    await fill("spouse-last-name", "Morgan");
    await fill("spouse-birth-date", "05/01/1992");
    await choose("spouse-gender", "female");
  }
  if (child) {
    await choose("dependents", "child");
    expect(container.textContent).toContain(requirementText("eligibility.note.children"));
    await clickButton("Add Child");
    await fill("child-first-name", "Avery");
    await fill("child-last-name", "Morgan");
    await fill("child-birth-date", "04/15/2015");
    await choose("child-gender", "female");
    await choose("child-full-time-student", "no");
    await clickButton(requirementText("list.save"));
    await act(async () => vi.advanceTimersByTimeAsync(400));
  }
  await submit("eligibility");
  if (!outcome) {
    expect(router.state.location.pathname, container.textContent?.slice(-500)).toBe("/coverage");
    return;
  }
  expect(router.state.location.pathname).toBe("/eligibility");
  expect([...document.querySelectorAll('[role="dialog"]')].map(dialog => dialog.textContent).join("\n")).toContain(requirementText("eligibility.verification.address.title"));
  await fill("street-address", "100 Example Avenue"); await fill("city", "New York");
  const dialogButton = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(button => button.textContent?.trim() === label)!;
  await act(async () => dialogButton(requirementText("eligibility.verification.address.continue")).click());
  const method = outcome === "skipped" ? "skip" : "security-questions";
  await act(async () => document.querySelector<HTMLInputElement>(`input[name="verification-method"][value="${method}"]`)!.click());
  await act(async () => dialogButton(requirementText("eligibility.verification.next")).click());
  if (outcome !== "skipped") {
    for (const [index, question] of verificationFixture.questions.entries()) {
      const answer = outcome === "failed" && index === 0 ? verificationFixture.failureAnswer : question.options.find(option => option !== verificationFixture.failureAnswer)!;
      const input = [...document.querySelectorAll<HTMLInputElement>(`input[name="${question.id}"]`)].find(input => input.value === answer)!;
      await act(async () => input.click());
    }
    await act(async () => dialogButton(requirementText("eligibility.verification.next")).click());
    expect(document.body.textContent).toContain(requirementText(outcome === "passed" ? "eligibility.verification.success.title" : "eligibility.verification.failure.title"));
  }
  await act(async () => dialogButton(requirementText("eligibility.verification.continue")).click());
  await act(async () => vi.advanceTimersByTimeAsync(16));
  await finishFormTransition();
  expect(router.state.location.pathname, container.textContent ?? "").toBe("/coverage");
}

type AsceElection = {
  product: "li-term" | "di-ltd";
  applicant: "member" | "spouse" | "child";
  amount: number;
};

const memberTerm = { product: "li-term", applicant: "member", amount: 100000 } as const;
const childTerm = { product: "li-term", applicant: "child", amount: 10000 } as const;
const asceApplications: Array<{ name: string; household: AsceHousehold; elections: AsceElection[]; rider?: boolean; editMember?: boolean; editResidence?: boolean; retrySigning?: boolean }> = [
  { name: "member", household: { homePhone: true }, elections: [memberTerm], editMember: true },
  { name: "spouse only", household: { spouse: true }, elections: [{ product: "di-ltd", applicant: "spouse", amount: 500 }] },
  { name: "child only with verified member Life", household: { child: true, verification: "passed" }, elections: [childTerm] },
  { name: "family", household: { spouse: true, child: true }, elections: [memberTerm, { product: "li-term", applicant: "spouse", amount: 50000 }, childTerm] },
  { name: "Maryland member and child", household: { child: true }, editResidence: true, retrySigning: true, elections: [memberTerm, childTerm] },
  { name: "multiple products with CIR", household: {}, elections: [memberTerm, { product: "di-ltd", applicant: "member", amount: 1500 }], rider: true },
];

async function selectBenefit(id: string, amount: number) {
  const select = document.getElementById(id);
  expect(select, id).toBeTruthy();
  await act(async () => select!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })));
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(node => node.textContent?.trim() === "$" + amount.toLocaleString("en-US"));
  expect(option, `${id}: ${amount}`).toBeTruthy();
  await act(async () => option!.click());
  await act(async () => vi.advanceTimersByTimeAsync(400));
}

async function checkFirstCoverage(amount: number) {
  await act(async () => vi.advanceTimersByTimeAsync(RATE_CALCULATION_DELAY_MS));
  const close = document.querySelector<HTMLButtonElement>(`button[aria-label="${requirementText("coverage.coverage-cart.close-coverage-requested")}"]`);
  expect(close).toBeTruthy();
  const drawer = close!.closest('[role="dialog"]');
  expect(drawer?.textContent).toContain("$" + amount.toLocaleString("en-US"));
  expect(drawer?.textContent).toContain(requirementText("coverage.estimated-cost"));
  await act(async () => close!.click());
  await act(async () => vi.advanceTimersByTimeAsync(400));
}

async function checkMemberChanges() {
  await selectBenefit("li-term:member-amount", 200000);
  await act(async () => vi.advanceTimersByTimeAsync(RATE_CALCULATION_DELAY_MS));
  const summary = container.querySelector<HTMLButtonElement>('button[aria-label="Open coverage summary, 1 item"]');
  expect(summary).toBeTruthy();
  await act(async () => summary!.click());
  const drawer = document.querySelector('[role="dialog"]')!;
  expect(drawer.textContent).toContain("$200,000");
  expect(drawer.textContent).not.toContain("$100,000");
  await act(async () => drawer.querySelector<HTMLButtonElement>('button[aria-label^="Remove "]')!.click());
  await clickButton(requirementText("coverage.coverage-cart.remove"), document.querySelector('[role="alertdialog"]')!);
  expect(drawer.textContent).toContain(requirementText("coverage.coverage-cart.no-coverage-selected-yet"));
  await act(async () => drawer.querySelector<HTMLButtonElement>('button[aria-label="Close requested coverage"]')!.click());
  await act(async () => vi.advanceTimersByTimeAsync(400));
  expect(container.querySelector<HTMLInputElement>('input[name="li-term:member-selected"]')?.checked).toBe(false);
  await selectBenefit("li-term:member-amount", 100000);
  await choose("li-term:member-selected");
}

async function fillSupportingFields() {
  await act(async () => window.dispatchEvent(new CustomEvent("devtools:fillform")));
  for (const input of container.querySelectorAll<HTMLInputElement>('input[type="radio"][value="no"]')) {
    if (!input.checked && input.isConnected) await act(async () => input.click());
  }
}

async function changeResidenceFromReview() {
  const notice = library.client.reviewPolicy!.fraud.byJurisdiction.MD;
  expect(container.textContent).toContain("10001");
  expect(container.textContent).not.toContain(notice);
  expect(notice).toBeTruthy();
  const edit = container.querySelector<HTMLButtonElement>('button[aria-label="Edit Eligibility"]');
  expect(edit).toBeTruthy();
  await act(async () => edit!.click());
  await clickButton(requirementText("review.edit.confirm"));
  expect(router.state.location.pathname).toBe("/eligibility");
  expect(container.textContent).toContain("AVERY MORGAN");
  await fill("zip-postal-code", "21201");
  await submit("eligibility");
  expect(router.state.location.pathname).toBe("/coverage");
  await act(async () => vi.advanceTimersByTimeAsync(RATE_CALCULATION_DELAY_MS));
  for (const applicant of ["member", "child"]) {
    expect(container.querySelector<HTMLInputElement>(`input[name="li-term:${applicant}-selected"]`)?.checked).toBe(true);
  }
  // Submit the restored forms unchanged so autofill cannot hide lost answers.
  for (const page of ["coverage", "beneficiary", "contact", "profile"]) {
    expect(router.state.location.pathname, container.textContent?.slice(-650)).toBe("/" + page);
    await submit(page);
    await act(async () => vi.advanceTimersByTimeAsync(4000));
  }
  expect(router.state.location.pathname, container.textContent?.slice(-500)).toBe("/review");
  expect(container.textContent).toContain("Zip / Postal Code21201State / ProvinceMaryland");
  expect(container.textContent).not.toContain("Zip / Postal Code10001State / ProvinceNew York");
  expect(container.textContent).toContain(notice);
}

it.each(asceApplications)("ASCE Home to Receipt for $name", async ({ household, elections, rider, editMember, editResidence, retrySigning }) => {
  await startAsceApplication(household);
  // Use the prototype's form filler only for the current supporting form. Its
  // standalone preview mode also generates synthetic answers for previous pages.
  vi.spyOn(devFixtures, "generateFormDataUpToPage").mockImplementation((_page, current) => current ?? {});
  const life = elections.some(item => item.product === "li-term");
  const disability = elections.some(item => item.product === "di-ltd");
  if (life) await choose("coverage-categories", "LI");
  if (disability) await choose("coverage-categories", "DI");
  expect(container.querySelector('input[name="gender"], input[name="spouse-gender"]')).toBeNull();
  if (life) {
    await choose("smoker", "no");
    if (household.spouse) {
      await choose("spouse-smoker", "no");
    }
  }
  if (disability) {
    await fill("hours-worked-per-week", "40");
    await fill("average-monthly-income", "10000");
    await choose("self-employed-under-one-year", "no");
    if (household.spouse) await fill("spouse-hours-worked-per-week", "40");
  }
  await clickButton(requirementText("coverage.reveal.button"));
  for (const [index, { product, applicant, amount }] of elections.entries()) {
    const id = `${product}:${applicant}`;
    if (applicant === "member" || (life && applicant === "spouse")) await selectBenefit(`${id}-amount`, amount);
    await choose(`${id}-selected`);
    if (index === 0) await checkFirstCoverage(amount);
  }
  if (editMember) await checkMemberChanges();
  if (rider) await choose("li-term:cir:member-selected");
  await act(async () => vi.advanceTimersByTimeAsync(RATE_CALCULATION_DELAY_MS));
  await submit("coverage");
  if (!elections.some(item => item.applicant === "member")) await clickButton(requirementText("coverage.dialog.dependent.confirm"));
  const visited: string[] = [];

  for (let step = 0; step < 15 && router.state.location.pathname !== "/receipt"; step++) {
    const page = router.state.location.pathname.slice(1);
    expect(visited, `${page}: ${container.textContent?.slice(-600)}`).not.toContain(page);
    visited.push(page);
    const handoff = () => document.querySelector<HTMLButtonElement>('[role="dialog"] button[aria-busy]');
    if (handoff()) {
      if (page === "docusign" && retrySigning) {
        const draft = sessionStorage.getItem(applicationStorageKey("asce"));
        expect(JSON.parse(draft!).coverageAmounts).toMatchObject({ "li-term:member": 100000, "li-term:child": 10000 });
        const submission = vi.spyOn(applicantSaveService, "advanceApplicationWorkflow").mockRejectedValueOnce(new Error("temporary failure"));
        await act(async () => handoff()!.click());
        await finishFormTransition();
        expect(submission).toHaveBeenCalledWith("asce", "complete-signing");
        expect(document.querySelector('[role="dialog"] [role="alert"]')?.textContent).toContain(applicationRecovery["technical-error"].message);
        expect(router.state.location.pathname).toBe("/docusign");
        expect(sessionStorage.getItem(applicationStorageKey("asce"))).toBe(draft);
      }
      for (let i = 0; i < 3 && handoff() && router.state.location.pathname === "/" + page; i++) {
        await act(async () => handoff()!.click());
        await act(async () => vi.advanceTimersByTimeAsync(4000));
      }
      continue;
    }
    if (page === "beneficiary") await choose("beneficiary-information-opt-in", "no");
    else if (page === "payment") {
      await choose("payment-information-opt-in", "yes");
      for (const product of new Set(elections.map(item => item.product))) {
        expect(container.textContent).toContain(library.products.find(row => row.id === product)!.name);
        await choose(`payment-method:${product}`, "bill-me");
      }
      expect(container.textContent).toContain("Estimated monthly cost");
      expect(container.textContent).toContain(requirementText("application.ui.your-payment-information-is-collected-as-part-of-the-application-but-you-will"));
    } else if (page === "review") {
      if (editResidence) await changeResidenceFromReview();
      const saved = JSON.parse(sessionStorage.getItem(applicationStorageKey("asce"))!);
      expect(saved.gender).toBe("male");
      if (household.spouse) expect(saved["spouse-gender"]).toBe("female");
      expect(container.textContent).toContain("verified.member@example.test");
      if (household.child) {
        expect(container.textContent).toContain("Avery");
        expect(container.textContent).toContain("04/15/2015");
      }
      if (household.spouse) expect(container.textContent).toContain("Casey");
      for (const { amount } of elections) expect(container.textContent).toContain("$" + amount.toLocaleString("en-US"));
      for (const checkbox of container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]:not(:checked)')) await act(async () => checkbox.click());
    } else {
      if (page === "contact" && household.homePhone) {
        const saved = JSON.parse(sessionStorage.getItem(applicationStorageKey("asce"))!);
        expect(saved["phone-type"]).toBe("home");
        expect(saved.phone.replace(/\D/g, "")).toBe("2125550123");
      }
      if (page === "profile" && editMember) {
        await fill("social-security-number", "12345");
        await act(async () => vi.advanceTimersByTimeAsync(900));
        const ssn = container.querySelector<HTMLInputElement>('input[name="social-security-number"]')!;
        expect(ssn.value.replaceAll(" ", "")).toBe("•••••");
        await submit("profile");
        expect(ssn.getAttribute("aria-invalid")).toBe("true");
        expect(router.state.location.pathname).toBe("/profile");
      }
      await fillSupportingFields();
    }
    await submit(page);
    await act(async () => vi.advanceTimersByTimeAsync(4000));
  }
  expect(visited).toEqual(expect.arrayContaining(["contact", "review", "payment", "docusign"]));
  const adultLife = elections.some(row => row.product === "li-term" && row.applicant !== "child");
  expect(visited.filter(page => page.startsWith("health-"))).toEqual(adultLife ? ["health-qd"] : []);
  expect(router.state.location.pathname).toBe("/receipt");
  expect(container.textContent).toContain("Confirmation number:");
  expect(container.textContent).toMatch(/APP-[A-F0-9]{12}/);
  const cards = [...container.querySelectorAll('article[aria-label$=" coverage decision"]')];
  expect(cards).toHaveLength(elections.length);
  for (const { product, applicant, amount } of elections) {
    const name = library.products.find(row => row.id === product)!.name;
    const card = cards.find(row => row.getAttribute("aria-label") === `${library.content.shared.applicantLabels[applicant]} coverage decision` && row.textContent?.includes(name));
    expect(card, `${product}:${applicant}`).toBeDefined();
    const statuses = library.content.receipt.decisionStatuses;
    const decision = product === "li-term" && applicant !== "child" ? statuses.conditionallyApproved : statuses.fullyUnderwritten;
    expect(card!.textContent, `${product}:${applicant}`).toContain(decision.label);
    expect(card!.querySelector("[data-decision-description]")?.textContent).toBe(decision.description);
    const [requested, estimate, method] = card!.querySelectorAll("dd");
    expect(requested.textContent).toBe("$" + amount.toLocaleString("en-US"));
    expect(estimate.textContent).toMatch(/\$[\d,]+\.\d{2}\s*\/mo/);
    expect(method.textContent).toContain("Bill me");
  }
  if (rider) expect(container.textContent).toContain("Chronic Illness Rider");
}, 120000);
