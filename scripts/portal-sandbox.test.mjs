// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createApplicantHandler } from '../portals/server/applicant.mjs';

const origin = 'https://portals.example.test';
const jordan = { email: ' Jordan@Example.test ', phone: '+1 (202) 555-0104' };
const alex = { email: 'alex@example.test', phone: '2025550116' };

function send(handle, action, { body, cookie, requestOrigin } = {}) {
  return handle(new Request(`${origin}/api/applicant/${action}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(requestOrigin ? { Origin: requestOrigin } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }));
}

async function signIn(handle, account) {
  const requested = await send(handle, 'challenge', { body: account });
  const { challenge, demoCode } = await requested.json();
  const response = await send(handle, 'verify', { body: { challenge, code: demoCode } });
  expect(response.status).toBe(200);
  expect(response.headers.get('set-cookie')).toContain('HttpOnly; SameSite=Lax; Secure');
  return response.headers.get('set-cookie').split(';')[0];
}

describe('applicant sandbox', () => {
  it('lists all of the signed-in applicant’s submissions newest first and scopes each snapshot', async () => {
    const handle = createApplicantHandler('test-key');
    expect((await send(handle, 'applications')).status).toBe(401);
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
    expect(first.snapshot[1].rows).toContainEqual(['Coverage amount', '$250,000']);
    expect(second.snapshot[1].rows).toContainEqual(['Coverage amount', '$4,000 per month']);
    expect((await send(handle, 'application?reference=APP-1006', { cookie })).status).toBe(404);
    const otherCookie = await signIn(handle, alex);
    expect((await send(handle, 'application?reference=APP-1048', { cookie: otherCookie })).status).toBe(404);
  });

  it('requires a verified account and rejects an expired challenge and tampered session', async () => {
    let now = Date.now();
    const handle = createApplicantHandler('test-key', () => now);
    const unrecognized = await (await send(handle, 'challenge', {
      body: { ...jordan, phone: alex.phone },
    })).json();
    expect((await send(handle, 'verify', { body: { challenge: unrecognized.challenge, code: unrecognized.demoCode } })).status).toBe(400);

    const verified = await (await send(handle, 'challenge', { body: jordan })).json();
    const wrongCode = verified.demoCode === '100000' ? '100001' : '100000';
    expect((await send(handle, 'verify', { body: { challenge: verified.challenge, code: wrongCode } })).status).toBe(400);
    now += 5 * 60 * 1000;
    expect((await send(handle, 'verify', { body: { challenge: verified.challenge, code: verified.demoCode } })).status).toBe(400);

    const cookie = await signIn(handle, jordan);
    expect((await send(handle, 'applications', { cookie: `${cookie}bad` })).status).toBe(401);
    expect((await send(handle, 'sign-out', { body: {}, cookie })).headers.get('set-cookie')).toContain('Max-Age=0');
    expect((await send(handle, 'challenge', { body: jordan, requestOrigin: 'https://other.example.test' })).status).toBe(403);
  });
});
