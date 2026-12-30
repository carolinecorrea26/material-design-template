import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getPrototypeLibrary, installPrototypeLibrary, resolvePrototypeLibrary } from '../domain/prototypeLibrary';
import { rememberSavedApplication } from '../services/applicantSaveService';
import { emailExampleTimeline } from '../domain/emailExampleTimeline';
import { getResumePolicy } from '../config/resumePolicy';
import { getMockEmailSamples, readMockEmailPreviews, sendAutosaveMockEmail } from './mockEmail';
import fixture from '../../requirements/global/prototype-fixtures/receipt-email.json';
import { readSharedCatalogFile } from '../test/sharedCatalogFile';

const dayMs = 86400000;
beforeEach(() => {
  const entries = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => entries.set(key, value), removeItem: (key: string) => entries.delete(key), clear: () => entries.clear() });
  sessionStorage.clear();
  window.history.replaceState(null, '', '/?site=asce');
  installPrototypeLibrary(resolvePrototypeLibrary(readSharedCatalogFile().data, 'asce', 'email-messages'));
});
afterEach(() => { installPrototypeLibrary(null); sessionStorage.clear(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');

it('uses the saved expiry after time passes rather than starting a new retention period', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const savedAt = new Date('2026-11-01T12:00:00Z').getTime();
  const expiresAt = savedAt + getResumePolicy().retentionDays * dayMs;
  const library = getPrototypeLibrary()!;
  rememberSavedApplication({ mode: 'mock', siteKey: 'asce', applicationId: 'APP-DEADLINE', recipient: fixture.application.email, revision: library.revision, expiresAt, writeCapability: 'test-only', requiresRevalidation: false });
  const expected = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).format(expiresAt);
  for (const elapsedDays of [1, 6]) {
    vi.setSystemTime(savedAt + elapsedDays * dayMs);
    await sendAutosaveMockEmail(fixture.application);
    const email = readMockEmailPreviews('asce').find(email => email.type === 'autosave' && email.id !== 'sample-autosave')!;
    const document = parse(email.html);
    expect(document.querySelector('.MuiAlert-standardWarning')?.textContent).toContain(expected);
    expect(document.body.textContent).not.toContain('within the next');
    expect(document.body.textContent).not.toContain('{{');
  }
});

it('does not invent a dated retention notice when no saved expiry is available', async () => {
  await sendAutosaveMockEmail(fixture.application);
  const email = readMockEmailPreviews('asce').find(email => email.type === 'autosave' && email.id !== 'sample-autosave')!;
  expect(parse(email.html).querySelector('.MuiAlert-standardWarning')).toBeNull();
});

it('keeps fictional advisor dates inside the same policy-based original retention window', () => {
  const now = Date.now(), days = getResumePolicy().retentionDays;
  const advisor = emailExampleTimeline('advisor', days, now);
  expect(advisor.sentAt).toBeGreaterThanOrEqual(advisor.savedAt);
  expect(advisor.editRequestedAt).toBeGreaterThanOrEqual(advisor.sentAt);
  expect(advisor.expiresAt - advisor.savedAt).toBe(days * dayMs);
  const deleted = emailExampleTimeline('deleted', days, now);
  expect(deleted.deletedAt).toBe(deleted.expiresAt);
  expect(deleted.sentAt).toBeLessThan(deleted.expiresAt);
  expect(deleted.expiresAt).toBeLessThanOrEqual(now);
});

it('renders revised JSON projection copy, escapes variables and uses shared wording in every relevant template', () => {
  const library = getPrototypeLibrary()!;
  library.content.shared.emailMessages['common-identity-notice'] = 'Configured identity instruction.';
  library.content.shared.emailMessages['autosave-subject'] = 'Configured save subject';
  library.content.shared.emailMessages['footer-no-reply'] = 'Configured automated footer.';
  library.clientIdentity.name = 'Association <unsafe>';
  for (const association of [...library.associationContext.associations, ...library.associationContext.allAssociations]) association.name = 'Association <unsafe>';
  const samples = getMockEmailSamples('asce');
  expect(samples.find(email => email.type === 'autosave')?.subject).toBe('Configured save subject');
  expect(samples.find(email => email.type === 'autosave')?.html).toContain('Association &lt;unsafe&gt;');
  for (const type of ['autosave', 'pending-reminder', 'advisor-sent-to-applicant']) {
    const email = samples.find(email => email.type === type)!;
    expect(parse(email.html).body.textContent).toContain('Configured identity instruction.');
    expect(email.html).not.toContain('<unsafe>');
  }
  for (const email of samples) expect(parse(email.html).querySelector('footer')?.textContent).toContain('Configured automated footer.');
});

it('recognizes saved advisor contact details even when the entry mode is absent', async () => {
  await sendAutosaveMockEmail({ ...fixture.application, 'advisor-phone': '2125550100' });
  expect(localStorage.getItem('mockEmail:previews')).toBeNull();
  await sendAutosaveMockEmail({ ...fixture.application, 'advisor-email': 'agent@example.test' });
  expect(JSON.parse(localStorage.getItem('mockEmail:previews')!)).toMatchObject([
    { type: 'advisor-autosave', toEmail: 'agent@example.test' },
  ]);
});

it('addresses the initial advisor save only to the saved advisor and never falls back to the applicant', async () => {
  const values = { ...fixture.application, 'advisor-flow-type': 'new', 'advisor-email': 'agent@example.test' };
  await sendAutosaveMockEmail({ ...values, 'advisor-email': '' });
  expect(localStorage.getItem('mockEmail:previews')).toBeNull();
  await sendAutosaveMockEmail(values);
  const stored = JSON.parse(localStorage.getItem('mockEmail:previews')!);
  expect(stored).toMatchObject([{ type: 'advisor-autosave', toEmail: values['advisor-email'], subject: 'Application saved' }]);
  const message = parse(stored[0].html);
  expect(message.body.textContent).toContain(values.email);
  expect(message.body.textContent).not.toContain('Sent for signature');
  expect(message.querySelector('[data-component="site-support"]')).toBeNull();
  const example = parse(getMockEmailSamples('asce').find(email => email.type === 'advisor-autosave')!.html);
  expect(example.body.textContent).toContain('Scheduled for deletion');
  expect(example.body.textContent).not.toContain('Sent for signature');
});
