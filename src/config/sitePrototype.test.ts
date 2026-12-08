import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { getSitePagePrototypeUrl, getSitePrototypeUrl, preparePrototypeSiteSwitch } from './sitePrototype';
import { generateFormDataUpToPage } from '../dev/utils/generateFormData';
import { getActiveProgressStepIndex } from './progressSteps';
import { getNextFormPageId, getPreviousFormPageId } from './formFlow';
import { resolveFormTemplate } from './template/resolveTemplate';
import { installPrototypeLibrary, resolvePrototypeLibrary } from '../domain/prototypeLibrary';
import { ApplicationFormProvider } from '../app/ApplicationFormContext';
import Receipt from '../pages/Receipt';
import receiptExample from '../../requirements/global/prototype-fixtures/receipt-email.json';
import { buildGlobalTemplate } from '../dev/storybook/globalTemplate';
import { applicantParticipatesInPage } from './flowGates';
import { configuredHealthQuestionnaire } from '../domain/configuredHealthQuestionnaire';
import { buildPreviewUrl } from '../services/prototypeReleaseService';
import { tutorialPreviewUrl } from '../pages/admin/tutorials/TutorialLivePage';
import { startPortal } from '../app/startPortal';
import { renderTutorialPreview } from '../dev/preview/TutorialPreviewApp';
import { resumeSessionStorageKey } from '../services/applicantSaveService';
import type { Root } from 'react-dom/client';

vi.mock('../dev/preview/TutorialPreviewApp', () => ({ renderTutorialPreview: vi.fn() }));

afterEach(() => { vi.unstubAllEnvs(); installPrototypeLibrary(null); window.history.replaceState({}, '', '/'); window.sessionStorage.clear(); });

it.each([
  { label: 'switching Sites', site: 'waepa-standard', expected: 'waepa' },
  { label: 'clearing the override', site: undefined, expected: null },
])('exits the prior preview when $label', ({ site, expected }) => {
  window.history.replaceState({}, '', '/coverage?site=asce&client=asce&template=single&environment=uat&buildSite=preview&browserDraft=browser&portalDraft=portal&templateDraft=template&draftVersion=2&editorPreview=1&autofill=coverage&dev#estimate');
  const oldPreview = ['activeSiteId', 'activeClientId', 'activeFormTemplate', 'previewBuildSite', 'siteBuilderBrowserPreview', 'prototypeReleaseEnvironment'];
  for (const key of oldPreview) sessionStorage.setItem(key, 'old-preview');
  sessionStorage.setItem('devtools:devMode', 'true');

  const url = new URL(preparePrototypeSiteSwitch(site));
  expect(url.pathname).toBe('/coverage');
  expect(url.hash).toBe('#estimate');
  expect(Object.fromEntries(url.searchParams)).toEqual(expected ? { site: expected, dev: '' } : { dev: '' });
  expect(sessionStorage.getItem('activeSiteId')).toBe(expected);
  expect(oldPreview.slice(1).every(key => sessionStorage.getItem(key) === null)).toBe(true);
  expect(sessionStorage.getItem('devtools:devMode')).toBe('true');
});

