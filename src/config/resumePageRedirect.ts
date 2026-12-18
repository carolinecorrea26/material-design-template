import { getPagePath } from './pages';
import { resumeEntryQuery, resumeFlowContext, resumeMfaParameter, type ResumeSession } from '../services/applicantSaveService';
import type { ResumePageIssue } from '../domain/resumeFeedback';

/** Preserve the safe public entry destination and issue state for both MFA steps. */
export function resumePageRedirect(siteKey: string, search: URLSearchParams, issue: ResumePageIssue | null, session?: ResumeSession | null) {
  const reason = issue ?? { kind: search.has(resumeMfaParameter) ? 'mfa-expired' : 'link' };
  return {
    to: `${getPagePath(reason.kind === 'mfa-expired' ? 'session-expired' : 'resume')}?${resumeEntryQuery(siteKey, resumeFlowContext(search, session))}`,
    state: {
      ...(reason.kind !== 'mfa-expired' ? { resumeIssue: reason } : {}),
      ...(session?.advisorLookupEmail ? { resumeAdvisorSessionId: session.sessionId } : {}),
    },
    replace: true,
  };
}
