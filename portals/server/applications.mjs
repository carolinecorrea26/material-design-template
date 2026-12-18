import { applicants } from './profiles.mjs';
import { products } from './cases.mjs';
import { submittedCoverageRows } from './submitted-coverage.mjs';
import sandbox from '../local.json' with { type: 'json' };

const coverageProducts = { [products[0]]: sandbox.approvedExample.product, [products[1]]: 'di-ltd' };
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export function demoCoverageSetup(record) {
  const product = coverageProducts[record.product];
  if (!product || !record.amount) return undefined;
  return { site: sandbox.advisorSite, values: { coverageSelections: [product], coverageAmounts: { [`${product}:member`]: record.amount } } };
}

function application(applicant, reference, product, submittedAt, stage, status, coverage, membership = [], source, confirmationId = reference) {
  const { name, email } = applicant;
  return {
    reference,
    confirmationId,
    product,
    submittedAt,
    stage,
    status,
    ...(source ? { source } : {}),
    snapshot: [
      { title: 'Applicant', rows: [['Full name', name], ['Email', email]] },
      { id: 'coverage', title: 'Coverage requested', rows: coverage },
      ...(membership.length ? [{ title: 'Membership and eligibility', rows: membership }] : []),
      { title: 'Submission', rows: [['Confirmation ID', confirmationId], ['Submitted on', submittedAt]] },
    ],
  };
}

function example(applicant, reference, submittedAt, stage, status, amount) {
  const product = products[0];
  const coverageAmount = currency.format(amount);
  return { applicant, coverageAmount, setup: demoCoverageSetup({ product, amount }),
    record: application(applicant, reference, product, submittedAt, stage, status, [[product, coverageAmount]]) };
}

const applications = [
  example(applicants[0], 'APP-1048', '2026-12-01', 'member-review', 'In member review', 100000),
  example(applicants[0], sandbox.approvedExample.reference, '2026-11-18', 'final-decision', 'Approved', sandbox.approvedExample.amount),
  example(applicants[1], 'APP-1006', '2026-11-24', 'underwriting', 'In underwriting', 100000),
];

// MCR v78 Main!AA286: the QD packet can stand apart from CI + Hospital Indemnity.
const isiTrustExamples = [
  {
    applicant: applicants[0], reference: 'APP-1064', stage: 'final-decision', status: 'Approved',
    values: {
      coverageSelections: ['li-group-term'], coverageAmounts: { 'li-group-term:member': 250000 },
      qdDecisions: { 'li-group-term:member': 'conditionally-approved' },
    },
  },
  {
    applicant: applicants[0], reference: 'APP-1065', stage: 'underwriting', status: 'In underwriting',
    values: {
      coverageSelections: ['sh-critical-illness', 'sh-hospital-income'],
      coverageAmounts: { 'sh-critical-illness:member': 25000, 'sh-hospital-income:member': 200 },
    },
  },
];
const applicantExamples = includeDemo => includeDemo ? [...applications, ...isiTrustExamples] : applications;

function applicantExample(entry, includeCoverage = true) {
  if (entry.record) return entry;
  const { applicant, reference, stage, status, values } = entry;
  const site = 'isitrust';
  const { qdDecisions, ...coverageValues } = values;
  return {
    setup: { site, values: coverageValues },
    record: application(applicant, reference, 'ISI Trust', '2026-12-10', stage, status, includeCoverage ? submittedCoverageRows(site, values) : []),
  };
}

export function listApplications(ownerId, includeDemo) {
  return applicantExamples(includeDemo).filter(entry => entry.applicant.id === ownerId).map(entry => applicantExample(entry, false).record);
}

export function findApplication(ownerId, reference, includeDemo) {
  const entry = applicantExamples(includeDemo).find(entry => entry.applicant.id === ownerId && (entry.reference ?? entry.record.reference) === reference);
  return entry && applicantExample(entry);
}

export function findApplicationOwner(reference) {
  return applicantExamples(true).find(entry => (entry.reference ?? entry.record.reference) === reference)?.applicant;
}

export function listMemberReviewExamples() {
  return applications.filter(entry => entry.record.stage === 'member-review').map(({ applicant, coverageAmount, record }) => ({
    applicant, coverageAmount, reference: record.reference, product: record.product, submittedAt: record.submittedAt,
  }));
}

export function toSubmittedApplication(record) {
  const submittedAt = (record.submittedAt ?? record.updatedAt).slice(0, 10);
  const setup = record.approvedSetup;
  const coverage = setup ? submittedCoverageRows(setup.site, { ...setup.values, qdDecisions: record.qdDecisions })
    : [[record.product, record.coverageAmount]];
  return application(record.applicant, record.reference, record.product, submittedAt, 'member-review', 'In member review',
    coverage, record.membership, record.source, record.confirmationId);
}
