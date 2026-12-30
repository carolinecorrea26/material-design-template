import express from '../../../../../requirements/global/express.json';
import { expressIntakeRedirect } from '../../../../config/template/express';
import type { FormTemplate } from '../../../../config/template/resolveTemplate';
import type { FlowDefinition, FlowEdgeDef } from '../../../../domain/flows';
import type { resolvePageCatalog } from '../../../../domain/pageCatalog';

type Options = {
  template?: FormTemplate;
  pages: ReturnType<typeof resolvePageCatalog>;
  settings: { key: string; value: unknown }[];
  selectedSite: boolean;
  routedQuote: boolean;
};

function tpaEdges(flow: FlowDefinition, settings: Options['settings']) {
  const mode = settings.find(row => row.key === 'tpaIntegration.mode')?.value;
  const address = settings.find(row => row.key === 'tpaIntegration.requireAddressBeforeVerification')?.value;
  return flow.edges.filter(edge => {
    if (edge.source === 'tpa-mode') return edge.target === (mode === 'none' || !mode ? 'tpa-none' : 'tpa-eligibility-lookup');
    if (edge.source === 'tpa-eligibility-lookup') return edge.target === (mode === 'membership-auto-approval' ? 'tpa-member-status' : 'tpa-match-decision');
    if (edge.source === 'tpa-address-required') return edge.target === (address ? 'tpa-address' : 'tpa-method-decision');
    return true;
  });
}

/** Both views use the same projection of the authored graph and Site assignments. */
export function effectiveFlow(flow: FlowDefinition, { template, pages, settings, selectedSite, routedQuote }: Options): FlowDefinition {
  if (flow.id === 'tpaVerification' && selectedSite) {
    const edges = tpaEdges(flow, settings);
    const reachable = new Set([flow.nodes[0].id]);
    for (const id of reachable) for (const edge of edges) if (edge.source === id) reachable.add(edge.target);
    return { ...flow, nodes: flow.nodes.filter(node => reachable.has(node.id)), edges: edges.filter(edge => reachable.has(edge.source)) };
  }
  if (flow.id !== 'consumer' && flow.id !== 'advisor') return flow;

  const skipped = new Map(flow.nodes.flatMap(node => {
    if (node.pageId !== 'beneficiary' && node.pageId !== 'payment') return [];
    const deferred = template === 'express' && expressIntakeRedirect(node.pageId);
    const enabled = pages.some(page => page.definition.id === node.pageId && page.enabled);
    return deferred || !enabled ? [[node.id, deferred || (node.pageId === 'payment' ? 'docusign' : 'contact')] as const] : [];
  }));
  const effectiveNotice = settings.find(row => row.key === 'features.homeLandingNotice')?.value;
  const notice = effectiveNotice === true;
  const entry = template === 'single'
    ? 'Home opens the existing embedded application, normally at Membership. Opening Home keeps the draft.' + (notice ? ' View notice is optional and keeps the form in place.' : '')
    : template ? (!selectedSite ? 'Start uses the configured entry notice, resets the draft, and opens Membership.'
      : notice ? 'Start opens the Site entry notice. Continue resets the draft and opens Membership. Dismissal keeps the draft on Home.'
      : 'Start resets the draft and opens Membership.') : undefined;
  const nodes = flow.nodes.filter(node => !skipped.has(node.id)).map(node => {
    if (node.id === 'consumer-landing' && entry) {
      return { ...node, description: entry, workflowKeys: node.workflowKeys?.filter(key =>
        (key !== 'home-single-page-entry' || template === 'single') && (key !== 'home-start-and-resume' || template !== 'single')),
      flowIds: node.flowIds?.filter(id => id !== 'quote' || template !== 'single' && routedQuote) };
    }
    return node;
  });
  const edges = flow.edges.filter(edge => !skipped.has(edge.source) && !skipped.has(edge.target)).map(edge => {
    if (edge.id === 'consumer-e1' && template) return {
      ...edge, condition: template === 'single' ? 'Embedded form' : !selectedSite ? 'Start; continue past any configured notice' : notice ? 'Start and continue past notice' : 'Start',
    };
    const target = nodes.find(node => node.id === edge.target);
    const bypass = target?.pageId && flow.edges.some(branch => branch.source === edge.source && skipped.get(branch.target) === target.pageId);
    return bypass ? { ...edge, condition: undefined } : edge;
  });
  const edgeIds = new Set(edges.map(edge => edge.id));
  const stages: FlowDefinition['stages'] = flow.stages?.map(stage => ({
    ...stage,
    nodeIds: stage.nodeIds?.filter(id => !skipped.has(id)),
    branchDetailsNodeIds: stage.branchDetailsNodeIds?.filter(id => !skipped.has(id)),
    branchDetailsEdgeIds: stage.branchDetailsEdgeIds?.filter(id => edgeIds.has(id)),
  }));

  if (template === 'express') {
    const review = express.records.find(record => record.id === 'express-underwriting-review')!;
    const setup = express.records.find(record => record.id === 'express-post-approval')!;
    const receipt = nodes.find(node => node.pageId === 'receipt')!;
    nodes.push(
      { id: review.id, kind: 'external', label: review.name, description: review.detail, ruleKeys: [review.id] },
      { id: 'express-final-decision', kind: 'decision', label: 'Final decision', description: 'Every underwriting outcome appears in final decisions.' },
      { id: setup.id, kind: 'end', label: setup.name, description: 'The local Applicant Admin preview collects details for applicable approved sample cases using the Site collection settings.', ruleKeys: [setup.id] },
      { id: 'express-case-complete', kind: 'end', label: 'Case review complete' },
    );
    edges.push(...([
      { id: 'express-receipt-review', source: receipt.id, target: review.id, condition: 'After submission' },
      { id: 'express-case-decision', source: review.id, target: 'express-final-decision' },
      { id: 'express-case-setup', source: 'express-final-decision', target: setup.id, condition: 'Approved and eligible for setup' },
      { id: 'express-case-closed', source: 'express-final-decision', target: 'express-case-complete', condition: 'Declined or no setup applies' },
    ] satisfies FlowEdgeDef[]));
    stages?.push({ id: 'after-submission', label: 'After submission', nodeIds: [review.id, 'express-final-decision', setup.id, 'express-case-complete'] });
  }
  return { ...flow, nodes, edges, stages };
}
