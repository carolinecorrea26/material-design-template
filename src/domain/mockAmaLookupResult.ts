import type { MembershipLookupResult } from './membershipLookup';

export async function mockAmaLookupResult(identity: MembershipLookupResult['identity']): Promise<MembershipLookupResult> {
  const first = identity.firstName.toLowerCase();
  const last = identity.lastName.toLowerCase();
  if (first === 'service' && last === 'error') throw new Error('Mock lookup is temporarily unavailable. Please retry.');
  const common = { mode: 'mock', provider: 'ama-mock', identity } as const;
  if (first === 'no' && last === 'match') return { ...common, status: 'not-found', medicalEducationNumber: null, isMember: false };
  const bytes = new TextEncoder().encode(JSON.stringify([first, last, identity.birthDate]));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const prefix = Array.from(digest.subarray(0, 6), byte => byte.toString(16).padStart(2, '0')).join('');
  const number = String(parseInt(prefix, 16) % 10000000000).padStart(10, '0');
  return { ...common, status: 'matched', medicalEducationNumber: `MOCK-ME-${number}`, isMember: first !== 'nonmember' };
}
