import { getPagePath } from './pages';
import { resumeEntryQuery } from '../services/applicantSaveService';
import type { ResumePageIssue } from '../domain/resumeFeedback';

/** Preserve the safe public entry destination and issue state for both MFA steps. */
export function resumePageRedirect(siteKey: string, advisorFlow: boolean, issue: ResumePageIssue | null, hasMfaHandle: boolean) {
  const reason = issue ?? { kind: hasMfaHandle ? 'mfa-expired' : 'link' };
  return {
    to: `${getPagePath(reason.kind === 'mfa-expired' ? 'session-expired' : 'resume')}?${resumeEntryQuery(siteKey, advisorFlow)}`,
    state: issue?.kind === 'mfa-expired' ? undefined : { resumeIssue: reason },
    replace: true,
  };
}
