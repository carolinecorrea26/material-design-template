export type Application = {
  reference: string;
  product: string;
  submittedAt: string;
  stage: string;
  status: string;
};

export type SubmittedApplication = Application & {
  snapshot: { title: string; rows: [string, string][] }[];
};

export type DemoAccount = { name: string; email: string; phone: string };

export class PortalError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function applicantRequest<T>(action: string, body?: object): Promise<T> {
  const response = await fetch(`/api/applicant/${action}`, body && {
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

export const loadApplication = (reference: string) =>
  applicantRequest<SubmittedApplication>(`application?reference=${encodeURIComponent(reference)}`);

const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
export const submissionDate = (date: string) => dateFormat.format(new Date(date));
