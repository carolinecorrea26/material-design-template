import { futurePortalPath } from './paths';
import type { PrototypeCase } from './access/api';

export const applicantHandoffPath = (reference: string) => `${futurePortalPath}/applicant/handoff/${encodeURIComponent(reference)}`;

export function prototypeResumeUrl(record: PrototypeCase, origin = window.location.origin) {
  const url = new URL('/resume', origin);
  url.search = new URLSearchParams({
    site: record.siteKey,
    flow: 'advisor',
    template: 'express',
    applicationId: record.reference,
    ...(record.environment ? { environment: record.environment } : {}),
  }).toString();
  return url.href;
}
