import { readFileSync } from "node:fs";
import { RATE_CALCULATION_DELAY_MS } from "../config/coverageConstants";
import { act, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { validateSharedCatalog } from "../persistence/sharedCatalog";
import { installPrototypeLibrary, resolvePrototypeLibrary } from "../domain/prototypeLibrary";
import { applicationStorageKey, type ApplicationFormValues } from "./ApplicationFormContext";
import { applicationSessionStorage } from "./applicationSessionStorage";
import { applicationTimeoutKey, timeoutMilliseconds } from "./applicationTimeout";
import { FORM_PAGE_TRANSITION_MS } from "./formPageTransition";
import asceEligibility from "../../requirements/parked/sites/asce/eligibility.json";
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
    await vi.advanceTimersByTimeAsync(FORM_PAGE_TRANSITION_MS);
    await navigation;
  });
}

async function finishFormTransition() {
  await act(async () => vi.advanceTimersByTimeAsync(FORM_PAGE_TRANSITION_MS));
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

it("keeps the application shell on the outgoing form until Back finishes loading", async () => {
  await open("/eligibility?site=asce");
  const main = container.querySelector("main")!;
  const progress = () => container.querySelector('[aria-label="Overall application progress"]')?.getAttribute("aria-valuenow");
  const before = progress();
  const animate = vi.fn(() => ({ cancel: vi.fn() }));
  Object.assign(main, {
    animate,
    getBoundingClientRect: () => ({ height: main.querySelector("#eligibility-form") ? 1800 : 620 }),
  });

  await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Go back"]')!.click());
  expect(main.querySelector('[aria-label="Loading page"]')).not.toBeNull();
  expect(main.querySelector("#eligibility-form")?.closest("[inert]")).not.toBeNull();
  expect(main.querySelector("#membership-form")).toBeNull();
  expect(main.querySelector('[data-analytics-navigation="next"]')).toBeNull();
  expect(progress()).toBe(before);
  expect(animate).not.toHaveBeenCalled();

  await finishFormTransition();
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
  await clickLink(requirementText("home.hero.secondary-cta-label"));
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
  await submit("eligibility");
  expect(router.state.location.pathname, container.textContent ?? "").toBe("/coverage");
  expect(container.querySelector("#coverage-form")).not.toBeNull();
  expect(container.querySelector('input[name="coverage-categories"][value="AD"]')).not.toBeNull();
  expect(container.textContent).not.toContain("Your session has timed out");
  if (campaign) {
    await act(async () => container.querySelector<HTMLInputElement>('input[name="coverage-categories"][value="LI"]')!.click());
    await act(async () => container.querySelector<HTMLInputElement>('input[name="gender"][value="male"]')!.click());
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
  const facts = asceEligibility.tpa.prototypeRecords[0].facts;
  await open("/?site=asce");
  // Keep the separate synthetic-rating HTTP service deterministic while the
  // real application, verification, Coverage state and dropdowns run together.
  vi.spyOn(candidateMockRatingService, "quote").mockImplementation(async () => ({ mode: "mock", premiumCents: 12000, expiresAt: Date.now() + 60000, authority: "Synthetic test rates" }));
  await clickStartApplication();
  await act(async () => container.querySelector<HTMLInputElement>('input[name="membership"][value="yes"]')!.click());
  await fill("first-name", facts["first-name"]); await fill("last-name", facts["last-name"]);
  await fill("email", "verified.member@example.test"); await fill("phone", "2125550123");
  expect(container.querySelector<HTMLInputElement>('input[name="phone-type"]')?.value).toBe("mobile");
  await fill("member-id", facts["member-id"]);
  await submit("membership");
  expect(router.state.location.pathname).toBe("/eligibility");
  await fill("zip-postal-code", "10001");
  const [year, month, day] = facts["birth-date"].split("-");
  await fill("birth-date", `${month}/${day}/${year}`);
  await submit("eligibility");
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
  await act(async () => container.querySelector<HTMLInputElement>('input[name="gender"][value="male"]')!.click());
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
