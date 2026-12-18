import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { resumePageRedirect } from '../config/resumePageRedirect';
import { resolveSiteId } from '../data/activeSite';
import { resumeFailure, resumeFailureMessage, resumePageIssue } from '../domain/resumeFeedback';
import {
  applicantRecovery, forgetResumeSession, mfaDetails, recoveryFromSearch,
  rememberResumeSession, resumeMfaParameter, resumeSessionForChallenge, resumeSessionFromSearch,
  type ResumeSession, type VerifiedApplication,
} from '../services/applicantSaveService';
import useResumeAction from './useResumeAction';
import useResumeMfaDeadline from './useResumeMfaDeadline';

const mfaExpired = { code: 'RESUME_MFA_EXPIRED' };

/** Method, resend and verify share the same proof, deadline and failure handling. */
export default function useResumeVerification({ allowEmailLink = false, completed = false } = {}) {
  const [search] = useSearchParams();
  const siteKey = resolveSiteId();
  const session = resumeSessionFromSearch(search, siteKey);
  const details = session ? mfaDetails(session) : allowEmailLink && !search.has(resumeMfaParameter) ? recoveryFromSearch(search, siteKey) : null;
  const remaining = useResumeMfaDeadline(session, !completed);
  const { busy, run } = useResumeAction(siteKey);
  const [error, setError] = useState('');
  const [codeExpired, setCodeExpired] = useState(false);
  const [terminal, setTerminal] = useState<ReturnType<typeof resumePageRedirect>>();
  const redirect = terminal ?? (!details ? resumePageRedirect(siteKey, search, null, session) : undefined);

  function failure(reason: unknown) {
    const error = session && session.sessionExpiresAt <= Date.now() ? mfaExpired : reason;
    const issue = resumePageIssue(error, details?.recipient);
    if (issue) {
      setTerminal(resumePageRedirect(siteKey, search, issue, session));
      if (session) forgetResumeSession(siteKey, session.sessionId);
    } else if (resumeFailure(error) === 'code-expired') {
      setCodeExpired(true);
    } else {
      setError(resumeFailureMessage(error));
    }
  }

  const canSubmit = import.meta.env.VITE_MOCK_PLATFORM_ENABLED;
  async function challenge(method: string, onReady: (next: ResumeSession) => void) {
    if (!details || busy || remaining === 0 || !canSubmit) return;
    setError('');
    await run(() => applicantRecovery.challenge(details, method), result => {
      if (result.sessionExpiresAt <= Date.now() || session && session.sessionExpiresAt <= Date.now()) throw mfaExpired;
      const next = resumeSessionForChallenge(details, result, session?.advisorFlow ?? search.get('flow') === 'advisor');
      rememberResumeSession(next);
      setCodeExpired(false);
      onReady(next);
    }, failure);
  }

  async function verify(code: string, onVerified: (application: VerifiedApplication) => void) {
    if (!session || busy || remaining === 0 || codeExpired || session.codeExpiresAt <= Date.now() || !canSubmit) return;
    setError('');
    await run(() => applicantRecovery.verify(mfaDetails(session), code), application => {
      if (session.sessionExpiresAt <= Date.now()) throw mfaExpired;
      onVerified(application);
      forgetResumeSession(siteKey, session.sessionId);
    }, failure);
  }

  return { siteKey, session, redirect, remaining, busy, error, clearError: () => setError(''), codeExpired, challenge, verify };
}
