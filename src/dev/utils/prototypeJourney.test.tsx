import { readFileSync } from 'node:fs';
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { ApplicationFormContext, type ApplicationFormValues } from '../../app/ApplicationFormContext';
import { ApplicationSessionContext } from '../../app/ApplicationSessionContext';
import { applicationPageComponents } from '../../app/pageComponents';
import SinglePageApplication from '../../app/SinglePageApplication';
import { installPrototypeLibrary, resolveCompiledPrototypeLibrary, type PrototypeLibrary } from '../../domain/prototypeLibrary';
import { freshStartSource } from '../../domain/freshStartCatalog';
import { compileRequirementCatalog } from '../../domain/requirementCatalog.mjs';
import { getActiveFormFlow } from '../../config/formFlow';
import * as sitePrototype from '../../config/sitePrototype';
import type { SharedCatalog } from '../../persistence/sharedCatalog';
import DevTools from '../DevTools';
import { router } from '../../app/router';
import { buildPrototypeScenario, scenarioProducts } from './prototypeScenarios';

vi.mock('../../app/router', () => ({ router: { navigate: vi.fn() } }));
vi.mock('../../utils/mockEmail', () => ({ sendAutosaveMockEmail: vi.fn(async () => {}) }));
vi.mock('../../analytics/runtime', () => ({ attachPageAnalytics: () => () => {}, emitPageAnalytics() {} }));
vi.mock('../../services/applicantSaveService', async original => ({ ...await original<object>(), advanceApplicationWorkflow: vi.fn(async () => {}) }));
const catalog = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')) as SharedCatalog;
let renderedLibraries: PrototypeLibrary[] | undefined;
function journeyLibraries() {
  if (renderedLibraries) return renderedLibraries;
  const source = freshStartSource();
  const compiled = compileRequirementCatalog(catalog.data, source);
  renderedLibraries = Object.keys(source.fields.sites).map(key => resolveCompiledPrototypeLibrary(compiled, key, 'rendered-journey'));
  return renderedLibraries;
}

