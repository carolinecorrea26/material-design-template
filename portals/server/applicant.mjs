import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { findAccount, findApplication, listApplications, sampleAccounts } from './applications.mjs';

const cookieName = 'portal_sandbox_applicant';
const challengeSeconds = 5 * 60;
const sessionSeconds = 30 * 60;

function json(data, status = 200, headers) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', ...headers },
  });
}

export function createApplicantHandler(secret, now = Date.now) {
  const signature = value => createHmac('sha256', secret).update(value).digest('base64url');

  function issue(purpose, claims, seconds) {
    const payload = Buffer.from(JSON.stringify({
      ...claims, purpose, expiresAt: now() + seconds * 1000,
    })).toString('base64url');
    return `${payload}.${signature(payload)}`;
  }

  function read(token, purpose) {
    const [payload, proof, extra] = (token ?? '').split('.');
    if (!payload || !proof || extra !== undefined) return;
    const expected = Buffer.from(signature(payload));
    const actual = Buffer.from(proof);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return;
    try {
      const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
      if (claims.purpose === purpose && claims.expiresAt > now()) return claims;
    } catch {
      return;
    }
  }

  return async request => {
    if (!secret) return json({ message: 'Applicant sign-in is temporarily unavailable.' }, 503);
    const url = new URL(request.url);
    const action = url.pathname.split('/').at(-1);
    if (request.method === 'POST' && request.headers.get('origin') && request.headers.get('origin') !== url.origin) {
      return json({ message: 'This request could not be verified.' }, 403);
    }

    const cookie = (value, seconds) => `${cookieName}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; SameSite=Lax${url.protocol === 'https:' ? '; Secure' : ''}`;
    if (request.method === 'GET' && action === 'demo-accounts') return json(sampleAccounts());
    if (request.method === 'POST' && action === 'sign-out') {
      return json({}, 200, { 'Set-Cookie': cookie('', 0) });
    }
    if (request.method === 'POST' && (action === 'challenge' || action === 'verify')) {
      const body = await request.json().catch(() => null);
      if (!body) return json({ message: 'Check your details and try again.' }, 400);
      if (action === 'challenge') {
        const { email, phone } = body;
        if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || typeof phone !== 'string' || !/^1?\d{10}$/.test(phone.replace(/\D/g, ''))) {
          return json({ message: 'Enter a valid email address and phone number.' }, 400);
        }
        const account = findAccount(email, phone);
        const code = String(randomInt(100000, 1000000));
        const nonce = randomBytes(16).toString('hex');
        const challenge = issue('challenge', {
          accountId: account?.id, nonce, codeProof: signature(`${nonce}:${code}`),
        }, challengeSeconds);
        // This sandbox presents the simulated delivery in the browser. It sends no mail or SMS.
        return json({ challenge, demoCode: code });
      }

      const claims = typeof body.challenge === 'string' ? read(body.challenge, 'challenge') : undefined;
      if (!claims?.accountId || typeof body.code !== 'string' || !/^\d{6}$/.test(body.code) || signature(`${claims.nonce}:${body.code}`) !== claims.codeProof) {
        return json({ message: 'The code or sign-in details could not be verified. Check your details or request a new code.' }, 400);
      }
      const token = issue('session', { accountId: claims.accountId }, sessionSeconds);
      return json({}, 200, { 'Set-Cookie': cookie(token, sessionSeconds) });
    }

    const token = request.headers.get('cookie')?.split(';').map(value => value.trim())
      .find(value => value.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
    const session = read(token, 'session');
    if (!session) return json({ message: 'Sign in to view your applications.' }, 401);

    if (request.method === 'GET' && action === 'applications') return json(listApplications(session.accountId));
    if (request.method === 'GET' && action === 'application') {
      const record = findApplication(session.accountId, url.searchParams.get('reference'));
      if (record) return json(record);
    }
    return json({ message: 'Application unavailable.' }, 404);
  };
}
