import { readFileSync } from 'node:fs';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getPrototypeLibrary } from '../../domain/prototypeLibrary';
import { receiptDefaults } from '../../content/defaults/receipt';
import { ExpressNextSteps, Referred, MemberAndSpouseMixedProducts, MissingResult, NoPaymentInformation, Received, ServiceUnavailable, StandardReview, UnableToOffer } from '../../components/receipt/ReceiptPage.stories';
import { requirementText } from '../../domain/requirementContent';
import { Pending, SiteAssignedScreen } from '../../components/feedback/SigningPage.stories';
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';
const catalog = readSharedCatalogFile();
beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.spyOn(window, 'scrollTo').mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
it.each([
  ['approved', Received, 'Conditionally approved', true],
  ['express', ExpressNextSteps, requirementText('receipt.express.next-steps'), false],
  ['declined', UnableToOffer, 'Unable to offer', true],
  ['database unavailable', ServiceUnavailable, 'Our team will contact the vendor within the next business day', true],
  ['standard', StandardReview, 'Sent for review', true],
  ['medical review', Referred, 'ExamOne', true],
  ['mixed applicants', MemberAndSpouseMixedProducts, 'Conditionally approved', true],
  ['missing result', MissingResult, 'Uh-oh, we ran into an issue', false],
  ['no payment information', NoPaymentInformation, 'Sent for review', false],
] as const)('renders the actual %s Receipt story through the compiled projection', async (label, story, expected, payment) => {
  const previous = getPrototypeLibrary(), original = JSON.stringify(catalog);
  const previousTemplate = sessionStorage.getItem('activeFormTemplate');
  const host = document.createElement('div'), root = createRoot(host); document.body.append(host);
  const render = story.render as unknown as (args: object, context: object) => ReactNode;
  try {
    await act(async () => root.render(<MemoryRouter>{render({}, { id: `receipt-${label}`, loaded: { catalog } })}</MemoryRouter>));
    expect(host.textContent).toContain(expected);
    if (label === 'express') {
      expect(host.textContent).toContain(requirementText('receipt.express.coverage-decisions-description'));
      expect(host.textContent).not.toContain(receiptDefaults.coverageDecisions.description);
    }
    if (label === 'approved') {
      expect(host.textContent).not.toContain(requirementText('receipt.express.next-steps'));
      const download = [...host.querySelectorAll('button')].find(button => button.textContent === 'Application PDF')!;
      await act(async () => download.click());
      expect(document.body.textContent).toContain(requirementText('application.ui.document-downloads-unavailable'));
      expect(host.textContent).toContain('APP-EXAMPLE-1234');
    }
    expect([...host.querySelectorAll('button')].some(button => button.textContent === 'Payment PDF')).toBe(payment);
    expect(host.textContent?.includes(receiptDefaults.paymentNotice)).toBe(payment);
    if (label === 'no payment information') expect(host.querySelector('dl')?.textContent).toContain('Not selected');
    if (label === 'missing result') expect(host.querySelector('article')).toBeNull();
    if (['medical review', 'standard', 'database unavailable', 'mixed applicants'].includes(label)) expect(host.textContent).toContain('ExamOne');
    if (label === 'approved' || label === 'declined') expect(host.textContent).not.toContain('ExamOne');
    expect(JSON.stringify(catalog)).toBe(original);
  } finally { await act(async () => root.unmount()); host.remove(); }
  expect(getPrototypeLibrary()).toBe(previous);
  expect(sessionStorage.getItem('activeFormTemplate')).toBe(previousTemplate);
});

it.each([[Pending, false], [SiteAssignedScreen, true]] as const)('uses the effective signing screen and continues to Receipt', async (story, hasImage) => {
  const previous = getPrototypeLibrary();
  const host = document.createElement('div'), root = createRoot(host);
  document.body.append(host);
  const render = story.render as unknown as (args: object, context: object) => ReactNode;
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={['/docusign']}>{render({}, { id: story.name, loaded: { catalog } })}</MemoryRouter>));
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(!!dialog.querySelector('img')).toBe(hasImage);
    if (!hasImage) expect(dialog.textContent).toContain('Image TBD');
    await act(async () => dialog.querySelector('button')!.click());
    expect(host.textContent).toContain('The application would now open /receipt');
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
  expect(getPrototypeLibrary()).toBe(previous);
});
