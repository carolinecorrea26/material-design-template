import { createContext, useContext } from 'react';
import { applicantRecovery } from '../services/applicantSaveService';

export type ApplicantRecoveryActions = Pick<typeof applicantRecovery, 'request' | 'challenge' | 'verify'>;

export const ApplicantRecoveryContext = createContext<ApplicantRecoveryActions | null>(null);

export function useApplicantRecovery() {
  const preview = useContext(ApplicantRecoveryContext);
  return preview ?? (import.meta.env.VITE_MOCK_PLATFORM_ENABLED ? applicantRecovery : null);
}
