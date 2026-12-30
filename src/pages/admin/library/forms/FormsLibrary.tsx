import { useContext, useMemo } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import BrowseTable from '../../../../components/docs/BrowseTable';
import { applicationFormHostingDefinition, applicationFormRows } from '../../../../domain/applicationForms';
import { requirementComponentKey } from '../../../../domain/requirementComponents.mjs';
import { resolveCompiledPrototypeLibrary } from '../../../../domain/prototypeLibrary';
import { resolveCoverageJourneyPolicy } from '../../../../domain/coverageJourneyPolicy';
import { LibraryProjectContext } from '../../../../domain/libraryProjectState';
import { compileLibraryCatalog } from '../../../../services/libraryCatalogService';
import libraryLabels from '../../../../../requirements/global/admin/library.json';
import LibraryLink from '../shared/LibraryLink';
import { useLibraryCatalog } from '../shared/LibraryCatalogContext';
import { approvalPage, approvalPageLink, pageApplications, routedHomeQuote, sharedPageLink } from '../pages/pageLibraryPaths';
import { effectiveHealthPages } from '../shared/healthRequirements';
import PageRequirementLinks from '../pages/PageRequirementLinks';
import StoryExampleLinks from '../shared/StoryExampleLinks';
import { pageLayoutStories } from '../pages/pageStoryExamples';

const forms = applicationFormRows();
const internal = forms.filter(form => form.hosting === 'Internal').length;

