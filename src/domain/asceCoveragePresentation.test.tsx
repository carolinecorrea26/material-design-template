import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { resolvePrototypeLibrary } from './prototypeLibrary';
import { buildGlobalTemplate } from '../dev/storybook/globalTemplate';
import { configurationRows } from '../pages/admin/library/configurationRows';
import { projectLibraryCatalog } from '../services/libraryCatalogService';
import { confirmedRequirementBehaviors } from './requirementBehaviors';
import { readSharedCatalogFile } from '../test/sharedCatalogFile';

const catalog = { ...readSharedCatalogFile(), siteScope: ['asce'] };
it('exposes the shared support and shell contracts in the Library', () => {
  const rules = confirmedRequirementBehaviors(['receipt']);
  expect(rules.find(rule => rule.id === 'support-and-tpa-phone-profiles')?.pages).toEqual(['receipt']);
  expect(rules.find(rule => rule.id === 'application-shell-feedback-and-navigation')?.pages).toEqual(['receipt']);
});
it('projects the application Coverage notices for the assigned ASCE term products', () => {
  const prototype = resolvePrototypeLibrary(catalog.data, 'asce', 'asce-product-copy');
  const story = buildGlobalTemplate(catalog, 'multipleTerms');
  const library = projectLibraryCatalog(catalog);
  for (const scope of ['all', 'asce']) {
    const rows = configurationRows(library, scope);
    for (const key of ['requirements:product-description-notices', 'requirements:product-applicant-notes']) expect(rows.find(row => row.key === key)?.scope).toBe('Global template');
    if (scope === 'asce') expect(rows.find(row => row.key === 'requirements:product-description-notices')?.values).toContain('If you are already insured');
  }
  for (const model of [prototype, story]) {
    expect(model.products.filter(product => product.underwritingType === 'QD').map(product => product.id).sort()).toEqual(['li-10yr', 'li-20yr', 'li-term']);
    expect(model.client.coverages.additionalCoverageWarning).toBe('applyForAdditional');
    expect(model.products.find(product => product.id === 'li-add')?.name).toBe('High-Limit Accident Insurance');
    expect(model.products.find(product => product.id === 'li-term')?.description).toContain('The simple, economical way');
    for (const key of ['li-term', 'li-10yr', 'li-20yr', 'li-add']) expect(model.products.find(product => product.id === key)?.applicantNotes?.spouse).toBe('Spouse benefit amount may not exceed the member benefit amount (whether already insured or applying now).');
    for (const key of ['li-10yr', 'li-20yr']) expect(model.products.find(product => product.id === key)?.descriptionNotice).toContain('If you are already insured');
  }
}, 60_000);
