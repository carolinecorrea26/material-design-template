import { useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useApplicationForm } from '../app/ApplicationFormContext';
import { captureResumeSession } from '../services/applicantSaveService';

/** Own only the result of the action started on this page, draft and session. */
export default function useResumeAction(siteKey: string) {
  const { key } = useLocation();
  const { getApplicationGeneration } = useApplicationForm();
  const generation = getApplicationGeneration?.();
  const scope = useRef<{ pending: boolean } | null>(null);
  const [pending, setPending] = useState<{ key: string; siteKey: string; generation: number | undefined } | null>(null);

  useLayoutEffect(() => {
    scope.current = { pending: false };
    return () => { scope.current = null; };
  }, [key, siteKey, generation]);

  async function run<T>(request: () => Promise<T>, apply: (result: T) => void, reject: (reason: unknown) => void) {
    const owner = scope.current;
    if (!owner || owner.pending || generation !== getApplicationGeneration?.()) return;
    const sameSession = captureResumeSession(siteKey);
    const isCurrent = () => owner === scope.current && generation === getApplicationGeneration?.() && sameSession();
    owner.pending = true;
    setPending({ key, siteKey, generation });
    try {
      const result = await request();
      if (isCurrent()) apply(result);
    } catch (reason) {
      if (isCurrent()) reject(reason);
    } finally {
      if (owner === scope.current) {
        owner.pending = false;
        setPending(null);
      }
    }
  }
  return { busy: pending !== null && pending.key === key && pending.siteKey === siteKey && pending.generation === generation, run };
}
