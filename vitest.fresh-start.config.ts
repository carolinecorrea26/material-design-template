import { defineConfig } from 'vitest/config';
import prototype from './vitest.config';

// Select only the ownership, inheritance and enrollment cases.
export default defineConfig({
  ...prototype,
  test: {
    ...prototype.test,
    include: [
      'src/domain/freshStartCatalog.test.ts',
      'src/domain/restoredSites.test.ts',
      'src/domain/amaGiSite.test.ts',
      'src/domain/testSites.test.ts',
    ],
  },
});
