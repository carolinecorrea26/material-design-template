import fs from 'node:fs';
import { resolveMappedFields, validateFieldMappingConstraints } from '../../src/domain/requirementFieldDefinitions.mjs';
import { parseCoverageAssignments } from '../../src/domain/requirementCoverageValidation.mjs';
import { parseCoveragePolicies } from '../../src/domain/requirementCoveragePolicies.mjs';
import { validateApplicationCatalog } from '../../src/domain/requirementApplicationCatalog.mjs';
import { validateRequirementPageAssignments } from '../../src/domain/requirementPagePresentation.mjs';

export function checkSites({ root, read, list, fail, PEOPLE, pageIds, modules, siteDirs, siteApplication, siteProducts, siteDecisions, pagesById, fields, lists, mappings, possiblePageFields, requirementRecords, checkImage, useContent }) {
  // Sites: only what differs
  const decisionKeys = new Set();
  const retiredDecisionKeys = new Set([...pagesById.values()].flatMap(page => page.retiredDecisionKeys ?? []));
  // Association-level (clients) decisions are keyed by the Site's hosting Association.
  const hostingAssociation = site => siteApplication[site]?.records.sites[0].hostingAssociationId;
  const checkDecisions = (file, document, site) => {
    const groups = ['approved', 'provisional', 'coverageReviews'];
    for (const key of Object.keys(document)) if (key !== 'site' && !groups.includes(key) || key === 'site' && !site) fail(file, `unknown decisions property ${key}`);
    if (site && document.site !== site) fail(file, `site must be ${site}`);
    if (!site && document.provisional) fail(file, 'provisional decisions belong to a Site');
    for (const group of groups) {
      if (document[group] !== undefined && !Array.isArray(document[group])) { fail(file, `${group} must be a list`); continue; }
      for (const record of document[group] ?? []) {
        if (Object.keys(record).join() !== 'key,sourceReference,subjectTable,subjectKey,predicate,status,value') fail(file, `decision ${record.key} must have key, sourceReference, subjectTable, subjectKey, predicate, status and value`);
        if (typeof record.key !== 'string' || !record.key.trim() || decisionKeys.has(record.key)) fail(file, `missing or duplicate decision key ${record.key}`);
        if (retiredDecisionKeys.has(record.key)) fail(file, `decision ${record.key} is retired`);
        decisionKeys.add(record.key);
        const siteSubject = ['sites', 'clients'].includes(record.subjectTable);
        const owner = record.subjectTable === 'clients' ? hostingAssociation(site) : site;
        if (group === 'coverageReviews' ? record.value?.siteKey !== site || record.value?.id !== record.key : siteSubject !== !!site || site && record.subjectKey !== owner) fail(file, `decision ${record.key} is not owned by ${site ?? 'the global template'}`);
      }
    }
  };
  checkDecisions(`${root}/global/rules/decisions`, modules.decisions);
  for (const site of siteDirs) {
    const dir = `${root}/sites/${site}`;
    if (siteDecisions[site]) checkDecisions(`${dir}/rules/decisions`, siteDecisions[site], site);
    try { validateApplicationCatalog(siteApplication[site], 'site'); }
    catch (error) { fail(dir, error.message); }
    if (fs.existsSync(`${dir}/coverage/policies.json`)) {
      try { parseCoveragePolicies(read(`${dir}/coverage/policies.json`), site); }
      catch (error) { fail(`${dir}/coverage/policies.json`, error.message); }
    }
    const policyFile = `${dir}/coverage/assignments.json`;
    if (fs.existsSync(policyFile)) {
      try {
        const products = siteProducts[site].catalog;
        const productApplicants = Object.fromEntries(products.siteProducts.filter(row => row.enabled).map(row => [row.productKey, products.siteProductApplicants.filter(other => other.productKey === row.productKey).map(other => other.applicantKey)]));
        parseCoverageAssignments(read(policyFile), requirementRecords.get('configurations'), site, productApplicants);
      } catch (error) { fail(policyFile, error.message); }
    }
    if (fs.existsSync(`${dir}/pages.json`)) for (const id of Object.keys(read(`${dir}/pages.json`).pages ?? {})) if (!pageIds.has(id)) fail(`${dir}/pages.json`, `unknown page ${id}`);
    for (const [id, override] of Object.entries(modules.fields.sites[site].fields)) {
      const field = fields.get(id);
      if (!field) { fail(`${dir}/fields/overrides.json`, `unknown field ${id}`); continue; }
      for (const configuration of typeof override.configuration === 'object' ? Object.values(override.configuration) : [override.configuration].filter(Boolean))
        if (!(field.configurations ?? {})[configuration]) fail(`${dir}/fields/overrides.json`, `${id} has no configuration ${configuration}`);
      if (override.options && Array.isArray(override.options)) {
        // Category configurations accept effective-Site choices with semantic
        // outcomes. The shared resolver below validates their shape and outcomes.
        if (field.configurations?.[override.configuration]?.options === 'site-defined') continue;
        const values = Array.isArray(field.options) ? field.options.map(o => o.value) : lists[field.options?.list]?.map(o => o.value) ?? [];
        for (const value of override.options) if (!values.includes(value)) fail(`${dir}/fields/overrides.json`, `${id} has no option ${value}`);
      }
    }
    for (const file of list(`${dir}/pages`)) {
      const override = read(file);
      if (!pagesById.has(override.page)) { fail(file, `no layout for page ${override.page}`); continue; }
      for (const key of Object.keys(override.content ?? {})) {
        const slot = pagesById.get(override.page)?.contentSlots?.[key];
        if (!slot) fail(file, `undeclared configurable content slot: ${key}`);
        if (slot?.kind === 'image') checkImage(`${file} (${key})`, override.content[key], slot.assetDirectory);
      }
      useContent(file, override.note);
      for (const key of Object.values(override.notes ?? {})) useContent(file, key);
      for (const [product, assignment] of Object.entries(override.productNotes ?? {})) {
        useContent(file, assignment.content);
        if (!pagesById.get(override.page)?.productNotes) fail(file, `page does not declare product notes for ${product}`);
        const catalog = siteProducts[site].catalog;
        if (!catalog.siteProducts.some(row => row.productKey === product) || !Array.isArray(assignment.applicants) || !assignment.applicants.length || assignment.applicants.some(applicant => !['member', 'spouse'].includes(applicant) || !catalog.siteProductApplicants.some(row => row.productKey === product && row.applicantKey === applicant))) fail(file, `invalid product note applicant scope: ${product}`);
      }
      const onPage = new Map([...(mappings.get(override.page) ?? []), ...(possiblePageFields.get(override.page) ?? [])].map(row => [row.field, row]));
      for (const [key, off] of [['include', true], ['hide', false]]) {
        if (override[key] === undefined) continue;
        if (!Array.isArray(override[key])) { fail(file, `${key} must be a list of field ids`); continue; }
        for (const id of override[key]) {
          const row = onPage.get(id);
          if (!row) fail(file, `${key} names ${id}, which is not on ${override.page}`);
          else if ((row.default === 'off') !== off) fail(file, off ? `include names ${id}, which is already on by default` : `hide names ${id}, which is already off by default`);
        }
      }
    }
  }

  const constraintSource = modules.fields;
  for (const mapping of constraintSource.mappings.filter(mapping => mapping.constraints !== undefined)) {
    try {
      validateFieldMappingConstraints(mapping);
      const pages = [...pagesById.values()].filter(page => mapping.component ? page.fieldMapping?.component === mapping.component : page.page === mapping.page);
      for (const page of pages) for (const siteId of [undefined, ...siteDirs]) for (const person of new Set(mapping.fields.flatMap(row => row.people)))
        resolveMappedFields(mapping, { page: page.page, siteId, person, source: constraintSource });
    } catch (error) { fail('mapping constraints', error.message); }
  }
  try { validateRequirementPageAssignments([...pagesById.values()].filter(page => page.definition && page.layout), read(`${root}/global/pages/defaults.json`), constraintSource.sitePages); }
  catch (error) { fail('page constraints', error.message); }
  for (const [siteId, pages] of Object.entries(constraintSource.sitePages)) for (const [pageKey, assignment] of Object.entries(pages)) if (assignment.fieldParticipation !== undefined) {
    try {
      const mapping = pagesById.get(pageKey)?.fieldMapping;
      if (!mapping) throw new Error(`Missing mapped page for scoped field participation: ${pageKey}`);
      for (const person of PEOPLE) resolveMappedFields(mapping, { page: pageKey, siteId, person, source: constraintSource });
    } catch (error) { fail(`scoped fields ${siteId}/${pageKey}`, error.message); }
  }
}
