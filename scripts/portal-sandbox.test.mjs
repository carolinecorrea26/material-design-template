// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createSandbox } from '../portals/server/portal.mjs';
import { createApplicantSaves } from './applicant-saves.mjs';
import { applicantHandoffPath, prototypeResumeUrl } from '../portals/prototypeLinks';
import { advisorStartApplicationUrl } from '../portals/advisor/startApplication';
import { destination } from '../portals/access/api';

const origin = 'https://portals.example.test';
const jordan = ' Jordan@Example.test ';
const alex = 'alex@example.test';
const taylor = 'taylor@example.test';
const sam = 'sam@example.test';
const tpa = 'tpa@example.test';
const underwriter = 'underwriter@example.test';

function send(handle, action, { role = 'applicant', body, cookie, requestOrigin } = {}) {
  return handle(new Request(`${origin}/api/${role}/${action}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(requestOrigin ? { Origin: requestOrigin } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }));
}

async function requestLink(handle, email, role = 'applicant') {
  const response = await send(handle, 'request-link', { role, body: { email } });
  expect(response.status).toBe(200);
  return response.json();
}

async function signIn(handle, email, role = 'applicant') {
  const { link } = await requestLink(handle, email, role);
  const opened = await send(handle, 'open-link', { role, body: { link, method: 'text' } });
  const { challenge, code } = await opened.json();
  const response = await send(handle, 'verify', { role, body: { challenge, code } });
  expect(response.status).toBe(200);
  const header = response.headers.get('set-cookie');
  expect(header).toContain(`Path=/api/${role}`);
  expect(header).toContain('HttpOnly; SameSite=Lax; Secure');
  return header.split(';')[0];
}

describe('local portal access', () => {
  it('requires the email link, then a code, and excludes a second applicant’s submissions', async () => {
    const handle = createSandbox();
    expect((await send(handle, 'applications')).status).toBe(401);
    const { link } = await requestLink(handle, jordan);
    expect((await send(handle, 'open-link', { body: { link, method: 'call' } })).status).toBe(200);
    expect((await send(handle, 'open-link', { body: { link, method: 'call' } })).status).toBe(410);

    const cookie = await signIn(handle, jordan);
    const response = await send(handle, 'applications', { cookie });
    expect(response.headers.get('cache-control')).toBe('no-store');
    const records = await response.json();
    expect(records.map(record => [record.reference, record.status])).toEqual([
      ['APP-1048', 'In member review'], ['APP-0972', 'Approved'],
    ]);
    expect(records.every(record => !('snapshot' in record))).toBe(true);
    const first = await (await send(handle, 'application?reference=APP-1048', { cookie })).json();
    const second = await (await send(handle, 'application?reference=APP-0972', { cookie })).json();
    expect(first.snapshot[1].rows).toContainEqual(['Term Life Insurance', '$100,000']);
    expect(second.snapshot[1].rows).toContainEqual(['Term Life Insurance', '$250,000']);
    expect(second).not.toHaveProperty('approvedSetup');
    expect((await send(handle, 'application?reference=APP-1006', { cookie })).status).toBe(404);
    const otherCookie = await signIn(handle, alex);
    expect((await send(handle, 'application?reference=APP-1048', { cookie: otherCookie })).status).toBe(404);
  });

  it('expires links and codes, replaces resent codes, and consumes a successful verification', async () => {
    let now = Date.now();
    const handle = createSandbox({ now: () => now });
    expect(await requestLink(handle, 'unknown@example.test')).not.toHaveProperty('link');
    const expired = await requestLink(handle, jordan);
    now = expired.expiresAt;
    expect((await send(handle, 'open-link', { body: { link: expired.link, method: 'text' } })).status).toBe(410);

    const { link } = await requestLink(handle, jordan);
    const delivery = await (await send(handle, 'open-link', { body: { link, method: 'text' } })).json();
    now = delivery.expiresAt;
    expect((await send(handle, 'verify', { body: delivery })).status).toBe(400);
    const resent = await (await send(handle, 'resend-code', { body: { challenge: delivery.challenge } })).json();
    expect(resent.code).not.toBe(delivery.code);
    expect((await send(handle, 'verify', { body: delivery })).status).toBe(400);
    const verified = await send(handle, 'verify', { body: resent });
    expect(verified.status).toBe(200);
    expect((await send(handle, 'verify', { body: resent })).status).toBe(410);

    const cookie = verified.headers.get('set-cookie').split(';')[0];
    expect((await send(handle, 'applications', { cookie: `${cookie}bad` })).status).toBe(401);
    expect((await send(handle, 'sign-out', { body: {}, cookie })).headers.get('set-cookie')).toContain('Max-Age=0');
    expect((await send(handle, 'request-link', { body: { email: jordan }, requestOrigin: 'https://other.example.test' })).status).toBe(403);
  });

  it('keeps advisor access separate from applicant access', async () => {
    const handle = createSandbox();
    const advisorCookie = await signIn(handle, taylor, 'advisor');
    const applicantCookie = await signIn(handle, jordan);
    expect((await send(handle, 'applications', { cookie: advisorCookie })).status).toBe(401);
    expect((await send(handle, 'dashboard', { role: 'advisor', cookie: applicantCookie })).status).toBe(401);
    expect(await requestLink(handle, taylor)).not.toHaveProperty('link');
    expect(await requestLink(handle, jordan, 'advisor')).not.toHaveProperty('link');
  });
});

it('launches the existing prototype advisor entry from the sandbox', () => {
  const entry = new URL(advisorStartApplicationUrl, 'http://localhost:5180');
  expect(entry.origin).toBe('http://localhost:5180');
  expect(entry.pathname).toBe('/');
  expect(entry.searchParams.get('site')).toBe('asce');
  expect(entry.searchParams.get('form')).toBe('advisor');
  expect(entry.searchParams.get('template')).toBe('express');
});

describe('advisor handoffs', () => {
  it('scopes and persists the draft, transfers completion to the applicant, and displays the submission to both roles', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'portal-sandbox-tests-'));
    const statePath = join(dir, 'cases.json');
    try {
      const handle = createSandbox({ statePath });
      const cookie = await signIn(handle, taylor, 'advisor');
      const otherCookie = await signIn(handle, sam, 'advisor');
      const applicantCookie = await signIn(handle, jordan);
      const unrelatedApplicant = await signIn(handle, alex);
      const reviewerCookie = await signIn(handle, tpa, 'tpa');
      const draft = { applicantId: 'jordan', product: 'Term Life Insurance', amount: 200000, requestId: '95895dac-5c2a-4c45-bf94-155d965a3dac' };
      const saved = await send(handle, 'draft', { role: 'advisor', cookie, body: draft });
      expect(saved.status).toBe(200);
      const { reference, revision } = await saved.json();
      const retry = await send(handle, 'draft', { role: 'advisor', cookie, body: draft });
      expect((await retry.json()).reference).toBe(reference);
      expect((await send(handle, `case?reference=${reference}`, { role: 'advisor', cookie: otherCookie })).status).toBe(404);
      expect((await send(handle, `handoff?reference=${reference}`, { cookie: applicantCookie })).status).toBe(404);

      const restarted = createSandbox({ statePath });
      const restartCookie = await signIn(restarted, taylor, 'advisor');
      const retrieved = await send(restarted, `case?reference=${reference}`, { role: 'advisor', cookie: restartCookie });
      expect(await retrieved.json()).toMatchObject({ status: 'draft', amount: 200000 });

      const updated = await send(handle, 'draft', { role: 'advisor', cookie, body: { ...draft, reference, revision, amount: 225000 } });
      const revised = await updated.json();
      expect(revised).toMatchObject({ revision: revision + 1, amount: 225000 });
      expect((await send(handle, 'handoff', { role: 'advisor', cookie, body: { reference, revision } })).status).toBe(409);
      expect((await send(handle, 'draft', { role: 'advisor', cookie, body: { ...draft, reference, revision } })).status).toBe(409);
      const body = { reference, revision: revised.revision };
      const sent = await send(handle, 'handoff', { role: 'advisor', cookie, body });
      expect(await sent.json()).toMatchObject({ reference, status: 'with-applicant' });
      expect((await send(handle, 'draft', { role: 'advisor', cookie, body: { ...draft, reference } })).status).toBe(409);
      expect((await send(handle, `handoff?reference=${reference}`, { cookie: unrelatedApplicant })).status).toBe(404);
      expect((await send(handle, 'submit-handoff', { cookie: unrelatedApplicant, body: { reference } })).status).toBe(404);
      const inbox = await send(handle, 'handoffs', { cookie: applicantCookie });
      expect(await inbox.json()).toEqual([expect.objectContaining({ reference, status: 'with-applicant' })]);
      expect((await send(handle, `case?reference=${reference}`, { cookie: reviewerCookie, role: 'tpa' })).status).toBe(404);

      const completed = await send(handle, 'submit-handoff', { cookie: applicantCookie, body: { reference } });
      expect(await completed.json()).toMatchObject({ reference, status: 'submitted' });
      const review = await send(handle, `case?reference=${reference}`, { cookie: reviewerCookie, role: 'tpa' });
      expect(await review.json()).toMatchObject({ reference, applicant: { name: 'Jordan Rivera' }, coverageAmount: '$225,000' });
      expect((await send(handle, 'submit-handoff', { cookie: applicantCookie, body: { reference } })).status).toBe(200);
      const advisorCase = await send(handle, `case?reference=${reference}`, { role: 'advisor', cookie });
      expect(await advisorCase.json()).toMatchObject({ reference, status: 'submitted' });
      const submitted = await send(handle, `application?reference=${reference}`, { cookie: applicantCookie });
      expect(await submitted.json()).toMatchObject({ reference, stage: 'member-review', status: 'In member review' });
      const sendToUnderwriting = await send(handle, 'send-to-underwriting', { role: 'tpa', cookie: reviewerCookie, body: { reference } });
      expect(await sendToUnderwriting.json()).toMatchObject({ stage: 'underwriting', status: 'In underwriting' });
      const tracked = await send(handle, `application?reference=${reference}`, { cookie: applicantCookie });
      expect(await tracked.json()).toMatchObject({ reference, stage: 'underwriting', status: 'In underwriting' });
      const pending = await send(handle, 'handoffs', { cookie: applicantCookie });
      expect(await pending.json()).toEqual([]);

      const reopened = createSandbox({ statePath });
      const reopenedCookie = await signIn(reopened, jordan);
      const persisted = await send(reopened, `application?reference=${reference}`, { cookie: reopenedCookie });
      const persistedApplication = await persisted.json();
      expect(persistedApplication.snapshot[1].rows).toContainEqual(['Term Life Insurance', '$225,000']);
      expect(persistedApplication.status).toBe('In underwriting');
      const underwriting = await signIn(reopened, underwriter, 'underwriter');
      const decline = await send(reopened, 'decision', { role: 'underwriter', cookie: underwriting, body: { reference, outcome: 'declined' } });
      expect(await decline.json()).toMatchObject({ stage: 'final-decision', status: 'Declined' });
      const declinedApplication = await send(reopened, `application?reference=${reference}`, { cookie: reopenedCookie });
      expect(await declinedApplication.json()).toMatchObject({ reference, stage: 'final-decision', status: 'Declined' });
      const returningAdvisor = await signIn(reopened, taylor, 'advisor');
      const dashboard = await send(reopened, 'dashboard', { role: 'advisor', cookie: returningAdvisor });
      expect((await dashboard.json()).cases).toContainEqual(expect.objectContaining({
        reference, review: expect.objectContaining({ stage: 'final-decision', status: 'Declined' }),
      }));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

it('shows saved prototype cases to their advisor and opens each sent case to its applicant', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'portal-prototype-bridge-'));
  const prototypeStatePath = join(directory, 'prototype-applicants.json');
  let time = Date.UTC(2026, 11, 14);
  const clock = () => time;
  const recipient = 'new-applicant@example.test';
  const statePath = join(directory, 'cases.json');
  try {
    const prototype = createApplicantSaves({ statePath: prototypeStatePath, availableSite: () => true, revisionFor: () => 'asce', clock, captureAdvisorDates: true });
    const handle = createSandbox({ statePath, prototypeStatePath, now: clock });
    const advisor = await signIn(handle, taylor, 'advisor');
    const otherAdvisor = await signIn(handle, sam, 'advisor');
    const otherApplicant = await signIn(handle, alex);
    const reviewer = await signIn(handle, tpa, 'tpa');
    const save = (advisorEmail, firstName) => prototype.request('/applicant/save', {
      siteKey: 'asce', revision: 'asce', recipient,
      values: {
        email: recipient, phone: '2025550108', 'first-name': firstName, 'last-name': 'Rivera',
        'advisor-flow-type': 'new', 'advisor-email': advisorEmail, 'advisor-phone': '2025550121',
        privateAnswer: 'unpublished answer',
      },
    });
    const first = save(' Taylor@example.test ', 'Kim');
    const second = save(taylor, 'Kim');
    const third = save('another-advisor@example.test', 'Kim');
    const scope = saved => ({ applicationId: saved.applicationId, siteKey: saved.siteKey, recipient });
    const advance = (saved, event) => prototype.request('/applicant/workflow', { ...scope(saved), writeCapability: saved.writeCapability, event });
    const advisorCase = (saved, cookie = advisor) => send(handle, `case?reference=${saved.applicationId}`, { role: 'advisor', cookie });
    const handoff = (saved, cookie) => send(handle, `handoff?reference=${saved.applicationId}`, { cookie });

    const dashboard = await send(handle, 'dashboard', { role: 'advisor', cookie: advisor });
    expect((await dashboard.json()).cases).toEqual(expect.arrayContaining([first, second].map(saved =>
      expect.objectContaining({ reference: saved.applicationId, source: 'prototype', status: 'draft' }))));
    const started = await (await advisorCase(first)).json();
    expect(started.startedAt).toBe(new Date(clock()).toISOString());
    expect(started.deletionAt).toBe(new Date(first.expiresAt).toISOString());
    expect(started.lastSentForSignatureAt).toBeUndefined();
    expect((await advisorCase(third)).status).toBe(404);
    expect((await advisorCase(first, otherAdvisor)).status).toBe(404);
    const thirdAdvisor = await signIn(handle, 'another-advisor@example.test', 'advisor');
    expect((await advisorCase(third, thirdAdvisor)).status).toBe(200);
    expect((await requestLink(handle, recipient)).link).toBeUndefined();

    time += 60_000;
    advance(first, 'send-to-applicant');
    expect(await (await advisorCase(first)).json()).toMatchObject({
      status: 'with-applicant', startedAt: started.startedAt, deletionAt: started.deletionAt,
      lastSentForSignatureAt: new Date(clock()).toISOString(),
    });
    const applicant = await signIn(handle, recipient);
    expect((await handoff(first, otherApplicant)).status).toBe(404);
    expect((await handoff(second, applicant)).status).toBe(404);
    expect((await handoff(first)).status).toBe(401);
    const record = await (await handoff(first, applicant)).json();
    expect((await send(handle, `application?reference=${first.applicationId}`, { cookie: applicant })).status).toBe(404);
    expect(record).toMatchObject({ reference: first.applicationId, status: 'with-applicant', applicant: { name: 'Kim Rivera', email: recipient } });
    expect(record).not.toHaveProperty('values');
    expect(record).not.toHaveProperty('writeCapability');
    expect(record.applicant).not.toHaveProperty('phone');
    expect(applicantHandoffPath(record.reference)).toBe(`/admin-center/future/applicant/handoff/${first.applicationId}`);
    expect(new URL(prototypeResumeUrl(record, 'http://localhost:5180')).searchParams.get('applicationId')).toBe(first.applicationId);
    expect((await send(handle, 'submit-handoff', { cookie: applicant, body: { reference: first.applicationId } })).status).toBe(404);

    // Follow the existing recovery and signing rules. The same record stays visible after submission.
    prototype.request('/applicant/resume/request', scope(first));
    const messages = () => prototype.request('/applicant/outbox', scope(first)).messages;
    const recovery = new URLSearchParams(messages().find(message => message.kind === 'link').url.split('?')[1]);
    const { sessionId, mfaToken } = prototype.request('/applicant/resume/challenge', {
      ...scope(first), recoveryId: recovery.get('recoveryId'), token: recovery.get('token'), method: 'text',
    });
    const restored = prototype.request('/applicant/resume/verify', { ...scope(first), sessionId, mfaToken, code: messages().find(message => message.kind === 'code').code });
    advance(restored, 'start-signing');
    expect((await send(handle, `case?reference=${first.applicationId}`, { role: 'tpa', cookie: reviewer })).status).toBe(404);
    advance(restored, 'complete-signing');
    expect(await (await handoff(first, applicant)).json()).toMatchObject({ status: 'submitted' });
    expect(await (await send(handle, 'handoffs', { cookie: applicant })).json()).toEqual([]);
    expect(await (await send(handle, 'applications', { cookie: applicant })).json()).toEqual([
      expect.objectContaining({ reference: first.applicationId, source: 'prototype', status: 'In member review' }),
    ]);
    expect(await (await advisorCase(first)).json()).toMatchObject({ status: 'submitted' });
    const queue = await send(handle, 'dashboard', { role: 'tpa', cookie: reviewer });
    expect((await queue.json()).cases.map(entry => entry.reference)).toEqual([first.applicationId, 'APP-1048']);

    const originalPrototypeState = readFileSync(prototypeStatePath, 'utf8');
    const complete = (reference, options = {}) => send(handle, 'send-to-underwriting', { role: 'tpa', cookie: reviewer, body: { reference }, ...options });
    expect((await complete(first.applicationId, { cookie: advisor })).status).toBe(401);
    expect((await complete(first.applicationId, { cookie: applicant })).status).toBe(401);
    expect((await complete(first.applicationId, { requestOrigin: 'https://unrelated.example.test' })).status).toBe(403);
    expect((await complete(second.applicationId)).status).toBe(404);
    expect((await complete('APP-0972')).status).toBe(404);

    time += 60_000;
    const completed = await (await complete(first.applicationId)).json();
    expect(completed).toEqual({ stage: 'underwriting', status: 'In underwriting', sentToUnderwritingAt: new Date(clock()).toISOString() });
    time += 60_000;
    expect(await (await complete(first.applicationId)).json()).toEqual(completed);
    expect(readFileSync(prototypeStatePath, 'utf8')).toBe(originalPrototypeState);

    const afterHandoff = await (await send(handle, 'dashboard', { role: 'tpa', cookie: reviewer })).json();
    expect(afterHandoff.cases.map(item => item.reference)).toEqual(['APP-1048']);
    expect(afterHandoff.sent).toEqual([expect.objectContaining({ reference: first.applicationId, review: completed })]);
    expect(await (await handoff(first, applicant)).json()).toMatchObject({ reference: first.applicationId, status: 'submitted', review: completed });
    expect(await (await send(handle, 'applications', { cookie: applicant })).json()).toEqual([
      expect.objectContaining({ reference: first.applicationId, stage: 'underwriting', status: 'In underwriting' }),
    ]);
    const advisorDashboard = await (await send(handle, 'dashboard', { role: 'advisor', cookie: advisor })).json();
    expect(advisorDashboard.cases[0]).toMatchObject({ reference: first.applicationId, review: completed, updatedAt: completed.sentToUnderwritingAt });
    expect((await advisorCase(first, otherAdvisor)).status).toBe(404);
    expect((await handoff(first, otherApplicant)).status).toBe(404);
    const reopened = createSandbox({ statePath, prototypeStatePath, now: clock });
    const reopenedReviewer = await signIn(reopened, tpa, 'tpa');
    const reopenedReview = await send(reopened, `case?reference=${first.applicationId}`, { role: 'tpa', cookie: reopenedReviewer });
    expect(await reopenedReview.json()).toMatchObject({ reference: first.applicationId, review: completed });

    const underwriting = await signIn(handle, underwriter, 'underwriter');
    const decide = outcome => send(handle, 'decision', { role: 'underwriter', cookie: underwriting, body: { reference: first.applicationId, outcome } });
    const underwritingQueue = async () => (await send(handle, 'dashboard', { role: 'underwriter', cookie: underwriting })).json();
    expect((await underwritingQueue()).cases).toEqual([expect.objectContaining({ reference: first.applicationId, review: completed })]);
    time += 60_000;
    const decision = await (await decide('approved')).json();
    expect(decision).toEqual({ ...completed, stage: 'final-decision', status: 'Approved', decidedAt: new Date(clock()).toISOString() });
    time += 60_000;
    expect(await (await decide('approved')).json()).toEqual(decision);
    expect((await decide('declined')).status).toBe(409);
    expect(readFileSync(prototypeStatePath, 'utf8')).toBe(originalPrototypeState);
    const underwritingHistory = await underwritingQueue();
    expect(underwritingHistory.cases).toEqual([]);
    expect(underwritingHistory.decided).toEqual([expect.objectContaining({ reference: first.applicationId, review: decision })]);
    expect(await (await handoff(first, applicant)).json()).toMatchObject({ reference: first.applicationId, status: 'submitted', review: decision });
    expect(await (await send(handle, 'applications', { cookie: applicant })).json()).toEqual([
      expect.objectContaining({ reference: first.applicationId, stage: 'final-decision', status: 'Approved' }),
    ]);
    const approvedDashboard = await (await send(handle, 'dashboard', { role: 'advisor', cookie: advisor })).json();
    expect(approvedDashboard.cases[0]).toMatchObject({ reference: first.applicationId, review: decision, updatedAt: decision.decidedAt });
    const tpaHistory = await (await send(handle, 'dashboard', { role: 'tpa', cookie: reviewer })).json();
    expect(tpaHistory.sent).toEqual([expect.objectContaining({ reference: first.applicationId, review: decision })]);

    const afterDecision = createSandbox({ statePath, prototypeStatePath, now: clock });
    const returningUnderwriter = await signIn(afterDecision, underwriter, 'underwriter');
    const decidedCase = await send(afterDecision, `case?reference=${first.applicationId}`, { role: 'underwriter', cookie: returningUnderwriter });
    expect(await decidedCase.json()).toMatchObject({ reference: first.applicationId, review: decision });

    advance(second, 'send-to-applicant');
    expect(await (await send(handle, 'handoffs', { cookie: applicant })).json()).toEqual([
      expect.objectContaining({ reference: second.applicationId, status: 'with-applicant' }),
    ]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

it('admits only TPA sessions to member review and queues direct applications at submission', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'portal-member-review-'));
  const prototypeStatePath = join(directory, 'prototype-applicants.json');
  const clock = () => Date.UTC(2026, 11, 14);
  const recipient = 'direct@example.test';
  try {
    const prototype = createApplicantSaves({ statePath: prototypeStatePath, availableSite: () => true, revisionFor: () => 'asce', clock });
    const handle = createSandbox({ prototypeStatePath, now: clock });
    const queue = (cookie) => send(handle, 'dashboard', { role: 'tpa', cookie });
    const advisor = await signIn(handle, taylor, 'advisor');
    const applicant = await signIn(handle, jordan);
    expect((await queue()).status).toBe(401);
    expect((await queue(advisor)).status).toBe(401);
    expect((await queue(applicant)).status).toBe(401);
    expect((await requestLink(handle, taylor, 'tpa')).link).toBeUndefined();

    const reviewer = await signIn(handle, tpa, 'tpa');
    expect((await send(handle, 'applications', { role: 'applicant', cookie: reviewer })).status).toBe(401);
    expect(destination('tpa', '/admin-center/future/tpa/cases/APP-1048')).toBe('/admin-center/future/tpa/cases/APP-1048');
    expect(destination('tpa', '/admin-center/future/advisor/dashboard')).toBe('/admin-center/future/tpa/dashboard');
    expect(destination('tpa', '//other.example.test/tpa/dashboard')).toBe('/admin-center/future/tpa/dashboard');
    expect(await (await queue(reviewer)).json()).toMatchObject({
      reviewer: 'Morgan Lee', cases: [expect.objectContaining({ reference: 'APP-1048' })],
    });

    const { applicationId, siteKey, writeCapability } = prototype.request('/applicant/save', {
      siteKey: 'asce', revision: 'asce', recipient,
      values: {
        email: recipient, phone: '2025550107', 'first-name': 'Quinn', 'last-name': 'Parker', membership: 'yes', 'member-id': 'ASCE-SAMPLE',
        'state-province': 'NY', coverageSelections: ['li-term'], 'social-security-number': '111111111',
      },
    });
    const review = () => send(handle, `case?reference=${applicationId}`, { role: 'tpa', cookie: reviewer });
    const workflow = event => prototype.request('/applicant/workflow', { applicationId, siteKey, recipient, writeCapability, event });
    expect((await review()).status).toBe(404);
    workflow('start-signing');
    expect((await review()).status).toBe(404);
    expect((await requestLink(handle, recipient)).link).toBeUndefined();
    workflow('complete-signing');
    const dashboard = await queue(reviewer);
    expect(dashboard.headers.get('cache-control')).toBe('no-store');
    expect((await dashboard.json()).cases).toEqual([
      expect.objectContaining({ reference: applicationId, applicantName: 'Quinn Parker', product: 'ASCE direct application', submittedAt: new Date(clock()).toISOString() }),
      expect.objectContaining({ reference: 'APP-1048' }),
    ]);
    const record = await (await review()).json();
    expect(record.membership).toEqual([
      ['Membership response', 'Yes'], ['Membership ID', 'ASCE-SAMPLE'], ['State or province', 'NY'],
    ]);
    expect(record.applicant).toEqual({ name: 'Quinn Parker', email: recipient });
    expect(record.coverageAmount).toBe('1 coverage selected');
    expect(JSON.stringify(record)).not.toContain('111111111');
    expect(record).not.toHaveProperty('writeCapability');
    expect((await send(handle, 'case', { role: 'tpa', cookie: reviewer, body: { reference: applicationId } })).status).toBe(404);
    const directApplicant = await signIn(handle, recipient);
    const documentPath = `application?reference=${applicationId}`;
    expect((await send(handle, documentPath, { cookie: applicant })).status).toBe(404);
    const submittedDocument = await (await send(handle, documentPath, { cookie: directApplicant })).json();
    expect(submittedDocument).toMatchObject({ reference: applicationId, source: 'prototype', stage: 'member-review' });
    expect(submittedDocument.snapshot).toContainEqual({
      title: 'Membership and eligibility', rows: [
        ['Membership response', 'Yes'], ['Membership ID', 'ASCE-SAMPLE'], ['State or province', 'NY'],
      ],
    });
    expect(JSON.stringify(submittedDocument)).not.toContain('111111111');
    const move = await send(handle, 'send-to-underwriting', { role: 'tpa', cookie: reviewer, body: { reference: applicationId } });
    expect(move.status).toBe(200);
    expect(await (await send(handle, 'applications', { cookie: directApplicant })).json()).toEqual([
      expect.objectContaining({ reference: applicationId, stage: 'underwriting', status: 'In underwriting' }),
    ]);
    const directDetail = await send(handle, `handoff?reference=${applicationId}`, { cookie: directApplicant });
    expect(await directDetail.json()).toMatchObject({ reference: applicationId, review: { stage: 'underwriting' } });

    const underwriting = await signIn(handle, underwriter, 'underwriter');
    const decision = await send(handle, 'decision', { role: 'underwriter', cookie: underwriting, body: { reference: applicationId, outcome: 'declined' } });
    expect(await decision.json()).toMatchObject({ stage: 'final-decision', status: 'Declined' });
    expect(await (await send(handle, 'applications', { cookie: directApplicant })).json()).toEqual([
      expect.objectContaining({ reference: applicationId, stage: 'final-decision', status: 'Declined' }),
    ]);
    const finalDetail = await send(handle, `handoff?reference=${applicationId}`, { cookie: directApplicant });
    expect(await finalDetail.json()).toMatchObject({ reference: applicationId, review: { stage: 'final-decision', status: 'Declined' } });
    const decidedDocument = await (await send(handle, documentPath, { cookie: directApplicant })).json();
    expect(decidedDocument).toMatchObject({ stage: 'final-decision', status: 'Declined', snapshot: submittedDocument.snapshot });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

it('allows only a signed-in underwriter to decide cases sent by the TPA', async () => {
  const handle = createSandbox();
  const ref = 'APP-1048';
  const tpaCookie = await signIn(handle, tpa, 'tpa');
  const applicant = await signIn(handle, jordan);
  const advisor = await signIn(handle, taylor, 'advisor');
  const reviewer = await signIn(handle, underwriter, 'underwriter');
  const decide = (cookie, outcome = 'approved', requestOrigin) => send(handle, 'decision', {
    role: 'underwriter', cookie, body: { reference: ref, outcome }, requestOrigin,
  });

  expect(destination('underwriter', `/admin-center/future/underwriter/cases/${ref}`)).toBe(`/admin-center/future/underwriter/cases/${ref}`);
  expect(destination('underwriter', '/admin-center/future/tpa/dashboard')).toBe('/admin-center/future/underwriter/dashboard');
  expect(destination('tpa', '/admin-center/future/underwriter/dashboard')).toBe('/admin-center/future/tpa/dashboard');
  expect((await requestLink(handle, tpa, 'underwriter')).link).toBeUndefined();
  for (const cookie of [undefined, tpaCookie, applicant, advisor]) {
    expect((await decide(cookie)).status).toBe(401);
  }
  expect((await send(handle, `case?reference=${ref}`, { role: 'underwriter', cookie: reviewer })).status).toBe(404);
  expect((await decide(reviewer)).status).toBe(404);
  expect((await send(handle, 'send-to-underwriting', { role: 'tpa', cookie: reviewer, body: { reference: ref } })).status).toBe(401);
  expect((await send(handle, 'send-to-underwriting', { role: 'tpa', cookie: tpaCookie, body: { reference: ref } })).status).toBe(200);
  expect((await decide(reviewer, 'approve')).status).toBe(400);
  expect((await decide(reviewer, 'approved', 'https://unrelated.example.test')).status).toBe(403);
  expect((await decide(reviewer)).status).toBe(200);
  const detail = await send(handle, `application?reference=${ref}`, { cookie: applicant });
  expect(await detail.json()).toMatchObject({ reference: ref, stage: 'final-decision', status: 'Approved' });
});

const localRequest = (handle, path, body) => handle(new Request(`http://127.0.0.1:5190/api/${path}`, body && {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
}));

