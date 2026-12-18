import { listMemberReviewExamples } from './applications.mjs';
import { RequestError } from './http.mjs';

export function createApplicationReview(cases, prototype) {
  const submissions = () => [...prototype.listForMemberReview(), ...cases.listForMemberReview(), ...listMemberReviewExamples()];
  const findSubmission = reference => submissions().find(item => item.reference === reference);

  function progress(reference) {
    const handoff = cases.underwritingHandoff(reference);
    if (handoff?.decision) {
      const { outcome, decidedAt } = handoff.decision;
      return {
        stage: 'final-decision',
        status: outcome === 'approved' ? 'Approved' : 'Declined',
        sentToUnderwritingAt: handoff.sentToUnderwritingAt,
        decidedAt,
      };
    }
    return handoff
      ? { stage: 'underwriting', status: 'In underwriting', sentToUnderwritingAt: handoff.sentToUnderwritingAt }
      : { stage: 'member-review', status: 'In member review' };
  }

  function caseSummary({ reference, applicant, product, submittedAt, updatedAt }) {
    return { reference, applicantName: applicant.name, product, submittedAt: submittedAt ?? updatedAt, review: progress(reference) };
  }

  function caseDetails(record) {
    const { applicant, coverageAmount, coverage = [], membership = [] } = record;
    return { ...caseSummary(record), applicant: { name: applicant.name, email: applicant.email }, coverageAmount, coverage, membership };
  }

  function findUnderwritingSubmission(reference) {
    return typeof reference === 'string' && cases.underwritingHandoff(reference) ? findSubmission(reference) : undefined;
  }

  const newestHandoffFirst = (a, b) => b.review.sentToUnderwritingAt.localeCompare(a.review.sentToUnderwritingAt);

  return {
    progress,
    list() {
      const queue = submissions().map(caseSummary);
      return {
        cases: queue.filter(record => record.review.stage === 'member-review').sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
        sent: queue.filter(record => record.review.sentToUnderwritingAt).sort(newestHandoffFirst),
      };
    },
    find(reference) {
      const record = findSubmission(reference);
      return record && caseDetails(record);
    },
    underwritingQueue() {
      const queue = submissions().filter(record => cases.underwritingHandoff(record.reference)).map(caseSummary);
      return {
        cases: queue.filter(record => record.review.stage === 'underwriting').sort(newestHandoffFirst),
        decided: queue.filter(record => record.review.stage === 'final-decision')
          .sort((a, b) => b.review.decidedAt.localeCompare(a.review.decidedAt)),
      };
    },
    findForUnderwriting(reference) {
      const record = findUnderwritingSubmission(reference);
      return record && caseDetails(record);
    },
    decide(reference, outcome, reviewerId) {
      if (!findUnderwritingSubmission(reference)) throw new RequestError('Application unavailable for underwriting.', 404);
      if (outcome !== 'approved' && outcome !== 'declined') throw new RequestError('Choose approve or decline.');
      cases.recordUnderwritingDecision(reference, outcome, reviewerId);
      return progress(reference);
    },
    complete(reference, reviewerId) {
      if (typeof reference !== 'string' || !findSubmission(reference)) throw new RequestError('Application unavailable for member review.', 404);
      cases.sendToUnderwriting(reference, reviewerId);
      return progress(reference);
    },
  };
}
