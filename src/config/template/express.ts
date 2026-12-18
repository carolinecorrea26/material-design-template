import express from '../../../requirements/global/express.json';
import type { PageId } from '../../types';

export const expressTemplate = express.id as 'express';

export function expressIntakeRedirect(page: PageId): PageId | undefined {
  return express.postApprovalPages.find(item => item.page === page)?.continuesAt as PageId | undefined;
}

/** Keep Express recovery, drafts and form state separate from Current sessions. */
export function expressStoragePrefix() {
  if (typeof window === 'undefined') return '';
  const search = new URLSearchParams(window.location.search);
  const explicit = search.get('template');
  if (!explicit && search.get('projectState') === 'current') return '';
  try {
    return (explicit ?? window.sessionStorage.getItem('activeFormTemplate')) === expressTemplate ? 'express:' : '';
  } catch {
    return explicit === expressTemplate ? 'express:' : '';
  }
}
