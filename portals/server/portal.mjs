import { randomBytes } from 'node:crypto';
import { createAccess } from './access.mjs';
import { toSubmittedApplication, findApplication, listApplications, demoCoverageSetup } from './applications.mjs';
import { createCaseStore, products } from './cases.mjs';
import { json, RequestError } from './http.mjs';
import { advisors, applicants, profileSummary, reviewers, underwriters } from './profiles.mjs';
import { createPrototypeCases } from './prototype-cases.mjs';
import { createApplicationReview } from './application-review.mjs';
import { createDemoWorkspace } from './demo-workspace.mjs';
import { advisorQueue } from './advisor-queue.mjs';

const mostRecentFirst = (a, b) => b.updatedAt.localeCompare(a.updatedAt);
const loopbackHosts = new Set(['127.0.0.1', 'localhost', '[::1]']);

export function createSandbox({ statePath, prototypeStatePath, now = Date.now, secret = randomBytes(32), demoAccess = false, expressOnly = false } = {}) {
  const cases = createCaseStore(statePath, now);
  const prototype = createPrototypeCases(prototypeStatePath, now, expressOnly);
  const applicationReview = createApplicationReview(cases, prototype);
  const demo = demoAccess ? createDemoWorkspace(cases, prototype) : undefined;

  function withCaseReview(record) {
    if (record.status !== 'submitted') return record;
    const review = applicationReview.progress(record.reference);
    return { ...record, review, updatedAt: review.decidedAt ?? review.sentToUnderwritingAt ?? record.updatedAt };
  }

  function withApplicationReview(record) {
    return record.stage === 'member-review' ? { ...record, ...applicationReview.progress(record.reference) } : record;
  }
  function applicantDetail(record, setup) {
    const application = withApplicationReview(record);
    return demo && application.status === 'Approved' && setup ? { ...application, approvedSetup: setup } : application;
  }

  const access = {
    applicant: createAccess('applicant', applicants, secret, now, prototype.findApplicant),
    advisor: createAccess('advisor', advisors, secret, now, prototype.findAdvisor),
    tpa: createAccess('tpa', reviewers, secret, now),
    underwriter: createAccess('underwriter', underwriters, secret, now),
  };

  return async request => {
    const url = new URL(request.url);
    if (demo && !loopbackHosts.has(url.hostname)) return json({ message: 'Page unavailable.' }, 404);
    const [, api, role, action, extra] = url.pathname.split('/');
    if (api !== 'api' || !Object.hasOwn(access, role) || extra !== undefined) {
      return json({ message: 'Page unavailable.' }, 404);
    }
    const { method } = request;
    const origin = request.headers.get('origin');
    if ((demo || method === 'POST') && origin && origin !== url.origin) return json({ message: 'This request could not be verified.' }, 403);

    try {
      const body = method === 'POST' ? await request.json().catch(() => null) : undefined;
      if (method === 'POST' && (!body || typeof body !== 'object' || Array.isArray(body))) {
        throw new RequestError('The request could not be read. Try again.');
      }
      const reference = url.searchParams.get('reference');
      if (demo && method === 'GET' && action === 'demo-accounts') return json(demo.profiles(role).map(profileSummary));
      if (!demo) {
        const response = access[role].handle(action, method, body, url);
        if (response) return response;
      }
      const account = demo
        ? demo.resolveAccount(role, action, url.searchParams.get('demo'), reference ?? body?.reference)
        : access[role].getSession(request);
      if (!account) return json({ message: demo ? 'Demo profile unavailable.' : 'Please sign in to continue.' }, demo ? 404 : 401);
      const viewer = demo ? { viewer: profileSummary(account) } : {};
      if (role === 'advisor') {
        if (method === 'GET' && action === 'dashboard') {
          const assigned = [...prototype.listForAdvisor(account.email), ...cases.listForAdvisor(account.id)];
          return json({ advisor: account.name, ...viewer, ...advisorQueue(assigned.map(withCaseReview), url.searchParams) });
        }
        if (method === 'GET' && action === 'case') {
          const record = prototype.findForAdvisor(account.email, reference) ?? cases.findForAdvisor(account.id, reference);
          return json({ ...withCaseReview(record), ...viewer });
        }
        if (method === 'GET' && action === 'draft-options') return json({ applicants: applicants.map(profileSummary), products });
        if (method === 'POST' && action === 'draft') return json(cases.saveDraft(account.id, body));
        if (method === 'POST' && action === 'handoff') return json(cases.send(account.id, body.reference, body.revision));
      } else if (role === 'tpa') {
        if (method === 'GET' && action === 'dashboard') return json({ reviewer: account.name, ...applicationReview.list() });
        if (method === 'GET' && action === 'case') {
          const record = applicationReview.find(reference);
          if (record) return json(record);
        }
        if (method === 'POST' && action === 'send-to-underwriting') return json(applicationReview.complete(body.reference, account.id));
      } else if (role === 'underwriter') {
        if (method === 'GET' && action === 'dashboard') return json({ reviewer: account.name, ...applicationReview.underwritingQueue() });
        if (method === 'GET' && action === 'case') {
          const record = applicationReview.findForUnderwriting(reference);
          if (record) return json(record);
        }
        if (method === 'POST' && action === 'decision') return json(applicationReview.decide(body.reference, body.outcome, account.id));
      } else {
        if (method === 'GET' && action === 'handoffs') {
          const handoffs = [...prototype.listHandoffs(account.email), ...cases.listHandoffs(account.id)];
          return json(handoffs.sort(mostRecentFirst));
        }
        if (method === 'GET' && action === 'handoff') {
          const record = prototype.findHandoff(account.email, reference) ?? cases.findHandoff(account.id, reference);
          return json({ ...withCaseReview(record), ...viewer });
        }
        if (method === 'POST' && action === 'submit-handoff') return json(withCaseReview(cases.submit(account.id, body.reference)));
        if (method === 'GET' && action === 'applications') {
          const handoffApplications = cases.listSubmitted(account.id).map(toSubmittedApplication);
          const prototypeSubmissions = prototype.listSubmitted(account.email)
            .map(({ reference, confirmationId, product, submittedAt, updatedAt, source }) => ({
              reference, confirmationId, product, submittedAt: submittedAt ?? updatedAt, source, stage: 'member-review',
            }));
          const applications = [...listApplications(account.id, Boolean(demo)), ...handoffApplications, ...prototypeSubmissions]
            .map(withApplicationReview);
          return json(applications.toSorted((a, b) => b.submittedAt.localeCompare(a.submittedAt))
            .map(({ snapshot, ...summary }) => summary));
        }
        if (method === 'GET' && action === 'application') {
          const sample = findApplication(account.id, reference, Boolean(demo));
          if (sample) return json({ ...applicantDetail(sample.record, sample.setup), ...viewer });
          const submitted = cases.listSubmitted(account.id).find(item => item.reference === reference)
            ?? prototype.findSubmitted(account.email, reference);
          if (submitted) {
            const setup = submitted.source === 'prototype' ? submitted.approvedSetup : demoCoverageSetup(submitted);
            return json({ ...applicantDetail(toSubmittedApplication(submitted), setup), ...viewer });
          }
        }
      }
      return json({ message: 'Application unavailable.' }, 404);
    } catch (error) {
      if (error instanceof RequestError) return json({ message: error.message }, error.status);
      throw error;
    }
  };
}
