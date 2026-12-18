import type { ApplicationFormValues } from '../../src/app/ApplicationFormContext';
import { applicantRequest, PortalError, withDemo, type DemoAccount, type PortalCase } from '../access/api';

export type Application = {
  reference: string;
  confirmationId: string;
  stage: string;
  submittedAt: string;
  source?: 'prototype';
  status: string;
  decidedAt?: string;
};

export type ApprovedSetup = {
  site: string;
  values: ApplicationFormValues;
};

export type SubmittedApplication = Application & {
  approvedSetup?: ApprovedSetup;
  viewer?: DemoAccount;
  snapshot: { id?: 'coverage'; title: string; rows: [string, string][] }[];
};

export const loadApplication = (reference: string, demo?: string | null) =>
  applicantRequest<SubmittedApplication>(withDemo(`application?reference=${encodeURIComponent(reference)}`, demo));

function missingCase(reason: unknown) {
  if (reason instanceof PortalError && reason.status === 404) return undefined;
  throw reason;
}

export async function loadApplicantCase(reference: string, demo?: string | null) {
  const submitted = await loadApplication(reference, demo).catch(missingCase);
  if (submitted) return { kind: 'submitted' as const, record: submitted };
  const handoff = await applicantRequest<PortalCase>(withDemo(`handoff?reference=${encodeURIComponent(reference)}`, demo)).catch(missingCase);
  if (!handoff) return undefined;
  if (handoff.status !== 'submitted') return { kind: 'handoff' as const, record: handoff };
  // Submission may complete in the prototype between the two reads.
  const completed = await loadApplication(reference, demo).catch(missingCase);
  return completed && { kind: 'submitted' as const, record: completed };
}

export async function loadApplications(demo?: string | null) {
  const [applications, accounts] = await Promise.all([
    applicantRequest<Application[]>(withDemo('applications', demo)),
    applicantRequest<DemoAccount[]>('demo-accounts'),
  ]);
  return { applications, accounts, demo: demo ?? accounts[0]?.id };
}

const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
export const submissionDate = (date: string) => dateFormat.format(new Date(date));
