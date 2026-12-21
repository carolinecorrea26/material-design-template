import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import navigationCopy from '../../../requirements/global/content/navigation.json';
import { installPrototypeLibrary, resolvePrototypeLibrary } from '../../domain/prototypeLibrary';
import { applicantSupportPhone } from '../../domain/configuration';
import { supportPhoneHref, supportWebsiteHref } from '../../data/siteSupport';
import { pageHelpItems } from '../../content/helpContent';
import InactivityHelpChat from './InactivityHelpChat';
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';

const data = readSharedCatalogFile().data;

it.each(['asce', 'ama', 'nso', 'isitrust'])('offers the effective support options and guided views for %s', async site => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const initialUrl = window.location.href;
  window.history.replaceState(null, '', `/?site=${site}`);
  const library = resolvePrototypeLibrary(data, site, 'inactivity-help-test');
  installPrototypeLibrary(library);
  const { client } = library;
  const host = document.createElement('div');
  document.body.append(host);
  const openPopup = vi.spyOn(window, 'open').mockReturnValue(null);
  const visibility = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const supportClock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse(site === 'ama' ? '2026-12-15T00:00:00Z' : '2026-12-14T16:00:00Z'));
  const shownKey = `inactivity-help:shown:${site}`;
  sessionStorage.removeItem(shownKey);
  const root = createRoot(host);
  const panel = () => host.querySelector('aside:not([aria-hidden="true"])')!;
  const smileys = '[data-testid="MoodRoundedIcon"], [data-testid="SentimentSatisfiedRoundedIcon"]';
  const button = (container: ParentNode, label: string) => [...container.querySelectorAll('button')].find(element => element.textContent === label)!;
  const back = () => panel().querySelector<HTMLElement>(`[aria-label="${navigationCopy['navigation.back']}"]`)!;
  const click = (element: HTMLElement) => act(async () => element.click());
  const preview = (pageId = 'membership') => <><input aria-label="Application field" /><InactivityHelpChat client={client} inactivitySiteId={site} pageId={pageId} pageHelp={pageHelpItems(pageId)} /></>;
  try {
    await act(async () => root.render(preview()));
    const launcher = host.querySelector<HTMLButtonElement>('[aria-label="Open help chat"]')!;
    const launcherIcon = launcher.querySelector('svg[data-testid="HelpRoundedIcon"]');
    expect(launcherIcon).not.toBeNull();
    expect(launcher.textContent).toBe('');
    expect(launcher.getAttribute('aria-expanded')).toBe('false');
    const field = host.querySelector('input')!;
    field.focus();
    await act(async () => vi.advanceTimersByTime(9_999));
    expect(launcher.getAttribute('aria-expanded')).toBe('false');
    await act(async () => vi.advanceTimersByTime(1));
    expect(launcher.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(field);
    expect(launcher.getAttribute('aria-label')).toBe('Close help chat');
    expect(launcher.querySelector('svg')).toBe(launcherIcon);
    expect(panel().querySelector(smileys)).toBeNull();
    expect(panel().querySelector('h2')?.textContent).toBe('Application help chat');
    const header = panel().querySelector('header')!;
    const headerClose = header.querySelector<HTMLButtonElement>('[aria-label="Close help chat"]')!;
    expect(headerClose.querySelector('svg[data-testid="CloseRoundedIcon"]')).not.toBeNull();
    expect(host.querySelectorAll('svg[data-testid="CloseRoundedIcon"]')).toHaveLength(1);
    const support = panel().querySelector('section[aria-label="General support"]')!;
    expect(support.firstElementChild?.textContent).toBe(client.branding.name);
    if (client.support.phoneHours) expect(header.textContent).toContain(client.support.phoneHours);
    else expect(header.textContent).toBe('');
    expect(header.nextElementSibling?.firstElementChild).toBe(support);
    const { phone, phoneDisplay } = applicantSupportPhone(client.support);
    expect(button(panel(), 'General support')).toBeTruthy();
    expect(support.querySelector('a[href^="tel:"]')?.getAttribute('href')).toBe(phone ? supportPhoneHref(phone) : undefined);
    expect(support.querySelector('a[href^="mailto:"]')?.getAttribute('href')).toBe(client.support.email ? `mailto:${client.support.email}` : undefined);
    if (site === 'asce') expect(header?.textContent).toContain('Online');
    if (site === 'ama') expect(header?.textContent).toContain('Offline');
    expect([...support.querySelectorAll('a')].map(link => link.textContent)).toEqual([
      ...(phone ? [phoneDisplay || phone] : []), ...(client.support.email ? [client.support.email] : []),
    ]);
    const representative = button(support, 'Speak with a representative');
    expect(Boolean(representative)).toBe(Boolean(client.features.chat && client.features.chatUrl));
    if (representative) {
      expect(representative.classList.contains('MuiButton-text')).toBe(true);
      await click(representative);
      expect(openPopup).toHaveBeenCalledWith(client.features.chatUrl, 'ClientChat', expect.stringContaining('popup,width=400,height=600'));
    }
    const schedule = button(support, 'Schedule with an insurance specialist');
    expect(Boolean(schedule)).toBe(Boolean(client.features.scheduleUrl));
    expect([...support.children].slice(1)).toEqual([
      support.querySelector('a[href^="tel:"]'), support.querySelector('a[href^="mailto:"]'), representative, schedule,
    ].filter(Boolean));
    if (schedule) {
      expect(schedule.classList.contains('MuiButton-text')).toBe(true);
      await click(schedule);
      expect(document.querySelector('[role="dialog"] iframe')?.getAttribute('src')).toBe(client.features.scheduleUrl);
      await click(document.querySelector('[aria-label="Close schedule a call dialog"]')!);
    }

    const coverageQuestion = 'What are my coverage options?';
    const coverageButtons = [...panel().querySelectorAll<HTMLElement>('button, [role="button"]')].filter(control => control.textContent === coverageQuestion);
    expect(coverageButtons).toHaveLength(1);
    expect(coverageButtons[0].classList.contains('MuiButton-contained')).toBe(true);
    await click(coverageButtons[0]);
    expect(back().parentElement?.querySelector('h3')?.textContent).toBe(coverageQuestion);
    expect(panel().textContent).not.toContain('Preparing your answer');
    expect(panel().querySelector(smileys)).toBeNull();
    expect(panel().querySelector('h4')?.closest('[hidden]')).toBeNull();
    expect(panel().textContent).toContain('This site offers the following coverage');
    expect(panel().querySelector('h4')?.textContent).toBeTruthy();
    expect(panel().querySelector('h5')?.textContent).toBeTruthy();
    await click(back());

    const membership = pageHelpItems('membership').find(item => item.id === 'application-process')!;
    await click(button(panel(), membership.label));
    expect(document.activeElement?.textContent).toBe(membership.title);
    expect(support.hidden).toBe(false);
    const review = button(panel(), library.content.home.reviewProcessLinkLabel);
    review.focus();
    await click(review);
    expect(document.activeElement?.textContent).toBe(library.content.help.howApplyingWorks.subDrawerTitles.applicationReview);
    await click(back());
    expect(document.activeElement).toBe(review);
    await act(async () => root.render(preview('payment')));
    const pageTopics = pageHelpItems('payment');
    const topicGroup = panel().querySelector('[role="group"][aria-label="Help with this page"]')!;
    expect([...topicGroup.querySelectorAll('button')].slice(0, pageTopics.length).map(element => element.textContent))
      .toEqual(pageTopics.map(item => item.label));

    await click(button(panel(), coverageQuestion));
    expect(panel().querySelector('h5')?.textContent).toBeTruthy();
    expect(panel().querySelector('[role="tablist"]')).toBeNull();
    await click(back());
    expect(document.activeElement).toBe(button(panel(), coverageQuestion));
    await click(button(panel(), 'How do I know if I’m eligible?'));
    expect(panel().textContent).toContain('membership or group participation requirements');
    expect(panel().textContent).toContain('Want to learn about eligibility for a specific plan?');
    const plans = [...panel().querySelectorAll('h4 + div details')];
    expect(plans.length).toBeGreaterThan(0);
    expect(plans[0].querySelector('summary')?.textContent).toContain('Who can apply:');
    await click(plans[0].querySelector('summary')!);
    expect(plans[0].open).toBe(true);
    if (site === 'isitrust') {
      const termName = library.products.find(product => product.id === 'li-10yr')!.name;
      const term = plans.find(plan => plan.querySelector('summary')?.textContent?.startsWith(termName))!;
      expect(term.textContent).toMatch(/Association of Texas Professional Educators|ATPE/);
      expect(term.textContent).toContain('Standard plan requirements');
      expect(term.textContent).toContain('Standard maximum age: 64 years');
      expect(term.textContent).toContain('replacement age limits');
      expect(term.textContent).toContain('Standard maximum age: 54 years');
    }
    await click(back());

    await click(button(panel(), 'General support'));
    expect(panel().textContent).toContain(client.branding.name);
    if (client.support.website) expect([...panel().querySelectorAll('a')].find(link => link.textContent === client.support.website)?.getAttribute('href')).toBe(supportWebsiteHref(client.support.website));
    const scheduleActions = [...panel().querySelectorAll('button')]
      .filter(element => element.textContent === 'Schedule with an insurance specialist');
    expect(scheduleActions).toHaveLength(client.features.scheduleUrl ? 2 : 0);
    expect(scheduleActions.every(element => element.classList.contains('MuiButton-text'))).toBe(true);
    await click(back());

    await click(button(panel(), 'I’m having issues using the site'));
    expect(panel().textContent).toContain('Continue a saved application');
    expect(panel().textContent).toContain('Check your spam or junk folder');
    const input = panel().querySelector('textarea')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, 'My saved application will not open.');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click(button(panel(), 'Preview message'));
    const status = input.closest('form')?.querySelector('[role="status"]');
    expect(status?.textContent).toContain(library.content.shared.support.technicalEmailAddress);
    expect(status?.textContent).toContain('My saved application will not open.');

    input.focus();
    const panelBody = support.parentElement!;
    panelBody.scrollTop = 120;
    await act(async () => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(launcher);
    expect(launcher.getAttribute('aria-expanded')).toBe('false');
    await click(launcher);
    expect(panel().textContent).toContain('Hi! Need help with your insurance application?');
    expect(panelBody.scrollTop).toBe(0);
    await click(button(panel(), 'How do I know if I’m eligible?'));
    expect(panel().querySelector('h4')?.closest('[hidden]')).toBeNull();
    await click(panel().querySelector<HTMLButtonElement>('header button[aria-label="Close help chat"]')!);
    expect(document.activeElement).toBe(launcher);
    expect(launcher.getAttribute('aria-expanded')).toBe('false');
    await click(launcher);
    expect(panel().textContent).toContain('Hi! Need help with your insurance application?');
    expect(panel().querySelector(smileys)).toBeNull();
    await click(launcher);
    expect(launcher.getAttribute('aria-label')).toBe('Open help chat');
  } finally {
    await act(async () => root.unmount());
    host.remove();
    installPrototypeLibrary(null);
    window.history.replaceState(null, '', initialUrl);
    sessionStorage.removeItem(shownKey);
    openPopup.mockRestore();
    visibility.mockRestore();
    supportClock.mockRestore();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
