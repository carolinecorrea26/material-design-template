import { act, type ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@mui/material';
import { afterEach, expect, it, vi } from 'vitest';
import { createAppTheme } from '../../app/theme';
import { DependentOnlyCoverage, EditApplication } from '../../components/layout/ConfirmationDialog.stories';
import { Default as SendApplication, ToAdvisor } from '../../components/layout/SendApplicationDialog.stories';
import { Default as Modal, SingleAction, NoCloseIcon } from '../../components/layout/AppModal.stories';
import { Default as Drawer } from '../../components/layout/AppDrawer.stories';
import { WithEditButtons } from '../../components/content/ApplicationDocumentPreview.stories';
import { getContent } from '../../content';
import { TermsOfUse, PrivacyNotice } from '../../components/layout/FooterDialogs.stories';
import { ScheduleCall } from '../../components/layout/ScheduleDialog.stories';
import { EditIndividualDialog, EditTrustDialog } from '../../components/beneficiary/BeneficiaryDialogs.stories';
import PreviewRuntime from '../preview/PreviewRuntime';
import { buildGlobalTemplate } from './globalTemplate';

let root: Root | undefined;
let container: HTMLDivElement | undefined;
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined; container?.remove(); vi.unstubAllGlobals();
});

const cases = [
  ['dependent-only confirmation', DependentOnlyCoverage, () => getContent().dialogs.confirmation.dependentCoverage.title],
  ['edit-application confirmation', EditApplication, () => getContent().dialogs.confirmation.editApplication.title],
  ['send to applicant', SendApplication, () => getContent().dialogs.sendApplication.sendToApplicant.title],
  ['request edits from advisor', ToAdvisor, () => getContent().dialogs.sendApplication.requestEditToApplication.title],
  ['modal container', Modal, () => 'Modal title'],
  ['drawer container', Drawer, () => 'Drawer title'],
] as const;

it.each(cases)('shows %s immediately, without an extra trigger step', async (_name, story, title) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  const render = story.render as (args: Record<string, unknown>, context: unknown) => ReactNode;
  await act(async () => root!.render(<MemoryRouter><ThemeProvider theme={createAppTheme()}>{render({}, {})}</ThemeProvider></MemoryRouter>));
  expect(document.body.textContent).toContain(title());
  expect(document.body.textContent).not.toMatch(/Trigger confirmation|Trigger send confirmation|Reopen dialog/);
  // Default-open MUI overlays lock the page while their real contents are shown.
  expect(document.body.style.overflow).toBe('hidden');
});

it.each([
  ['Terms of Use', TermsOfUse], ['Privacy Notice', PrivacyNotice], ['Schedule', ScheduleCall],
  ['Edit individual', EditIndividualDialog], ['Edit trust', EditTrustDialog],
] as const)('opens %s through the action rendered by the real component', async (name, story) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const catalog = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8'));
  const canvas = document.createElement('div'); document.body.append(canvas); container = canvas; root = createRoot(canvas);
  const render = story.render as (args: Record<string, unknown>, context: unknown) => ReactNode;
  const open = story.play as (context: { canvasElement: HTMLElement }) => Promise<void>;
  await act(async () => root!.render(<MemoryRouter><ThemeProvider theme={createAppTheme()}>
    <PreviewRuntime library={buildGlobalTemplate(catalog)}>{render({}, { id: name, loaded: { catalog } })}</PreviewRuntime>
  </ThemeProvider></MemoryRouter>));
  await act(async () => open({ canvasElement: canvas }));
  expect(document.querySelector('[role="dialog"], [role="alertdialog"]')).not.toBeNull();
});

it.each([
  ['Dismiss', SingleAction], ['OK', NoCloseIcon],
] as const)('closes the modal through its %s action', async (label, story) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  const render = story.render as (args: Record<string, unknown>, context: unknown) => ReactNode;
  await act(async () => root!.render(<ThemeProvider theme={createAppTheme()}>{render({}, {})}</ThemeProvider>));
  const button = [...document.body.querySelectorAll('button')].find(button => button.textContent === label)!;
  await act(async () => button.click());
  expect(container.textContent).toContain('Reopen dialog');
});

it('opens the actual Review confirmation from an editable document section', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const catalog = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8'));
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  const render = WithEditButtons.render as (args: Record<string, unknown>, context: unknown) => ReactNode;
  await act(async () => root!.render(<MemoryRouter initialEntries={['/review']}>
    <ThemeProvider theme={createAppTheme()}>{render({}, { id: 'editable-sections', loaded: { catalog } })}</ThemeProvider>
  </MemoryRouter>));
  const edit = container.querySelector<HTMLButtonElement>('button[aria-label="Edit Membership"]')!;
  await act(async () => edit.click());
  expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain(getContent().dialogs.confirmation.editApplication.title);
});
