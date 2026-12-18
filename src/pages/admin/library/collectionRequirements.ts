import beneficiary from '../../../../requirements/mappings/requirements/beneficiary.json';
import payment from '../../../../requirements/mappings/requirements/payment.json';

export const collectionRequirements = {
  payment: { name: 'Payment', view: 'submission', mapping: payment },
  beneficiary: { name: 'Beneficiary', view: 'application-details', mapping: beneficiary },
};

export type CollectionPage = keyof typeof collectionRequirements;
export const isCollectionPage = (page: string): page is CollectionPage => Object.hasOwn(collectionRequirements, page);
