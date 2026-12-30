import express from '../../../../../requirements/global/express.json';
import { LibraryProjectContext, projectScopeFromSearch, templateLabels } from '../../../../domain/libraryProjectState';
import type { FlowId } from '../../../../domain/flows';
import { effectiveFlow } from './effectiveFlow';
import libraryLabels from '../../../../../requirements/global/admin/library.json';
import { confirmedRequirementBehaviors } from '../../../../domain/requirementBehaviors';
import { useMemo, useState } from 'react';
import FlowDiagram from '../../../../components/docs/flows/FlowDiagram';
import StagedFlowDiagram from '../../../../components/docs/flows/StagedFlowDiagram';
import FlowEmailPreviews from '../../../../components/docs/flows/FlowEmailPreviews';
import { flowStages } from '../../../../domain/flowStages.mjs';
import AppDrawer from '../../../../components/layout/AppDrawer';
import ComponentExamplePreview from '../../../../components/docs/ComponentExamplePreview';
import { flowComponentExample, flowLayoutStories } from './flowPresentation';
import StoryExampleLinks from '../shared/StoryExampleLinks';
import { emailSiteAssignments, emailTemplateRows } from '../../../../components/docs/emailTemplateRows';
import { resolveCompiledPrototypeLibrary } from '../../../../domain/prototypeLibrary';
import { compileLibraryCatalog } from '../../../../services/libraryCatalogService';
import CommunicationsLibrary from '../emails/CommunicationsLibrary';
import { Alert, Box, Button, Stack, Tab, Tabs, Typography } from "@mui/material";
import { useSearchParams } from "react-router-dom";
import BrowseTable from "../../../../components/docs/BrowseTable";
import { useLibraryCatalog } from "../shared/LibraryCatalogContext";
import LibraryLink from "../shared/LibraryLink";
import { storedFlowRows } from "./storedFlows";
import { humanize, readableValue } from '../shared/libraryRecordColumns';

const settingLink = (path: string) => ({
  ...(path.startsWith('tpaIntegration.') ? { view: 'applicants' } : {}),
  q: path,
});
const expressScope = { projectState: 'All', libraryTemplate: 'express' };
const allLayouts = { state: 'All', template: 'all' } as const;
const orderedRuleLinks = [
  ['start-new', 'Ordered Start new application paths', ['consumer', 'advisor', 'autosave', 'quote']],
  ['resume', 'Ordered Resume paths', ['consumer', 'advisor', 'autosave', 'resume']],
  ['form-transitions', 'Ordered form transition and save rules', ['consumer', 'advisor', 'autosave']],
  ['entry-eligibility', 'Ordered Membership and Eligibility rules', ['consumer', 'advisor', 'tpaVerification']],
  ['coverage-quote', 'Ordered Coverage and Quote rules', ['consumer', 'advisor', 'quote']],
  ['application-details', 'Ordered application details rules', ['consumer', 'advisor']],
  ['health-underwriting', 'Ordered Health and Underwriting rules', ['consumer', 'advisor']],
  ['submission', 'Ordered Review through Receipt rules', ['consumer', 'advisor']],
] as const satisfies readonly (readonly [string, string, readonly FlowId[]])[];

