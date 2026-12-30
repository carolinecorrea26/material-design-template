import { addressFieldNames } from '../../../../components/forms/AddressFields';
import { contactEmployerCoverageCategories, filterEligibleStateOptions, isContactFieldAvailable, showContactBusinessSection } from '../../../../domain/applicantExperience';
import { resolveFieldDefinitionOwnership, resolveSharedFieldDefinition } from '../../../../domain/fieldDefinitionOwnership';
import type { PrototypeLibrary } from '../../../../domain/prototypeLibrary';
import type { LibraryCatalog } from '../../../../services/libraryCatalogService';
import { fieldValidationChecks } from '../../../../utils/fieldValidation';
import { disabilityCompanyDefinition, profileCarrierParticipants, profileFieldValidationTriggers, profileFinancialOffering } from '../shared/applicationDetailRequirements';
import { libraryApplicantText } from '../shared/libraryApplicants';
import type { StoredFieldRow } from '../shared/storedLibraryModel';
import type { ValidationRow } from './ValidationLibrary';

const carrierFields = new Set<string>(disabilityCompanyDefinition.fields.map(field => field.fieldKey));
const businessAddressFields = new Set(addressFieldNames.map(field => `business-${field}`));
export const isProfileCarrierField = (page: string, field: string) => page === 'profile' && carrierFields.has(field);

export function applicationDetailFieldContext(
  page: 'profile' | 'contact', field: StoredFieldRow['definition'], section: string, library?: PrototypeLibrary,
) {
  const experience = library?.client.applicantExperience;
  const products = library?.products;
  const person = field.id.startsWith('spouse-') || section === 'contactSpouse' ? 'Spouse' : 'Member';
  if (page === 'contact') {
    const productKeys = products?.map(product => product.id) ?? [];
    const employer = products?.some(product => contactEmployerCoverageCategories.includes(product.categoryId)) ?? true;
    if (library && (!isContactFieldAvailable(experience, field.id, productKeys) || person === 'Spouse' &&
      !products?.some(product => product.applicants.includes('spouse')))) return;
    const business = field.id.startsWith('business-');
    const address = businessAddressFields.has(field.id);
    const automatic = !library || showContactBusinessSection(experience, employer, undefined, productKeys);
    const correspondence = !library || products?.some(product => {
      const keys = [product.id];
      const hasEmployer = contactEmployerCoverageCategories.includes(product.categoryId);
      return showContactBusinessSection(experience, hasEmployer, 'business', keys) &&
        !showContactBusinessSection(experience, hasEmployer, undefined, keys);
    });
    if (business && ((!automatic && !correspondence) || !address && !employer)) return;
    const businessEntry = [automatic ? 'an eligible election' : '', correspondence ? 'Business correspondence' : ''].filter(Boolean).join(' or ');
    const when = field.id === 'correspondence-to' ? 'When the effective Site shows the correspondence choice'
      : address ? `When ${businessEntry} opens the business address and it is editable`
        : business ? (field.id === 'business-phone' || field.id === 'business-phone-type'
          ? 'When Disability or Office Overhead opens employer details and Same as home is clear'
          : 'When the visible business section collects employer details for Disability or Office Overhead')
          : person === 'Spouse' ? 'When the spouse is selected and has an active election' : 'On every application, including dependent-only coverage';
    return { field: filterEligibleStateOptions(field, experience), label: `Contact · ${person}`, when };
  }
  const physician = section.endsWith('Physician');
  const financial = section === 'profileFinancialQuestionnaireSelf';
  const otherCoverage = section === 'profileFinancialSelf' || section === 'profileFinancialSpouse';
  const applicant = person === 'Spouse' ? 'spouse' : 'member';
  const variants = field.underwritingVariants;
  if (library && (physician && experience?.physicianInformation === false || otherCoverage && experience?.otherCoverageInformation === false ||
    financial && !profileFinancialOffering(library).available || !products?.some(product => product.applicants.includes(applicant) &&
    (!field.coverageCategories || field.coverageCategories.includes(product.categoryId))))) return;
  const exceptions = field.optionalForProducts?.map(key => products?.find(product => product.id === key)?.name ?? key);
  const when = [
    financial ? 'When the effective financial questionnaire is enabled and member elections qualify'
      : physician ? 'When Physician information is enabled and this adult applies'
        : otherCoverage ? 'When Other coverage is enabled and this adult elects the applicable coverage'
          : 'When this adult applies',
    variants?.default?.hidden && variants.QD ? 'after a Quick Decision underwriting outcome' : '',
    field.coverageCategories?.length ? `for ${field.coverageCategories.join(' or ')}` : '',
    exceptions?.length ? `Optional when all elected products for this adult are among ${exceptions.join(', ')}.` : '',
  ].filter(Boolean).join(' · ');
  return { field, label: `Profile · ${person}`, when };
}

/** Both adults use the same Company fields. Each participating adult keeps their own records. */
export function profileCarrierValidationRows(data: LibraryCatalog['data'], library?: PrototypeLibrary): ValidationRow[] {
  const ownership = resolveFieldDefinitionOwnership(data);
  const buckets = new Map<string, { row: ValidationRow; people: string[] }>();
  for (const { key, person } of profileCarrierParticipants(library)) {
    const fields = library?.fieldCollections[key].mapping.fields ?? disabilityCompanyDefinition.fields.map(({ fieldKey }) =>
      resolveSharedFieldDefinition(data.fields.find(field => field.key === fieldKey)!, data.validationRules, ownership).definition);
    for (const field of fields) for (const check of fieldValidationChecks(field)) {
      const id = `profile:carrier:${field.id}:${check.rule}:${check.message}`;
      const entry = buckets.get(id) ?? {
        row: { id, page: 'profile', pageLabel: 'Profile · Carrier record', field: field.id, label: field.label, level: 'Field',
          required: !!field.required, rule: check.rule, message: check.message, triggers: profileFieldValidationTriggers, when: '' },
        people: [],
      };
      entry.people.push(libraryApplicantText(person));
      buckets.set(id, entry);
    }
  }
  return [...buckets.values()].map(({ row, people }) =>
    ({ ...row, when: `${people.join(' and ')} · When this applicant declares existing Disability coverage` }));
}
