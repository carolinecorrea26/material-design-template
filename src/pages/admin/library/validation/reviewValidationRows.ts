import reviewPage from '../../../../../requirements/global/pages/definitions/review.json';
import reviewMapping from '../../../../../requirements/global/rules/applicability/review.json';
import { resolveFieldDefinitionOwnership, resolveSharedFieldDefinition } from '../../../../domain/fieldDefinitionOwnership';
import type { EffectiveSite } from '../../../../domain/effectiveSite';
import type { ReviewBlock } from '../../../../domain/reviewPolicy';
import type { LibraryCatalog } from '../../../../services/libraryCatalogService';
import { fieldValidationChecks } from '../../../../utils/fieldValidation';
import { humanize } from '../shared/libraryRecordColumns';
import { libraryApplicantText } from '../shared/libraryApplicants';
import { reviewPolicyAssignment } from '../shared/submissionRequirements';
import type { ValidationRow } from './ValidationLibrary';

const next = reviewMapping.validations.find(binding => binding.validation === 'field-definition-checks')!.trigger;
const acknowledgementSurfaces = ['reviewAcknowledgements', 'reviewSpouseAcknowledgement'] as const;

export function reviewBlockConditions(block: ReviewBlock, product: (key: string) => string, association: (key: string) => string) {
  const when = block.when;
  if (!when) return '';
  return [
    when.applicant && libraryApplicantText(when.applicant), when.jurisdictions?.join(', '), when.associationKeys?.map(association).join(', '),
    when.products?.map(product).join(', '), when.categories?.join(', '), when.modes?.map(humanize).join(', '),
    when.underwritingFlag && 'Product-based underwriting flag', when.healthQuestions && 'Participating Health questions',
  ].filter(Boolean).join(' · ');
}

/** Project possible placements of the same acknowledgement and legal field checks. */
export function reviewFieldValidationRows(data: LibraryCatalog['data'], site?: EffectiveSite): ValidationRow[] {
  const ownership = resolveFieldDefinitionOwnership(data);
  const fieldsFor = (key: keyof typeof reviewPage.surfaces) => site?.fieldSurfaces?.[key]?.mapping.fields ??
    reviewPage.surfaces[key].definition.fields.map(({ fieldKey }) =>
      resolveSharedFieldDefinition(data.fields.find(field => field.key === fieldKey)!, data.validationRules, ownership).definition);
  const { policy } = reviewPolicyAssignment(data, site);
  const productName = (key: string) => String(site?.configuration.products.find(product => product.productKey === key)?.presentation.find(row => row.key === 'name')?.value
    ?? data.products.find(product => product.key === key)?.definition.name ?? key);
  const associationName = (key: string) => data.associations.find(row => row.key === key)?.definition.name ?? key;
  const rows = new Map<string, { row: ValidationRow; fieldKeys: Set<string>; placements: Set<string> }>();
  const acknowledgementUses = acknowledgementSurfaces.flatMap(key => {
    const spouse = key === 'reviewSpouseAcknowledgement';
    if (spouse && site && !site.products.some(product => product.applicants.some(applicant => applicant.applicantKey === 'spouse'))) return [];
    return fieldsFor(key).map(field => ({
      field, definition: 'review-consent',
      placement: spouse ? 'Spouse · When the spouse has a participating election' : 'Member · On every Review, including dependent-only coverage',
    }));
  });
  const legalUses = fieldsFor('reviewPolicyFields').flatMap(field => {
    if (!site) return [{ field, definition: field.id, placement: 'When the effective Review policy activates a legal block using this field' }];
    return (policy?.blocks ?? []).filter(block => {
      const { associationKeys, products } = block.when ?? {};
      return block.fields.some(key => key === field.id) &&
        (!associationKeys || associationKeys.some(key => site.enabledAssociationKeys.includes(key))) &&
        (!products || site.products.some(product => products.includes(product.productKey)));
    }).map(block => ({
      field, definition: field.id, placement: [block.title, reviewBlockConditions(block, productName, associationName)].filter(Boolean).join(' · '),
    }));
  });
  for (const { field, definition, placement } of [...acknowledgementUses, ...legalUses]) {
    for (const check of fieldValidationChecks(field)) {
      const identity = JSON.stringify([definition, check.rule, check.message, !!field.required]);
      const entry = rows.get(identity) ?? {
        row: { id: `review:field:${identity}`, page: 'review', field: field.id, label: field.label, level: 'Field', rule: check.rule,
          when: '', required: !!field.required, message: check.message, triggers: [next] },
        fieldKeys: new Set<string>(), placements: new Set<string>(),
      };
      entry.fieldKeys.add(field.id);
      entry.placements.add(placement);
      rows.set(identity, entry);
    }
  }
  return [...rows.values()].map(({ row, fieldKeys, placements }) =>
    ({ ...row, fieldAliases: [...fieldKeys], when: [...placements].join('\n') }));
}
