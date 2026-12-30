import { Box, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { useMemo } from 'react';
import express from '../../../../../requirements/global/express.json';
import { resolveIntakeFormFlow } from '../../../../config/formFlow';
import { expressLibraryPage } from '../../../../domain/libraryProjectState';
import { resolvePageCatalog } from '../../../../domain/pageCatalog';
import { compileLibraryCatalog } from '../../../../services/libraryCatalogService';
import { useLibraryCatalog } from '../shared/LibraryCatalogContext';
import LibraryLink from '../shared/LibraryLink';
import { configurationRows } from '../configurations/configurationRows';
import EffectiveRequirementSettings, { linkedRequirementSettings } from '../configurations/EffectiveRequirementSettings';
import { sessionConfigurationPaths } from '../shared/workflowLibrary';
import StoryExampleLinks from '../shared/StoryExampleLinks';
import { formTransitionExamples } from '../shared/workflowStoryExamples';
import OrderedRequirementCards from '../shared/OrderedRequirementCards';

const paths = [
  'form-next-transition', 'form-back-transition', 'form-browser-back', 'form-next-save',
  'form-submit-validation', 'form-navigation-destination', 'form-local-draft', 'form-transition-loading',
  'form-progress-stages',
];
const expressScope = { projectState: 'All', libraryTemplate: 'express' };
const intakeScope = { projectState: 'Current', libraryTemplate: 'all' };

export default function FormTransitionsLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const { data } = useMemo(() => compileLibraryCatalog(catalog, siteKey), [catalog, siteKey]);
  const site = data.sites.find(row => row.key === siteKey);
  const enabledPages = useMemo(() => resolvePageCatalog(data, site?.key).filter(page => page.enabled), [data, site?.key]);
  const currentOrder = resolveIntakeFormFlow('multi', enabledPages);
  const expressOrder = new Map(resolveIntakeFormFlow('express', enabledPages).map((page, index) => [page, index + 1]));
  const intake = enabledPages.filter(page => currentOrder.includes(page.definition.id));
  const advisorLogin = enabledPages.find(page => page.key === 'advisor-login');
  const deferred = express.postApprovalPages.filter(({ page }) => intake.some(row => row.key === page));
  const settings = useMemo(() => configurationRows(catalog, siteKey), [catalog, siteKey]);
  return <Stack spacing={2} component="section" aria-labelledby="form-transition-paths">
    <Typography component="h2" id="form-transition-paths" variant="h6">Form transition and save paths</Typography>
    <Stack direction="row" gap={2} useFlexGap flexWrap="wrap" sx={{ typography: 'body2' }}>
      <LibraryLink domain="rules" filters={{ view: 'start-new' }}>Start new application</LibraryLink>
      <LibraryLink domain="rules" filters={{ view: 'resume' }}>Resume</LibraryLink>
      <LibraryLink domain="flows" filters={{ flow: 'autosave', projectState: 'All' }}>Application saving flow</LibraryLink>
    </Stack>
    <EffectiveRequirementSettings page="Form and application session" selected={!!site}
      rows={linkedRequirementSettings(settings, ['site.templateType', ...sessionConfigurationPaths])} />
    <Box component="details">
      <Box component="summary" sx={{ cursor: 'pointer', color: 'primary.main', fontWeight: 600 }}>
        {site ? 'Effective Site form order and save policy' : 'Global form order and save policy'}
      </Box>
      <Stack spacing={1} sx={{ mt: 1 }}>
        <Typography component="h3" variant="subtitle2">Configured intake order by layout</Typography>
        <Typography variant="body2">
          Current answers can skip a configured page. See <LibraryLink domain="rules" filters={{ view: 'health-underwriting' }}>Health and Underwriting</LibraryLink> and{' '}
          <LibraryLink domain="rules" filters={{ view: 'submission' }}>Review through Receipt</LibraryLink> for the product and applicant conditions.
        </Typography>
        <Table size="small" aria-label="Multi-page and Single-page intake form order">
          <TableHead><TableRow><TableCell>Page</TableCell><TableCell>Multi-page / Single-page</TableCell><TableCell>Express</TableCell>{site && <TableCell>Site page setting</TableCell>}<TableCell>Save on submit</TableCell></TableRow></TableHead>
          <TableBody>{intake.map((page, index) => <TableRow key={page.key}>
              <TableCell><LibraryLink domain="pages" filters={{ q: page.key, ...intakeScope }}>{page.definition.displayName ?? page.key}</LibraryLink></TableCell>
              <TableCell>{index + 1}</TableCell>
              <TableCell>{expressOrder.get(page.definition.id) ?? 'After approval'}</TableCell>
              {site && <TableCell>{page.requirement}</TableCell>}
              <TableCell>{page.key === 'receipt' ? 'Read-only' : page.definition.saveProgress === false ? 'Skipped' : page.key === 'docusign' ? 'Depends on signing mode' : 'When supported by the application save service'}</TableCell>
            </TableRow>)}</TableBody>
        </Table>
        {deferred.length > 0 && <Typography component="h3" variant="subtitle2">Express collection after approval</Typography>}
        {deferred.length > 0 && <Box component="ul" aria-label="Express post-approval collection" sx={{ pl: 3, m: 0 }}>
          {deferred.map(item => {
            const record = expressLibraryPage(item.page, { state: 'All', template: 'express' })!;
            const continuation = enabledPages.find(page => page.key === item.continuesAt);
            return <Typography key={item.page} component="li" variant="body2">
              <LibraryLink domain="pages" filters={{ q: record.id, table: 'express-records', ...expressScope }}>{record.name}</LibraryLink>
              {' · Intake continues at '}
              <LibraryLink domain="pages" filters={{ q: item.continuesAt, ...expressScope }}>{continuation?.definition.displayName ?? item.continuesAt}</LibraryLink>
            </Typography>;
          })}
        </Box>}
        {advisorLogin && <>
          <Typography component="h3" variant="subtitle2">Advisor entry</Typography>
          <Typography variant="body2">
            <LibraryLink domain="pages" filters={{ q: advisorLogin.key, ...intakeScope }}>{advisorLogin.definition.displayName ?? advisorLogin.key}</LibraryLink>
            {advisorLogin.definition.saveProgress === false && ' · Save on submit is skipped'}
          </Typography>
        </>}
      </Stack>
    </Box>
    <OrderedRequirementCards ids={paths} details={id => <>
      {id === 'form-submit-validation' && <LibraryLink domain="validation" filters={{ view: 'pages', pages: 'form-route-page' }}>Shared form submission checks</LibraryLink>}
      {id === 'form-next-save' && <LibraryLink domain="validation" filters={{ view: 'states' }}>Technical failure and expiry states</LibraryLink>}
      <StoryExampleLinks stories={formTransitionExamples[id]} />
    </>} />
  </Stack>;
}