export default function StoredFlowsLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const [inspected, setInspected] = useState<string>();
  const [search, setSearch] = useSearchParams();
  const flows = useMemo(() => storedFlowRows(catalog, siteKey), [catalog, siteKey]);
  const project = projectScopeFromSearch(search);
  const emailAssignments = emailSiteAssignments(catalog.data.siteEmailTemplates, siteKey);
  const emailLibrary = useMemo(() => siteKey === 'all' ? undefined
    : resolveCompiledPrototypeLibrary(compileLibraryCatalog(catalog, siteKey).data, siteKey, catalog.revision), [catalog, siteKey]);
  const explicitExpress = search.get('flow') === 'express';
  const expressView = explicitExpress || project.template === 'express' || project.state === 'Future' && project.template === 'all';
  const requirementNames = new Map(confirmedRequirementBehaviors().map(record => [record.id, record.name]));
  const flowOrder = ['consumer', 'advisor', 'autosave', 'resume'];
  const ordered = [...flows].sort((a, b) => (flowOrder.indexOf(a.definition.id) < 0 ? 99 : flowOrder.indexOf(a.definition.id)) - (flowOrder.indexOf(b.definition.id) < 0 ? 99 : flowOrder.indexOf(b.definition.id)));
  const requested = search.get('flow');
  const selectedId = requested === 'save' ? 'autosave' : explicitExpress ? 'consumer' : requested;
  const selected = ordered.find(flow => flow.definition.id === selectedId) ?? ordered[0];
  const authored = selectedId === 'emails' ? null : selected?.definition;
  const template = expressView ? 'express' : project.template === 'all' ? selected?.siteTemplate : project.template;
  const definition = authored && selected ? effectiveFlow(authored, {
    template, pages: selected.pages, settings: selected.settings, selectedSite: siteKey !== 'all', routedQuote: selected.routedQuote,
  }) : null;
  const applicationJourney = definition?.id === 'consumer' || definition?.id === 'advisor';
  const quoteUnavailable = definition?.id === 'quote' && (template === 'single' || selected?.routedQuote === false);
  const healthPages = (groupId: string) => selected?.pages.filter(page => page.enabled && page.definition.groupId === groupId) ?? [];
  const flowLink = (id: FlowId) => ({ flow: id, ...(expressView ? expressScope : template ? { libraryTemplate: template, projectState: 'All' } : {}) });
  const tabId = explicitExpress ? 'express' : selectedId === 'emails' ? selectedId : definition?.id ?? 'emails';
  const rows = definition?.nodes.map((node, index) => ({
    id: node.id, step: String(index + 1), node,
    projectState: expressView && node.id.startsWith('express-') ? 'Future' as const : 'Current' as const,
    templates: template ? [template] : undefined,
    preview: flowComponentExample(node, catalog.data.components),
    stories: flowLayoutStories(node, template),
    outgoing: definition.edges.filter(edge => edge.source === node.id).map(edge => ({ ...edge, targetIndex: definition.nodes.findIndex(node => node.id === edge.target) + 1, targetLabel: definition.nodes.find(node => node.id === edge.target)!.label })),
    emails: (node.emailTemplateKeys ?? []).filter(key => emailAssignments.get(key)?.enabled !== false).flatMap(key => {
      const template = emailTemplateRows.find(template => template.type === key)!;
      const recipients = node.emailRecipient ? [node.emailRecipient] : template.recipients;
      return recipients.map(recipient => ({ ...template, key, label: template.title, recipient }));
    }),
  })) ?? [];
  const display = search.get('view') === 'steps' ? 'steps' : 'diagram';
  const detail = rows.find(row => `${definition?.id}:${row.id}` === inspected);
  const stage = definition && flowStages(definition, selected?.stageContent).find(stage => stage.id === search.get('stage'));
  const stageEmails = [...new Map(rows.filter(row => stage?.nodes.some(node => node.id === row.id)).flatMap(row => row.emails).map(email => [`${email.key}:${email.recipient}`, email])).values()];
  const emailSiteId = siteKey === 'all' ? 'demo' : siteKey;
  const pageScope = { projectState: 'All', libraryTemplate: template ?? 'all' };
  const approvalPages = express.records.filter(record => record.domain === 'pages' &&
    selected?.pages.some(page => page.key === record.page && page.enabled));
  const approvalLinks = <>{approvalPages.map(record =>
    <LibraryLink key={record.id} domain="pages" filters={{ q: record.id, table: 'express-records', ...expressScope }}>{record.name}</LibraryLink>)}</>;
  const inspectNode = (id: string) => {
    const stage = definition && flowStages(definition, selected?.stageContent).find(stage => stage.nodes.some(node => node.id === id));
    if (stage && search.get('stage') && search.get('stage') !== stage.id) setSearch(previous => { const next = new URLSearchParams(previous); next.set('stage', stage.id); return next; });
    setInspected(`${definition?.id}:${id}`);
  };
  return <Box>
    <Tabs aria-label="Flow views" value={tabId} onChange={(_, id: string) => setSearch(previous => {
      const next = new URLSearchParams(previous);
      next.set('flow', id);
      next.delete('stage');
      next.delete('table');
      next.delete('q');
      next.delete('projectState');
      next.delete('libraryTemplate');
      next.delete('templates');
      if (id === 'express') {
        next.set('projectState', 'All');
        next.set('libraryTemplate', 'express');
      }
      return next;
    }, { replace: true })} variant="scrollable" scrollButtons="auto" sx={{ my: 2 }}>
      {ordered.map(({ definition: flow }) => <Tab key={flow.id} value={flow.id} label={flow.id === 'autosave' ? 'Save' : flow.title} id={`flow-tab-${flow.id}`} aria-controls={`flow-panel-${flow.id}`} />)}
      <Tab value="express" label="Express" id="flow-tab-express" aria-controls="flow-panel-express" />
      <Tab value="emails" label="Emails" id="flow-tab-emails" aria-controls="flow-panel-emails" />
    </Tabs>
    <Stack role="tabpanel" id={`flow-panel-${tabId}`} aria-labelledby={`flow-tab-${tabId}`} spacing={2}>
      {selectedId === 'emails' ? <LibraryProjectContext.Provider value={allLayouts}><CommunicationsLibrary siteKey={siteKey} /></LibraryProjectContext.Provider> :
        !definition ? <Alert severity="info">No flows are configured.</Alert> : <>
        <Typography variant="body2">{definition.intro}</Typography>
        {applicationJourney && <>
          <Stack spacing={0.5} component="section" aria-label="Effective application paths">
            {template && <Typography variant="body2"><strong>Displayed path:</strong> {templateLabels[template]}{selected?.siteTemplate === template && ' · Site default'}</Typography>}
            <Typography variant="body2">Multi-page opens each participating form on its own route. Single-page opens the forms inside Home and keeps the current draft.</Typography>
            <Typography variant="body2">Express uses routed intake and collects eligible Beneficiary and Payment details after approval.</Typography>
            <Stack direction="row" gap={2} useFlexGap flexWrap="wrap" sx={{ typography: 'body2' }}>
              {(['multi', 'single', 'express'] as const).filter(layout => layout !== template).map(layout =>
                <LibraryLink key={layout} domain="flows" filters={{ flow: definition.id, view: display, projectState: 'All', libraryTemplate: layout }}>{templateLabels[layout]} path</LibraryLink>)}
              {expressView && <LibraryLink domain="flows" filters={{ ...expressScope, flow: definition.id === 'advisor' ? 'express' : 'advisor', view: display }}>
                {definition.id === 'advisor' ? 'Applicant Express path' : 'Advisor Express path'}
              </LibraryLink>}
            </Stack>
            {siteKey !== 'all' && <Stack direction="row" gap={2} useFlexGap flexWrap="wrap" sx={{ typography: 'body2' }}>
              {express.postApprovalPages.map(({ page, name }) => {
                const mode = selected?.pages.find(row => row.key === page)?.requirement ?? 'none';
                return <LibraryLink key={page} domain="configurations" filters={{ view: 'portal', q: `pages.requirements.${page}` }}>
                  {name} · {libraryLabels.pageRequirements[mode]}
                </LibraryLink>;
              })}
            </Stack>}
          </Stack>
        </>}
        <Stack component="nav" aria-label="Ordered rules for this flow" direction="row" gap={2} useFlexGap flexWrap="wrap" sx={{ typography: 'body2' }}>
          {orderedRuleLinks.filter(([, , ids]) => (ids as readonly FlowId[]).includes(definition.id)).map(([view, label]) =>
            <LibraryLink key={view} domain="rules" filters={{ view }}>{label}</LibraryLink>)}
        </Stack>
        {quoteUnavailable ? <Alert severity="info">{template === 'single'
          ? 'Single-page Home opens the embedded application. The standalone Quote drawer is available on configured Multi-page and Express Home pages.'
          : 'The configured Site Home has no standalone Quote entry.'}</Alert> : <>
        <Tabs aria-label="Flow presentation" value={display} onChange={(_, value: string) => setSearch(previous => { const next = new URLSearchParams(previous); next.set('view', value); return next; }, { replace: true })}>
          <Tab label="Diagram" value="diagram" /><Tab label="Steps" value="steps" />
        </Tabs>
        {(!definition.stages || display === 'steps') && <Typography variant="body2" color="text.secondary">{display === 'diagram' ? 'Follow the labelled branches. Select a step for its description, rules, settings and existing component example. Dashed arrows indicate a return or hand-back.' : 'Each step appears once; its alternatives are listed under Next / branches.'}</Typography>}
        {siteKey !== 'all' && <Typography variant="caption" color="text.secondary">Resolution: {selected?.status}</Typography>}
        {display === 'diagram' ? definition.stages ? <StagedFlowDiagram definition={definition} stageContent={selected?.stageContent} stageId={search.get('stage')} onStageChange={id => {
          setInspected(undefined);
          setSearch(previous => { const next = new URLSearchParams(previous); if (id) next.set('stage', id); else next.delete('stage'); return next; });
        }} onSelectNode={node => setInspected(`${definition.id}:${node.id}`)} /> : <FlowDiagram key={definition.id} definition={definition} onSelectNode={node => setInspected(`${definition.id}:${node.id}`)} /> : <LibraryProjectContext.Provider value={allLayouts}><BrowseTable label="Flow decisions" tableName="flow-decisions" hiddenColumns={['displayId']} rows={rows} rowKey={row => row.id} acceptUrlFilters={false} columns={[
          { id: 'step', label: '#', width: 90, value: row => row.step },
          { id: 'node', label: 'Step', width: 240, value: row => row.node.label,
            render: row => <Button size="small" onClick={() => inspectNode(row.id)} sx={{ textAlign: 'left' }}>{row.node.label}</Button> },
          { id: 'screen', label: 'Component preview', width: 460, value: row => row.stories?.[0]?.[1] ?? row.preview?.example?.label ?? row.preview?.component.definition.displayName ?? (row.node.pageGroupId ? 'Applicable page examples' : row.node.pageId ? 'Page example not registered' : row.node.emailTemplateKeys?.length && row.node.kind === 'external' ? 'Email' : 'System step'),
            render: row => row.stories ? <StoryExampleLinks stories={row.stories} /> : row.preview ? <ComponentExamplePreview component={row.preview.component} example={row.preview.example} /> : row.node.pageGroupId ? <Stack spacing={1}>{healthPages(row.node.pageGroupId).map(page => {
              const preview = flowComponentExample({ ...row.node, pageId: page.definition.id }, catalog.data.components);
              return preview ? <ComponentExamplePreview key={page.key} component={preview.component} example={preview.example} /> : null;
            })}</Stack> : row.node.emailTemplateKeys?.length && row.node.kind === 'external' ? 'Email — open the configured message' : row.node.pageId ? 'Page example not registered' : 'System step' },
          { id: 'emails', label: 'Email', width: 420, value: row => row.emails.map(email => `${email.recipient}: ${email.label}`).join('; ') || '—', render: row => row.emails.length ? <FlowEmailPreviews emails={row.emails} siteId={emailSiteId} library={emailLibrary} template={template} /> : row.node.emailTemplateKeys?.length ? 'Disabled for this Site' : '—' },
          { id: 'outcome', label: 'What happens', width: 420, value: row => [row.node.description ?? '—', ...(row.node.flowIds ?? []).map(id => flows.find(flow => flow.definition.id === id)?.definition.title ?? id)].join('\n'), render: row => <Stack spacing={0.75}><Typography variant="body2">{row.node.description ?? '—'}</Typography>{row.node.flowIds?.map(id => <LibraryLink key={id} domain="flows" filters={flowLink(id)}>{flows.find(flow => flow.definition.id === id)?.definition.title ?? id}</LibraryLink>)}{row.id === 'express-post-approval' && approvalLinks}</Stack> },
          { id: 'settings', label: siteKey === 'all' ? 'Global settings' : 'Effective Site settings', width: 260, value: row => (row.node.configurationPaths ?? []).map(key => `${humanize(key.split('.').at(-1)!)}: ${readableValue(selected?.settings.find(setting => setting.key === key)?.value)}`).join('\n') || '—', render: row => row.node.configurationPaths?.length ? <Stack spacing={1}>{row.node.configurationPaths.map(key => <Stack key={key}><LibraryLink domain="configurations" filters={settingLink(key)}>{humanize(key.split('.').at(-1)!)}</LibraryLink><Typography variant="body2">{readableValue(selected?.settings.find(setting => setting.key === key)?.value)}</Typography></Stack>)}</Stack> : '—' },
          { id: 'next', label: 'Next / branches', width: 300, value: row => row.outgoing.map(edge => `${edge.condition ? `${edge.condition}: ` : ''}${edge.targetIndex}. ${edge.targetLabel}`).join('\n') || 'End', render: row => row.outgoing.length ? <Stack spacing={1}>{row.outgoing.map(edge => <Typography key={edge.id} variant="body2">{edge.condition && <strong>{edge.condition}: </strong>}{edge.targetIndex}. {edge.targetLabel}</Typography>)}</Stack> : 'End' },
        ]} /></LibraryProjectContext.Provider>}
        {display === 'diagram' && !!stageEmails.length && <Stack spacing={1} component="section" aria-label="Emails in this stage"><Typography variant="subtitle1">Emails in this stage</Typography><FlowEmailPreviews emails={stageEmails} siteId={emailSiteId} library={emailLibrary} template={template} /></Stack>}
        <AppDrawer open={!!detail} onClose={() => setInspected(undefined)} title={detail?.node.label}>
          {detail && <Stack spacing={2}>
            <Typography variant="body2">{detail.node.description}</Typography>
            <Typography variant="subtitle2">Next / branches</Typography>
            {detail.outgoing.length ? detail.outgoing.map(edge => <Box key={edge.id}><Typography variant="body2">{edge.condition}</Typography><Button variant="text" onClick={() => inspectNode(edge.target)}>{edge.targetLabel}</Button></Box>) : <Typography variant="body2">End</Typography>}
            {detail.stories ? <StoryExampleLinks stories={detail.stories} /> : detail.preview && <ComponentExamplePreview component={detail.preview.component} example={detail.preview.example} />}
            {detail.node.pageId && <LibraryLink domain="pages" filters={{ q: detail.node.pageId, ...pageScope }}>Page definition</LibraryLink>}
            {detail.node.pageGroupId && healthPages(detail.node.pageGroupId).map(page => <LibraryLink key={page.key} domain="pages" filters={{ q: page.key, ...pageScope }}>{page.definition.displayName}</LibraryLink>)}
            {detail.id === 'express-post-approval' && approvalLinks}
            {detail.node.flowIds?.map(id => <LibraryLink key={id} domain="flows" filters={flowLink(id)}>Related flow: {flows.find(flow => flow.definition.id === id)?.definition.title ?? id}</LibraryLink>)}
            {!!detail.emails.length && <FlowEmailPreviews emails={detail.emails} siteId={emailSiteId} library={emailLibrary} template={template} initiallyExpanded={detail.node.kind === 'external'} />}
            {detail.node.ruleKeys?.map(key => {
              const record = express.records.find(row => row.domain === 'rules' && row.id === key);
              return <LibraryLink key={key} domain="rules" filters={record ? { q: key, table: 'express-records', ...expressScope } : { q: key }}>
                {record?.name ?? requirementNames.get(key) ?? catalog.data.rules.find(rule => rule.key === key)?.definition.rule ?? key}
              </LibraryLink>;
            })}
            {detail.node.workflowKeys?.map(key => <LibraryLink key={key} domain="rules" filters={{ q: key }}>{requirementNames.get(key) ?? key}</LibraryLink>)}
            {detail.node.configurationPaths?.map(key => <Box key={key}><LibraryLink domain="configurations" filters={settingLink(key)}>{humanize(key.split('.').at(-1)!)}</LibraryLink><Typography variant="body2">{readableValue(selected?.settings.find(setting => setting.key === key)?.value)}</Typography></Box>)}
          </Stack>}
        </AppDrawer>
        </>}
      </>}
    </Stack>
  </Box>;
}
