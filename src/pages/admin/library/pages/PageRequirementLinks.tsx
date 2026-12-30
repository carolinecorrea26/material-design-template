import { Stack } from '@mui/material';
import { allFlows } from '../../../../content/docs/flows';
import { flowStages } from '../../../../domain/flowStages.mjs';
import { freshStartSource } from '../../../../domain/freshStartCatalog';
import formRequirements from '../../../../../requirements/global/rules/applicability/form-route-page.json';
import type { FormTemplate } from '../../../../config/template/resolveTemplate';
import LibraryLink from '../shared/LibraryLink';
import { approvalPage } from './pageLibraryPaths';

const requirements = [
  { view: 'start-new', label: 'Start new application paths', pages: ['home', 'advisor-login', 'advisor-send-confirmation', 'receipt', 'session-expired', 'technical-error', 'error-500'] },
  { view: 'resume', label: 'Ordered Resume paths', pages: ['advisor-login', 'resume', 'resume-method', 'resume-code', 'session-expired'] },
  { view: 'form-transitions', label: 'Form transitions and saving', pages: formRequirements.pages },
  { view: 'entry-eligibility', label: 'Membership and Eligibility paths', pages: ['membership', 'eligibility'] },
  { view: 'coverage-quote', label: 'Coverage and Quote paths', pages: ['home', 'coverage'] },
  { view: 'application-details', label: 'Application details paths', pages: ['profile', 'contact', 'beneficiary'] },
  { view: 'health-underwriting', label: 'Health and Underwriting paths', pages: ['review', 'health-si', 'health-tele', 'health-di-supp', 'health-cir', 'health-qd'] },
  { view: 'submission', label: 'Review through Receipt paths', pages: ['review', 'payment', 'docusign', 'receipt'] },
];
const stageContent = freshStartSource().content;
const flowLocations = allFlows.map(flow => ({ flow, stages: flowStages(flow, stageContent) }));

export default function PageRequirementLinks({ page, group, template, routedQuote = true, participates = true }: {
  page: string; group?: string; template?: FormTemplate; routedQuote?: boolean; participates?: boolean;
}) {
  return <Stack spacing={0.5}>
    {requirements.filter(section => section.pages.includes(page)).map(({ view, label }) =>
      <LibraryLink key={view} domain="rules" filters={{ view }}>{label}</LibraryLink>)}
    {participates && flowLocations.map(({ flow, stages }) => {
      if (flow.id === 'quote' && (template === 'single' || !routedQuote)) return null;
      const matches = flow.nodes.filter(node => node.pageId === page || group && node.pageGroupId === group);
      if (!matches.length && !(page === 'home' && flow.id === 'quote')) return null;
      const stage = template === 'express' && approvalPage(page) && (flow.id === 'consumer' || flow.id === 'advisor')
        ? 'after-submission' : stages.find(stage => stage.nodes.some(node => matches.includes(node)))?.id;
      return <LibraryLink key={flow.id} domain="flows" filters={{
        flow: flow.id, view: 'diagram', ...(stage && { stage }),
        projectState: 'All', libraryTemplate: template ?? 'all',
      }}>{flow.title}</LibraryLink>;
    })}
  </Stack>;
}
