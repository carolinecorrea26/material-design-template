import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createBrowserRouter, createMemoryRouter, MemoryRouter, Outlet, RouterProvider, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import FormRoutePage, { type BeforeNextContext } from "./RoutePage";
import { ApplicationFormContext } from "./ApplicationFormContext";
import { SinglePageFlowContext } from "./SinglePageFlowContext";
import FieldRenderer from "../components/forms/FieldRenderer";
import AppBody from "../components/layout/AppBody";
import type { PageId } from "../types";

const session = vi.hoisted(() => ({ reviewSubmitted: false, advisorApplicantFlow: false, markReviewSubmitted: vi.fn() }));
vi.mock("./ApplicationSessionContext", () => ({ useApplicationSession: () => session }));
vi.mock("../config/clientFields/getClientPageFields", () => ({ getClientPageFields: () => [{ id: "first-name", label: "First name", inputType: "text", required: true }] }));
vi.mock("../config/pageSections", async original => ({ ...await original<typeof import("../config/pageSections")>(), getPageSections: () => [] }));
vi.mock("../config/progressSteps", async original => ({ ...await original<typeof import("../config/progressSteps")>(), getActiveProgressStepIndex: () => -1, getActiveProgressSteps: () => [] }));
vi.mock("../analytics/runtime", () => ({ attachPageAnalytics: () => () => {}, emitPageAnalytics: () => {} }));
vi.mock("../utils/mockEmail", () => ({ sendAutosaveMockEmail: vi.fn(async () => {}) }));

let root: Root, container: HTMLDivElement;
const save = vi.fn(), setValues = vi.fn(), scrollIntoView = vi.fn();
const originalScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks(); save.mockResolvedValue(null); session.reviewSubmitted = false;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); vi.stubGlobal("scrollTo", vi.fn());
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: scrollIntoView });
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount()); container.remove(); vi.useRealTimers(); vi.unstubAllGlobals();
  if (originalScroll) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", originalScroll); else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
});
function Location() { return <output data-location>{useLocation().pathname}</output>; }

async function render({ pageId = "membership", name = "Taylor", validate, onBeforeNext, prepareSubmitValues }: { pageId?: PageId; name?: string; validate?: () => string | undefined; onBeforeNext?: (context: BeforeNextContext) => boolean; prepareSubmitValues?: ComponentProps<typeof FormRoutePage>["prepareSubmitValues"] } = {}) {
  await act(async () => root.render(<MemoryRouter><Location /><ApplicationFormContext.Provider value={{ values: { "first-name": name, email: "saved-applicant@example.com" }, setPageValues: setValues, resetValues: () => {}, saveApplication: save }}><FormRoutePage pageId={pageId} validate={validate} onBeforeNext={onBeforeNext} prepareSubmitValues={prepareSubmitValues}>{({ allFields, control, errors }) => <FieldRenderer field={allFields[0]} control={control} errors={errors} />}</FormRoutePage></ApplicationFormContext.Provider></MemoryRouter>));
}
async function submit() { await act(async () => container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))); }

it("preserves the saved applicant email when filling a later page with test data", async () => {
  await render({ pageId: "profile" });
  await act(async () => window.dispatchEvent(new CustomEvent("devtools:fillform")));
  expect(setValues).toHaveBeenCalledWith(expect.objectContaining({ email: "saved-applicant@example.com" }));
});

it("blocks required-field failure before save and scrolls to the invalid field", async () => {
  await render({ name: "" }); await submit();
  expect(save).not.toHaveBeenCalled(); expect(container.textContent).toContain("Please correct the errors below");
  expect(container.querySelector('[aria-invalid="true"]')).not.toBeNull();
  await act(async () => vi.advanceTimersByTimeAsync(100));
  expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "center" });
});
it("blocks page validation before save and shows its message at the top", async () => {
  await render({ validate: () => "This page needs review" }); await submit();
  expect(save).not.toHaveBeenCalled(); expect(container.textContent).toContain("This page needs review");
  expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
});
it("holds the completed page until the intermediate-step callback continues", async () => {
  let resume: (() => void) | undefined;
  await render({ onBeforeNext: ({ continueNavigation }) => { resume = continueNavigation; return false; } });
  await submit(); expect(save).toHaveBeenCalledOnce(); expect(resume).toBeDefined();
  expect(container.querySelector("form")).not.toBeNull(); expect(container.textContent).not.toContain("Confirming");
  await act(async () => resume!());
  expect(container.querySelector("[data-location]")?.textContent).toBe("/eligibility");
});

