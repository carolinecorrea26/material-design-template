import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import Membership from "./Membership";
import { journeyLibrary } from "../migration/freshStartJourneyFixtures";
import { installPrototypeLibrary } from "../domain/prototypeLibrary";

const form = vi.hoisted(() => ({ values: {} as Record<string, unknown>, setPageValues: vi.fn(), saveApplication: vi.fn(async () => null), setActiveAssociationId: vi.fn() }));
const flow = vi.hoisted(() => ({ pageId: "membership", navigationPending: false, setNavigationPending: vi.fn(), completeSection: vi.fn(), goToSection: vi.fn() }));
const lookup = vi.hoisted(() => vi.fn());
vi.mock("../services/membershipLookupService", async original => ({ ...await original<typeof import("../services/membershipLookupService")>(), lookupMockMembership: lookup }));
vi.mock("../utils/mockEmail", () => ({ sendAutosaveMockEmail: vi.fn(async () => undefined) }));
vi.mock("../app/ApplicationFormContext", () => ({ useApplicationForm: () => form }));
vi.mock("../app/ApplicationSessionContext", () => ({ useApplicationSession: () => ({ reviewSubmitted: false, markReviewSubmitted: vi.fn() }) }));
vi.mock("../app/SinglePageFlowContext", () => ({ useSinglePageFlow: () => flow }));
vi.mock("../components/coverage/QuoteCalculator", () => ({ default: () => null }));

let root: Root | undefined, container: HTMLDivElement;
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined;
  container?.remove();
  installPrototypeLibrary(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
  vi.clearAllMocks();
});

async function prepare(overrides: Record<string, string> = {}, siteKey = "ama") {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  window.history.replaceState(null, "", `/membership?site=${siteKey}`);
  const library = journeyLibrary(siteKey);
  // Old saved configuration must not bring the rejected applicant dialog back.
  expect(library.client.applicantExperience?.membershipLookup).toBeDefined();
  installPrototypeLibrary(library);
  form.values = { membership: "physician", "first-name": "Taylor", "last-name": "Morgan", email: "taylor@example.invalid", phone: "2025550123", ...overrides };
  form.setPageValues.mockImplementation(values => Object.assign(form.values, values));
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root!.render(<MemoryRouter><Membership /></MemoryRouter>));
}

async function submit() {
  await act(async () => container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
}

it("silently saves a Student GI mock ME number with the AMAI recipient when DOB is already present", async () => {
  await prepare({ membership: "student", "birth-date": "2000-05-04" }, "ama-gi");
  vi.useFakeTimers();
  await submit();
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(form.saveApplication).toHaveBeenCalledWith(expect.objectContaining({
    mockMembershipHandoff: { recipient: 'AMAI', medicalEducationNumber: expect.stringMatching(/^MOCK-ME-\d{10}$/) },
  }), 'membership');
});

it("continues AMA Membership without a record dialog or an extra date-of-birth step", async () => {
  await prepare();
  expect(container.querySelector('input[name="birth-date"]')).toBeNull();
  vi.useFakeTimers();
  await submit();
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(lookup).not.toHaveBeenCalled();
  expect(form.saveApplication).toHaveBeenCalled();
  expect(form.values.membershipLookupResult).toBeUndefined();
  expect(flow.completeSection).toHaveBeenCalledWith("membership", "eligibility");
});

it("still validates Membership fields before continuing", async () => {
  await prepare({ "first-name": "" });
  vi.useFakeTimers();
  await submit();
  expect(container.textContent).toContain("First Name is required.");
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(lookup).not.toHaveBeenCalled();
  expect(form.saveApplication).not.toHaveBeenCalled();
  expect(flow.completeSection).not.toHaveBeenCalled();
});
