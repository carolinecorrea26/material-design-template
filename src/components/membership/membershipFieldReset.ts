import type { UseFormSetValue } from "react-hook-form";
export type MembershipSetValue = UseFormSetValue<Record<string, string | boolean | string[]>>;

const clearFieldOptions = { shouldDirty: true, shouldTouch: false, shouldValidate: false };

export function clearFields(setValue: MembershipSetValue, fieldIds: string[]) {
  fieldIds.forEach(fieldId => setValue(fieldId, "", clearFieldOptions));
}

export function clearMembershipFollowUps(setValue: MembershipSetValue, values: Record<string, '' | false> = {}) {
  for (const [field, value] of Object.entries(values)) setValue(field, value, clearFieldOptions);
}
