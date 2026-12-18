import { beforeEach, describe, expect, it } from "vitest";
import { applicationSessionStorage } from "./applicationSessionStorage";

describe("applicationSessionStorage", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("persists and clears transient application flags behind one adapter", () => {
    expect(applicationSessionStorage.read()).toEqual({
      reviewSubmitted: false,
      advisorApplicantFlow: false,
    });

    applicationSessionStorage.writeReviewSubmitted(true);
    applicationSessionStorage.writeAdvisorApplicantFlow(true);

    expect(applicationSessionStorage.read()).toEqual({
      reviewSubmitted: true,
      advisorApplicantFlow: true,
    });

    applicationSessionStorage.clear();
    expect(applicationSessionStorage.read()).toEqual({
      reviewSubmitted: false,
      advisorApplicantFlow: false,
    });
  });
});

it('isolates flags by Site and application identity, ignoring superseded unscoped flags', () => {
  sessionStorage.clear();
  sessionStorage.setItem('reviewSubmitted', 'true');
  sessionStorage.setItem('advisorApplicantFlow', 'true');
  const a = { siteKey: 'asce', applicationId: 'one' }, b = { siteKey: 'ama', applicationId: 'one' }, c = { siteKey: 'asce', applicationId: 'two' };
  expect(applicationSessionStorage.read(a)).toEqual({ reviewSubmitted: false, advisorApplicantFlow: false });
  applicationSessionStorage.writeReviewSubmitted(true, a);
  applicationSessionStorage.writeAdvisorApplicantFlow(true, a);
  expect(applicationSessionStorage.read(a)).toEqual({ reviewSubmitted: true, advisorApplicantFlow: true });
  for (const scope of [b, c]) expect(applicationSessionStorage.read(scope)).toEqual({ reviewSubmitted: false, advisorApplicantFlow: false });
  applicationSessionStorage.clear(b);
  expect(applicationSessionStorage.read(a).reviewSubmitted).toBe(true);
});

it('keeps recovered signing locked after clearing transient progress and ignores another application’s lock', async () => {
  const { rememberSavedApplication } = await import('../services/applicantSaveService');
  const saved = { mode: 'mock' as const, applicationId: 'signing-application', siteKey: 'asce', recipient: 'member@example.invalid', revision: 'test', expiresAt: Date.now() + 100000, writeCapability: 'mock-only', requiresRevalidation: false, workflowStage: 'signing' as const, advisorFlow: true };
  rememberSavedApplication(saved);
  const scope = { siteKey: saved.siteKey, applicationId: saved.applicationId };
  applicationSessionStorage.clear(scope); // Resume clears transient progress.
  expect(applicationSessionStorage.read(scope)).toEqual({ reviewSubmitted: true, advisorApplicantFlow: true });
  rememberSavedApplication({ ...saved, applicationId: 'different-application', workflowStage: 'applicant', advisorFlow: false });
  expect(applicationSessionStorage.read({ ...scope, applicationId: 'different-application' })).toEqual({ reviewSubmitted: false, advisorApplicantFlow: false });
});

it('keeps the Current deadline and draft flags when returning from Express through a resume link', async () => {
  const { getFormTemplate } = await import('../config/template/resolveTemplate');
  const { readApplicationDeadline, resetApplicationTimeout } = await import('./applicationTimeout');
  sessionStorage.clear();
  const current = { siteKey: 'asce' };
  try {
    window.history.replaceState(null, '', '/?template=multi');
    getFormTemplate();
    const deadline = readApplicationDeadline(current.siteKey, 100);
    applicationSessionStorage.writeReviewSubmitted(true, current);

    window.history.replaceState(null, '', '/?template=express');
    expect(getFormTemplate()).toBe('express');
    expect(applicationSessionStorage.read(current).reviewSubmitted).toBe(false);
    expect(readApplicationDeadline(current.siteKey, 200)).toBe(deadline + 100);
    resetApplicationTimeout(current.siteKey);

    window.history.replaceState(null, '', '/resume-method?projectState=current');
    expect(getFormTemplate()).not.toBe('express');
    expect(applicationSessionStorage.read(current).reviewSubmitted).toBe(true);
    expect(readApplicationDeadline(current.siteKey, 300)).toBe(deadline);
  } finally {
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
  }
});
