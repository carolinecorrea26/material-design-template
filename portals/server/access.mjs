import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import resume from '../../requirements/global/configurations/settings/resume.json' with { type: 'json' };
import { resumePolicy } from '../../src/domain/resumePolicy.mjs';
import { json, RequestError } from './http.mjs';
import { profileSummary } from './profiles.mjs';

const policy = resumePolicy(resume);
const sessionSeconds = 30 * 60;
const opaqueToken = () => randomBytes(24).toString('base64url');
const expiredLink = 'This link has expired or has already been used. Request a new link to continue.';
const expiredCode = 'Your verification session has ended. Request a new link to continue.';

export function createAccess(role, profiles, secret, now, findAdditionalProfile) {
  const links = new Map();
  const challenges = new Map();
  const requests = new Map();
  const cookieName = `portal_sandbox_${role}`;
  const proof = value => createHmac('sha256', secret).update(`${role}:${value}`).digest('base64url');

  function cookie(url, value, seconds) {
    const secure = url.protocol === 'https:' ? '; Secure' : '';
    return `${cookieName}=${value}; Path=/api/${role}; Max-Age=${seconds}; HttpOnly; SameSite=Lax${secure}`;
  }

  function getSession(request) {
    const token = request.headers.get('cookie')?.split(';').map(value => value.trim())
      .find(value => value.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
    const [id, expiresAt, signature, extra] = (token ?? '').split('.');
    if (!id || !signature || extra !== undefined || !(Number(expiresAt) > now())) return;
    const expected = Buffer.from(proof(`${id}.${expiresAt}`));
    const supplied = Buffer.from(signature);
    if (expected.length === supplied.length && timingSafeEqual(expected, supplied)) {
      return profiles.find(profile => profile.id === id) ?? findAdditionalProfile?.({ id });
    }
  }

  function sendCode(challenge, token) {
    if (challenge.expiresAt <= now()) throw new RequestError(expiredCode, 410);
    if (challenge.issued >= policy.codeIssueLimit) throw new RequestError('The code request limit has been reached. Request a new link.', 429);
    const previous = challenge.code;
    do {
      challenge.code = String(randomInt(100000, 1000000));
    } while (challenge.code === previous);
    challenge.issued += 1;
    challenge.codeExpiresAt = Math.min(now() + policy.codeValiditySeconds * 1000, challenge.expiresAt);
    return json({ challenge: token, code: challenge.code, expiresAt: challenge.codeExpiresAt, phoneEnding: challenge.profile.phone.slice(-4) });
  }

  function requestLink(body) {
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new RequestError('Enter a valid email address.');
    const expiresAt = now() + policy.linkValiditySeconds * 1000;
    const profile = profiles.find(item => item.email === email) ?? findAdditionalProfile?.({ email });
    if (!profile) return json({ email, expiresAt });

    const recent = (requests.get(profile.id) ?? []).filter(at => now() - at < policy.requestWindowSeconds * 1000);
    if (recent.length >= policy.requestLimit) throw new RequestError('You have requested several links. Try again later.', 429);
    requests.set(profile.id, [...recent, now()]);
    for (const [token, link] of links) if (link.profile.id === profile.id || link.expiresAt <= now()) links.delete(token);
    const token = opaqueToken();
    links.set(token, { profile, expiresAt });
    return json({ email, expiresAt, link: token });
  }

  function openLink(body) {
    const incoming = links.get(body?.link);
    if (!incoming || incoming.expiresAt <= now()) throw new RequestError(expiredLink, 410);
    if (body.method !== 'text' && body.method !== 'call') throw new RequestError('Choose how to receive your code.');
    links.delete(body.link);
    for (const [token, challenge] of challenges) {
      if (challenge.profile.id === incoming.profile.id || challenge.expiresAt <= now()) challenges.delete(token);
    }
    const token = opaqueToken();
    const challenge = { profile: incoming.profile, expiresAt: now() + policy.mfaValiditySeconds * 1000, issued: 0, attempts: 0 };
    challenges.set(token, challenge);
    return sendCode(challenge, token);
  }

  function verify(body, url) {
    const token = body?.challenge;
    const challenge = challenges.get(token);
    if (!challenge || challenge.expiresAt <= now()) throw new RequestError(expiredCode, 410);
    if (challenge.codeExpiresAt <= now()) throw new RequestError('The code expired. Request another code.');
    if (typeof body.code !== 'string' || !/^\d{6}$/.test(body.code)) throw new RequestError('Enter the six-digit verification code.');
    if (body.code !== challenge.code) {
      challenge.attempts += 1;
      if (challenge.attempts >= policy.codeAttemptLimit) {
        challenges.delete(token);
        throw new RequestError('Too many incorrect codes. Request a new link to continue.', 410);
      }
      throw new RequestError('The verification code is incorrect. Please try again.');
    }

    challenges.delete(token);
    const value = `${challenge.profile.id}.${now() + sessionSeconds * 1000}`;
    return json({}, 200, { 'Set-Cookie': cookie(url, `${value}.${proof(value)}`, sessionSeconds) });
  }

  return {
    getSession,
    handle(action, method, body, url) {
      if (method === 'GET' && action === 'demo-accounts') return json(profiles.map(profileSummary));
      if (method !== 'POST') return;
      if (action === 'sign-out') return json({}, 200, { 'Set-Cookie': cookie(url, '', 0) });
      if (action === 'request-link') return requestLink(body);
      if (action === 'open-link') return openLink(body);
      if (action === 'verify') return verify(body, url);
      if (action === 'resend-code') {
        const challenge = challenges.get(body?.challenge);
        if (!challenge) throw new RequestError(expiredCode, 410);
        return sendCode(challenge, body.challenge);
      }
    },
  };
}