it("keeps the current page and shows the Next indicator while saving before navigation", async () => {
  let finish: (value: null) => void = () => {};
  save.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  await render();
  await submit();
  expect(container.querySelector('[aria-label="Loading page"]')).toBeNull();
  expect(container.querySelector('.MuiSkeleton-root')).toBeNull();
  const form = container.querySelector('form')!;
  expect(form.closest('[inert]')).not.toBeNull();
  expect(form.closest('[style*="hidden"]')).toBeNull();
  const next = container.querySelector<HTMLButtonElement>('button[form]');
  expect(next?.disabled).toBe(true);
  expect(next?.querySelector('[role="progressbar"]')).not.toBeNull();
  await act(async () => finish(null));
  expect(container.querySelector('[data-location]')?.textContent).toBe('/eligibility');
});

it("re-enables Next when saving fails", async () => {
  save.mockRejectedValueOnce(new Error("offline"));
  await render();
  await submit();
  const next = container.querySelector<HTMLButtonElement>('button[form]');
  expect(next?.disabled).toBe(false);
  expect(next?.querySelector('[role="progressbar"]')).toBeNull();
  expect(container.querySelector('form')?.closest('[inert]')).toBeNull();
  expect(container.querySelector('[data-location]')?.textContent).toBe('/');
});

/** A destination whose route load finishes only when the test releases it. */
function slowDestination() {
  let ready!: () => void;
  const loaded = new Promise<null>(resolve => { ready = () => resolve(null); });
  return { loader: () => loaded, ready: () => ready() };
}

it("opens a standalone Receipt after signing from an embedded application", async () => {
  const completeSection = vi.fn();
  const slow = slowDestination();
  const router = createMemoryRouter([
    { path: "/", element: (
      <SinglePageFlowContext.Provider value={{ pageId: "docusign", completeSection, goToSection: vi.fn(), navigationPending: false, setNavigationPending: vi.fn() }}>
        <FormRoutePage pageId="docusign">Signing</FormRoutePage>
      </SinglePageFlowContext.Provider>
    ) },
    { path: "/receipt", loader: slow.loader, element: <h1>Receipt</h1> },
  ]);
  await act(async () => root.render(
    <ApplicationFormContext.Provider value={{ values: {}, setPageValues: setValues, resetValues: () => {}, saveApplication: save }}>
      <RouterProvider router={router} />
    </ApplicationFormContext.Provider>,
  ));

  await submit();

  expect(completeSection).not.toHaveBeenCalled();
  expect(router.state.navigation.location?.pathname).toBe("/receipt");
  expect(container.querySelector("form")?.closest("[inert]")).not.toBeNull();

  await act(async () => slow.ready());
  expect(router.state.location.pathname).toBe("/receipt");
  expect(container.querySelector("h1")?.textContent).toBe("Receipt");
  expect(container.textContent).not.toContain("Signing");
  router.dispose();
});

it.each(["next", "back"] as const)("keeps the current form until a slow %s destination is ready", async direction => {
  const current = direction === "next" ? "/membership" : "/payment";
  const destination = direction === "next" ? "/eligibility" : "/review";
  const slow = slowDestination();
  const router = createMemoryRouter([
    { path: current, element: <FormRoutePage pageId={direction === "next" ? "membership" : "payment"}>Current form</FormRoutePage> },
    { path: destination, loader: slow.loader, element: <h1>Next form</h1> },
  ], { initialEntries: [current] });
  await act(async () => root.render(
    <ApplicationFormContext.Provider value={{ values: {}, setPageValues: setValues, resetValues: () => {}, saveApplication: save }}>
      <RouterProvider router={router} />
    </ApplicationFormContext.Provider>,
  ));
  if (direction === "next") await submit();
  else await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Go back"]')!.click());

  expect(container.querySelector('[aria-label="Loading page"]')).toBeNull();
  expect(container.textContent).toContain("Current form");
  expect(container.querySelector('form')?.closest('[inert]')).not.toBeNull();
  const nextButton = container.querySelector<HTMLButtonElement>('button[form]');
  expect(nextButton?.disabled).toBe(true);
  expect(nextButton?.closest('[inert]')).toBeNull();
  expect(Boolean(nextButton?.querySelector('[role="progressbar"]'))).toBe(direction === "next");
  expect(router.state.location.pathname).toBe(current);
  await act(async () => slow.ready());
  expect(container.querySelector('h1')?.textContent).toBe('Next form');
  expect(container.textContent).not.toContain("Current form");
  router.dispose();
});

