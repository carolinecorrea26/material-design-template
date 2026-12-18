import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { installPrototypeLibrary, resolveCompiledPrototypeLibrary, resolvePrototypeLibrary } from '../domain/prototypeLibrary';
import { matchesLibraryProject } from '../domain/libraryProjectState';
import { rememberSavedApplication } from '../services/applicantSaveService';
import { getMockEmailSamples } from './mockEmail';
import presentation from '../../requirements/global/presentation-tokens.json';
import { emailTemplateRows } from '../components/docs/emailTemplateRows';

beforeEach(() => {
  window.history.replaceState(null, '', '/?site=asce');
  installPrototypeLibrary(resolvePrototypeLibrary(JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')).data, 'asce', 'email-presentation'));
});
afterEach(() => { installPrototypeLibrary(null); sessionStorage.clear(); vi.unstubAllEnvs(); });

it('uses one body text size throughout every template, with smaller text confined to the footer', () => {
  const samples = getMockEmailSamples('asce');
  expect(samples.map(sample => sample.type).sort()).toEqual(emailTemplateRows.map(template => template.type).sort());
  for (const sample of samples) {
    const document = new DOMParser().parseFromString(sample.html, 'text/html');
    expect(document.body.style.fontSize, sample.type).toBe(`${presentation.email.body.fontSize}px`);
    const footer = document.querySelector('[data-email-footer]');
    expect(footer, sample.type).not.toBeNull();
    for (const element of document.querySelectorAll<HTMLElement>('[style]')) {
      if (!element.style.fontSize || element.closest('[data-email-footer]')) continue;
      // Ignore icon geometry; check elements with their own visible text.
      if (![...element.childNodes].some(node => node.nodeType === 3 && node.textContent?.trim())) continue;
      expect(element.style.fontSize, `${sample.type}: ${element.textContent}`).toBe(`${presentation.email.body.fontSize}px`);
    }
    const footerSize = emailTemplateRows.find(template => template.type === sample.type)?.recipient === 'Advisor'
      ? presentation.email.footer.noReplyFontSize
      : presentation.email.footer.fontSize;
    expect(footer?.querySelector('p')?.style.fontSize).toBe(`${footerSize}px`);
  }
});

it('renders advisor details as labeled lines and links back to the scoped Advisor login', () => {
  const advisorTypes = emailTemplateRows.filter(template => template.recipient === 'Advisor').map(template => template.type);
  const samples = getMockEmailSamples('asce').filter(sample => advisorTypes.includes(sample.type));
  expect(samples.map(sample => sample.type).sort()).toEqual([...advisorTypes].sort());
  for (const sample of samples) {
    const document = new DOMParser().parseFromString(sample.html, 'text/html');
    const details = document.querySelector('section')!;
    expect(details.querySelector('table'), sample.type).toBeNull();
    expect([...details.querySelectorAll('strong')].map(label => label.textContent)).toContain('Applicant name');
    expect(details.textContent).toContain('Applicant name: Caroline Correa');
    expect(details.lastElementChild?.textContent).toBe('Association: American Society of Civil Engineers');
    expect(document.querySelector('[data-email-footer] img')).toBeNull();
    const portalLink = document.querySelector<HTMLAnchorElement>('a[data-prototype-link]')!;
    expect(portalLink.textContent).toBe('https://asce.nylinsure.com?form=advisor');
    expect(portalLink.parentElement?.textContent).toContain('Log in to the American Society of Civil Engineers Advisor Portal');
    const url = new URL(portalLink.href);
    expect(url.origin, sample.type).toBe(window.location.origin);
    expect(url.pathname, sample.type).toBe('/advisor-login');
    expect(url.searchParams.get('site'), sample.type).toBe('asce');
    expect(document.querySelector('a[href*="/resume"]'), sample.type).toBeNull();
  }
});

it('lists elected products in a separate coverage section below the main signature details', () => {
  const sample = getMockEmailSamples('asce').find(email => email.type === 'advisor-sent-for-signature')!;
  const document = new DOMParser().parseFromString(sample.html, 'text/html');
  const coverage = document.querySelector('section[aria-labelledby="advisor-coverage-heading"]')!;
  expect(coverage.querySelector('h2')?.textContent).toBe('Coverage requested');
  const mainDetails = document.querySelector('section[aria-label="Application sent for signature"]');
  expect(mainDetails?.nextElementSibling).toBe(coverage);
  expect(mainDetails?.textContent).not.toMatch(/\b(Member|Spouse|Child):/);
  const details = [...coverage.querySelectorAll('p')].map(row => row.textContent);
  expect(details).toEqual(expect.arrayContaining([
    expect.stringMatching(/^Member: .*Term Life.*High-Limit Accident Insurance/),
    expect.stringMatching(/^Spouse: .*Term Life.*High-Limit Accident Insurance/),
    expect.stringMatching(/^Child: .*Term Life/),
  ]));
  expect(details.find(row => row?.startsWith('Child:'))).not.toContain('High-Limit Accident Insurance');
});

it('puts the edit-request and PII instructions above the summary', () => {
  const sample = getMockEmailSamples('asce').find(email => email.type === 'advisor-edit-request')!;
  const document = new DOMParser().parseFromString(sample.html, 'text/html');
  expect(document.querySelector('section')?.previousElementSibling?.textContent).toBe(
    'A request to edit an application has been made. Please reach out to this person for details. To maintain security of Personally Identifiable Information (PII), details of the revision are not requested.',
  );
});

it('keeps portal addresses on the production domain and opens prototype routes', () => {
  const samples = getMockEmailSamples('asce', { resumeRecipient: 'Advisor' });
  for (const sample of samples) {
    const document = new DOMParser().parseFromString(sample.html, 'text/html');
    for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-prototype-link]')) {
      expect(new URL(link.href).origin).toBe(window.location.origin);
      if (link.textContent?.startsWith('https://')) expect(new URL(link.textContent).hostname).toBe('asce.nylinsure.com');
    }
  }
  const recovery = new DOMParser().parseFromString(samples.find(sample => sample.type === 'resume-magic-link')!.html, 'text/html');
  expect(recovery.body.textContent).toContain('American Society of Civil Engineers');
  expect(recovery.querySelector('a[href*="/advisor-login"]')?.textContent).toBe('https://asce.nylinsure.com?form=advisor');
  expect(new URL(recovery.querySelector<HTMLAnchorElement>('a[href*="/resume?"]')!.href).searchParams.get('flow')).toBe('advisor-recovery');
  expect(recovery.querySelector('[data-email-footer] img')).toBeNull();
  const invitation = new DOMParser().parseFromString(samples.find(sample => sample.type === 'advisor-sent-to-applicant')!.html, 'text/html');
  expect(new URL(invitation.querySelector<HTMLAnchorElement>('a[href*="/resume?"]')!.href).searchParams.get('flow')).toBe('advisor');
  expect(invitation.querySelector('[data-component="site-support"].MuiAlert-standardInfo')).not.toBeNull();
});

