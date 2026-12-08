import type { ApplicantRecoveryActions } from '../../app/ApplicantRecoveryContext';
import { getResumePolicy } from '../../config/resumePolicy';
import type { ApplicationFormValues } from '../../app/ApplicationFormContext';
import { resumeMfaParameter, resumeSessionFromSearch } from '../../services/applicantSaveService';
import accessFixture from '../../../requirements/global/prototype-fixtures/tutorial-access.json';

/** Local responses for the real recovery pages in isolated previews. */
export function createRecoveryExample(revision: string, values: ApplicationFormValues, { actor = 'applicant', advisorFlow = false }: {
  actor?: 'advisor' | 'applicant'; advisorFlow?: boolean;
} = {}): ApplicantRecoveryActions {
  const policy = getResumePolicy();
  return {
    request: async () => ({ expiresAt: Date.now() + policy.linkValiditySeconds * 1000 }),
    challenge: async (details, method) => {
      const now = Date.now();
      let sessionId = accessFixture.applicationId;
      let mfaToken = 'fictional-preview-proof';
      let sessionExpiresAt = now + policy.mfaValiditySeconds * 1000;
      if ('sessionId' in details) {
        const query = new URLSearchParams({ site: details.siteKey, [resumeMfaParameter]: details.sessionId });
        const session = resumeSessionFromSearch(query, details.siteKey);
        if (!session || session.mfaToken !== details.mfaToken || session.sessionExpiresAt <= now) {
          throw Object.assign(new Error('Verification session expired'), { code: 'RESUME_MFA_EXPIRED' });
        }
        ({ sessionId, mfaToken, sessionExpiresAt } = session);
      }
      return {
        sessionId, mfaToken, sessionExpiresAt, expiresAt: Math.min(now + policy.codeValiditySeconds * 1000, sessionExpiresAt),
        method: method === 'phone' ? 'phone' : 'text', deliveryTarget: `(•••)•••${accessFixture.phoneSuffix}`,
      };
    },
    verify: async (details, code) => {
      if (code !== accessFixture.verificationCode) throw new Error('Use the example verification code.');
      return {
        mode: 'mock', applicationId: details.applicationId, siteKey: details.siteKey, recipient: details.recipient,
        revision, expiresAt: Date.now() + policy.retentionDays * 86400000, requiresRevalidation: false,
        writeCapability: 'fictional-preview-proof', recoveryActor: actor,
        advisorFlow, resumePage: actor === 'advisor' ? 'eligibility' : 'review', values,
      };
    },
  };
}
