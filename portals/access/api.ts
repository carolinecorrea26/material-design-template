import { futurePortalPath } from '../paths';

export type PortalRole = 'applicant' | 'advisor' | 'tpa' | 'underwriter';
export type DemoAccount = { id: string; name: string; email: string };

export function withDemo(path: string, demo?: string | null) {
  if (!demo) return path;
  return path + (path.includes('?') ? '&' : '?') + new URLSearchParams({ demo }).toString();
}

export type UnderwritingOutcome = 'approved' | 'declined';
export type ReviewProgress =
  | { stage: 'member-review'; status: 'In member review'; sentToUnderwritingAt?: undefined; decidedAt?: undefined }
  | { stage: 'underwriting'; status: 'In underwriting'; sentToUnderwritingAt: string; decidedAt?: undefined }
  | { stage: 'final-decision'; status: 'Approved' | 'Declined'; sentToUnderwritingAt: string; decidedAt: string };

type CaseSummary = {
  reference: string;
  viewer?: DemoAccount;
  applicant: DemoAccount;
  product: string;
  coverageAmount: string;
  status: 'draft' | 'with-applicant' | 'submitted';
  review?: ReviewProgress;
  updatedAt: string;
  startedAt?: string;
  deletionAt?: string;
  lastSentForSignatureAt?: string;
  sentAt?: string;
  submittedAt?: string;
};

export type SandboxCase = CaseSummary & { source?: undefined; revision: number; amount: number };
export type PrototypeCase = CaseSummary & {
  source: 'prototype';
  siteKey: string;
  environment?: string;
  advisorStage?: 'preparing' | 'revising' | 'applicant' | 'signing' | 'submitted';
};
export type PortalCase = SandboxCase | PrototypeCase;

export class PortalError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function portalRequest<T>(role: PortalRole, action: string, body?: object): Promise<T> {
  const response = await fetch(`/api/express/${role}/${action}`, body && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || result === null) {
    throw new PortalError(result?.message ?? 'The portal is temporarily unavailable.', response.status);
  }
  return result as T;
}

export const applicantRequest = <T,>(action: string, body?: object) => portalRequest<T>('applicant', action, body);
export const advisorRequest = <T,>(action: string, body?: object) => portalRequest<T>('advisor', action, body);

export const dashboardPath = {
  applicant: `${futurePortalPath}/applicant/applications`, advisor: `${futurePortalPath}/advisor/dashboard`,
  tpa: `${futurePortalPath}/tpa/dashboard`, underwriter: `${futurePortalPath}/underwriter/dashboard`,
};

const portalPaths = {
  applicant: /^\/applicant\/(?:applications(?:\/[\w-]+(?:\/document)?)?|handoff\/[\w-]+)$/,
  advisor: /^\/advisor\/(?:dashboard|cases\/[\w-]+(?:\/invitation)?)$/,
  tpa: /^\/tpa\/(?:dashboard|cases\/[\w-]+)$/,
  underwriter: /^\/underwriter\/(?:dashboard|cases\/[\w-]+)$/,
};

export function destination(role: PortalRole, next: string | null) {
  const relative = next?.startsWith(futurePortalPath) ? next.slice(futurePortalPath.length) : undefined;
  return relative && portalPaths[role].test(relative) ? next! : dashboardPath[role];
}
