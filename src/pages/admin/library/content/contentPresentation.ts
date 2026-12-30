import pageOrder from '../../../../../requirements/global/pages/index.json';
import { getSiteDetailsPageLabel } from '../../../../config/resolvers/resolveClientPages';
import type { PageId } from '../../../../types';
import type { ContentRow, ContentUsage } from './contentRows';
import { humanize } from '../shared/libraryRecordColumns';
import { isPostApprovalPage, libraryRowScope, type LibraryApplication } from '../../../../domain/libraryProjectState';

export type ContentPlacement = { pageKey: string; label: string; disabled?: boolean };
export const contentGroups = ['Shared wording', 'Pages', 'Documents', 'Email wording'] as const;
const sharedRoots = new Set(['action', 'people', 'navigation', 'display', 'list', 'support', 'insurer', 'footer', 'help', 'physician', 'validation']);
const sharedTopics: Record<string, string> = {
  action: 'Application actions',
  navigation: 'Application navigation',
  list: 'List controls',
  validation: 'Validation wording',
};

export function contentUsageApplications(usage: ContentUsage) {
  const postApproval = isPostApprovalPage(usage.pageKey);
  const templates = usage.templates ?? (usage.projectState === 'Future' ? ['express' as const] : undefined);
  if (templates) return [{
    state: usage.projectState ?? 'Current', templates,
    ...(usage.projectState === 'Future' && postApproval && { postApproval: true }),
  }];
  return libraryRowScope({
    pageId: usage.pageKey,
    projectState: usage.projectState,
    expressPostApproval: postApproval,
  }).applications;
}

function contentSection(row: ContentRow, area: string, location: string) {
  if (row.uses.some(use => use.startsWith('Product:'))) return { group: 'Documents', section: 'Product brochures' } as const;
  if (row.uses.some(use => use.startsWith('Document:'))) return { group: 'Documents', section: 'Legal and application documents' } as const;
  if (row.usages.every(usage => usage.channel === 'Email')) return { group: 'Email wording', section: 'Email notices and labels' } as const;
  if (row.key.startsWith('coverage.product.')) return { group: 'Pages', section: 'Coverage · Product descriptions' } as const;
  if (row.key.startsWith('coverage.category.')) return { group: 'Pages', section: 'Coverage · Category wording' } as const;
  if (row.key.startsWith('receipt.decision-statuses.')) return { group: 'Pages', section: 'Receipt · Decisions and outcomes' } as const;
  if (area !== 'Shared') return { group: 'Pages', section: area } as const;
  return { group: 'Shared wording', section: sharedTopics[row.key.split('.')[0]] ?? (location === 'Shared content' ? 'Shared interface wording' : location) } as const;
}

/** Turn declared page placements into readable locations; binding paths remain search references. */
export function presentContent(row: ContentRow, pageIds = pageOrder.pages.map(page => page.id as string), disabledPages = new Set<string>()) {
  const placements: ContentPlacement[] = [...new Set(row.usages.flatMap(usage => usage.pageKey ? [usage.pageKey] : []))].map(pageKey => ({
    pageKey, label: getSiteDetailsPageLabel(pageKey as PageId), ...(disabledPages.has(pageKey) && { disabled: true }),
  }));
  const root = row.key.split('.')[0];
  const directPage = row.key.startsWith('page.') ? row.key.split('.')[1] : pageIds.includes(root) ? root : row.key.startsWith('application.document-preview.') ? 'review' : undefined;
  const shared = sharedRoots.has(root) || root === 'health' || !directPage && placements.length !== 1;
  const pageKey = directPage ?? (!shared ? placements[0]?.pageKey : undefined);
  const area = root === 'health' ? 'Health · shared' : shared && !directPage ? 'Shared' : pageKey ? getSiteDetailsPageLabel(pageKey as PageId) : 'Shared';
  const location = root === 'footer' ? 'Site footer' : root === 'support' ? 'Support alert' : root === 'help' ? 'Help drawers' : root === 'people' ? 'Applicant headings and labels' : root === 'physician' ? 'Physician information' : root === 'insurer' ? 'Insurer information' : root === 'action' || root === 'navigation' || root === 'display' || root === 'list' || root === 'validation' ? 'Shared application controls' : row.uses.some(use => use.startsWith('Product:')) ? 'Product information' : 'Shared content';
  let name = row.name;
  if (row.key.startsWith('application.document-preview.')) name = `Application preview · ${humanize(row.key.slice('application.document-preview.'.length))}`;
  else if (row.key.startsWith('application.ui.')) name = humanize(row.key.slice('application.ui.'.length));
  else if (pageKey) name = humanize(row.key.replace(new RegExp(`^(?:page\\.)?${pageKey}\\.`), ''));
  else if (sharedRoots.has(root)) name = `${humanize(root)} · ${humanize(row.key.slice(root.length + 1))}`;
  const index = pageKey ? pageIds.indexOf(pageKey) : -1;
  const order = area === 'Shared' ? -1 : root === 'health' ? pageIds.indexOf('health-si') - 0.5 : index;
  const priority = /(?:^|\.)(?:title|name)$/.test(row.key) ? 0 : /(?:^|\.)(?:subhead|description|intro)$/.test(row.key) ? 1 : 2;
  const projectApplications: LibraryApplication[] = [];
  for (const application of row.usages.flatMap(contentUsageApplications)) {
    const match = projectApplications.find(item => item.state === application.state && item.postApproval === application.postApproval);
    if (match) match.templates = [...new Set([...match.templates, ...application.templates])];
    else projectApplications.push(application);
  }
  projectApplications.sort((a, b) => a.state.localeCompare(b.state));
  const { group, section } = contentSection(row, area, location);
  return { ...row, group, section: projectApplications.every(application => application.state === 'Future') ? `${section} · Express` : section,
    name, area, pageKey, placements, location, order, priority, projectApplications };
}
