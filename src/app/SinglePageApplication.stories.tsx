import { useLayoutEffect, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import SinglePageApplication from './SinglePageApplication';
import ApplicationPageExample, { type ApplicationPageScenario } from '../../.storybook/applicationPageExample';
import { readSharedCatalog, type SharedCatalog } from '../persistence/sharedCatalog';
import { getConfiguredPages, pageShellVariant } from '../config/pages';
import AppShell from '../components/layout/AppShell';
import Home from '../pages/Home';

const scenario: ApplicationPageScenario = { capability: 'multipleTerms', description: 'The shared embedded application and section navigation.', values: {} };
function EmbeddedShell() {
  const home = getConfiguredPages().find(page => page.id === 'home')!;
  return <AppShell pageId="membership" variant={pageShellVariant(home)} sessionActive={false}>
    <Home initialFormPageId="membership" />
  </AppShell>;
}

function EmbeddedApplication({ catalog }: { catalog: SharedCatalog }) {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    let release: (() => void) | undefined;
    function setRequestedTemplate(template: string) {
      const url = new URL(window.location.href);
      url.searchParams.set('template', template);
      window.history.replaceState(window.history.state, '', url);
    }
    function useExampleTemplate() {
      if (release) return;
      const stored = sessionStorage.getItem('activeFormTemplate');
      const requestedTemplate = new URLSearchParams(window.location.search).get('template');
      if (requestedTemplate !== null) setRequestedTemplate('single');
      sessionStorage.setItem('activeFormTemplate', 'single');
      release = () => {
        if (requestedTemplate !== null) setRequestedTemplate(requestedTemplate);
        if (stored === null) sessionStorage.removeItem('activeFormTemplate');
        else sessionStorage.setItem('activeFormTemplate', stored);
      };
    }
    function restoreTemplate() {
      release?.();
      release = undefined;
    }
    useExampleTemplate();
    window.addEventListener('pagehide', restoreTemplate);
    window.addEventListener('pageshow', useExampleTemplate);
    setReady(true);
    return () => {
      window.removeEventListener('pagehide', restoreTemplate);
      window.removeEventListener('pageshow', useExampleTemplate);
      restoreTemplate();
    };
  }, []);
  return ready && <ApplicationPageExample catalog={catalog} scenario={scenario}><EmbeddedShell /></ApplicationPageExample>;
}
const meta = {
  id: 'layout-single-page-application',
  title: 'Components/Layout/Embedded application',
  component: SinglePageApplication,
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: { layout: 'fullscreen', formTemplate: 'single', router: { initialEntries: ['/membership'] }, docs: { description: { component: 'Embedded application with the same Home layout and stacked form as the prototype.' } } },
} satisfies Meta<typeof SinglePageApplication>;
export default meta;
export const Embedded: StoryObj = { render: (_args, context) => <EmbeddedApplication catalog={context.loaded.catalog as SharedCatalog} /> };
