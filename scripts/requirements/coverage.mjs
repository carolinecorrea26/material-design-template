import { validatePlannedProductRequirements, validateProductCatalog, validateProductConfigurationValues } from '../../src/domain/requirementProductCatalog.mjs';

export function checkCoverage({ modules, siteDirs, siteProducts, fail }) {
  const productDefinitions = new Map(modules.products.catalog.configurationDefinitions.map(row => [row.key, row.definition]));
  for (const [file, scope, document] of [
    ['global/coverage/products', 'global', modules.products],
    ...siteDirs.map(site => [`sites/${site}/coverage/products`, 'site', siteProducts[site]]),
  ]) {
    try {
      const catalog = validateProductCatalog(document.catalog, scope);
      validateProductConfigurationValues(catalog.configurationValues, productDefinitions);
      if (scope === 'site') validatePlannedProductRequirements(document.plannedRequirements, catalog.siteProducts);
    } catch (error) { fail(file, error.message); }
  }
}
