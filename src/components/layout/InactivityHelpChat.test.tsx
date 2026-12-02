import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import navigationCopy from '../../../requirements/global/content/navigation.json';
import { installPrototypeLibrary, resolvePrototypeLibrary } from '../../domain/prototypeLibrary';
import { pageHelpItems } from '../../content/helpContent';
import InactivityHelpChat from './InactivityHelpChat';

const data = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')).data;

it.each(['asce', 'ama', 'nso'])('offers the effective support options and guided views for %s', async site => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const library = resolvePrototypeLibrary(data, site, 'inactivity-help-test');
  installPrototypeLibrary(library);
  const { client } = library;
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const panel = () => host.querySelector('aside')!;
  const button = (container: ParentNode, label: string) => [...container.querySelectorAll('button')].find(element => element.textContent === label)!;
  const link = (label: string) => [...panel().querySelectorAll('a')].find(element => element.textContent === label);
  const click = (element: HTMLElement) => act(async () => element.click());
  const preview = (idle = false, pageId = 'membership') => <><input aria-label="Application field" /><InactivityHelpChat client={client} openOnInactivity={idle} pageId={pageId} pageHelp={pageHelpItems(pageId)} /></>;
  try {
    await act(async () => root.render(preview()));
    const launcher = button(host, 'Virtual Assistant');
    expect(launcher.querySelector('svg[data-testid="SupportAgentRoundedIcon"]')).not.toBeNull();
    expect(launcher.getAttribute('aria-expanded')).toBe('false');
    const field = host.querySelector('input')!;
    field.focus();
    await act(async () => root.render(preview(true)));
    expect(launcher.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(field);
    expect(panel().querySelector('h2')?.textContent).toBe('Virtual Application Assistant');
    const membership = pageHelpItems('membership').find(item => item.id === 'application-process')!;
    const chip = [...panel().querySelectorAll<HTMLElement>('.PageHelpChip-root')].find(element => element.textContent === membership.label)!;
    await click(chip);
    expect(document.activeElement?.textContent).toBe(membership.title);
    const review = button(panel(), library.content.home.reviewProcessLinkLabel);
    review.focus();
    await click(review);
    expect(document.activeElement?.textContent).toBe(library.content.help.howApplyingWorks.subDrawerTitles.applicationReview);
    await click(panel().querySelector(`[aria-label="${navigationCopy['navigation.back']}"]`)!);
    expect(document.activeElement).toBe(review);
    await act(async () => root.render(preview(true, 'payment')));
    expect(panel().querySelector('h3')?.textContent).toBe('Help with this page');
    expect([...panel().querySelectorAll('.PageHelpChip-root')].map(element => element.textContent)).toEqual(pageHelpItems('payment').map(item => item.label));
    expect(link('Get help from an insurance specialist')?.getAttribute('href')).toBe(client.features.scheduleUrl);
    expect(link('Chat with a representative')?.getAttribute('href')).toBe(client.features.chat ? client.features.chatUrl : undefined);

    await click(button(panel(), 'Learn about coverage offered'));
    expect(panel().querySelector('h5')?.textContent).toBeTruthy();
    expect(panel().querySelector('[role="tablist"]')).toBeNull();
    await click(panel().querySelector(`[aria-label="${navigationCopy['navigation.back']}"]`)!);
    expect(document.activeElement).toBe(button(panel(), 'Learn about coverage offered'));
    await click(button(panel(), 'Learn about coverage eligibility'));
    expect(panel().textContent).toContain('Choose a plan to see its basic eligibility criteria.');
    const plans = panel().querySelector('select')!;
    expect(plans.labels?.[0]?.textContent).toBe('Choose a plan');
    expect(plans.options.length).toBeGreaterThan(0);
    await click(panel().querySelector(`[aria-label="${navigationCopy['navigation.back']}"]`)!);
    await click(button(panel(), 'General support'));
    expect(panel().textContent).toContain(client.branding.name);
    if (client.support.email) expect(panel().querySelector('a[href^="mailto:"]')?.getAttribute('href')).toBe(`mailto:${client.support.email}`);

    await click(panel().querySelector('[aria-label="Close virtual assistant"]')!);
    expect(panel()).toBeNull();
    expect(launcher.getAttribute('aria-expanded')).toBe('false');
    await click(launcher);
    expect(panel().textContent).toContain('Hi! Need help with your insurance application?');
  } finally {
    await act(async () => root.unmount());
    host.remove();
    installPrototypeLibrary(null);
    vi.unstubAllGlobals();
  }
});
