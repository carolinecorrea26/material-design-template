import { getResumePolicy } from '../src/config/resumePolicy';
import { useLayoutEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Resume from '../src/pages/Resume';
import ResumeMethod from '../src/pages/ResumeMethod';
import ResumeCode from '../src/pages/ResumeCode';
import ApplicationPageExample, { type ApplicationPageScenario } from './applicationPageExample';
import RecoveryExampleProvider from './RecoveryExampleProvider';
import { getPrototypeLibrary } from '../src/domain/prototypeLibrary';
import type { SharedCatalog } from '../src/persistence/sharedCatalog';
import { rememberResumeSession, resumeSessionQuery, resumeSessionStorageKey, type ResumeSession } from '../src/services/applicantSaveService';
import type { ResumePageIssue } from '../src/domain/resumeFeedback';

export type ResumeExampleState = 'advisor' | 'email' | 'sent' | 'sent-expired' | 'link-expired' | 'link-limit' | 'code-limit' | 'attempts-locked' | 'method' | 'phone' | 'expired' | 'warning';
const scenario: ApplicationPageScenario = { capability: 'standard', description: 'Recovery pages with explicit fictional context; no delivery or authentication service.', values: {} };
function RecoveryPage({ state }: { state: ResumeExampleState }) {
  const [search, setSearch] = useSearchParams();
  const [expectedSearch, setExpectedSearch] = useState<string | null>(null);
  const [initialError, setInitialError] = useState<ResumePageIssue>();
  useLayoutEffect(() => {
    if (expectedSearch !== null) return;
    const siteKey = getPrototypeLibrary()!.site.siteKey;
    const storageKey = resumeSessionStorageKey(siteKey), previous = sessionStorage.getItem(storageKey);
    const policy = getResumePolicy(), query = new URLSearchParams({ site: siteKey });
    if (['phone', 'expired', 'warning'].includes(state)) {
      const sessionDeadline = Date.now() + (state === 'warning' ? policy.mfaWarningSeconds : policy.mfaValiditySeconds) * 1000;
      const session: ResumeSession = { siteKey, applicationId: 'example-saved-application', recipient: 'returning.user@example.com', sessionId: 'example-mfa', mfaToken: 'fictional-review-proof', sessionExpiresAt: sessionDeadline, codeExpiresAt: state === 'expired' ? 1 : Math.min(Date.now() + policy.codeValiditySeconds * 1000, sessionDeadline), deliveryTarget: '(•••)•••1234', method: 'text', advisorFlow: false };
      rememberResumeSession(session);
      setSearch(resumeSessionQuery(session), { replace: true });
      setExpectedSearch(resumeSessionQuery(session).toString());
    } else {
      if (state === 'method') {
        query.set('applicationId', 'example-saved-application'); query.set('recipient', 'returning.user@example.com');
        query.set('recoveryId', 'example-recovery'); query.set('token', 'fictional-link-proof');
      }
      if (['link-expired', 'link-limit', 'code-limit', 'attempts-locked'].includes(state)) {
        const kind = state === 'link-expired' ? 'link' : state as ResumePageIssue['kind'];
        const seconds = state === 'link-limit' ? policy.requestCooldownSeconds : ['code-limit', 'attempts-locked'].includes(state) ? state === 'code-limit' ? policy.codeIssueCooldownSeconds : policy.codeAttemptLockSeconds : undefined;
        setInitialError({ kind, ...(seconds ? { retryAt: Date.now() + seconds * 1000 } : {}) });
      }
      setSearch(query, { replace: true }); setExpectedSearch(query.toString());
    }
    return () => { if (previous === null) sessionStorage.removeItem(storageKey); else sessionStorage.setItem(storageKey, previous); };
    // Each keyed whole-page example initializes and cleans up its own temporary context once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (expectedSearch === null || search.toString() !== expectedSearch) return null;
  if (state === 'sent' || state === 'sent-expired') return <Resume initialConfirmation={{ recipient: 'returning.user@example.com', secondsLeft: state === 'sent-expired' ? 0 : getResumePolicy().linkValiditySeconds }} />;
  if (state === 'method') return <ResumeMethod />;
  if (['phone', 'expired', 'warning'].includes(state)) return <ResumeCode />;
  return <Resume initialError={initialError} />;
}

export default function ResumePageExample({ state, catalog }: { state: ResumeExampleState; catalog: SharedCatalog }) {
  return <ApplicationPageExample catalog={catalog} scenario={state === 'advisor' ? { ...scenario, values: { 'advisor-flow-type': 'saved', 'applicant-email': 'returning.user@example.com' } } : scenario}><RecoveryExampleProvider><RecoveryPage state={state} /></RecoveryExampleProvider></ApplicationPageExample>;
}