it('opens all demo workspaces without login and resolves the applicant on an existing invitation', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'sandbox-access-'));
  const prototypeStatePath = join(directory, 'prototype.json');
  try {
    const prototype = createApplicantSaves({ statePath: prototypeStatePath, availableSite: () => true, revisionFor: () => 'asce' });
    const recipient = 'case-owner@example.test';
    const record = prototype.request('/applicant/save', {
      siteKey: 'asce', revision: 'asce', recipient,
      values: { email: recipient, phone: '2025550102', 'advisor-email': taylor, 'advisor-flow-type': 'new' },
    });
    const sendCase = () => prototype.request('/applicant/workflow', {
      applicationId: record.applicationId, siteKey: record.siteKey, recipient, writeCapability: record.writeCapability, event: 'send-to-applicant',
    });
    const handle = createSandbox({ prototypeStatePath, demoAccess: true });
    for (const route of ['advisor/dashboard', 'applicant/applications', 'tpa/dashboard', 'underwriter/dashboard']) {
      expect((await localRequest(handle, route)).status).toBe(200);
    }
    expect((await handle(new Request('https://example.test/api/advisor/dashboard'))).status).toBe(404);
    expect((await handle(new Request('http://127.0.0.1:5190/api/advisor/dashboard', {
      headers: { Origin: 'https://unrelated.example.test' },
    }))).status).toBe(403);
    const handoff = `applicant/handoff?reference=${record.applicationId}`;
    expect((await localRequest(handle, handoff)).status).toBe(404);
    sendCase();
    const owner = await (await localRequest(handle, handoff)).json();
    expect(owner.viewer.email).toBe(recipient);
    expect((await localRequest(handle, `${handoff}&demo=alex`)).status).toBe(404);
    expect(await (await localRequest(handle, `applicant/handoffs?demo=${owner.viewer.id}`)).json()).toEqual([
      expect.objectContaining({ reference: record.applicationId }),
    ]);
    expect((await (await localRequest(handle, 'applicant/application?reference=APP-1006')).json()).viewer.id).toBe('alex');
    expect((await localRequest(handle, 'advisor/dashboard?demo=invalid')).status).toBe(404);
    expect((await localRequest(handle, 'advisor/request-link', { email: taylor })).status).toBe(404);
    expect((await localRequest(handle, 'advisor/case?reference=ADV-1002&demo=taylor')).status).toBe(404);
    expect((await (await localRequest(handle, 'advisor/case?reference=ADV-1002')).json()).viewer.id).toBe('sam');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

it('exposes case-specific setup only for the selected applicant’s approved sandbox submissions', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'sandbox-approved-setup-'));
  const prototypeStatePath = join(directory, 'prototype.json');
  try {
    const handle = createSandbox({ prototypeStatePath, demoAccess: true });
    const detail = (reference, demo) => localRequest(handle, `applicant/application?reference=${reference}${demo ? `&demo=${demo}` : ''}`);
    const draft = await (await localRequest(handle, 'advisor/draft', {
      applicantId: 'jordan', product: 'Disability Income Insurance', amount: 2500, requestId: 'f048619f-55cf-4425-8163-9dfea4b8529c',
    })).json();
    const legacy = draft.reference;
    expect((await localRequest(handle, 'advisor/handoff', { reference: legacy, revision: draft.revision })).status).toBe(200);
    expect(await (await localRequest(handle, 'applicant/applications')).json()).not.toContainEqual(expect.objectContaining({ reference: legacy }));
    expect((await localRequest(handle, 'applicant/submit-handoff', { reference: legacy })).status).toBe(200);

    const prototype = createApplicantSaves({ statePath: prototypeStatePath, availableSite: () => true, revisionFor: () => 'asce' });
    const recipient = 'setup-owner@example.test';
    const values = {
      email: recipient, phone: '2025550102', coverageSelections: ['li-term'], coverageAmounts: { 'li-term:member': 175000 },
      'social-security-number': '111111111', 'bank-account-number': 'TEST-ONLY-ACCOUNT', beneficiaries: { 'li-term:member': [{ name: 'Private entry' }] },
    };
    const { applicationId, writeCapability, siteKey } = prototype.request('/applicant/save', {
      siteKey: 'asce', revision: 'asce', recipient, values,
    });
    for (const event of ['start-signing', 'complete-signing']) {
      prototype.request('/applicant/workflow', { applicationId, writeCapability, siteKey, recipient, event });
    }
    const expectedSetups = [
      { reference: 'APP-1048', values: { coverageSelections: ['li-term'], coverageAmounts: { 'li-term:member': 100000 } } },
      { reference: legacy, values: { coverageSelections: ['di-ltd'], coverageAmounts: { 'di-ltd:member': 2500 } } },
      { reference: applicationId, values: { coverageSelections: ['li-term'], coverageAmounts: { 'li-term:member': 175000 } } },
    ];
    for (const { reference, values: setupValues } of expectedSetups) {
      expect(await (await detail(reference)).json()).not.toHaveProperty('approvedSetup');
      expect((await localRequest(handle, 'tpa/send-to-underwriting', { reference })).status).toBe(200);
      expect(await (await detail(reference)).json()).not.toHaveProperty('approvedSetup');
      expect((await localRequest(handle, 'underwriter/decision', { reference, outcome: 'approved' })).status).toBe(200);
      const approved = await (await detail(reference)).json();
      expect(approved).toMatchObject({ reference, status: 'Approved' });
      expect(approved.approvedSetup).toEqual({ site: 'asce', values: setupValues });
      expect((await detail(reference, 'alex')).status).toBe(404);
    }
    expect(await (await detail('APP-0972')).json()).toMatchObject({
      status: 'Approved', approvedSetup: { site: 'asce', values: { coverageAmounts: { 'li-term:member': 250000 } } },
    });
    expect((await (await localRequest(handle, 'applicant/applications')).json()).every(record => !Object.hasOwn(record, 'approvedSetup'))).toBe(true);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

it('displays a confirmation and its own selected coverages for each submitted application', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'sandbox-confirmations-'));
  const prototypeStatePath = join(directory, 'prototype.json');
  try {
    const handle = createSandbox({ prototypeStatePath, demoAccess: true });
    const detail = async reference => (await localRequest(handle, `applicant/application?reference=${reference}`)).json();
    const coverage = record => record.snapshot.find(section => section.id === 'coverage').rows;
    const examples = await (await localRequest(handle, 'applicant/applications?demo=jordan')).json();
    expect(examples.filter(entry => ['APP-1064', 'APP-1065'].includes(entry.confirmationId))).toHaveLength(2);
    const qd = await detail('APP-1064');
    const combined = await detail('APP-1065');
    expect(qd.status).toBe('Approved');
    expect(coverage(qd)).toEqual([[expect.stringMatching(/Term Life/), '$250,000 · Quick Decision']]);
    expect(combined.status).toBe('In underwriting');
    expect(coverage(combined)).toEqual(expect.arrayContaining([
      [expect.stringContaining('Critical Illness'), '$25,000'], [expect.stringContaining('Hospital'), '$200'],
    ]));
    expect(coverage(combined)).toHaveLength(2);
    expect((await localRequest(handle, 'applicant/application?reference=APP-1065&demo=alex')).status).toBe(404);

    const prototype = createApplicantSaves({
      statePath: prototypeStatePath, availableSite: () => true, revisionFor: () => 'isitrust', sandboxConfirmations: true,
    });
    const recipient = 'combined-coverage@example.test';
    const { applicationId, writeCapability, siteKey } = prototype.request('/applicant/save', {
      siteKey: 'isitrust', revision: 'isitrust', recipient,
      values: {
        email: recipient, phone: '2025550102',
        coverageSelections: ['li-group-term', 'sh-critical-illness'],
        coverageAmounts: { 'li-group-term:member': 100000, 'sh-critical-illness:member': 30000, 'di-ltd:member': 4500 },
        coverageRiderOnly: { 'li-group-term:member': 'unavailable-rider' },
        qdDecisions: { 'li-group-term:member': 'conditionally-approved' },
      },
    });
    const workflow = event => prototype.request('/applicant/workflow', { applicationId, writeCapability, siteKey, recipient, event });
    workflow('start-signing');
    const receipt = workflow('complete-signing');
    expect(receipt.applicationNumber).toMatch(/^APP-[A-F0-9]{12}$/);
    expect(workflow('complete-signing')).toEqual(receipt);
    const original = await detail(applicationId);
    expect(original).toMatchObject({ reference: applicationId, confirmationId: receipt.applicationNumber });
    expect(original.snapshot.at(-1).rows).toContainEqual(['Confirmation ID', receipt.applicationNumber]);
    expect(coverage(original)).toHaveLength(2);
    expect(coverage(original)).toEqual(expect.arrayContaining([
      [expect.stringMatching(/Term Life/), '$100,000 · Quick Decision'], [expect.stringContaining('Critical Illness'), '$30,000'],
    ]));
    expect(await (await localRequest(handle, `applicant/applications?demo=${original.viewer.id}`)).json()).toEqual([
      expect.objectContaining({ reference: applicationId, confirmationId: receipt.applicationNumber }),
    ]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

it('filters, sorts, and paginates a mixed advisor queue on the server', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'sandbox-queue-'));
  const statePath = join(directory, 'cases.json');
  try {
    const statuses = ['draft', 'with-applicant', 'submitted', 'submitted'];
    const cases = Array.from({ length: 60 }, (_, index) => {
      const date = new Date(Date.UTC(2026, 0, index + 1)).toISOString();
      return {
        reference: `SCALE-${index + 1}`, advisorId: 'taylor', applicantId: index % 2 ? 'alex' : 'jordan',
        product: 'Term Life Insurance', amount: 100000, status: statuses[index % 4],
        startedAt: date, updatedAt: date, submittedAt: date,
      };
    });
    const underwritingHandoffs = Object.fromEntries(cases.filter((_, index) => index % 4 === 3).map(record => [
      record.reference, { sentToUnderwritingAt: record.updatedAt, decision: { outcome: 'approved', decidedAt: record.updatedAt } },
    ]));
    writeFileSync(statePath, JSON.stringify({ cases, underwritingHandoffs }));
    const handle = createSandbox({ statePath, demoAccess: true });
    const queue = async query => (await localRequest(handle, `advisor/dashboard?${query}`)).json();

    const all = await queue('view=all&sort=startedAt&order=asc&page=2');
    expect(all.counts).toEqual({ all: 60, action: 15, applicant: 15, review: 15, decisions: 15 });
    expect(all.page).toBe(2);
    expect(all.total).toBe(60);
    expect(all.cases).toHaveLength(25);
    expect(all.cases[0].reference).toBe('SCALE-26');
    const decisions = await queue('view=decisions&status=Approved&q=alex&page=4');
    expect(decisions.page).toBe(1);
    expect(decisions.total).toBe(15);
    expect(decisions.cases.every(item => item.review.status === 'Approved' && item.applicant.name === 'Alex Morgan')).toBe(true);
    expect((await queue('view=action&q=SCALE-13')).cases.map(item => item.reference)).toEqual(['SCALE-13']);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

it('keeps Current submissions out of the Express workspaces and shares the Express decision', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'express-review-'));
  const prototypeStatePath = join(directory, 'prototype.json');
  const statePath = join(directory, 'cases.json');
  const recipient = 'express-review@example.invalid';
  const clock = () => Date.UTC(2026, 11, 15);
  try {
    const prototype = createApplicantSaves({ statePath: prototypeStatePath, availableSite: () => true, revisionFor: () => 'isitrust', clock });
    const handle = createSandbox({ statePath, prototypeStatePath, now: clock, demoAccess: true, expressOnly: true });
    const submit = template => {
      const saved = prototype.request('/applicant/save', {
        siteKey: 'isitrust', recipient, revision: 'isitrust', template,
        values: { email: recipient, phone: '2025550123', coverageSelections: ['li-group-term'],
          coverageAmounts: { 'li-group-term:member': 120000 } },
      });
      const workflow = event => prototype.request('/applicant/workflow', {
        applicationId: saved.applicationId, writeCapability: saved.writeCapability, siteKey: saved.siteKey, recipient, event,
      });
      workflow('start-signing');
      return { reference: saved.applicationId, confirmationId: workflow('complete-signing').applicationNumber };
    };

    const current = submit(undefined);
    const express = submit('express');
    expect((await localRequest(handle, 'tpa/case?reference=' + current.reference)).status).toBe(404);
    const memberReview = await (await localRequest(handle, 'tpa/case?reference=' + express.reference)).json();
    expect(memberReview.coverage).toEqual([[expect.stringMatching(/Term Life/), '$120,000']]);
    expect((await localRequest(handle, 'tpa/send-to-underwriting', { reference: express.reference })).status).toBe(200);
    expect((await localRequest(handle, 'underwriter/decision', { reference: express.reference, outcome: 'declined' })).status).toBe(200);
    const application = await (await localRequest(handle, 'applicant/application?reference=' + express.reference)).json();
    expect(application).toMatchObject({ ...express, status: 'Declined' });
    const records = await (await localRequest(handle, 'applicant/applications?demo=' + application.viewer.id)).json();
    expect(records).toEqual([expect.objectContaining(express)]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
