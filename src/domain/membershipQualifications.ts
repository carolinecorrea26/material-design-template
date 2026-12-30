import membership from '../../requirements/global/pages/definitions/membership.json';
import type { MembershipFollowUpPresentation } from './membershipFollowUpPresentation';
import fieldDetails from '../../requirements/global/fields/definitions/membership/federal-employment.json';
import { requirementText } from './requirementContent';
import type { FieldOption } from './fields';

/** Reusable qualification definitions. A Site opts into the shared field and
 * condition through stored placements; these choices are not a global default. */
export const waepaQualifications = fieldDetails.fields.find(field => field.id === 'waepa-attestation')!.options as FieldOption[];

export const associateQualificationValues = waepaQualifications.filter(option => option.value.endsWith("-associate")).map(option => option.value);

export function associatedMemberNotice(qualification: unknown, associationName = "WAEPA"): string | undefined {
  const presentation = membership.definition.membershipFollowUp as MembershipFollowUpPresentation;
  for (const layout of presentation.layouts) for (const row of layout.rows) {
    const key = row.notice?.content[String(qualification ?? '')];
    if (key) return requirementText(key, { associationName });
  }
  return undefined;
}
