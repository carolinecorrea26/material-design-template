import { Box, Link, Paper, Stack, Typography } from '@mui/material';
import { useMemo } from 'react';
import type { FlowNodeDef } from '../../../../domain/flows';
import { confirmedRequirementBehaviors } from '../../../../domain/requirementBehaviors';
import { configurationRows } from '../configurations/configurationRows';
import EffectiveRequirementSettings, { linkedRequirementSettings } from '../configurations/EffectiveRequirementSettings';
import StoryExampleLinks from '../shared/StoryExampleLinks';
import { resumeExamples } from '../shared/workflowStoryExamples';
import { useLibraryCatalog } from '../shared/LibraryCatalogContext';
import LibraryLink from '../shared/LibraryLink';
import { storedFlowRows } from '../flows/storedFlows';

export default function ResumeLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const flow = useMemo(() => storedFlowRows(catalog, siteKey).find(row => row.definition.id === 'resume'), [catalog, siteKey]);
  const requirementNames = useMemo(() => new Map(confirmedRequirementBehaviors().map(record => [record.id, record.name])), []);
  const settings = useMemo(() => configurationRows(catalog, siteKey), [catalog, siteKey]);
  if (!flow) return <Typography variant="body2">Resume is unavailable for this Site.</Typography>;

  const { nodes, edges } = flow.definition;
  const sharedStart = nodes.findIndex(node => node.id === 'resume-request');
  const sharedSteps = nodes.slice(sharedStart).filter(node => node.id !== 'resume-session-expired');
  const sessionExpiry = nodes.find(node => node.id === 'resume-session-expired');
  const titles = new Map(nodes.map(node => [node.id, node.label]));
  function renderStep(node: FlowNodeDef) {
    const branches = edges.filter(edge => edge.source === node.id);
    const fieldPage = ['advisor-login', 'resume', 'resume-method', 'resume-code'].includes(node.pageId ?? '') ? node.pageId : undefined;
    return <Paper key={node.id} variant="outlined" component="li" sx={{ p: 2, mb: 1.5 }}>
      <Stack spacing={0.75}>
        <Typography component="h4" id={node.id} tabIndex={-1} variant="subtitle1" fontWeight={700} sx={{ scrollMarginTop: 120 }}>{node.label}</Typography>
        {node.description && <Typography variant="body2">{node.description}</Typography>}
        {branches.length > 0 && <Box component="ul" sx={{ pl: 3, my: 0 }}>
          {branches.map(edge => <Typography key={edge.id} component="li" variant="body2">
            {edge.condition && `${edge.condition} → `}
            <Link component="button" type="button" sx={{ textAlign: 'left' }} onClick={() => {
              const heading = document.getElementById(edge.target);
              heading?.focus({ preventScroll: true });
              heading?.scrollIntoView?.({ block: 'start' });
            }}>{titles.get(edge.target)}</Link>
          </Typography>)}
        </Box>}
        <Stack direction="row" gap={1.5} useFlexGap flexWrap="wrap" sx={{ typography: 'body2' }}>
          {[...(node.ruleKeys ?? []), ...(node.workflowKeys ?? [])].map(key => <LibraryLink key={key} domain="rules" filters={{ q: key }}>{requirementNames.get(key) ?? key}</LibraryLink>)}
        </Stack>
        {fieldPage && <LibraryLink domain="validation" filters={{ view: 'fields', pages: fieldPage }}>Field checks for this step</LibraryLink>}
        <StoryExampleLinks stories={resumeExamples[node.id]} />
      </Stack>
    </Paper>;
  }
  return <Stack spacing={1.5} component="section" aria-labelledby="resume-paths">
    <Typography component="h2" id="resume-paths" variant="h6">Resume application paths</Typography>
    <Typography variant="body2">{flow.definition.intro}</Typography>
    <Typography variant="body2">
      {siteKey === 'all' ? 'Global recovery settings apply to every Site.' : 'This Site inherits the global recovery settings.'}{' '}
      <LibraryLink domain="flows" filters={{ flow: 'resume', view: 'diagram', projectState: 'All', libraryTemplate: 'all' }}>Open the Resume flow diagram</LibraryLink>
    </Typography>
    <EffectiveRequirementSettings page="Resume" selected={siteKey !== 'all'}
      rows={linkedRequirementSettings(settings, flow.settings.map(setting => setting.key))} />
    <LibraryLink domain="validation" filters={{ view: 'pages', pages: 'resume-workflow' }}>Shared verification checks</LibraryLink>
    <LibraryLink domain="rules" filters={{ q: 'advisor-deletion-notifications' }}>Advisor deletion notice</LibraryLink>
    <Typography component="h3" variant="subtitle1" fontWeight={700}>Entry paths</Typography>
    <Box component="ul" aria-label="Resume entry paths" sx={{ listStyle: 'none', p: 0, m: 0 }}>{nodes.slice(0, sharedStart).map(renderStep)}</Box>
    <Typography component="h3" variant="subtitle1" fontWeight={700}>Shared verification</Typography>
    <Box component="ol" aria-label="Shared verification steps" sx={{ pl: 3, my: 0 }}>{sharedSteps.map(renderStep)}</Box>
    {sessionExpiry && <Box component="ul" aria-label="Verification session expiry" sx={{ listStyle: 'none', p: 0, m: 0 }}>{renderStep(sessionExpiry)}</Box>}
  </Stack>;
}