afterEach(() => { installPrototypeLibrary(null); sessionStorage.clear(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
function Path() { return <output data-path>{useLocation().pathname}</output>; }
// Each layout renders its distinct journeys through every real form and Receipt.
// The full multi-page group can exceed two minutes on local runners.
it.each(['multi', 'single'] as const)('reaches Receipt through actual rendered forms for representative %s flow groups', async template => {
  vi.useFakeTimers(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const seen = new Set<string>();
  for (const library of journeyLibraries()) {
    const single = library.client.features?.defaultTemplate === 'single';
    if (template !== (single ? 'single' : 'multi')) continue;
    const key = library.site.siteKey;
    installPrototypeLibrary(library);
    window.history.replaceState(null, '', `/?site=${key}&dev&template=${single ? 'single' : 'multi'}`); sessionStorage.clear();
    const scenario = (['household', 'member-spouse', 'member'] as const).find(id => scenarioProducts(library, id).length)!;
    const product = scenarioProducts(library, scenario)[0];
    const initial = buildPrototypeScenario(library, scenario, product.id);
    expect(initial.qdDecisions).toBeUndefined();
    const flow = getActiveFormFlow(initial);
    const signature = JSON.stringify({ single, scenario, flow, membership: library.site.configuration.pages.find(page => page.key === 'membership')!.fields.filter(field => field.included).map(field => [field.definition.inputType, field.definition.required, field.definition.configuration, field.definition.options?.map(option => option.outcome)]) });
    if (seen.has(signature)) continue; seen.add(signature);
    function Harness() {
      const [values, setValues] = useState<ApplicationFormValues>(initial);
      const [submitted, setSubmitted] = useState(false);
      return <ApplicationFormContext value={{ values, setPageValues: patch => setValues(old => ({ ...old, ...patch })), resetValues: () => setValues({}), saveApplication: async () => null }}><ApplicationSessionContext value={{ reviewSubmitted: submitted, markReviewSubmitted: () => setSubmitted(true), advisorApplicantFlow: false, setAdvisorApplicantFlow() {}, resetApplicationSession: () => setSubmitted(false) }}>
        <MemoryRouter initialEntries={['/membership']}><Path />{single ? <SinglePageApplication /> : <Routes>{library.pages.map(page => { const Component = applicationPageComponents[page.id]; return Component ? <Route key={page.id} path={page.definition.path} element={<Component />} /> : null; })}</Routes>}</MemoryRouter>
      </ApplicationSessionContext></ApplicationFormContext>;
    }
    const host = document.createElement('div'), root = createRoot(host); document.body.append(host);
    try {
      await act(async () => { root.render(<Harness />); });
      await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
      for (const page of flow) {
        if (page === 'receipt') break;
        const form = host.querySelector<HTMLFormElement>(`form#${page}-form`);
        expect(form, `${key}: expected ${page}; ${host.textContent?.slice(-500)}`).not.toBeNull();
        const handoff = document.querySelector<HTMLButtonElement>('[role="dialog"] button[aria-busy]');
        if (handoff) {
          for (let click = 0; click < 3 && host.querySelector(`#${page}-form`); click++) await act(async () => { handoff.click(); await vi.advanceTimersByTimeAsync(4000); });
        } else await act(async () => { form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
        const next = flow[flow.indexOf(page) + 1];
        for (let tick = 0; tick < 10 && (next === 'receipt' ? !host.textContent?.includes(library.content.pages.receipt.title) : !host.querySelector(`#${next}-form`)); tick++) await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
      }
      expect(host.textContent, `${key}: ${host.textContent?.slice(-1000)}`).toContain(library.content.pages.receipt.title);
      expect(host.querySelector('article, [data-single-page-step]') || host.querySelector('[data-path]')).not.toBeNull();
    } finally { await act(async () => root.unmount()); host.remove(); }
  }
}, 240_000);

it('exposes scoped Site choices and scenario jumps with dev enabled and replaces stale application state', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const siteScope = ['abe', 'asce', 'amagi', 'avmalifetrustgrad', 'nso'];
  const data = compileRequirementCatalog(catalog.data, freshStartSource(), 'asce', siteScope);
  data.sites = data.sites.map(site => site.key === 'nso' ? { ...site, status: 'inactive' } : site);
  data.associationEntities = data.associationEntities.map(association => association.key === 'abe' ? { ...association, status: 'inactive' } : association);
  data.sites.push({ ...data.sites.find(site => site.key === 'asce')!, id: 'demo', key: 'demo', legacyClientId: 'demo' });
  const library = resolveCompiledPrototypeLibrary(data, 'asce', 'dev-tools'); installPrototypeLibrary(library);
  window.history.replaceState(null, '', '/coverage?site=asce&dev');
  const prepareSwitch = vi.spyOn(sitePrototype, 'preparePrototypeSiteSwitch').mockReturnValue(window.location.href);
  const setPageValues = vi.fn(), resetValues = vi.fn(), resetApplicationSession = vi.fn();
  const host = document.createElement('div'), root = createRoot(host); document.body.append(host);
  const render = () => <ApplicationFormContext value={{ values: { coverageSelections: ['retired-product'] }, setPageValues, resetValues, saveApplication: async () => null }}><ApplicationSessionContext value={{ reviewSubmitted: false, markReviewSubmitted() {}, advisorApplicantFlow: false, setAdvisorApplicantFlow() {}, resetApplicationSession }}><DevTools /></ApplicationSessionContext></ApplicationFormContext>;
  try {
    await act(async () => root.render(render()));
    await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Open Dev Tools"]')!.click());
    expect(document.body.textContent).toContain('Scenario');
    expect(document.body.textContent).toContain('Product');
    const siteTrigger = document.querySelector<HTMLElement>('[aria-haspopup="menu"]')!;
    vi.spyOn(siteTrigger, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 80, 20));
    await act(async () => siteTrigger.click());
    const choices = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].map(item => item.textContent);
    expect(choices.some(label => label?.includes('amagi'))).toBe(true);
    expect(choices.some(label => label?.includes('avmalifetrustgrad'))).toBe(true);
    expect(choices.some(label => /\b(abe|demo|nso|waepa)\b/i.test(label ?? ''))).toBe(false);
    await act(async () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(item => item.textContent?.includes('amagi'))!.click());
    expect(prepareSwitch).toHaveBeenCalledWith('amagi');
    await act(async () => [...document.querySelectorAll('button')].find(button => button.textContent === 'Submit Full Application')!.click());
    expect(resetValues).toHaveBeenCalledOnce();
    expect(resetApplicationSession).toHaveBeenCalledOnce();
    expect(setPageValues.mock.calls[0][0].coverageSelections).toEqual([scenarioProducts(library, 'member')[0].id]);
    expect(router.navigate).toHaveBeenCalledWith({ pathname: '/receipt', search: '?site=asce&dev' });
    window.history.replaceState(null, '', '/coverage?site=asce&dev=false');
    await act(async () => root.render(render()));
    expect(host.querySelector('[aria-label="Open Dev Tools"]')).toBeNull();
  } finally { await act(async () => root.unmount()); host.remove(); }
});
