import StandaloneFormPage from "../components/layout/StandaloneFormPage";
import { requirementText } from "../domain/requirementContent";
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import FieldRenderer from '../components/forms/FieldRenderer';
import { getPageFieldDefinition } from '../config/fields/resolvedFieldRegistry';
import { Button, CircularProgress, Stack } from '@mui/material';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { getPagePath, getPageTitle, getPageSubhead } from '../config/pages';
import { forgetAdvisorRecoveryLookup, resumeEntryQuery, resumeSessionQuery, type VerifiedApplication } from '../services/applicantSaveService';
import { useApplicationForm } from '../app/ApplicationFormContext';
import { useApplicationSession } from '../app/ApplicationSessionContext';
import ApplicantMockOutbox from '../components/demo/ApplicantMockOutbox';
import useDeadline from '../hooks/useDeadline';
import useResumeVerification from '../hooks/useResumeVerification';
import ResumeSessionWarning from '../components/feedback/ResumeSessionWarning';
import ExpiringCodeAlert from '../components/feedback/ExpiringCodeAlert';
import ResendCountdownRow from '../components/feedback/ResendCountdownRow';

export default function ResumeCode() {
  return <ResumeCodeForm key={useLocation().key} />;
}

function ResumeCodeForm() {
  const navigate = useNavigate();
  const { restoreApplication } = useApplicationForm();
  const { resetApplicationSession, setAdvisorApplicantFlow } = useApplicationSession();
  const [returnPage, setReturnPage] = useState<VerifiedApplication['resumePage']>();
  const { siteKey, session, busy, challenge, verify, remaining, redirect, error, clearError, codeExpired } = useResumeVerification({ completed: !!returnPage });
  const field = getPageFieldDefinition('resume-code', siteKey, 'resume-security-code');
  const form = useForm<Record<string, string | boolean | string[]>>({ defaultValues: { [field.id]: '' } });
  const code = String(form.watch(field.id) ?? '');
  const [resent, setResent] = useState(false);
  const codeSeconds = useDeadline(session?.codeExpiresAt);
  const secondsLeft = codeExpired ? 0 : codeSeconds ?? 0;

  async function resend() {
    if (!session) return;
    await challenge(session.method, () => {
      form.setValue(field.id, ''); setResent(true);
    });
  }
  async function submit() {
    if (!restoreApplication || secondsLeft === 0) return;
    await verify(code.trim(), application => {
      restoreApplication(application);
      forgetAdvisorRecoveryLookup(siteKey);
      resetApplicationSession();
      setAdvisorApplicantFlow?.(application.advisorFlow);
      setReturnPage(application.resumePage);
    });
  }
  if (returnPage) {
    return <Navigate replace to={`${getPagePath(returnPage)}?${resumeEntryQuery(siteKey)}`} state={{ resumeLoaded: true }} />;
  }
  if (redirect) return <Navigate {...redirect} />;
  if (!session) return null;
  const unavailable = !import.meta.env.VITE_MOCK_PLATFORM_ENABLED;
  const subhead = session.deliveryTarget ? <>{requirementText('application.ui.please-enter-the-verification-code-sent-to-the-phone-number')}<strong>{session.deliveryTarget}</strong>{'.'}</> : getPageSubhead('resume-code');
  return <StandaloneFormPage title={getPageTitle('resume-code')} subhead={subhead} onBack={() => navigate(`${getPagePath('resume-method')}?${resumeSessionQuery(session)}`)}>

      <ResumeSessionWarning secondsLeft={remaining} />
      <Stack component="form" spacing={2} onSubmit={form.handleSubmit(() => void submit())} noValidate sx={{ py: 1 }}>
        <ExpiringCodeAlert secondsLeft={secondsLeft} kind="code" disabled={busy || unavailable} onResend={() => void resend()} showConfirmation={resent} confirmationMessage={requirementText("application.ui.a-new-verification-code-has-been-sent")} />
        <FieldRenderer field={{ ...field, disabled: field.disabled || busy || secondsLeft === 0 }} control={form.control} errors={error ? { ...form.formState.errors, [field.id]: { type: 'manual', message: error } } : form.formState.errors} onValueChange={() => { clearError(); setResent(false); }} />
        <ResendCountdownRow secondsLeft={secondsLeft} kind="code" disabled={busy || unavailable} onResend={() => void resend()} />
        <Button type="submit" fullWidth size="large" variant="contained" disabled={busy || unavailable || secondsLeft === 0} sx={{ mt: '24px !important' }}>
          {busy ? <CircularProgress size={24} color="inherit" aria-label={requirementText("application.ui.verifying-code")} /> : requirementText("navigation.next")}
        </Button>
        <ApplicantMockOutbox applicationId={session.applicationId} siteKey={siteKey} recipient={session.recipient} />
      </Stack>
  </StandaloneFormPage>;
}
