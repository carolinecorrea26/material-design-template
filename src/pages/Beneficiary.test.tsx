import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import Beneficiary from "./Beneficiary";
import { buildDocumentSections } from "../components/content/applicationDocumentSections";
import { installPrototypeLibrary, resolvePrototypeLibrary } from "../domain/prototypeLibrary";
import type { DatabaseSchema } from "../persistence/types";
import { readSharedCatalogFile } from '../test/sharedCatalogFile';

const form = vi.hoisted(() => ({ values: {} as Record<string, unknown>, setPageValues: vi.fn(), saveApplication: vi.fn() }));
vi.mock("../app/ApplicationFormContext", () => ({ useApplicationForm: () => form }));
vi.mock("../app/ApplicationSessionContext", () => ({ useApplicationSession: () => ({ reviewSubmitted: false, markReviewSubmitted: vi.fn() }) }));
vi.mock("../app/SinglePageFlowContext", () => ({ useSinglePageFlow: () => null }));
let db: DatabaseSchema, root: Root | undefined, container: HTMLDivElement;
beforeAll(() => { db = readSharedCatalogFile().data; });
afterEach(async () => { if (root) await act(async () => root!.unmount()); container?.remove(); root = undefined; installPrototypeLibrary(null); vi.unstubAllGlobals(); window.sessionStorage.clear(); });
const person = (id: string, share = 50) => ({ id, designation: "primary", beneficiaryType: "individual", firstName: "Existing", lastName: "Beneficiary", relationship: "Sibling", share });
function prepare() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  window.history.replaceState(null, "", "/?site=asce"); installPrototypeLibrary(resolvePrototypeLibrary(db, "asce", "Beneficiary-review"));
  form.values = { membership: "yes", "beneficiary-information-opt-in": "yes", coverageSelections: ["li-10yr", "li-20yr"], productApplicants: { "li-10yr": ["member"], "li-20yr": ["member"] }, coverageAmounts: { "li-10yr:member": 100000, "li-20yr:member": 100000 }, beneficiaries: { "li-10yr:member": [person("a")] } };
  form.setPageValues.mockReset(); form.setPageValues.mockImplementation(patch => { form.values = { ...form.values, ...patch }; });
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
}
async function render(key = "initial") { await act(async () => root!.render(<MemoryRouter><Beneficiary key={key} /></MemoryRouter>)); }
const button = (label: string, scope: ParentNode = document) => [...scope.querySelectorAll("button")].find(button => button.textContent?.trim() === label)!;
const dialog = () => [...document.querySelectorAll('[role="dialog"]')].at(-1)!;
it('allows ASCE optional No to continue without validating retained beneficiary records', async () => {
  prepare(); form.saveApplication.mockReset();
  form.values = { ...form.values, 'beneficiary-information-opt-in': 'no' };
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  try {
    await render();
    expect(container.textContent).toContain('Do you want to add beneficiary information?');
    expect(button('Add Beneficiary', container)).toBeUndefined();
    await act(async () => container.querySelector('#beneficiary-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(form.saveApplication).toHaveBeenCalledOnce();
    expect(form.saveApplication.mock.calls[0][0]).toHaveProperty('beneficiary-information-opt-in', 'no');
  } finally { scroll.mockRestore(); }
});
it("restores Edit fields, changes allocations and preserves independent saved products", async () => {
  prepare(); await render();
  await act(async () => button("Edit", container).click());
  expect((dialog().querySelector('[name="firstName"]') as HTMLInputElement).value).toBe("Existing");
  expect((dialog().querySelector('[name="share"]') as HTMLInputElement).value).toBe("50");
  await act(async () => button("100%", dialog()).click());
  expect(dialog().textContent).toContain("0% unassigned remaining");
  await act(async () => (dialog().querySelector("form") as HTMLFormElement).dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  const saved = (form.values.beneficiaries as Record<string, Array<Record<string, unknown>>>)["li-10yr:member"];
  expect(saved).toHaveLength(1); expect(saved[0]).toMatchObject({ id: "a", firstName: "Existing", share: 100 });
  expect((form.values.beneficiaries as Record<string, unknown>)["li-20yr:member"]).toBeUndefined();
  await render(); await act(async () => button("Remove", container).click());
  expect((form.values.beneficiaries as Record<string, unknown>)["li-10yr:member"]).toEqual([]);
});
it.each(["primary", "contingent"])("saves a new %s trust and includes the active designations on Review", async designation => {
  prepare();
  const primary = designation === "contingent" ? [person("one", 100)] : [];
  form.values = { ...form.values, coverageSelections: ["li-10yr"], beneficiaries: { "li-10yr:member": primary } };
  await render();
  await act(async () => button("Add Beneficiary", container).click());
  if (designation === "contingent") await act(async () => button("Contingent", dialog()).click());
  await act(async () => dialog().querySelector<HTMLInputElement>('input[value="trust"]')!.click());
  for (const [name, value] of [["trustName", "Morgan Trust"], ["trustDate", "01/15/2001"]]) {
    const input = dialog().querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  await act(async () => dialog().querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  expect(form.values.beneficiaries).toMatchObject({
    "li-10yr:member": [...primary, { designation, beneficiaryType: "trust", trustName: "Morgan Trust", trustDate: "2001-01-15" }],
  });
  const entries = buildDocumentSections(form.values).flatMap(section => section.groups.flatMap(group => group.entries));
  const summary = entries.find(entry => String(entry.value).includes("Morgan Trust"));
  expect(summary?.value).toContain(designation === "primary" ? "Primary: Morgan Trust" : "Contingent: Morgan Trust");
  if (designation === "contingent") expect(summary?.value).toContain("Existing Beneficiary (Sibling, 100%)");
});

it("prevents mixing trusts and individuals and adding a second Primary trust", async () => {
  prepare();
  const primary = { id: "trust", designation: "primary", beneficiaryType: "trust", trustName: "Morgan Trust", trustDate: "2001-01-15", share: 0 };
  form.values = { ...form.values, beneficiaries: { "li-10yr:member": [primary] } };
  await render();
  await act(async () => button("Add Beneficiary", container).click());
  await act(async () => button("Primary", dialog()).click());
  expect(dialog().querySelector<HTMLInputElement>('input[name="firstName"]')?.disabled).toBe(true);
  await act(async () => dialog().querySelector<HTMLInputElement>('input[value="trust"]')!.click());
  expect(dialog().querySelector<HTMLInputElement>('input[name="trustName"]')?.disabled).toBe(true);
  expect(dialog().querySelector('[role="alert"]')).not.toBeNull();
  expect(form.values.beneficiaries).toEqual({ "li-10yr:member": [primary] });
});

it("discards unsaved changes to a beneficiary allocation", async () => {
  prepare(); await render();
  await act(async () => button("Edit", container).click());
  await act(async () => button("100%", dialog()).click());
  expect(dialog().querySelector<HTMLInputElement>('[name="share"]')?.value).toBe("100");
  await act(async () => button("Cancel", dialog()).click());
  expect(form.values.beneficiaries).toEqual({ "li-10yr:member": [person("a")] });
  await act(async () => button("Edit", container).click());
  expect(dialog().querySelector<HTMLInputElement>('[name="share"]')?.value).toBe("50");
});

it.each([
  { limit: "ten individuals", records: Array.from({ length: 10 }, (_, i) => person(String(i), 5)) },
  { limit: "100 percent", records: [person("one", 100)] },
  { limit: "one trust", records: [{ id: "trust", designation: "primary", beneficiaryType: "trust", trustName: "Family trust", trustDate: "2000-01-01", share: 0 }] },
])("closes Add for the product at $limit in both designations", async ({ records }) => {
  prepare();
  const contingent = records.map(row => ({ ...row, id: "c-" + row.id, designation: "contingent" }));
  form.values = { ...form.values, beneficiaries: { "li-10yr:member": [...records, ...contingent] } };
  await render();
  const additions = () => [...container.querySelectorAll("button")].filter(node => node.textContent === "Add Beneficiary");
  expect(additions()).toHaveLength(1);
  form.values = { ...form.values, beneficiaries: { "li-10yr:member": records } };
  await render();
  expect(additions()).toHaveLength(2);
});

it("submits saved beneficiary collections without adding dialog inputs as page answers", async () => {
  prepare();
  form.saveApplication.mockReset();
  form.values = { ...form.values, beneficiaries: { 'li-10yr:member': [person('a', 100)], 'li-20yr:member': [person('b', 100)] } };
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  try {
    await render();
    await act(async () => container.querySelector('#beneficiary-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(form.saveApplication).toHaveBeenCalledOnce();
    const answers = form.saveApplication.mock.calls[0][0] as Record<string, unknown>;
    expect(answers.beneficiaries).toEqual(form.values.beneficiaries);
    expect(Object.keys(answers).filter(key => (key.startsWith('beneficiary-') && key !== 'beneficiary-information-opt-in') || key === 'beneficiaryType')).toEqual([]);
  } finally { scroll.mockRestore(); }
});
it.each([
  { rows: [person('a', 50)], message: 'Individual shares must total 100%' },
  { rows: [{ ...person('a', 50), designation: 'contingent' }], message: 'at least one Primary' },
  { rows: [person('a', 100), { ...person('b', 50), designation: 'contingent' }], message: 'Individual shares must total 100%' },
  { rows: [person('a', 50), { ...person('b', 100), designation: 'contingent' }], message: 'Individual shares must total 100%' },
])('blocks Next for incomplete beneficiary designations: %j', async ({ rows, message }) => {
  prepare(); form.saveApplication.mockReset();
  form.values = { ...form.values, beneficiaries: { 'li-10yr:member': rows, 'li-20yr:member': [person('other', 100)] } };
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  try {
    await render();
    await act(async () => container.querySelector('#beneficiary-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(form.saveApplication).not.toHaveBeenCalled();
    expect(container.textContent).toContain(message);
  } finally { scroll.mockRestore(); }
});

it('requires a primary for each participating product before accepting contingent records', async () => {
  prepare(); form.saveApplication.mockReset();
  form.values = { ...form.values, beneficiaries: {
    'li-10yr:member': [{ ...person('a', 100), designation: 'contingent' }],
    'li-20yr:member': [{ ...person('b', 100), designation: 'contingent' }],
    'li-term:member': [person('inactive', 25)],
  } };
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  try {
    await render();
    await act(async () => container.querySelector('#beneficiary-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(form.saveApplication).not.toHaveBeenCalled();
    expect(container.textContent).toContain('at least one Primary');
    for (const key of ['li-10yr:member', 'li-20yr:member']) {
      const records = form.values.beneficiaries as Record<string, Array<Record<string, unknown>>>;
      form.values = { ...form.values, beneficiaries: { ...records, [key]: [...records[key], person(`primary-${key}`, 100)] } };
      await render();
      await act(async () => container.querySelector('#beneficiary-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
      if (key === 'li-10yr:member') expect(form.saveApplication).not.toHaveBeenCalled();
    }
    expect(form.saveApplication).toHaveBeenCalledOnce();
  } finally { scroll.mockRestore(); }
});
it("shows both designation limits and restores the trust form independently", async () => {
  prepare(); form.values = { ...form.values, beneficiaries: { "li-10yr:member": [person("a", 100), { id: "trust", designation: "contingent", beneficiaryType: "trust", trustName: "Saved trust", trustDate: "2000-01-01", share: 0 }] } }; await render();
  expect(container.textContent).toContain("SAVED TRUST");
  const edits = [...container.querySelectorAll("button")].filter(button => button.textContent === "Edit");
  await act(async () => edits[1].click());
  expect((dialog().querySelector('[name="trustName"]') as HTMLInputElement).value).toBe("Saved trust");
  expect(dialog().textContent).toContain("Contingent");
  expect(dialog().querySelector('[name="firstName"]')).toBeNull();
  await act(async () => button("Cancel", dialog()).click());
  const additions = [...container.querySelectorAll("button")].filter(button => button.textContent === "Add Beneficiary");
  expect(additions).toHaveLength(1); // Only the other product remains available.
});

it("enables Contingent only after a Primary is saved for that product", async () => {
  prepare();
  await render();
  const addButtons = () => [...container.querySelectorAll("button")].filter(button => button.textContent === "Add Beneficiary");
  const beneficiaryDialog = () => document.getElementById("beneficiary-modal-form")!.closest('[role="dialog"]')!;
  const contingent = () => button("Contingent", beneficiaryDialog());

  await act(async () => addButtons()[0].click());
  expect(contingent().disabled).toBe(false);
  await act(async () => button("Cancel", beneficiaryDialog()).click());

  await act(async () => addButtons()[1].click());
  expect(contingent().disabled).toBe(true);
  await act(async () => contingent().click());
  expect(button("Primary", beneficiaryDialog()).getAttribute("aria-selected")).toBe("true");
  await act(async () => button("Cancel", beneficiaryDialog()).click());

  await act(async () => button("Apply to Other Coverages", container).click());
  await act(async () => button("Apply to Selected", dialog()).click());
  await render();
  await act(async () => addButtons()[1].click());
  expect(contingent().disabled).toBe(false);
  await act(async () => button("Cancel", beneficiaryDialog()).click());

  await act(async () => button("Edit", container).click());
  expect(contingent().disabled).toBe(true);
});

it("copies a Contingent beneficiary only to coverages with a Primary", async () => {
  prepare();
  form.values = {
    ...form.values,
    coverageSelections: ["li-10yr", "li-20yr", "li-term"],
    productApplicants: { "li-10yr": ["member"], "li-20yr": ["member"], "li-term": ["member"] },
    coverageAmounts: { "li-10yr:member": 100000, "li-20yr:member": 100000, "li-term:member": 100000 },
    beneficiaries: {
      "li-10yr:member": [person("primary"), { ...person("backup"), designation: "contingent" }],
      "li-20yr:member": [{ id: "trust", designation: "primary", beneficiaryType: "trust", trustName: "Primary trust", trustDate: "2000-01-01" }],
    },
  };
  await render();
  const copyButtons = [...container.querySelectorAll("button")].filter(button => button.textContent === "Apply to Other Coverages");
  await act(async () => copyButtons[1].click());
  const targets = [...dialog().querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
  expect(targets).toHaveLength(2);
  expect(targets.filter(target => target.checked && !target.disabled)).toHaveLength(1);
  expect(targets.filter(target => !target.checked && target.disabled)).toHaveLength(1);
  await act(async () => button("Apply to Selected", dialog()).click());
  const records = form.values.beneficiaries as Record<string, Array<Record<string, unknown>>>;
  expect(records["li-20yr:member"].map(record => record.designation)).toEqual(["primary", "contingent"]);
  expect(records["li-term:member"]).toBeUndefined();
});

it("keeps Primary keyboard reachable when editing a saved Contingent after Primary removal", async () => {
  prepare();
  form.values = {
    ...form.values,
    beneficiaries: { "li-10yr:member": [person("primary"), { ...person("backup", 100), designation: "contingent" }] },
  };
  await render();
  await act(async () => button("Remove", container).click());
  await render();
  await act(async () => button("Edit", container).click());
  const primary = button("Primary", dialog());
  expect(button("Contingent", dialog()).disabled).toBe(true);
  expect(button("Save Beneficiary", dialog()).disabled).toBe(true);
  expect(primary.tabIndex).toBe(0);
  await act(async () => primary.click());
  await act(async () => dialog().querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  const records = form.values.beneficiaries as Record<string, Array<Record<string, unknown>>>;
  expect(records["li-10yr:member"]).toHaveLength(1);
  expect(records["li-10yr:member"][0]).toMatchObject({ id: "backup", designation: "primary" });
});

it.each(["Sibling", "Other"])("copies a new %s beneficiary with separate IDs and blocks an incompatible target", async relationship => {
  prepare(); form.values = { ...form.values, coverageSelections: ["li-10yr", "li-20yr", "li-term"], productApplicants: { "li-10yr": ["member"], "li-20yr": ["member"], "li-term": ["member"] }, coverageAmounts: { "li-10yr:member": 100000, "li-20yr:member": 100000, "li-term:member": 100000 }, beneficiaries: { "li-20yr:member": [{ id: "trust", designation: "primary", beneficiaryType: "trust", trustName: "Existing trust", trustDate: "2000-01-01", share: 0 }] } }; await render();
  await act(async () => button("Add Beneficiary", container).click());
  for (const [name, value] of [["firstName", "New"], ["lastName", "Beneficiary"]]) await act(async () => {
    const input = dialog().querySelector(`[name="${name}"]`)!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => (dialog().querySelector('[role="combobox"]') as HTMLElement).dispatchEvent(new MouseEvent("mousedown", { bubbles: true })));
  await act(async () => ([...document.querySelectorAll('[role="option"]')].find(option => option.textContent === relationship) as HTMLElement).click());
  await act(async () => button("100%", dialog()).click());
  await act(async () => (dialog().querySelector("form") as HTMLFormElement).dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  const targets = [...dialog().querySelectorAll('input[type="checkbox"]')] as HTMLInputElement[];
  expect(targets).toHaveLength(2); expect(targets.filter(target => target.disabled)).toHaveLength(1); expect(targets.filter(target => !target.disabled)).toHaveLength(1);
  expect(targets.find(target => !target.disabled)!.checked).toBe(true);
  await act(async () => button("Apply to Selected", dialog()).click());
  const saved = form.values.beneficiaries as Record<string, Array<Record<string, unknown>>>;
  expect(saved["li-10yr:member"][0]).toMatchObject({ firstName: "New", relationship, share: 100 });
  expect(saved["li-term:member"][0]).toMatchObject({ firstName: "New", relationship, share: 100 });
  expect(saved["li-term:member"][0].id).not.toBe(saved["li-10yr:member"][0].id);
  expect(saved["li-term:member"][0]).not.toBe(saved["li-10yr:member"][0]);
  expect(saved["li-20yr:member"]).toHaveLength(1); expect(saved["li-20yr:member"][0].id).toBe("trust");
});

it("reuses existing beneficiaries across Self and Spouse with eligible targets preselected", async () => {
  prepare();
  form.values = { ...form.values, dependents: ["spouse"], productApplicants: { "li-10yr": ["member", "spouse"], "li-20yr": ["member", "spouse"] }, coverageAmounts: { "li-10yr:member": 100000, "li-10yr:spouse": 100000, "li-20yr:member": 100000, "li-20yr:spouse": 100000 } };
  await render();
  await act(async () => button("Apply to Other Coverages", container).click());
  const targets = [...dialog().querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
  expect(targets).toHaveLength(3);
  expect(targets.every(target => target.checked && !target.disabled)).toBe(true);
  expect(dialog().textContent).toContain("Spouse");
  await act(async () => button("Apply to Selected", dialog()).click());
  const saved = form.values.beneficiaries as Record<string, Array<Record<string, unknown>>>;
  for (const key of ["li-20yr:member", "li-10yr:spouse", "li-20yr:spouse"]) expect(saved[key][0]).toMatchObject({ firstName: "Existing", share: 50 });
  expect(new Set(Object.values(saved).flatMap(items => items.map(item => item.id))).size).toBe(4);
});

it("does not offer reuse when only the current coverage remains", async () => {
  prepare();
  form.values = { ...form.values, coverageSelections: ["li-10yr"] };
  await render();
  expect(button("Apply to Other Coverages", container)).toBeUndefined();
  await act(async () => button("Edit", container).click());
  await act(async () => dialog().querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  expect(document.querySelector('[role="dialog"]')?.textContent).not.toContain("Apply to Other Coverages");
});
it("keeps fresh optional participation and field bindings despite stale saved configuration", async () => {
  prepare(); const edited = structuredClone(db);
  edited.sitePages.find(row => row.siteKey === "asce" && row.pageKey === "beneficiary")!.requirement = "required";
  const surfaces = edited.configurationValues.find(row => row.key === "global.field-surfaces")!.value as unknown as { beneficiaryIndividual: { fields: Array<{ fieldKey: string; valueKey: string }> } };
  surfaces.beneficiaryIndividual.fields.find(row => row.fieldKey === "beneficiary-firstName")!.valueKey = "givenName";
  installPrototypeLibrary(resolvePrototypeLibrary(edited, "asce", "optional-renamed-beneficiary"));
  form.values = { ...form.values, "beneficiary-information-opt-in": "yes", beneficiaries: { "li-10yr:member": [{ ...person("renamed"), firstName: "Captured", givenName: "Stale" }] } }; await render();
  expect(container.textContent).toContain("Do you want to add beneficiary information?");
  expect(container.textContent).toContain("CAPTURED BENEFICIARY");
  await act(async () => button("Edit", container).click());
  expect((dialog().querySelector('[name="firstName"]') as HTMLInputElement).value).toBe("Captured");
  expect(dialog().querySelector('[name="givenName"]')).toBeNull();
});
