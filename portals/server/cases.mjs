import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { applicants, profileSummary } from './profiles.mjs';
import { RequestError } from './http.mjs';

export const products = ['Term Life Insurance', 'Disability Income Insurance'];
const applicantById = id => applicants.find(applicant => applicant.id === id);

function seed() {
  return {
    nextNumber: 1003,
    cases: [
      { reference: 'ADV-1001', advisorId: 'taylor', applicantId: 'jordan', product: products[0], amount: 150000, status: 'draft', updatedAt: '2026-12-10T15:00:00.000Z' },
      { reference: 'ADV-1002', advisorId: 'sam', applicantId: 'alex', product: products[1], amount: 2500, status: 'draft', updatedAt: '2026-12-11T15:00:00.000Z' },
    ],
  };
}

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

function present(record) {
  return {
    reference: record.reference,
    revision: record.revision ?? 1,
    applicant: profileSummary(applicantById(record.applicantId)),
    product: record.product,
    amount: record.amount,
    coverageAmount: `${currency.format(record.amount)}${record.product === products[1] ? ' per month' : ''}`,
    status: record.status,
    updatedAt: record.updatedAt,
    sentAt: record.sentAt,
    startedAt: record.startedAt,
    lastSentForSignatureAt: record.sentAt,
    submittedAt: record.submittedAt,
  };
}

export function createCaseStore(statePath, now) {
  let state = statePath && existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : seed();
  const timestamp = () => new Date(now()).toISOString();
  const sorted = cases => cases.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(present);

  function save(next) {
    if (statePath) {
      mkdirSync(dirname(statePath), { recursive: true });
      const pending = `${statePath}.${randomUUID()}.tmp`;
      try {
        writeFileSync(pending, JSON.stringify(next), { mode: 0o600 });
        renameSync(pending, statePath);
      } finally {
        rmSync(pending, { force: true });
      }
    }
    state = next;
  }

  function commit(record, nextNumber = state.nextNumber) {
    const previous = state.cases.find(item => item.reference === record.reference);
    const updated = { ...record, revision: previous ? (previous.revision ?? 1) + 1 : 1 };
    const cases = state.cases.filter(item => item.reference !== updated.reference);
    save({ ...state, nextNumber, cases: [...cases, updated] });
    return present(updated);
  }

  function underwritingHandoff(reference) {
    const handoffs = state.underwritingHandoffs ?? {};
    return Object.hasOwn(handoffs, reference) ? handoffs[reference] : undefined;
  }

  function requireRevision(record, revision) {
    if (revision !== (record.revision ?? 1)) {
      throw new RequestError('This draft changed in another view. Reopen the case to review the latest details.', 409);
    }
  }

  function ownedByAdvisor(advisorId, reference) {
    const record = state.cases.find(item => item.reference === reference && item.advisorId === advisorId);
    if (!record) throw new RequestError('Case unavailable.', 404);
    return record;
  }

  function ownedByApplicant(applicantId, reference) {
    const record = state.cases.find(item => item.reference === reference && item.applicantId === applicantId && item.status !== 'draft');
    if (!record) throw new RequestError('This handoff is unavailable for the signed-in applicant.', 404);
    return record;
  }

  return {
    listForAdvisor: id => sorted(state.cases.filter(item => item.advisorId === id)),
    advisorForCase: reference => state.cases.find(item => item.reference === reference)?.advisorId,
    applicantForCase: reference => applicantById(state.cases.find(item => item.reference === reference && item.status !== 'draft')?.applicantId),
    findForAdvisor: (id, reference) => present(ownedByAdvisor(id, reference)),
    listHandoffs: id => sorted(state.cases.filter(item => item.applicantId === id && item.status === 'with-applicant')),
    findHandoff: (id, reference) => present(ownedByApplicant(id, reference)),
    listSubmitted: id => sorted(state.cases.filter(item => item.applicantId === id && item.status === 'submitted')),
    listForMemberReview: () => sorted(state.cases.filter(item => item.status === 'submitted')),
    underwritingHandoff,
    sendToUnderwriting(reference, reviewerId) {
      const existing = underwritingHandoff(reference);
      if (existing) return existing;
      const handoff = { reviewerId, sentToUnderwritingAt: timestamp() };
      save({ ...state, underwritingHandoffs: { ...state.underwritingHandoffs, [reference]: handoff } });
      return handoff;
    },
    recordUnderwritingDecision(reference, outcome, reviewerId) {
      const handoff = underwritingHandoff(reference);
      if (!handoff) throw new RequestError('Application unavailable for underwriting.', 404);
      if (handoff.decision) {
        if (handoff.decision.outcome !== outcome) throw new RequestError('A final decision has already been recorded for this application.', 409);
        return handoff.decision;
      }
      const decision = { outcome, reviewerId, decidedAt: timestamp() };
      save({ ...state, underwritingHandoffs: { ...state.underwritingHandoffs, [reference]: { ...handoff, decision } } });
      return decision;
    },
    saveDraft(advisorId, { reference, revision, applicantId, product, amount, requestId }) {
      const previous = reference ? ownedByAdvisor(advisorId, reference) : state.cases.find(item => item.advisorId === advisorId && item.requestId === requestId && requestId);
      if (previous?.status && previous.status !== 'draft') throw new RequestError('The applicant now owns the next step for this case.', 409);
      if (reference) requireRevision(previous, revision);
      if (!applicantById(applicantId) || !products.includes(product) || !Number.isSafeInteger(amount) || amount <= 0) {
        throw new RequestError('Choose an applicant and coverage, then enter a positive whole-dollar amount.');
      }
      if (!previous && (typeof requestId !== 'string' || !/^[0-9a-f-]{36}$/i.test(requestId))) throw new RequestError('Start a new draft and try again.');
      if (previous && !reference) return present(previous);
      const updatedAt = timestamp();
      return commit({
        reference: previous?.reference ?? `ADV-${state.nextNumber}`, advisorId, applicantId, product, amount,
        requestId: previous?.requestId ?? requestId, status: 'draft', updatedAt,
        startedAt: previous ? previous.startedAt : updatedAt,
      }, previous ? state.nextNumber : state.nextNumber + 1);
    },
    send(advisorId, reference, revision) {
      const record = ownedByAdvisor(advisorId, reference);
      if (record.status === 'submitted') throw new RequestError('The applicant has already submitted this case.', 409);
      if (record.status === 'with-applicant') return present(record);
      requireRevision(record, revision);
      const sentAt = timestamp();
      return commit({ ...record, status: 'with-applicant', sentAt, updatedAt: sentAt });
    },
    submit(applicantId, reference) {
      const record = ownedByApplicant(applicantId, reference);
      if (record.status === 'submitted') return present(record);
      const submittedAt = timestamp();
      return commit({ ...record, status: 'submitted', submittedAt, updatedAt: submittedAt });
    },
  };
}