it('uses distinct production subdomains for Sites that share an Association', () => {
  const catalog = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8'));
  for (const [siteId, subdomain] of [
    ['ama', 'ama'], ['ama-gi', 'amagi'], ['waepa', 'waepa'], ['waepa-gi', 'waepagi'],
    ['avmalifetrust', 'avmalifetrust'], ['avmalifetrustgrad', 'avmalifetrustgrad'],
  ]) {
    const library = resolvePrototypeLibrary(catalog.data, siteId, 'email-production-links');
    const samples = getMockEmailSamples(siteId, { library });
    const advisor = new DOMParser().parseFromString(samples.find(sample => sample.type === 'advisor-sent-for-signature')!.html, 'text/html');
    const portalLink = advisor.querySelector<HTMLAnchorElement>('a[data-prototype-link]')!;
    expect(portalLink.textContent).toBe(`https://${subdomain}.nylinsure.com?form=advisor`);
    expect(new URL(portalLink.href).searchParams.get('site')).toBe(siteId);
    expect(advisor.querySelector('section[aria-labelledby="advisor-coverage-heading"]')?.textContent).toContain('Member:');
  }
});

it('keeps Advisor Continue and invitation context in the standalone route', () => {
  vi.stubEnv('VITE_STANDALONE_HTML', 'true');
  const samples = getMockEmailSamples('asce', { resumeRecipient: 'Advisor', template: 'express' });
  for (const [type, flow] of [
    ['resume-magic-link', 'advisor-recovery'],
    ['advisor-sent-to-applicant', 'advisor'],
  ]) {
    const sample = samples.find(message => message.type === type)!;
    const document = new DOMParser().parseFromString(sample.html, 'text/html');
    const anchor = document.querySelector<HTMLAnchorElement>('a[href*="#/resume?"]')!;
    const url = new URL(anchor.href);
    expect(url.searchParams.get('site')).toBe('asce');
    expect(url.searchParams.get('template')).toBe('express');
    expect(url.searchParams.has('flow')).toBe(false);
    expect(url.hash).toBe(`#/resume?flow=${flow}`);
  }
});

