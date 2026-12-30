import { Box, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { useMemo } from 'react';
import StoryExampleLinks, { type StoryExampleLink } from '../shared/StoryExampleLinks';
import { resolveAvailableApplicants, restrictCoverageApplicants } from '../../../../config/client/coverageApplicantScope';
import { getCategoryQuestionFieldIds } from '../../../../config/coverageQuestionRequirements';
import { coverageFactFieldIds } from '../../../../config/fields/coverageFactFields';
import { getQuoteQuestionFieldIds, homeQuoteFieldIds } from '../../../../config/fields/homeQuoteFields';
import { resolveHomePresentation } from '../../../../config/homepagePresentation';
import { inspectSiteAggregates } from '../../../../domain/aggregateInspection';
import { orderCoveragePresentation } from '../../../../domain/coveragePresentation';
import { freshStartSource } from '../../../../domain/freshStartCatalog';
import { templateLabels } from '../../../../domain/libraryProjectState';
import { resolveCompiledPrototypeLibrary } from '../../../../domain/prototypeLibrary';
import { isRatePresentationPolicy } from '../../../../domain/ratePresentation';
import { compileLibraryCatalog } from '../../../../services/libraryCatalogService';
import { configurationRows } from '../configurations/configurationRows';
import { libraryApplicantText } from '../shared/libraryApplicants';
import { humanize, libraryImplementation } from '../shared/libraryRecordColumns';
import { useLibraryCatalog } from '../shared/LibraryCatalogContext';
import LibraryLink from '../shared/LibraryLink';
import OrderedRequirementCards from '../shared/OrderedRequirementCards';

const paths = [
  'coverage-page-stages', 'quote-estimate-path', 'coverage-product-reveal', 'coverage-product-selection',
  'coverage-tpa-inforce-amounts', 'coverage-estimate-summary',
  'coverage-application-next-checks', 'quote-apply-carry-forward', 'home-quote-entry-handoff', 'coverage-selection-policy',
];
const settingsIds = [
  'estimated-rate-frequency', 'estimated-rate-frequency-toggle', 'coverage-cost-breakdown', 'coverage-increase-note',
  'coverage-amount-order', 'coverage-amount-default-mode', 'coverage-amount-default-value', 'coverage-amount-locked',
  'coverage-new-application-minimum-amount', 'coverage-verified-existing-minimum-amount', 'coverage-member-benefit-submit-minimum',
];
const inForceId = 'coverage-deduct-inforce-amount';
const examples: Record<string, readonly StoryExampleLink[]> = {
  'coverage-page-stages': [['pages-coverage-whole-page--interactive', 'Coverage questions and product reveal']],
  'quote-estimate-path': [['coverage-commerce-quotecalculator--multiple-term-products', 'Estimates for multiple products']],
  'coverage-product-reveal': [['coverage-commerce-quotecalculator--collects-eligibility', 'Quote with standalone eligibility inputs']],
  'coverage-product-selection': [
    ['pages-coverage-whole-page--campaign-amount-controls', 'Campaign amount and lock'],
    ['pages-coverage-whole-page--preselected-base-coverage', 'Preselected base coverage'],
  ],
  'coverage-tpa-inforce-amounts': [['pages-coverage-whole-page--verified-existing-member', 'Verified in-force coverage']],
  'coverage-estimate-summary': [['pages-coverage-whole-page--reference-rate-table', 'Reference rate table']],
  'coverage-application-next-checks': [
    ['pages-coverage-whole-page--entry-link-with-unavailable-selections', 'Correct an unavailable election'],
    ['pages-coverage-whole-page--dependent-only-confirmation', 'Dependent-only confirmation'],
  ],
  'quote-apply-carry-forward': [['coverage-commerce-quotecalculator--eligibility-already-known', 'Apply with answers from Home']],
  'home-quote-entry-handoff': [['pages-home-whole-page--default', 'Open Quote from Home']],
};
const { configurationBindings } = freshStartSource();
const allStates = { projectState: 'All' };

export default function CoverageQuoteLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const { data } = useMemo(() => compileLibraryCatalog(catalog, siteKey), [catalog, siteKey]);
  const site = data.sites.find(row => row.key === siteKey);
  const library = useMemo(() => site ? resolveCompiledPrototypeLibrary(data, site.key, catalog.revision) : undefined, [data, site, catalog.revision]);
  const { settings, homeSetting } = useMemo(() => {
    const rows = configurationRows(catalog, siteKey);
    const settings = [...settingsIds, inForceId].flatMap(id => {
      const row = rows.find(row => row.referenceKey === id || row.path && row.path === configurationBindings[id]);
      return row ? [row] : [];
    });
    return { settings, homeSetting: rows.find(row => row.path === configurationBindings['home-variant']) };
  }, [catalog, siteKey]);
  const ratePolicy = library?.site.configuration.ratePresentationPolicies[0];
  const rate = isRatePresentationPolicy(ratePolicy?.value) ? ratePolicy.value : undefined;
  const assignedHome = library?.client.features?.homePageVariant ?? 'default';
  const routedHome = resolveHomePresentation(assignedHome, rate);
  const quoteAvailable = routedHome === 'default' || routedHome === 'quoteFirst';
  const aggregates = library ? inspectSiteAggregates(library.site).filter(row => row.category === 'LI') : [];
  const assignments = library ? orderCoveragePresentation(
    restrictCoverageApplicants(library.products, resolveAvailableApplicants(library.client.applicantExperience?.coveredPeople)),
    library.client.coverages,
  ) : undefined;
  const quoteFields = new Map(library?.fieldSurfaces.quoteInputs.mapping.fields.map(field => [field.id, field.label]));
  const coverageFields = new Map(library?.site.configuration.pages.find(page => page.key === 'coverage')
    ?.fields.filter(field => field.included).map(field => [field.key, field.definition.label]));
  const questionLabels = (ids: string[], fields: Map<string, string>) => [...new Set(ids.flatMap(id => fields.get(id) ?? []))].join(', ') || 'None assigned';

  return <Stack component="section" spacing={2} aria-labelledby="coverage-quote-paths">
    <Typography component="h2" id="coverage-quote-paths" variant="h6">Coverage and Quote paths</Typography>
    <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
      <LibraryLink domain="coverage" filters={allStates}>Product and applicant policies</LibraryLink>
      <LibraryLink domain="coverage" filters={{ view: 'amounts', ...allStates, table: 'productAmountRules' }}>Coverage amount schedules</LibraryLink>
      <LibraryLink domain="configurations" filters={{ view: 'coverage', ...allStates }}>Coverage settings</LibraryLink>
      <LibraryLink domain="validation" filters={{ view: 'pages', pages: 'coverage-quote' }}>Coverage and Quote validations</LibraryLink>
      <LibraryLink domain="flows" filters={{ flow: 'quote', libraryTemplate: 'multi', ...allStates }}>Quote flow diagram</LibraryLink>
    </Stack>
    <Box component="details">
      <Box component="summary" sx={{ cursor: 'pointer', color: 'primary.main', fontWeight: 600 }}>
        {site ? 'Effective Site offering and settings' : 'Global Coverage and Quote settings'}
      </Box>
      <TableContainer>
        <Table size="small" aria-label="Coverage and Quote settings" sx={{ '& td': { verticalAlign: 'top' } }}>
          <TableHead><TableRow><TableCell>Setting</TableCell><TableCell>{site ? 'Effective value' : 'Global value'}</TableCell><TableCell>Source</TableCell></TableRow></TableHead>
          <TableBody>
            {site && <TableRow>
              <TableCell><LibraryLink domain="pages" filters={{ q: 'home', ...allStates }}>Home Quote entry</LibraryLink></TableCell>
              <TableCell>
                {quoteAvailable ? 'Available in the default Multi-page and Express Home layout' : 'Unavailable in the default Multi-page and Express Home layout'}
                <Typography variant="body2">Single-page opens the embedded application.</Typography>
                <Typography variant="body2">Default template · {templateLabels[site.templateType]}</Typography>
                <Typography variant="body2">Routed Home layout · {humanize(routedHome)}</Typography>
                <Typography variant="body2">Coverage calculated estimates · {rate?.coverageQuoteEnabled ? 'Enabled' : 'Disabled'}</Typography>
                {!!rate?.suppressedAssociationKeys?.length && <Typography variant="body2">Estimate suppression by Association · {
                  rate.suppressedAssociationKeys.map(key => library?.associationContext.associations.find(association => association.id === key)?.name ?? key).join(', ')
                }</Typography>}
              </TableCell>
              <TableCell><Stack spacing={0.5}>
                <LibraryLink domain="configurations" filters={{ view: 'portal', q: configurationBindings['home-variant'], ...allStates }}>Home layout setting</LibraryLink>
                <Typography variant="body2">{humanize(assignedHome)} · {homeSetting?.valueSource ?? 'Global default'}</Typography>
                <LibraryLink domain="configurations" filters={{ view: 'coverage', q: 'Rate presentation', ...allStates }}>Rate presentation</LibraryLink>
                <Typography variant="body2">{libraryImplementation(ratePolicy?.provenance.at(-1)?.sourceReference ?? undefined, 'Global rate default')}</Typography>
              </Stack></TableCell>
            </TableRow>}
            {settings.map(row => <TableRow key={row.key}>
              <TableCell><LibraryLink domain="configurations" filters={{ view: 'coverage', q: row.path ?? row.name, ...allStates }}>{row.name}</LibraryLink></TableCell>
              <TableCell sx={{ whiteSpace: 'pre-line' }}>
                {row.effectiveValue ?? row.values}
                {site && row.productAssignments?.map(assignment => <Typography
                  key={`${assignment.productKey}:${assignment.applicants}:${assignment.ages ?? ''}:${assignment.value}`}
                  variant="body2" sx={{ mt: 0.5 }}>
                  {assignment.product} · {assignment.applicants}{assignment.ages && ` · Ages ${assignment.ages}`} · {assignment.value}
                </Typography>)}
              </TableCell>
              <TableCell>{row.valueSource ?? (row.productAssignments?.length ? 'Effective product assignments' : 'Global definition')}</TableCell>
            </TableRow>)}
            {aggregates.map(row => <TableRow key={row.key}>
              <TableCell><LibraryLink domain="rules" filters={{ q: 'coverage-combined-life-submit-maximum', ...allStates }}>Combined Life limit</LibraryLink></TableCell>
              <TableCell>{row.maximum} · {libraryApplicantText(row.applicants)}</TableCell>
              <TableCell>{libraryImplementation(row.sources.join(' '), 'Effective product policy')}</TableCell>
            </TableRow>)}
          </TableBody>
        </Table>
      </TableContainer>
      {library && assignments && <>
        <Typography variant="subtitle2" component="h3" sx={{ mt: 2 }}>Assigned products and questions by category</Typography>
        <Typography variant="body2">Answers and entry-link restrictions can narrow the available products and questions.</Typography>
        <TableContainer>
          <Table size="small" aria-label="Assigned products and questions by category" sx={{ '& td': { verticalAlign: 'top' } }}>
            <TableHead><TableRow><TableCell>Category</TableCell><TableCell>Products and applicants</TableCell><TableCell>Coverage questions</TableCell><TableCell>Quote questions</TableCell></TableRow></TableHead>
            <TableBody>{assignments.categories.map(id => {
              const products = assignments.products.filter(product => product.categoryId === id);
              if (!products.length) return null;
              const member = getCategoryQuestionFieldIds([id], 'self', library.client.coverages, library);
              const spouse = products.some(product => product.applicants.includes('spouse'))
                ? getCategoryQuestionFieldIds([id], 'spouse', library.client.coverages, library) : [];
              const additional = coverageFactFieldIds(products, undefined, 'presented', library);
              const estimate = getQuoteQuestionFieldIds(library.client, [id], library).filter(field => homeQuoteFieldIds.includes(field));
              return <TableRow key={id}>
                <TableCell>{library.client.coverages.categoryNames?.[id] ?? data.coverageCategories.find(row => row.key === id)?.definition.label ?? id}</TableCell>
                <TableCell><Stack spacing={0.5}>{products.map(product => <Typography key={product.id} variant="body2">
                  <LibraryLink domain="coverage" filters={{ product: product.id, ...allStates }}>{product.name}</LibraryLink>{' · '}
                  {product.applicants.map(libraryApplicantText).join(', ')}
                </Typography>)}</Stack></TableCell>
                <TableCell>
                  <Typography variant="body2">Member · {questionLabels(member, coverageFields)}</Typography>
                  {spouse.length > 0 && <Typography variant="body2">Spouse · {questionLabels(spouse, coverageFields)}</Typography>}
                  {additional.length > 0 && <Typography variant="body2">Product facts · {questionLabels(additional, coverageFields)}</Typography>}
                </TableCell>
                <TableCell>{quoteAvailable ? questionLabels(estimate, quoteFields) : 'Quote unavailable in the default Home layout'}</TableCell>
              </TableRow>;
            })}</TableBody>
          </Table>
        </TableContainer>
      </>}
    </Box>
    <OrderedRequirementCards ids={paths} details={id => <>
      {id === 'coverage-product-selection' && <LibraryLink domain="configurations" filters={{ view: 'coverage', configurationSection: 'configurationSection-category-and-product-presentation' }}>Category and product order</LibraryLink>}
      {id === 'coverage-product-reveal' && <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
        <LibraryLink domain="validation" filters={{ view: 'fields', pages: 'coverage' }}>Coverage question checks</LibraryLink>
        <LibraryLink domain="validation" filters={{ view: 'fields', pages: 'quote' }}>Quote question checks</LibraryLink>
      </Stack>}
      {id === 'coverage-application-next-checks' && <LibraryLink domain="validation" filters={{ view: 'pages', pages: 'coverage' }}>Coverage submit checks</LibraryLink>}
      {id === 'quote-apply-carry-forward' && <LibraryLink domain="validation" filters={{ view: 'pages', pages: 'quote' }}>Quote Apply checks</LibraryLink>}
      {id === 'home-quote-entry-handoff' && <LibraryLink domain="validation" filters={{ view: 'fields', pages: 'home' }}>Home Quote entry checks</LibraryLink>}
      <StoryExampleLinks stories={examples[id]} />
    </>} />
  </Stack>;
}