/** The form stays global; its placements describe where the selected Site can use it. */
export default function FormsLibrary({ siteKey }: { siteKey: string }) {
  const project = useContext(LibraryProjectContext);
  const [search] = useSearchParams();
  const catalog = useLibraryCatalog();
  const library = useMemo(() => siteKey === 'all' ? undefined :
    resolveCompiledPrototypeLibrary(compileLibraryCatalog(catalog, siteKey).data, siteKey, catalog.revision), [catalog, siteKey]);
  const quote = routedHomeQuote(catalog, library?.site);
  const health = effectiveHealthPages(library);
  const pageKey = search.get('pages');
  const target = search.get('q');
  const focused = target && forms.some(form => form.id === target);
  const rows = forms
    .filter(form => (!pageKey || form.placements.some(placement => placement.kind === 'page' && placement.key === pageKey)) && (!focused || form.id === target))
    .map(form => ({
      ...form,
      projectApplications: form.placements.flatMap(placement => pageApplications(placement.key, form.id === 'quote-calculator')
        .filter(application => !application.postApproval || form.expressPostApproval)),
    }));
  const placementStatus = (id: string, pageKey: string) => {
    if (!library) return;
    const page = library.pages.find(page => page.key === pageKey);
    if (!page?.enabled) return 'Not used on this Site';
    if (id === 'quote-calculator') return quote ? 'Multi-page and Express Home' : 'No Home Quote on this Site';
    if (id === 'member-verification' || id === 'member-authentication') {
      return library.client.tpaIntegration?.mode === 'coverage-verification' ? 'When an active member matches in TPA' : 'Verification is not used on this Site';
    }
    if (id === 'dividend-notices') {
      const assigned = library.client.reviewPolicy?.blocks.some(block => block.fields.some(field => field.startsWith('dividend-')));
      if (pageKey === 'home') return assigned && library.client.features?.homeLandingNotice ? 'Notice only' : 'No dividend notice assigned';
      return assigned ? 'When the configured Review notice applies' : 'No dividend notice assigned';
    }
    if (page.definition.groupId === 'health' && !health.has(pageKey)) return 'Configured · No current product route';
    if (id === 'payment-credit-card' && !library.products.some(product =>
      resolveCoverageJourneyPolicy(library.site, product.id)?.payment.methods.some(option => option.method === 'credit-card'))) return 'No product offers credit card';
    return page.requirement && libraryLabels.pageRequirements[page.requirement];
  };
  const approvalOnly = project?.state === 'Future' || project?.template === 'express';
  const template = project?.template && project.template !== 'all' ? project.template :
    project?.state === 'Future' ? 'express' : library?.client.features?.defaultTemplate;
  return <Stack spacing={2}>
    <Typography variant="body2">{forms.length} forms · {internal} internally hosted · {forms.length - internal} externally hosted. {applicationFormHostingDefinition}</Typography>
    <Typography variant="body2" color="text.secondary">The global template inventory includes each form once. Used on shows its placement and Site participation.</Typography>
    {pageKey && <Stack direction="row" gap={2} sx={{ typography: 'body2' }}>
      <LibraryLink domain="pages" filters={sharedPageLink(pageKey)}>Page definition</LibraryLink>
      <LibraryLink domain="forms" filters={{ projectState: 'All', libraryTemplate: 'all' }}>Browse all forms</LibraryLink>
    </Stack>}
    {search.get('table') !== 'express-records' && <BrowseTable label="Forms" tableName="forms" rows={rows} rowKey={form => form.id} hiddenColumns={['displayId']} columns={[
      { id: 'form', label: 'Form', width: 250, value: form => form.name, render: form => <Typography variant="body2" fontWeight={700}>{form.name}</Typography> },
      { id: 'hosting', label: 'Hosting', width: 120, value: form => form.hosting, filter: true, tag: true },
      { id: 'usedIn', label: 'Used on', width: 240, value: form => form.placements.map(page => page.name).join(', '), filter: true,
        filterValues: form => form.placements.map(page => page.name),
        render: form => <Stack spacing={1}>{form.placements.map(placement => {
          if (placement.kind === 'component') return <LibraryLink key={placement.key} domain="components"
            filters={{ q: requirementComponentKey(placement.key), projectState: 'All', libraryTemplate: 'all' }}>{placement.name}</LibraryLink>;
          const deferred = form.expressPostApproval && approvalPage(placement.key);
          const status = placementStatus(form.id, placement.key);
          return <Stack key={placement.key} spacing={0.25} alignItems="flex-start">
            {deferred && approvalOnly && <LibraryLink domain="pages" filters={approvalPageLink(placement.key)}>{deferred.name}</LibraryLink>}
            {form.id === 'dividend-notices' && placement.key === 'home'
              ? <LibraryLink domain="content" filters={{ usedInPage: 'home', q: 'home.landingNotice', projectState: 'All', libraryTemplate: 'all' }}>Home notice wording</LibraryLink>
              : <LibraryLink domain="pages" filters={sharedPageLink(placement.key)}>{placement.name}{deferred && ' intake'}</LibraryLink>}
            {deferred && !approvalOnly && <LibraryLink domain="pages" filters={approvalPageLink(placement.key)}>{deferred.name}</LibraryLink>}
            {status && <Typography variant="caption" color="text.secondary">{status}</Typography>}
          </Stack>;
        })}</Stack> },
      { id: 'description', label: 'Description', width: 350, value: form => form.description,
        render: form => {
          const placement = form.placements.find(placement => placement.kind === 'page' &&
            (pageKey ? placement.key === pageKey : form.id !== 'dividend-notices' || placement.key === 'review'));
          const page = placement && catalog.data.pages.find(page => page.key === placement.key);
          const participates = !library || !!placement && library.pages.some(page => page.key === placement.key && page.enabled)
            && (page?.definition.groupId !== 'health' || health.has(placement.key));
          return <Stack spacing={0.75}>
            <Typography variant="body2">{form.description}</Typography>
            {form.prototype.note && <Typography variant="caption" color="text.secondary">
              {form.prototype.mode !== 'Portal UI' && `${form.prototype.mode} · `}{form.prototype.note}
            </Typography>}
            <LibraryLink domain="components" filters={{
              ...(form.target.component && { q: requirementComponentKey(form.target.component) }),
              ...(placement && { pages: placement.key }),
              projectState: 'All', libraryTemplate: template ?? 'all',
            }}>{form.target.component ? 'Component definition' : 'Page components'}</LibraryLink>
            {form.expressPostApproval && template === 'express' && placement &&
              <StoryExampleLinks stories={pageLayoutStories(placement.key, template)} />}
            {placement && <Box component="details">
              <Box component="summary" sx={{ cursor: 'pointer', typography: 'body2' }}>Rules and flows</Box>
              <PageRequirementLinks page={placement.key}
                group={page?.definition.groupId} participates={participates}
                template={form.id === 'quote-calculator' && template === 'single' ? 'multi' : template}
                routedQuote={quote} />
            </Box>}
          </Stack>;
        } },
    ]} />}
  </Stack>;
}
