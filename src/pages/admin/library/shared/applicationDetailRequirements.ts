import profile from '../../../../../requirements/global/rules/applicability/profile.json';
import contact from '../../../../../requirements/global/rules/applicability/contact.json';
import profilePage from '../../../../../requirements/global/pages/definitions/profile.json';
import bindings from '../../../../../requirements/global/configurations/bindings.json';
import { isFinancialQuestionnairePolicy, requiresFinancialQuestionnaire } from '../../../../domain/financialQuestionnaire';
import type { PrototypeLibrary } from '../../../../domain/prototypeLibrary';

export const profileDisabilityCollections = Object.keys(profilePage.collections) as (keyof typeof profilePage.collections)[];
export const disabilityCompanyDefinition = profilePage.surfaces.disabilityCompany.definition;
export const disabilityCollectionPath = 'fieldCollections';
export const profileDisabilityCapacityKey = 'profile-disability-company-limits';
export const financialCalculationsPath = 'applicantExperience.profile.financialCalculations';
export const lifeReplacementNoticePath = 'applicantExperience.profile.lifeReplacementNotice';
export const profileConfigurationPaths = [
  ...profile.configurations.map(id => bindings[id as keyof typeof bindings]),
  lifeReplacementNoticePath, financialCalculationsPath, disabilityCollectionPath,
];
export const contactConfigurationPaths = contact.configurations.map(id => bindings[id as keyof typeof bindings]);
export const isApplicationDetailPage = (page: string): page is 'profile' | 'contact' => page === 'profile' || page === 'contact';
export const profileFieldValidationTriggers = profile.validations
  .filter(binding => binding.validation === 'repeated-entry-values' ||
    binding.validation === 'field-definition-checks' && binding.scope === 'registered-fields').map(binding => binding.trigger);

export function profileCarrierParticipants(library?: PrototypeLibrary) {
  const fields = library?.site.configuration.pages.find(page => page.key === 'profile')?.fields;
  return profileDisabilityCollections.flatMap(key => {
    const group = profilePage.collections[key].libraryGroup;
    const person = group.applicant === 'self' ? 'member' : 'spouse';
    if (library && (library.client.applicantExperience?.otherCoverageInformation === false ||
      !fields?.some(field => field.key === group.afterFieldKey && field.included) ||
      !library.products.some(product => product.categoryId === 'DI' && product.applicants.includes(person)))) return [];
    return [{ key, person }];
  });
}

export function profileFinancialOffering(library: PrototypeLibrary) {
  const { configuration } = library.site;
  const assignment = configuration.financialQuestionnairePolicies[0];
  const policy = isFinancialQuestionnairePolicy(assignment?.value) ? assignment.value : undefined;
  const feature = configuration.features.find(row => row.key === 'feature-financial-questionnaire');
  const memberProducts = new Set(library.products.filter(product => product.applicants.includes('member')).map(product => product.id));
  const questionSets = configuration.products.filter(product => memberProducts.has(product.productKey) &&
    requiresFinancialQuestionnaire([product], new Set([product.productKey])));
  const disabled = feature?.enabled === false || policy?.enabled === false;
  const available = !disabled && (policy
    ? policy.rules.some(rule => rule.productKeys.some(key => memberProducts.has(key)))
    : questionSets.length > 0);
  return { assignment, policy, feature, questionSets, disabled, available };
}
