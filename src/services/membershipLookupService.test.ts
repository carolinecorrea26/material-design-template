import { afterEach, expect, it, vi } from 'vitest';
import { prepareMockMembershipHandoff } from './membershipLookupService';

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it('carries the matched Student GI ME number into the AMAI handoff and replaces it after an identity change', async () => {
  vi.stubEnv('VITE_MOCK_PLATFORM_ENABLED', '');
  const applicant = { 'first-name': 'Taylor', 'last-name': 'Morgan', 'birth-date': '1980-05-04' };
  const prepare = (values: Record<string, unknown>) => prepareMockMembershipHandoff('ama-gi', 'AMAI', values);
  expect(await prepare({ ...applicant, 'birth-date': '' })).toEqual({});
  const first = await prepare(applicant);
  const number = JSON.parse(first.membershipLookupResult!).medicalEducationNumber;
  expect(number).toMatch(/^MOCK-ME-\d{10}$/);
  expect(first.mockMembershipHandoff).toEqual({ recipient: 'AMAI', medicalEducationNumber: number });
  const resumed = { ...applicant, ...first };
  expect(await prepare(resumed)).toEqual(first);
  expect((await prepare({ ...resumed, 'birth-date': '1980-05-05' })).mockMembershipHandoff).not.toEqual(first.mockMembershipHandoff);
  const missing = await prepare({ ...resumed, 'first-name': 'No', 'last-name': 'Match' });
  expect(missing.mockMembershipHandoff).toBe('');
  expect(JSON.parse(missing.membershipLookupResult!).status).toBe('not-found');
  expect(await prepare({ ...resumed, 'birth-date': '' })).toEqual({ membershipLookupResult: '', mockMembershipHandoff: '' });
});

it('leaves service failures retryable', async () => {
  vi.stubEnv('VITE_MOCK_PLATFORM_ENABLED', 'true');
  const identity = { 'first-name': 'Taylor', 'last-name': 'Morgan', 'birth-date': '1980-05-04' };
  const fetch = vi.fn().mockRejectedValue(new Error('Unavailable'));
  vi.stubGlobal('fetch', fetch);
  await expect(prepareMockMembershipHandoff('ama-gi', 'AMAI', identity)).rejects.toThrow('Unavailable');
  expect(fetch).toHaveBeenCalledWith('/api/mock/membership/ama-lookup', expect.objectContaining({
    body: JSON.stringify({ siteKey: 'ama-gi', firstName: 'Taylor', lastName: 'Morgan', birthDate: '1980-05-04' }),
  }));
});
