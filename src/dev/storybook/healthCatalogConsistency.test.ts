import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { resolveCompiledPrototypeLibrary } from '../../domain/prototypeLibrary';
import type { SharedCatalog } from '../../persistence/sharedCatalog';
import fieldDetails from '../../../requirements/parked/field-details.json';
import abeProducts from '../../../requirements/parked/sites/abe/products.json';
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';

it('preserves the authored Critical Illness wording and ABE questionnaire assignment in the published catalog', () => {
  const catalog = readSharedCatalogFile() as SharedCatalog;
  const abe = resolveCompiledPrototypeLibrary(catalog.data, 'abe', 'storybook:health-catalog');
  const californiaQuestion = fieldDetails.fields.find(field => field.id === 'health-ci-q11-ca')!;
  expect(abe.fields.find(field => field.id === californiaQuestion.id)?.label).toBe(californiaQuestion.label);

  const assignment = abeProducts.catalog.configurationValues.find(row => row.key === '{{site}}.health-cir.source-questionnaire')!;
  expect(abe.site.configuration.healthQuestionnairePolicies.find(row => row.key === assignment.configurationKey)?.value)
    .toEqual(assignment.value);
  expect(abe.site.configuration.pages.find(page => page.key === 'health-cir')?.requirement).toBe('none');
});
