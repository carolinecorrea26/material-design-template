import { afterEach, beforeEach, expect, it } from 'vitest';
import { getMockEmailSamples } from './mockEmail';
import { installPrototypeLibrary, resolvePrototypeLibrary } from '../domain/prototypeLibrary';
import { emailTemplateRows } from '../components/docs/emailTemplateRows';
import { advisorFlow } from '../content/docs/flows/advisorFlow';
import { tutorialNotifications } from '../domain/tutorialNotifications';
import applicant from '../../requirements/global/prototype-fixtures/receipt-email.json';
import advisor from '../../requirements/global/prototype-fixtures/advisor.json';
import { readSharedCatalogFile } from '../test/sharedCatalogFile';

beforeEach(() => {
  sessionStorage.clear();
  window.history.replaceState(null, '', '/?site=asce');
  installPrototypeLibrary(resolvePrototypeLibrary(readSharedCatalogFile().data, 'asce', 'purge-email'));
});
afterEach(() => { installPrototypeLibrary(null); sessionStorage.clear(); });
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');

it('keeps the advisor notification recipients aligned across the Library, flow and tutorial', () => {
  const samples = getMockEmailSamples('asce');
  const recipients = tutorialNotifications.types.map(group => [group.label, ...group.emails.map(email => email.recipient)]);
  expect(recipients).toEqual([
    ['Application saved', 'Advisor'],
    ['Application sent for signature', 'Advisor', 'Applicant'],
    ['Application edit requested', 'Advisor'],
    ['Application pending signature', 'Advisor'],
    ['Application deleted', 'Advisor'],
    ['Application submitted', 'Advisor', 'Applicant'],
  ]);
  const notifications = tutorialNotifications.types.flatMap(group => group.emails.map(({ template, recipient }) => {
    expect(template.title).toBe(group.label);
    expect(samples.find(email => email.type === template.type)?.toEmail).toBe(
      recipient === 'Advisor' ? advisor.email : applicant.application.email,
    );
    return template.type;
  }));
  expect(advisorFlow.nodes.flatMap(node => node.emailTemplateKeys ?? []).filter(key => key !== 'resume-magic-link').sort())
    .toEqual([...notifications].sort());
  expect(emailTemplateRows.filter(row => row.flows.includes('Advisor')).map(row => row.type).sort())
    .toEqual([...notifications].sort());
  expect(advisorFlow.nodes.find(node => node.id === 'advisor-deletion')?.emailTemplateKeys).toEqual(['advisor-purge-reminder']);
});

it('uses the standard advisor layout with a completed deletion date and Advisor login link', () => {
  const email = getMockEmailSamples('asce').find(email => email.type === 'advisor-purge-reminder')!;
  const document = parse(email.html);
  const details = document.querySelector('section')!;
  expect(details.textContent).toContain('Applicant email');
  expect(details.textContent).toContain(applicant.application.email);
  expect([...details.querySelectorAll('strong')].map(label => label.textContent)).toContain('Deleted');
  expect(details.textContent).not.toContain('Scheduled for deletion');
  expect(document.body.textContent).toContain('It can no longer be resumed.');
  expect(document.querySelector('a')?.getAttribute('href')).toContain('/advisor-login?site=asce');
  expect(details.querySelector('table')).toBeNull();
});

it('keeps the new application link and support only on the consumer deletion email', () => {
  const samples = getMockEmailSamples('asce');
  const consumer = parse(samples.find(email => email.type === 'purge-reminder')!.html);
  expect(consumer.querySelector('p')?.textContent).toBe(`Dear ${applicant.application['first-name']} ${applicant.application['last-name']},`);
  expect([...consumer.querySelectorAll('a')].some(link => link.textContent?.includes('Start my application'))).toBe(true);
  expect(consumer.querySelector('[data-component="site-support"]')).not.toBeNull();
  expect(samples.filter(email => email.type.endsWith('purge-reminder')).map(email => email.type))
    .toEqual(['purge-reminder', 'advisor-purge-reminder']);
});
