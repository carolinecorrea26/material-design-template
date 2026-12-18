import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { resumePageRedirect } from '../config/resumePageRedirect';
import { forgetResumeSession, type ResumeSession } from '../services/applicantSaveService';
import useDeadline from './useDeadline';

export default function useResumeMfaDeadline(session: ResumeSession | null, active = true) {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const remaining = useDeadline(session?.sessionExpiresAt);
  useEffect(() => {
    if (active && session && remaining === 0 && forgetResumeSession(session.siteKey, session.sessionId)) {
      const { to, ...options } = resumePageRedirect(session.siteKey, search, { kind: 'mfa-expired' }, session);
      navigate(to, options);
    }
  }, [active, navigate, remaining, search, session]);
  return remaining;
}
