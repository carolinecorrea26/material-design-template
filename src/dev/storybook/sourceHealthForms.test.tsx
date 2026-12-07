import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { getPrototypeLibrary } from '../../domain/prototypeLibrary';
import { sourceHealthForms, sourceHealthForm } from '../../../.storybook/healthForms/catalog';
import source from '../../migration/sources/health-forms-questions.json';

type ReferenceStory = { name?: string; tags?: string[] };
type FormStories = Record<string, ReferenceStory> & { default: {
  id: string;
  title: string;
  args: { formKey: string };
  parameters: { standalone: boolean };
  render: (args: { formKey: string }) => ReactNode;
} };
const stories = Object.values(import.meta.glob<FormStories>('../../components/health/forms/*.stories.tsx', { eager: true }));
afterEach(() => vi.unstubAllGlobals());

it('exposes one Reference story per supplied form and retains every workbook row', () => {
  expect(createHash('sha256').update(readFileSync(source.workbook)).digest('hex')).toBe(source.sha256);
  expect(stories).toHaveLength(18);
  expect(stories.map(story => story.default.args.formKey).sort()).toEqual(sourceHealthForms.map(form => form.key).sort());
  const rows = sourceHealthForms.flatMap(form => form.rows.map(row => row.row));
  expect(rows.sort((a, b) => a - b)).toEqual(source.questions.map(row => row.row));
  expect(new Set(rows).size).toBe(rows.length);
  for (const { default: meta, MemberOnly, ...aliases } of stories) {
    expect(meta.title).toMatch(/^Reference\/Health source forms\//);
    expect(meta.id).toMatch(/^pages-health-forms-/);
    expect(MemberOnly.name).toBe('Source reference');
    expect(MemberOnly.tags ?? []).not.toContain('!dev');
    expect(aliases.MemberAndSpouse.tags).toContain('!dev');
    expect(Object.values(aliases).every(story => story.tags?.includes('!dev'))).toBe(true);
  }
  expect(stories.reduce((count, story) => count + Object.keys(story).length - 1, 0)).toBe(41);
});

it.each(stories)('renders the exact supplied wording for $default.args.formKey', async story => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const previous = getPrototypeLibrary();
  const { args, parameters, render } = story.default;
  expect(parameters.standalone).toBe(true);
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<MemoryRouter>{render(args)}</MemoryRouter>));
    const form = sourceHealthForm(args.formKey);
    expect(container.querySelector('h2')?.textContent).toBe(form.key);
    const sections = [...container.querySelectorAll<HTMLElement>('[data-source-row]')];
    expect(sections.map(section => Number(section.dataset.sourceRow))).toEqual(form.rows.map(row => row.row));
    for (const [index, row] of form.rows.entries()) {
      expect(sections[index].querySelector('h3')?.textContent).toBe(`Workbook row ${row.row}${row.id ? ` · ID ${row.id}` : ''}`);
      if (row.text) expect(sections[index].textContent).toContain(row.text);
      if (row.notes) expect(sections[index].textContent).toContain(row.notes);
    }
    expect(container.querySelector('details')?.textContent).toContain(form.sourceText);
    expect(container.querySelector('a')?.getAttribute('href')).toBe('./?path=/story/pages-health-tele--full-source-questionnaire');
    expect(container.querySelectorAll('form, input, textarea, select, button')).toHaveLength(0);
    expect(getPrototypeLibrary()).toBe(previous);
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});
