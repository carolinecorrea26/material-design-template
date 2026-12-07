import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { allFlows } from '../../../content/docs/flows';
import { flowStages } from '../../../domain/flowStages.mjs';
import { emailTemplateRows } from '../emailTemplateRows';
import FlowEmails from './FlowEmails';

const advisor = allFlows.find(flow => flow.id === 'advisor')!;
const cases = [
  ['handoff', ['Advisor', 'Applicant']],
  ['corrections', ['Advisor']],
  ['receipt', ['Applicant', 'Advisor']],
  ['notifications', ['Applicant', 'Advisor', 'Advisor', 'Applicant']],
  ['advisor-access', ['Advisor']],
] as const;

it.each(cases)('%s links requirements with the authored recipients and triggers', async (id, recipients) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const stage = flowStages(advisor).find(stage => stage.id === id)!;
  const emails = stage.nodes.flatMap(node => (node.emailTemplateKeys ?? []).map(key => {
    const template = emailTemplateRows.find(template => template.type === key)!;
    return { ...template, key, label: template.title, recipient: node.emailRecipient ?? template.recipient };
  }));
  expect(emails.map(email => email.recipient)).toEqual(recipients);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<MemoryRouter><FlowEmails emails={emails} /></MemoryRouter>));
    expect(host.querySelector('iframe')).toBeNull();
    const links = [...host.querySelectorAll('a')];
    expect(links).toHaveLength(emails.length);
    for (const [i, email] of emails.entries()) {
      expect(links[i].getAttribute('href')).toContain(`q=${email.key}`);
      expect(links[i].parentElement?.textContent).toContain(email.recipient);
      expect(host.textContent).toContain(email.whenSent);
    }
  } finally { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); }
});
