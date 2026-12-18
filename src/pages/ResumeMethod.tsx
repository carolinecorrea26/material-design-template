import PageAlert from "../components/feedback/PageAlert";
import StandaloneFormPage from "../components/layout/StandaloneFormPage";
import { requirementText } from '../domain/requirementContent';
import { Button, Stack } from '@mui/material';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import FieldRenderer from '../components/forms/FieldRenderer';
import { getPageFieldDefinition } from '../config/fields/resolvedFieldRegistry';
import { getPagePath, getPageTitle, getPageSubhead } from '../config/pages';
import { resumeSessionQuery } from '../services/applicantSaveService';
import useResumeVerification from '../hooks/useResumeVerification';
import ResumeSessionWarning from '../components/feedback/ResumeSessionWarning';

export default function ResumeMethod() {
  return <ResumeMethodForm key={useLocation().key} />;
}

function ResumeMethodForm() {
  const navigate = useNavigate();
  const { siteKey, session, remaining, redirect, challenge, busy, error, clearError } = useResumeVerification({ allowEmailLink: true });
  const field = getPageFieldDefinition('resume-method', siteKey, 'resume-delivery-method');
  const form = useForm<Record<string, string | boolean | string[]>>({ defaultValues: { [field.id]: session?.method === 'phone' ? 'call' : session?.method ?? '' } });
  const method = String(form.watch(field.id) ?? '');
  async function submit() {
    if (!field.options?.some(option => option.value === method)) return;
    await challenge(method === 'call' ? 'phone' : method, next => {
      navigate(`${getPagePath('resume-code')}?${resumeSessionQuery(next)}`, { replace: true });
    });
  }
  if (redirect) return <Navigate {...redirect} />;
  return <StandaloneFormPage title={getPageTitle('resume-method')} subhead={getPageSubhead('resume-method')} onBack={() => navigate(-1)}>

      <ResumeSessionWarning secondsLeft={remaining} />
      <Stack component="form" spacing={2} onSubmit={form.handleSubmit(() => void submit())}>
        <FieldRenderer field={{ ...field, disabled: field.disabled || busy }} control={form.control} errors={form.formState.errors} onValueChange={clearError} />
        <PageAlert message={error} />
        <Button type="submit" fullWidth size="large" variant="contained" disabled={busy || !method || remaining === 0 || !import.meta.env.VITE_MOCK_PLATFORM_ENABLED}>{busy ? requirementText('application.ui.sending-code') : requirementText('navigation.next')}</Button>
      </Stack>
  </StandaloneFormPage>;
}