it("keeps one loading state across the save and route load", async () => {
  let finishSave!: (value: null) => void;
  save.mockReturnValueOnce(new Promise(resolve => { finishSave = resolve; }));
  const slow = slowDestination();
  const router = createMemoryRouter([
    { path: "/membership", element: <FormRoutePage pageId="membership">Membership fields</FormRoutePage> },
    { path: "/eligibility", loader: slow.loader, element: <h1>Eligibility fields</h1> },
  ], { initialEntries: ["/membership"] });
  await act(async () => root.render(
    <ApplicationFormContext.Provider value={{ values: {}, setPageValues: setValues, resetValues: () => {}, saveApplication: save }}>
      <RouterProvider router={router} />
    </ApplicationFormContext.Provider>,
  ));
  await submit();

  const next = container.querySelector<HTMLButtonElement>('button[form]');
  expect(next?.querySelector('[role="progressbar"]')).not.toBeNull();
  expect(router.state.navigation.state).toBe("idle");

  await act(async () => finishSave(null));
  expect(router.state.navigation.state).toBe("loading");
  expect(container.querySelector('button[form]')).toBe(next);
  expect(next?.disabled).toBe(true);
  expect(next?.querySelector('[role="progressbar"]')).not.toBeNull();
  expect(container.textContent).toContain("Membership fields");
  expect(container.querySelector('form')?.closest('[inert]')).not.toBeNull();
  expect(container.textContent).not.toContain("Eligibility fields");

  await act(async () => slow.ready());
  expect(container.textContent).toContain("Eligibility fields");
  expect(next?.isConnected).toBe(false);
  router.dispose();
});

it("keeps the tall page through browser Back and resizes only when the short page commits", async () => {
  const originalPath = window.location.href;
  window.history.replaceState(null, "", "/membership");
  const slow = slowDestination();
  let firstLoad = true;
  const router = createBrowserRouter([{
    element: <AppBody animateFormTransition><Location /><Outlet /></AppBody>,
    children: [
      { path: "/membership", loader: () => firstLoad ? null : slow.loader(), element: <FormRoutePage pageId="membership">Short form</FormRoutePage> },
      { path: "/eligibility", element: <FormRoutePage pageId="eligibility">Tall form</FormRoutePage> },
    ],
  }]);
  try {
    await act(async () => {
      await router.navigate("/eligibility");
      firstLoad = false;
      root.render(<ApplicationFormContext.Provider value={{ values: {}, setPageValues: setValues, resetValues: () => {} }}>
        <RouterProvider router={router} useTransitions />
      </ApplicationFormContext.Provider>);
    });

    const main = container.querySelector("main")!;
    const animate = vi.fn(() => ({ cancel: vi.fn() }));
    Object.assign(main, {
      animate,
      getBoundingClientRect: () => ({ height: main.querySelector("#eligibility-form") ? 1800 : 620 }),
    });
    const scrolledWith = vi.fn();
    vi.mocked(window.scrollTo).mockImplementation(() => {
      const form = main.querySelector("form");
      scrolledWith(form?.id, Boolean(form?.closest("[inert]")));
    });
    await act(async () => {
      window.history.back();
      await vi.waitFor(() => expect(window.location.pathname).toBe("/membership"), { interval: 5 });
    });

    expect(main.querySelector("[data-location]")?.textContent).toBe("/eligibility");
    expect(main.querySelector('[aria-label="Loading page"]')).toBeNull();
    expect(main.querySelector("#eligibility-form")?.closest("[inert]")).not.toBeNull();
    expect(main.querySelector("#membership-form")).toBeNull();
    expect(scrolledWith).not.toHaveBeenCalled();
    expect(animate).not.toHaveBeenCalled();

    await act(async () => slow.ready());
    expect(main.querySelector("#eligibility-form")).toBeNull();
    expect(main.querySelector("#membership-form")).not.toBeNull();
    expect(scrolledWith.mock.calls).toEqual([["membership-form", false]]);
    expect(animate).toHaveBeenCalledWith(
      [expect.objectContaining({ height: "1800px" }), expect.objectContaining({ height: "620px" })],
      expect.objectContaining({ duration: 220 }),
    );
    vi.mocked(window.scrollTo).mockImplementation(() => {});
  } finally {
    router.dispose();
    window.history.replaceState(null, "", originalPath);
  }
});
it("hides Back at entry and after submitted Review, and exposes it before submission", async () => {
  await render(); expect(container.querySelector('[aria-label="Go back"]')).toBeNull();
  await render({ pageId: "payment" }); expect(container.querySelector('[aria-label="Go back"]')).not.toBeNull();
  session.reviewSubmitted = true;
  await render({ pageId: "payment" }); expect(container.querySelector('[aria-label="Go back"]')).toBeNull();
});

it('navigates Back immediately without saving', async () => {
  await render({ pageId: 'payment' });
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Go back"]')!.click());
  expect(container.querySelector('[data-location]')?.textContent).toBe('/review');
  expect(save).not.toHaveBeenCalled();
});

it('saves and retains the same prepared submission values used for navigation', async () => {
  await render({ prepareSubmitValues: values => ({ ...values, 'first-name': 'Prepared name' }) });
  await submit();
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ 'first-name': 'Prepared name' }), 'membership');
  expect(setValues).toHaveBeenCalledWith(expect.objectContaining({ 'first-name': 'Prepared name' }));
});
