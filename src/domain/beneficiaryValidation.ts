import { requirementText } from "./requirementContent";
import type { ResolvedFieldSurface } from './fieldSurfaces';
import { fieldValidationChecks } from '../utils/fieldValidation';
import { requirementValidationMessage } from './requirementValidations';

/** Contingent records require a Primary. Next also requires complete individual allocations. */
export function validateBeneficiaryRecords(rows: unknown[], individual: ResolvedFieldSurface, trust: ResolvedFieldSurface, stage: 'draft' | 'next' = 'draft'): string | undefined {
  const records: Record<string, unknown>[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return requirementValidationMessage("beneficiary-record-shape");
    const item = row as Record<string, unknown>;
    if (!['individual', 'trust'].includes(String(item.beneficiaryType)) || !['primary', 'contingent'].includes(String(item.designation))) return requirementValidationMessage("beneficiary-record-selectors");
    const surface = item.beneficiaryType === 'trust' ? trust : individual;
    for (const field of surface.mapping.fields) {
      const value = item[surface.mapping.fieldToKey[field.id]];
      const invalid = fieldValidationChecks(field).find(check => !check.validate(value));
      if (invalid) return invalid.message;
      if (field.options && value && !field.options.some(option => option.value === value)) return requirementValidationMessage("beneficiary-record-available-option", { label: field.label });
    }
    records.push(item);
  }
  if (!records.some(item => item.designation === 'primary')) {
    if (stage === 'next') return requirementValidationMessage('beneficiary-primary-required');
    if (records.length) return requirementValidationMessage('beneficiary-contingent-primary-required');
  }
  for (const designation of ['primary', 'contingent']) {
    const group = records.filter(item => item.designation === designation);
    const maxItems = group.some(item => item.beneficiaryType === "individual") ? individual.maxItems! : trust.maxItems!;
    if (group.length > maxItems) return requirementValidationMessage("beneficiary-record-capacity", { maximum: String(maxItems), designation: requirementText(`beneficiary.designation.${designation}`) });
    const trusts = group.filter(item => item.beneficiaryType === 'trust');
    if (trusts.length > 1 || trusts.length && group.length > 1) return requirementValidationMessage("beneficiary-type-exclusivity", { designation: requirementText(`beneficiary.designation.${designation}`) });
    const allocations = group.filter(item => item.beneficiaryType === 'individual').map(item => item[individual.mapping.fieldToKey['beneficiary-share']]);
    if (allocations.some(value => !/^\d{1,3}$/.test(String(value)))) return requirementValidationMessage('field-percent');
    const shares = allocations.map(Number);
    const total = shares.reduce((sum, share) => sum + share, 0);
    if (shares.some(share => !Number.isFinite(share) || share <= 0) || total > 100) return requirementValidationMessage("beneficiary-share-acceptance", { designation: requirementText(`beneficiary.designation.${designation}`) });
    if (stage === 'next' && shares.length > 0 && total !== 100) return requirementValidationMessage("beneficiary-individual-allocation-total", { designation: requirementText(`beneficiary.designation.${designation}`) });
  }
}