describe('Library page previews', () => {
  it('prefills a supported global Health DI example with coverage that activates its questions', () => {
    window.history.replaceState({}, '', '/health-di-supp?site=asce');
    const library = buildGlobalTemplate(JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')), 'standard', undefined, undefined, undefined, undefined, undefined, undefined, undefined, { page: 'health-di-supp', product: 'di-ltd', questionnaire: 'disability' });
    installPrototypeLibrary(library);
    const values = generateFormDataUpToPage('health-di-supp');
    expect(applicantParticipatesInPage('health-di-supp', 'self', values), JSON.stringify({ selections: values.coverageSelections, amounts: values.coverageAmounts, applicants: values.productApplicants })).toBe(true);
    const questionnaire = configuredHealthQuestionnaire(library.site, 'health-di-supp', 'self', values);
    expect(questionnaire.status).toBe('resolved');
    expect(questionnaire.items.length).toBeGreaterThan(0);
  });
  it('opens Receipt from the Library URL using the shared JSON example and explicit results', () => {
    window.sessionStorage.clear();
    const library = resolvePrototypeLibrary(JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')).data, 'asce', 'receipt-preview');
    installPrototypeLibrary(library);
    const url = getSitePagePrototypeUrl('asce', 'receipt');
    expect(new URL(url).searchParams.get('autofill')).toBe('receipt');
    window.history.replaceState({}, '', url);
    expect(generateFormDataUpToPage('receipt')).toMatchObject(receiptExample.application);
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ApplicationFormProvider, null, createElement(Receipt))));
    expect(html).toContain('Conditionally approved');
    expect(html).not.toContain('Uh oh');
    expect(window.location.search).not.toContain('autofill');
  });
  it('opens health pages with full navigation despite a remembered single-page template', () => {
    window.sessionStorage.setItem('activeFormTemplate', 'single');
    const url = new URL(getSitePagePrototypeUrl('demo', 'health-tele'));
    expect(url.searchParams.get('site')).toBe('demo');
    expect(url.searchParams.get('autofill')).toBe('health-tele');
    expect(url.searchParams.get('template')).toBe('multi');
    window.history.replaceState({}, '', url);
    expect(resolveFormTemplate()).toBe('multi');
    const values = generateFormDataUpToPage('health-tele');
    expect(getActiveProgressStepIndex('health-tele', values)).toBeGreaterThanOrEqual(0);
    expect(getPreviousFormPageId('health-tele', values)).not.toBeNull();
    expect(getNextFormPageId('health-tele', values)).not.toBeNull();
  });
  it('prefills a standalone form page and clears the autofill flag from the fragment', () => {
    vi.stubEnv('VITE_STANDALONE_HTML', 'true');
    const library = resolvePrototypeLibrary(JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')).data, 'asce', 'receipt-preview');
    installPrototypeLibrary(library);
    window.history.replaceState({}, '', '/Project%20Review.html#/admin-center/library/pages');
    const url = new URL(getSitePagePrototypeUrl('asce', 'receipt'));
    expect(url.pathname).toBe('/Project%20Review.html');
    expect(url.search).toBe('?site=asce&template=multi');
    expect(url.hash).toBe('#/receipt?autofill=receipt');
    window.history.replaceState({}, '', url);
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ApplicationFormProvider, null, createElement(Receipt))));
    expect(html).toContain('Conditionally approved');
    expect(window.location.search).toBe(url.search);
    expect(window.location.hash).toBe('#/receipt');
  });
  it('lets whole-site previews use their configured template', () => {
    const url = new URL(getSitePrototypeUrl('demo'));
    expect(url.searchParams.has('template')).toBe(false);
    expect(url.searchParams.has('autofill')).toBe(false);
  });
  it('uses the published layout when launching a Site with a remembered layout', () => {
    const library = resolvePrototypeLibrary(JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')).data, 'csea', 'single-page-preview');
    installPrototypeLibrary(library);
    sessionStorage.setItem('activeFormTemplate', 'multi');
    const url = new URL(getSitePrototypeUrl('csea', '/', { template: library.client.features?.defaultTemplate }));
    expect(Object.fromEntries(url.searchParams)).toEqual({ site: 'csea', template: 'single' });
    window.history.replaceState({}, '', url);
    expect(resolveFormTemplate()).toBe('single');
  });
  it.each([false, true])('uses the shared page route with one autofill parameter for a Site Builder draft (standalone %s)', standalone => {
    if (standalone) vi.stubEnv('VITE_STANDALONE_HTML', 'true');
    window.history.replaceState({}, '', '/Project%20Review.html?site=asce#/admin-center/site-builder');
    const { data } = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8'));
    data.pages.find((page: { key: string }) => page.key === 'review').definition.path = '/draft-review';
    const draft = { formatVersion: 1 as const, siteKey: 'csea', baseRevision: 'test', editVersion: 0, data };
    const url = new URL(buildPreviewUrl(draft, undefined, 'review', 'example-draft'));
    expect(url.searchParams.get('buildSite')).toBe('csea');
    expect(url.searchParams.get('browserDraft')).toBe('example-draft');
    expect(url.searchParams.has('template')).toBe(false);
    expect(standalone ? url.hash : url.pathname).toBe(standalone ? '#/review?autofill=review' : '/review');
    expect(url.searchParams.getAll('autofill')).toEqual(standalone ? [] : ['review']);
    const released = new URL(buildPreviewUrl(draft, 'uat'));
    expect(released.searchParams.get('environment')).toBe('uat');
    expect(released.searchParams.has('template')).toBe(false);
  });
  it('uses a captured release layout even with a different layout remembered', () => {
    const { data } = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8'));
    installPrototypeLibrary(resolvePrototypeLibrary(data, 'csea', 'prototype:captured-release'));
    const draft = { formatVersion: 1 as const, siteKey: 'csea', baseRevision: 'test', editVersion: 0, data };
    sessionStorage.setItem('activeFormTemplate', 'multi');
    window.history.replaceState({}, '', '/?site=csea');
    expect(resolveFormTemplate()).toBe('multi');
    window.history.replaceState({}, '', buildPreviewUrl(draft, 'uat', 'review'));
    expect(resolveFormTemplate()).toBe('single');
    expect(sessionStorage.getItem('activeFormTemplate')).toBe('single');
  });
  it.each([false, true])('boots the same tutorial preview with the selected Site and action (standalone %s)', async standalone => {
    if (standalone) vi.stubEnv('VITE_STANDALONE_HTML', 'true');
    window.history.replaceState({}, '', '/Project%20Review.html?site=ama#/admin-center/tutorials/advisor');
    const url = new URL(tutorialPreviewUrl('asce', { pageId: 'resume', mode: 'request-link' }, 'Applicant', 'request-link'));
    expect(standalone ? url.hash : url.pathname).toBe(standalone ? '#/admin-center/tutorial-preview/page' : '/admin-center/tutorial-preview/page');
    expect(Object.fromEntries(url.searchParams)).toEqual({ site: 'asce', page: 'resume', mode: 'request-link', actor: 'Applicant', step: 'request-link' });
    window.history.replaceState({}, '', url);
    expect(resumeSessionStorageKey('asce')).toBe('tutorial-preview:resumeMfa:asce');
    const catalog = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8'));
    const root: Root = { render: vi.fn(), unmount: vi.fn() };
    vi.mocked(renderTutorialPreview).mockClear();
    await startPortal(root, { ...catalog, revision: 'tutorial-preview' });
    expect(renderTutorialPreview).toHaveBeenCalledExactlyOnceWith(root);
  });
});
