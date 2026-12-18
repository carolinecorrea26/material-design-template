import { expect, it } from 'vitest';
import { riderDescription } from './riderDescription';
import { validateProductCatalog } from './requirementProductCatalog.mjs';
import { journeyLibrary } from '../migration/freshStartJourneyFixtures';
import products from '../../requirements/global/products.json';

it('uses the effective CIR threshold for each applicant and Site', () => {
  const cir = (site: string, product: string) => journeyLibrary(site).products.find(row => row.id === product)!.riders!.find(rider => rider.id === 'cir')!;
  const asce = cir('asce', 'li-term');
  const waepa = cir('waepa', 'li-group-term');
  const abe = cir('abe', 'li-term');
  const memberNote = 'The Chronic Illness Rider starts with a life coverage amount of $100,000.';
  const spouseNote = 'The Chronic Illness Rider starts with a life coverage amount of $50,000.';
  expect(riderDescription(asce, 'member')).toBe(memberNote);
  expect(riderDescription(asce, 'spouse')).toBe(spouseNote);
  expect(riderDescription({ ...asce, dependentApplicant: 'spouse' }, 'member')).toBe(spouseNote);
  expect(riderDescription(waepa, 'member')).toBe(spouseNote);
  expect(riderDescription(abe, 'member')).toBe(abe.description);
});
it('rejects unsupported applicants or empty scoped wording in source definitions', () => {
  const changed = structuredClone(products);
  Object.assign(changed.catalog.riders[0].definition, { applicantDescriptions: { invalid: 'Unsupported' } });
  expect(() => validateProductCatalog(changed.catalog, 'global')).toThrow('Invalid rider applicant descriptions');
});