it('uses the Association and advisor copy from the selected Library revision', () => {
  const catalog = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8'));
  const library = resolvePrototypeLibrary(catalog.data, 'asce', 'email-preview-revision');
  const association = library.associationContext.associations[0];
  association.name = 'Preview Association <draft>';
  const samples = getMockEmailSamples('asce', { library, resumeRecipient: 'Advisor' });
  for (const type of ['advisor-sent-for-signature', 'resume-magic-link']) {
    const sample = samples.find(email => email.type === type)!;
    expect(sample.html).toContain('Log in to the Preview Association &lt;draft&gt; Advisor Portal');
    expect(sample.html).not.toContain('Preview Association <draft>');
  }
});

it('uses one detached effective revision for subjects, wording, contact and footer', () => {
  const catalog = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8'));
  const library = resolveCompiledPrototypeLibrary(catalog.data, 'asce', 'detached-email-wording');
  library.content.receipt.email.subject = 'Effective Site receipt subject';
  library.content.receipt.email.intro = 'Effective Site receipt body for {{associationName}}.';
  library.content.shared.emailSenderName = 'Effective Site sender';
  library.content.shared.emailMessages['autosave-subject'] = 'Effective Site save subject';
  library.content.shared.emailMessages['footer-no-reply'] = 'Effective Site automated footer.';
  library.content.shared.emailPurge.subject = 'Effective Site deletion subject';
  library.content.shared.support.title = 'Effective Site support';
  library.client.emailSupport = { supportOverride: { email: 'detached@example.test' } };
  const messages = getMockEmailSamples('asce', { library });
  const receipt = messages.find(message => message.type === 'receipt')!;
  expect(receipt.subject).toBe('Effective Site receipt subject');
  expect(receipt.fromName).toBe('Effective Site sender');
  for (const copy of [
    'Effective Site receipt body for American Society of Civil Engineers.',
    'Effective Site automated footer.', 'Effective Site support', 'detached@example.test',
  ]) expect(receipt.html).toContain(copy);
  expect(messages.find(message => message.type === 'autosave')?.subject).toBe('Effective Site save subject');
  expect(messages.filter(message => message.type.endsWith('purge-reminder') && message.type !== 'advisor-purge-reminder').map(message => message.subject))
    .toEqual(['Effective Site deletion subject', 'Effective Site deletion subject']);
});

it('verifies template coverage, wording and email link scope across all enrolled Sites and layouts', () => {
  vi.stubEnv('VITE_MOCK_PLATFORM_ENABLED', 'true');
  rememberSavedApplication({ mode: 'mock', applicationId: 'existing-application', siteKey: 'asce', recipient: 'saved@example.test',
    revision: 'email-presentation', expiresAt: Date.now() + 10000, writeCapability: 'example', requiresRevalidation: false });
  const catalog = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8'));
  expect(catalog.data.sites).toHaveLength(13);
  for (const { key } of catalog.data.sites as Array<{ key: string }>) {
    const library = resolveCompiledPrototypeLibrary(catalog.data, key, 'email-layout-matrix');
    for (const template of ['multi', 'single', 'express'] as const) {
      const samples = getMockEmailSamples(key, { library, template });
      const scope = { state: 'All', template } as const;
      expect(samples.map(sample => sample.type).sort(), `${key}/${template}`).toEqual(
        emailTemplateRows.filter(row => matchesLibraryProject(row, scope)).map(row => row.type).sort(),
      );
      expect(samples.find(sample => sample.type === 'receipt')?.subject).toBe(library.content.receipt.email.subject);
      for (const sample of samples) {
        expect(sample.fromName).toBe(library.content.shared.emailSenderName);
        expect(sample.html).not.toContain('existing-application');
        const document = new DOMParser().parseFromString(sample.html, 'text/html');
        for (const anchor of document.querySelectorAll<HTMLAnchorElement>('[data-prototype-link]')) {
          const url = new URL(anchor.href);
          expect(url.origin).toBe(window.location.origin);
          expect(url.searchParams.get('site')).toBe(key);
          expect(url.searchParams.get('template')).toBe(template);
          expect(url.searchParams.has('applicationId')).toBe(false);
        }
      }
    }
  }
}, 60000);
