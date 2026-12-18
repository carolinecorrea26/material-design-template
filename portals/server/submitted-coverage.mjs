import { readFileSync } from 'node:fs';
import { readRequirementSource } from '../../scripts/requirement-source.mjs';
import { selectedProductApplicants } from '../../src/domain/applicantParticipation.ts';
import { compileRequirementCatalog } from '../../src/domain/requirementCatalog.mjs';

const catalogPath = new URL('../../public/catalog/portal.json', import.meta.url);
const siteProducts = new Map();
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
let catalog;
let requirements;

function submittedProducts(siteKey) {
  if (siteProducts.has(siteKey)) return siteProducts.get(siteKey);
  catalog ??= JSON.parse(readFileSync(catalogPath, 'utf8')).data;
  if (!catalog.sites.some(row => row.key === siteKey && row.status === 'active' && !row.deletedAt)) return [];
  requirements ??= readRequirementSource();
  const data = compileRequirementCatalog(catalog, requirements, siteKey);
  const site = data.sites.find(row => row.key === siteKey);
  const association = data.associationEntities.find(row => row.id === site.hostingAssociationId)?.key;
  const scopeValues = data.configurationValues.filter(row => row.scope === 'global'
    || (row.scope === 'association' && row.hostingAssociationKey === association)
    || (row.scope === 'site' && row.siteKey === siteKey));
  const getValue = key => {
    const candidates = scopeValues.filter(row => row.configurationKey === key);
    return (candidates.find(row => row.scope === 'site') ?? candidates.find(row => row.scope === 'association')
      ?? candidates.find(row => row.scope === 'global'))?.value;
  };
  const products = data.siteProducts.filter(row => row.siteId === site.id && row.enabled).map(({ productKey: id }) => {
    const { definition } = data.products.find(row => row.key === id);
    const nameKey = data.configurationDefinitions.find(row => row.definition.target?.kind === 'product-presentation'
      && row.definition.target.productKey === id && row.definition.target.property === 'name')?.key;
    const journey = data.configurationDefinitions.find(row => row.definition.target?.kind === 'product-journey-policy'
      && row.definition.target.productKey === id)?.key;
    const applicants = data.productApplicantEligibility.filter(row => row.siteKey === siteKey && row.productKey === id
      && row.eligible && row.conditionKey === null).map(row => row.applicantTypeKey);
    const riders = data.productRiders.filter(row => row.productKey === id).flatMap(link => {
      const assigned = data.siteRiders.some(row => row.siteId === site.id && row.riderKey === link.riderKey && row.enabled);
      const rider = assigned && data.riders.find(row => row.key === link.riderKey)?.definition;
      return rider ? [rider] : [];
    });
    return { id, name: getValue(nameKey) ?? definition.name, applicants, riders,
      associationNames: getValue(journey)?.associationDisplayNames };
  });
  siteProducts.set(siteKey, products);
  return products;
}

export function submittedCoverageRows(site, values) {
  if (!Array.isArray(values.coverageSelections) || !values.coverageSelections.length) return [];
  const selection = new Set(values.coverageSelections);
  const association = values.association ?? values.membership;
  return submittedProducts(site).filter(product => selection.has(product.id)).flatMap(product => {
    const name = product.associationNames?.[association] ?? product.name;
    const applicants = selectedProductApplicants(values, product);
    return applicants.flatMap(applicant => {
      const key = `${product.id}:${applicant}`;
      const role = applicant === 'member' && applicants.length === 1 ? undefined : applicant[0].toUpperCase() + applicant.slice(1);
      // These values were selected at submission. Keep the recorded scope and outcome.
      const qd = values.qdDecisions?.[key] ? 'Quick Decision' : undefined;
      const details = amount => {
        const value = Number(String(amount).replace(/[$,]/g, ''));
        return [role, Number.isFinite(value) && value > 0 ? currency.format(value) : undefined, qd].filter(Boolean).join(' · ');
      };
      const standalone = values.coverageAmounts?.[key] === 0 && product.riders.find(rider =>
        rider.id === values.coverageRiderOnly?.[key] && rider.riderOnlyApplicants?.includes(applicant)
        && (!rider.applicants || rider.applicants.includes(applicant)));
      const rows = standalone ? [] : [[name, details(values.coverageAmounts?.[key])]];
      for (const rider of product.riders) {
        const riderKey = `${product.id}:${rider.id}:${applicant}`;
        if (standalone ? standalone.id === rider.id : values.coverageRiders?.[riderKey] === true) {
          rows.push([rider.name, details(values.coverageRiderAmounts?.[riderKey])]);
        }
      }
      return rows;
    });
  });
}
