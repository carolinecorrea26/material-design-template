import type { Page } from '../domain/pages';

// Authored defaults are compiled into stored page definitions and Site assignments.
// Runtime consumers use the saved catalog once a Library revision is installed.
export type PageFlow = "application" | "resume" | "advisor" | "utility" | "internal";

const internalDefinitions = [
  { id: "mock-email-preview", path: "/mock-email-preview", type: "internal" },
  {
    id: "site-features",
    path: "/portal-admin/site-features",
    type: "internal",
  },
  {
    id: "site-details",
    path: "/site-details",
    type: "internal",
  },
  {
    id: "design-system",
    path: "/design-system",
    type: "internal",
  },
  {
    id: "portal-admin",
    path: "/portal-admin",
    type: "internal",
  },
  {
    id: "cms",
    path: "/portal-admin/cms",
    type: "internal",
  },
  {
    id: "portal-template-project",
    path: "/portal-template-project",
    type: "internal",
  },
  {
    id: "portal-requirements-project",
    path: "/portal-requirements-project",
    type: "internal",
  },
] as const;
export type InternalPageId = typeof internalDefinitions[number]['id'];

const sharedPages = Object.values(import.meta.glob<{ definition?: Page; position?: number }>(
  '../../requirements/global/pages/definitions/*.json', { eager: true, import: 'default' },
)).flatMap(page => page.definition && page.position !== undefined ? [{ definition: page.definition, position: page.position }] : []);
sharedPages.sort((a, b) => a.position - b.position);

export const defaultPages: Page[] = [
  ...sharedPages.map(page => page.definition),
  ...internalDefinitions.map((page): Page => ({
    ...page,
    flow: 'internal',
    displayName: page.id.split('-').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' '),
  })),
];

export const defaultApplicationOrder = defaultPages.filter(page => page.flow === 'application').map(page => page.id);
