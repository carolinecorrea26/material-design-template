import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { projectLibraryCatalog, type LibraryCatalog } from '../../../services/libraryCatalogService';
import { freshStartSource } from '../../../domain/freshStartCatalog';
import { storedFlowRows } from './storedFlows';
import { allFlows } from '../../../content/docs/flows';
import { flowStageDetail, flowStages } from '../../../domain/flowStages.mjs';
import { effectiveFlow } from './effectiveFlow';
import { resolveIntakeFormFlow } from '../../../config/formFlow';
import type { FormTemplate } from '../../../config/template/resolveTemplate';
import { readSharedCatalogFile } from '../../../test/sharedCatalogFile';
const catalog = readSharedCatalogFile() as LibraryCatalog;
const projectedCatalog = projectLibraryCatalog(catalog);

it.each(['all', 'asce'])('reconstructs all shared graphs after removing saved topology (%s)', site => {
  const input = structuredClone(catalog), before = JSON.stringify(catalog);
  input.data.flows = []; input.data.flowSteps = []; input.data.flowTransitions = []; input.data.siteFlows = [];
  const rows = storedFlowRows(input, site);
  expect(rows).toHaveLength(allFlows.length);
  for (const row of rows) {
    const authored = allFlows.find(flow => flow.id === row.definition.id)!;
    expect(row.key).toBe(`global:*.${authored.id}`);
    expect(row.status).toBe('inherited');
    expect(row.definition.edges).toEqual(authored.edges);
    expect(row.definition.stages).toEqual(authored.stages);
    expect(row.definition.nodes.map(node => ({ ...node, description: undefined }))).toEqual(authored.nodes.map(node => ({ ...node, description: undefined })));
  }
  expect(JSON.stringify(catalog)).toBe(before);
});

it.each(['consumer', 'advisor'])('uses canonical application wording for %s stages after the JSON changes', id => {
  const source = structuredClone(freshStartSource());
  source.content['navigation.progress-step-labels.coverage-options'] = 'Updated canonical coverage stage';
  for (const site of ['all', 'asce']) {
    const row = storedFlowRows(catalog, site, source).find(row => row.definition.id === id)!;
    expect(flowStages(row.definition, row.stageContent).find(stage => stage.id === 'coverage-options')?.label).toBe('Updated canonical coverage stage');
  }
});

it('resolves effective TPA values independently while keeping the same shared graph', () => {
  const source = structuredClone(freshStartSource());
  const before = storedFlowRows(catalog, 'asce', source).find(flow => flow.definition.id === 'tpaVerification')!;
  source.siteEligibility.asce.tpa.lookupFields = ['first-name', 'last-name', 'birth-date'];
  source.siteEligibility.asce.tpa.requireAddressBeforeVerification = false;
  const after = storedFlowRows(catalog, 'asce', source).find(flow => flow.definition.id === 'tpaVerification')!;
  expect(after.definition).toEqual(before.definition);
  expect(before.settings.find(setting => setting.key === 'tpaIntegration.lookupFields')?.value).toContain('member-id');
  expect(after.settings.find(setting => setting.key === 'tpaIntegration.lookupFields')?.value).not.toContain('member-id');
  expect(after.settings.find(setting => setting.key === 'tpaIntegration.requireAddressBeforeVerification')?.value).toBe(false);
  expect(storedFlowRows(catalog, 'all').find(flow => flow.definition.id === 'tpaVerification')?.settings.find(setting => setting.key === 'tpaIntegration.mode')?.value).toBe('none');
});

it.each(catalog.data.sites.map(site => site.key))('projects ordered intake and Express continuation for every layout (%s)', site => {
  const rows = storedFlowRows(projectedCatalog, site);
  const layouts: FormTemplate[] = ['multi', 'single', 'express'];
  for (const template of layouts) for (const id of ['consumer', 'advisor']) {
    const row = rows.find(row => row.definition.id === id)!;
    const flow = effectiveFlow(row.definition, { ...row, template, selectedSite: true });
    const nodes = new Set(flow.nodes.map(node => node.id));
    expect(nodes.size).toBe(flow.nodes.length);
    expect(flow.edges.every(edge => nodes.has(edge.source) && nodes.has(edge.target))).toBe(true);
    expect(flowStages(flow, row.stageContent).flatMap(stage => stage.nodes)).toHaveLength(nodes.size);
    const order = resolveIntakeFormFlow(template, row.pages);
    for (const page of ['beneficiary', 'payment'] as const) {
      expect(flow.nodes.some(node => node.pageId === page)).toBe(order.includes(page));
    }
    const entry = flow.nodes.find(node => node.pageId === 'home');
    if (entry) {
      expect(entry.description).toContain(template === 'single' ? 'embedded application' : 'Start');
      expect(entry.flowIds?.includes('quote')).toBe(template !== 'single' && row.routedQuote);
    }
    const receipt = flow.nodes.find(node => node.pageId === 'receipt')!;
    expect(flow.edges.some(edge => edge.source === receipt.id && edge.target === 'express-underwriting-review')).toBe(template === 'express');
    if (template === 'express') {
      const review = flowStageDetail(flow, 'after-submission', row.stageContent).definition;
      expect(review.edges.filter(edge => edge.source === 'express-final-decision').map(edge => edge.target))
        .toEqual(['express-post-approval', 'express-case-complete']);
    }
  }
});

it.each([
  ['asce', 'tpa-address'], ['ama', 'tpa-method-decision'], ['waepa', 'tpa-member-status'], ['aafpins', 'tpa-none'],
])('uses only effective TPA branches for %s', (site, expected) => {
  const row = storedFlowRows(projectedCatalog, site).find(row => row.definition.id === 'tpaVerification')!;
  const flow = effectiveFlow(row.definition, { ...row, selectedSite: true });
  expect(flow.nodes.some(node => node.id === expected)).toBe(true);
  expect(flow.nodes.some(node => node.id === 'tpa-address')).toBe(site === 'asce');
  expect(flow.nodes.some(node => node.id === 'tpa-member-status')).toBe(site === 'waepa');
  expect(flow.nodes.some(node => node.id === 'tpa-none')).toBe(site === 'aafpins');
});
