import { submittedCoverageRows } from './submitted-coverage.mjs';
import { sandboxConfirmationId } from './confirmation.mjs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { canonicalSiteKey } from '../../src/domain/siteIdentity.mjs';
import { getApplicantName } from '../../src/utils/applicantIdentity.ts';

import express from '../../requirements/global/express.json' with { type: 'json' };

const statusByStage = {
  preparing: 'draft',
  revising: 'draft',
  applicant: 'with-applicant',
  signing: 'with-applicant',
  submitted: 'submitted',
};
const normalizeEmail = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const advisorEmail = application => normalizeEmail(application.values['advisor-email']);
const profileId = email => `prototype-${createHash('sha256').update(email).digest('hex')}`;
const date = time => new Date(time).toISOString();
const optionalDate = time => Number.isFinite(time) ? date(time) : undefined;

function demoProfiles(applications, profileFor) {
  const profiles = new Map();
  for (const application of applications) {
    const profile = profileFor(application);
    if (!profiles.has(profile.email)) profiles.set(profile.email, profile);
  }
  return [...profiles.values()];
}

function credentials(application) {
  const email = application.recipient;
  return {
    id: profileId(email),
    email,
    name: getApplicantName(application.values) || email,
    phone: String(application.values.phone ?? '').replace(/\D/g, ''),
  };
}

function advisorCredentials(application) {
  const values = application.values;
  const email = advisorEmail(application);
  return { id: profileId(email), email, name: email, phone: String(values['advisor-phone'] ?? '').replace(/\D/g, '') };
}

function findProfile(applications, profileFor, { email, id }) {
  return applications.map(profileFor)
    .find(profile => profile.phone.length === 10 && (email ? profile.email === email : profile.id === id));
}

function present(application) {
  const { id, email, name } = credentials(application);
  const { values, workflowStage } = application;
  const siteKey = canonicalSiteKey(application.siteKey);
  const selected = Array.isArray(values.coverageSelections) ? values.coverageSelections.length : 0;
  return {
    source: 'prototype',
    reference: application.id,
    siteKey,
    environment: application.environment,
    advisorStage: advisorEmail(application) ? workflowStage : undefined,
    applicant: { id, email, name },
    product: `${siteKey.toUpperCase()} ${advisorEmail(application) ? 'advisor application' : 'direct application'}`,
    coverageAmount: selected === 0 ? 'Coverage not selected' : `${selected} ${selected === 1 ? 'coverage' : 'coverages'} selected`,
    status: statusByStage[workflowStage],
    updatedAt: date(application.updatedAt),
    startedAt: optionalDate(application.startedAt),
    deletionAt: optionalDate(application.expiresAt),
    lastSentForSignatureAt: optionalDate(application.lastSentForSignatureAt),
    submittedAt: application.submittedAt ? date(application.submittedAt) : undefined,
  };
}

const approvedSetupFields = [
  'coverageSelections', 'coverageAmounts', 'coverageRiderOnly', 'coverageRiders', 'coverageRiderAmounts', 'coverageWaitingPeriods',
  'dependents', 'productApplicants', 'membership', 'association',
];

function membershipDetails(values) {
  const capturedText = value => typeof value === 'string' ? value.trim() : '';
  const membership = capturedText(values.membership);
  return [
    ['Membership response', membership === 'yes' ? 'Yes' : membership === 'no' ? 'No' : membership],
    ['Membership ID', [values['member-id'], values['waepa-member-id'], values['abe-member-id']].map(capturedText).find(Boolean)],
    ['State or province', capturedText(values['state-province'])],
  ].filter(([, value]) => value);
}

// Read the regular mock server's atomic snapshot. The prototype owns all writes and transitions.
export function createPrototypeCases(statePath, now, expressOnly = false) {
  function read() {
    if (!statePath) return [];
    let snapshot;
    try {
      snapshot = JSON.parse(readFileSync(statePath, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
    if (snapshot.version !== 1) throw new Error('Unsupported prototype application store');
    const currentTime = now();
    return Object.values(snapshot.applications)
      .filter(application => (!expressOnly || application.template === express.id) && application.expiresAt > currentTime && Object.hasOwn(statusByStage, application.workflowStage))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  function forAdvisor(email) {
    return read().filter(application => advisorEmail(application) === email);
  }

  function forApplicant(email) {
    return visibleToApplicants().filter(application => application.recipient === email);
  }

  function visibleToApplicants() {
    return read().filter(application => application.workflowStage === 'submitted' ||
      (advisorEmail(application) && statusByStage[application.workflowStage] === 'with-applicant'));
  }

  function findCase(applications, reference) {
    const application = applications.find(item => item.id === reference);
    return application && present(application);
  }

  return {
    listForAdvisor: email => forAdvisor(email).map(present),
    findForAdvisor: (email, reference) => findCase(forAdvisor(email), reference),
    listHandoffs: email => forApplicant(email).filter(application => statusByStage[application.workflowStage] === 'with-applicant').map(present),
    findHandoff: (email, reference) => findCase(forApplicant(email), reference),
    listSubmitted: email => forApplicant(email).filter(application => application.workflowStage === 'submitted')
      .map(application => ({ ...present(application), confirmationId: sandboxConfirmationId(application) })),
    findSubmitted(email, reference) {
      const record = forApplicant(email).find(application => application.id === reference && application.workflowStage === 'submitted');
      if (!record) return undefined;
      const application = present(record);
      const values = Object.fromEntries(approvedSetupFields
        .filter(key => Object.hasOwn(record.values, key)).map(key => [key, record.values[key]]));
      return {
        ...application, confirmationId: sandboxConfirmationId(record), membership: membershipDetails(record.values),
        approvedSetup: { site: application.siteKey, values }, qdDecisions: record.values.qdDecisions,
      };
    },
    findAdvisor: identity => findProfile(read().filter(advisorEmail), advisorCredentials, identity),
    findApplicant: identity => findProfile(visibleToApplicants(), credentials, identity),
    demoAdvisors: () => demoProfiles(read().filter(advisorEmail), advisorCredentials),
    demoApplicants: () => demoProfiles(visibleToApplicants(), credentials),
    demoAdvisorForCase: reference => {
      const application = read().find(item => item.id === reference && advisorEmail(item));
      return application && advisorCredentials(application);
    },
    demoApplicantForCase: reference => {
      const application = visibleToApplicants().find(item => item.id === reference);
      return application && credentials(application);
    },
    listForMemberReview: () => read().filter(application => application.workflowStage === 'submitted')
      .map(application => ({
        ...present(application), membership: membershipDetails(application.values),
        coverage: submittedCoverageRows(canonicalSiteKey(application.siteKey), application.values),
      })),
  };
}
