import { mockRequest } from '../mock/client';
import { currentMembershipLookup, membershipLookupIdentity, type MembershipLookupResult } from '../domain/membershipLookup';
import { mockAmaLookupResult } from '../domain/mockAmaLookupResult';
import { isTutorialPreviewLocation } from '../domain/tutorialPreviewLocation';

export const lookupMockMembership = (siteKey: string, identity: MembershipLookupResult['identity']) =>
  mockRequest<MembershipLookupResult>('/membership/ama-lookup', { siteKey, ...identity });

export async function prepareMockMembershipHandoff(siteKey: string, recipient: string, values: Record<string, unknown>) {
  const identity = membershipLookupIdentity(values);
  if (!identity.firstName || !identity.lastName || !identity.birthDate) {
    return values.membershipLookupResult || values.mockMembershipHandoff
      ? { membershipLookupResult: '', mockMembershipHandoff: '' } : {};
  }
  const result = currentMembershipLookup(values) ?? (import.meta.env.VITE_MOCK_PLATFORM_ENABLED && !isTutorialPreviewLocation(window.location)
    ? await lookupMockMembership(siteKey, identity) : await mockAmaLookupResult(identity));
  return {
    membershipLookupResult: JSON.stringify(result),
    mockMembershipHandoff: result.medicalEducationNumber ? { recipient, medicalEducationNumber: result.medicalEducationNumber } : '',
  };
}
