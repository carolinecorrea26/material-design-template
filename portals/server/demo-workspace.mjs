import { findApplicationOwner } from './applications.mjs';
import { advisors, applicants, reviewers, underwriters } from './profiles.mjs';

const fixedProfiles = { advisor: advisors, applicant: applicants, tpa: reviewers, underwriter: underwriters };
const caseActions = new Set(['application', 'handoff', 'submit-handoff']);

export function createDemoWorkspace(cases, prototype) {
  function profiles(role) {
    const fixed = fixedProfiles[role];
    const added = role === 'advisor' ? prototype.demoAdvisors() : role === 'applicant' ? prototype.demoApplicants() : [];
    return [...fixed, ...added.filter(profile => !fixed.some(account => account.email === profile.email))];
  }

  function resolveAccount(role, action, selected, reference) {
    if (selected) {
      return fixedProfiles[role].find(profile => profile.id === selected) ?? profiles(role).find(profile => profile.id === selected);
    }
    if (reference && role === 'advisor' && action === 'case') {
      const advisorId = cases.advisorForCase(reference);
      if (advisorId) return advisors.find(profile => profile.id === advisorId);
      const owner = prototype.demoAdvisorForCase(reference);
      if (owner) return advisors.find(profile => profile.email === owner.email) ?? owner;
    }
    if (reference && role === 'applicant' && caseActions.has(action)) {
      const owner = cases.applicantForCase(reference) ?? findApplicationOwner(reference) ?? prototype.demoApplicantForCase(reference);
      if (owner) return applicants.find(profile => profile.email === owner.email) ?? owner;
    }
    return fixedProfiles[role][0];
  }

  return { profiles, resolveAccount };
}
