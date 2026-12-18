import { createContext } from 'react';
import express from '../../requirements/global/express.json';
import { ruleAppliesToTemplate } from './ruleTemplates.mjs';
import type { FormTemplate } from '../config/template/resolveTemplate';

export type ProjectState = 'Current' | 'Future';
export type ProjectScope = { state: ProjectState | 'All'; template: FormTemplate | 'all' };
export type LibraryApplication = { state: ProjectState; templates: FormTemplate[]; postApproval?: boolean };

export const LibraryProjectContext = createContext<ProjectScope | null>(null);
/** Reports a table hidden because the Future scope leaves it empty; returns its cleanup. */
export const LibraryScopeHiddenTablesContext = createContext<((label: string) => () => void) | null>(null);
export const templateLabels: Record<FormTemplate, string> = { multi: 'Multi-page', single: 'Single-page', express: 'Express' };
export const projectStateParam = 'projectState';
export const libraryTemplateParam = 'libraryTemplate';

export const projectScopeFromSearch = (search: URLSearchParams): ProjectScope => {
  const state = search.get(projectStateParam);
  const legacyTemplate = search.get('templates');
  const template = search.get(libraryTemplateParam) ?? ({ 'Multi page': 'multi', 'Single page': 'single', Express: 'express' } as Record<string, string>)[legacyTemplate ?? ''];
  return {
    state: state === 'Current' || state === 'Future' ? state : 'All',
    template: template && Object.hasOwn(templateLabels, template) ? template as FormTemplate : 'all',
  };
};

export const isPostApprovalPage = (key: unknown) => express.postApprovalPages.some(item => item.page === key);
export const isCurrentIntakeOnlyRule = (key: unknown) => express.currentIntakeOnlyRules.some(item => item === key);
export const sharedPostApprovalRule = (key: string, pages: string[]) => pages.length > 0 &&
  pages.every(isPostApprovalPage) && !isCurrentIntakeOnlyRule(key);

export function expressLibraryPage(page: string, scope: ProjectScope | null) {
  if (scope?.template !== 'express' && !(scope?.template === 'all' && scope.state === 'Future')) return;
  return express.records.find(record => record.domain === 'pages' && record.page === page);
}

export function libraryRowScope(row: unknown) {
  const item = row as {
    projectState?: ProjectState;
    projectApplications?: LibraryApplication[];
    expressPostApproval?: boolean;
    templates?: FormTemplate[];
    pageId?: string;
    page?: string;
    pages?: string[];
    hierarchy?: string[];
    id?: string;
    key?: string;
    node?: { pageId?: string };
    definition?: { templates?: FormTemplate[]; id?: string; flow?: string; projectState?: ProjectState };
  };
  const state = item.projectState ?? item.definition?.projectState ?? 'Current';
  const supported = item.templates ?? item.definition?.templates;
  const declared = Array.isArray(supported) && supported.every(value => Object.hasOwn(templateLabels, value)) ? supported : undefined;
  const intakePage = item.pageId ?? item.page ?? item.node?.pageId
    ?? (item.definition?.flow === 'application' ? item.definition.id : undefined)
    ?? (item.hierarchy?.[0] === 'application' ? item.hierarchy[1] : undefined);
  const intakeOnly = [intakePage, item.id, item.key].some(isPostApprovalPage)
    || !!item.pages?.length && item.pages.every(isPostApprovalPage)
    || isCurrentIntakeOnlyRule(item.key);
  const templates = state === 'Future' ? declared ?? ['express' as const] :
    (Object.keys(templateLabels) as FormTemplate[]).filter(template =>
      (template !== 'express' || !intakeOnly) && ruleAppliesToTemplate({ templates: declared }, template));
  const applications: LibraryApplication[] = item.projectApplications ?? (item.expressPostApproval && state === 'Current'
    ? [{ state, templates }, { state: 'Future', templates: ['express'], postApproval: true }]
    : [{ state, templates }]);
  return {
    state: [...new Set(applications.map(application => application.state))].join(' / '),
    templates: [...new Set(applications.flatMap(application => application.templates))],
    applications,
  };
}

export function libraryTemplateNames(row: unknown) {
  return [...new Set(libraryRowScope(row).applications.flatMap(({ templates, postApproval }) =>
    templates.map(template => template === 'express' && postApproval ? 'Express after approval' : templateLabels[template])))];
}

export function matchesLibraryProject(row: unknown, scope: ProjectScope | null) {
  if (!scope) return true;
  return libraryRowScope(row).applications.some(({ state, templates }) =>
    (scope.state === 'All' || scope.state === state) && (scope.template === 'all' || templates.includes(scope.template)));
}
