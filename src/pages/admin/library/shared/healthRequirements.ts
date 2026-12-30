import { coverageUnlocksPage, libraryFlowContext } from '../../../../config/flowGates';
import type { CoverageDefinition } from '../../../../config/coverages/types';
import { healthRoutingRows } from '../../../../content/docs/flows/healthRouting';
import { isHealthQuestionnairePolicy } from '../../../../domain/configuredHealthQuestionnaire';
import { freshStartSource } from '../../../../domain/freshStartCatalog';
import type { PrototypeLibrary } from '../../../../domain/prototypeLibrary';

export const defaultHealthPages = ['health-si', 'health-tele', 'health-di-supp'] as const;
export const portalHealthPages = [...defaultHealthPages, 'health-cir'] as const;
export type PortalHealthPage = typeof portalHealthPages[number];
type HealthPage = PortalHealthPage | 'health-qd';
const healthPages = healthRoutingRows.map(row => row.pageId as HealthPage);
export const healthValidationKey = 'health-underwriting';
export const healthDetailLimitKey = 'health-detail-record-limits';
export const healthHandoffPath = 'prototypeHandoffs';
export const isHealthPage = (page: string) => healthPages.some(key => key === page);
export const isHealthValidationPage = (page: string) => page === healthValidationKey || isHealthPage(page);
export const healthPageLabel = (page: string) => healthRoutingRows.find(row => row.pageId === page)?.pageLabel ?? page;

const { pages } = freshStartSource();
export const authoredHealthDetailSurfaces = defaultHealthPages.flatMap(page =>
  Object.entries(pages[page].surfaces ?? {}).map(([key, surface]) => ({ key, page, definition: surface.definition! })));

export function productHealthRoutes(library: PrototypeLibrary, product: CoverageDefinition) {
  const context = libraryFlowContext(library);
  return product.applicants.filter(applicant => applicant !== 'child').map(applicant => ({
    applicant,
    destinations: healthPages.filter(page => coverageUnlocksPage(page, { ...product, applicants: [applicant] }, context)),
  }));
}

export function effectiveHealthPages(library?: PrototypeLibrary): ReadonlySet<string> {
  return new Set(library
    ? library.products.flatMap(product => productHealthRoutes(library, product).flatMap(route => route.destinations))
    : healthPages);
}

export function siteHealthQuestionnaires(library: PrototypeLibrary, page: string) {
  return library.site.configuration.healthQuestionnairePolicies.flatMap(row => {
    const policy = row.value;
    if (!isHealthQuestionnairePolicy(policy) || policy.pageId !== page) return [];
    const rider = policy.whenRider;
    const active = (policy.applicability === 'site' || policy.associationKeys.some(key => library.site.enabledAssociationKeys.includes(key))) &&
      (!policy.whenProducts || policy.whenProducts.some(key => library.products.some(product => product.id === key))) &&
      (!rider || library.products.some(product => product.id === rider.productKey && product.riders?.some(option => option.id === rider.riderId)));
    return [{ ...row, policy, active }];
  });
}
