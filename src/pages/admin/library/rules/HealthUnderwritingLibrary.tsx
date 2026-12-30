import { Box, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { useMemo } from 'react';
import express from '../../../../../requirements/global/express.json';
import { healthRoutingRows } from '../../../../content/docs/flows/healthRouting';
import type { HealthQuestionnairePolicy } from '../../../../domain/configuredHealthQuestionnaire';
import { resolveCoverageJourneyPolicy } from '../../../../domain/coverageJourneyPolicy';
import { getRiderOnlyOptions } from '../../../../domain/coverageRiderOnly';
import { isSelectionPolicy } from '../../../../domain/coverageSelectionPolicy';
import { resolvePageCatalog } from '../../../../domain/pageCatalog';
import { resolveCompiledPrototypeLibrary } from '../../../../domain/prototypeLibrary';
import { validatePrototypeHandoffs } from '../../../../domain/prototypeHandoffs.mjs';
import { compileLibraryCatalog } from '../../../../services/libraryCatalogService';
import { freshStartSource } from '../../../../domain/freshStartCatalog';
import { formatUSD } from '../../../../utils/formatUSD';
import { productBenefitDetails } from '../coverage/coverageProductPolicies';
import { libraryApplicantLabel } from '../shared/libraryApplicants';
import { humanize, libraryImplementation } from '../shared/libraryRecordColumns';
import { useLibraryCatalog } from '../shared/LibraryCatalogContext';
import LibraryLink from '../shared/LibraryLink';
import OrderedRequirementCards from '../shared/OrderedRequirementCards';
import StoryExampleLinks, { type StoryExampleLink } from '../shared/StoryExampleLinks';
import { healthDetailLimitKey, healthHandoffPath, healthValidationKey, productHealthRoutes, siteHealthQuestionnaires } from '../shared/healthRequirements';
import { configurationRows } from '../configurations/configurationRows';
import EffectiveRequirementSettings from '../configurations/EffectiveRequirementSettings';

const intakePath = 'health-underwriting-intake';
const onlinePath = 'health-online-questionnaire-path';
const sharedScope = { projectState: 'All', libraryTemplate: 'all' };
const expressScope = { projectState: 'All', libraryTemplate: 'express' };
const expressReview = express.records.find(record => record.id === 'express-underwriting-review')!;
const expressSetup = express.records.find(record => record.id === 'express-post-approval')!;
const routeNames = new Map(healthRoutingRows.map(row => [row.pageId, row.pageLabel]));
const pageLabel = (page: string | null) => page === null ? 'No online Health page' : routeNames.get(page) ?? humanize(page);
const formatAmount = (amount: number) => formatUSD(amount, 0);
const assignedProductConditions: Record<keyof HealthQuestionnairePolicy['variants'][number]['when'], string> = {
  any: 'Includes at least one of',
  none: 'Excludes',
  only: 'Limited to',
  otherThan: 'Includes a product outside',
};
const storyExamples: Record<string, readonly StoryExampleLink[]> = {
  'health-si': [['pages-health-simplified-issue--member-and-spouse', 'Simplified Issue with two applicants']],
  'health-tele': [
    ['pages-health-tele--restored-details', 'Default TELE with restored details'],
    ['pages-health-tele--full-source-questionnaire', 'Configured Life questionnaire'],
    ['pages-health-tele--critical-illness-questionnaire', 'CI within TELE'],
    ['pages-health-tele--california-wording', 'CI in California'],
  ],
  'health-di-supp': [['pages-health-di-supp--supplemental-questionnaire', 'Assigned Disability supplement']],
  'health-cir': [['pages-health-chronic-illness-rider--member-and-spouse', 'Assigned Chronic Illness Rider questions']],
  'health-qd': [['pages-health-quickdecision--processing', 'Prototype stand-in images']],
};
const sharedExamples: readonly StoryExampleLink[] = [
  ['forms-health-question-list--member-and-spouse', 'Shared Member and Spouse layout'],
  ['forms-health-question--repeated-details', 'Shared detail record editor'],
];
const underwritingExamples: readonly StoryExampleLink[] = [
  ['pages-review-whole-page--connecticut-disability', 'Disability underwriting consent on Review'],
];
const { prototypeHandoffs, sitePrototypeHandoffs } = freshStartSource();

export default function HealthUnderwritingLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const { data, library } = useMemo(() => {
    const { data } = compileLibraryCatalog(catalog, siteKey);
    return {
      data,
      library: siteKey === 'all' ? undefined : resolveCompiledPrototypeLibrary(data, siteKey, catalog.revision),
    };
  }, [catalog, siteKey]);
  const pages = resolvePageCatalog(data, library?.site.siteKey).filter(page => page.definition.groupId === 'health');
  const effective = library?.site.configuration;
  const productName = (key: string) => library?.products.find(product => product.id === key)?.name ?? key;
  const handoff = validatePrototypeHandoffs(library?.settings.prototypeHandoffs ?? prototypeHandoffs)['health-qd'];
  const handoffSource = sitePrototypeHandoffs[siteKey]?.['health-qd']
    ? `Site assignment · requirements/sites/${siteKey}/configurations/prototype-handoffs.json` : 'Global default · requirements/global/prototype-fixtures/handoffs.json';
  const settings = useMemo(() => configurationRows(catalog, siteKey).filter(row =>
    row.key === healthDetailLimitKey || row.key === 'pages.requirements.health-cir'), [catalog, siteKey]);
  const productPaths = library?.products.map(product => {
    const policy = resolveCoverageJourneyPolicy(library.site, product.id);
    const productPolicy = library.site.configuration.products.find(row => row.productKey === product.id)!;
    const selection = productPolicy.selectionPolicies.length === 1 ? productPolicy.selectionPolicies[0].value : undefined;
    const riderOnly = isSelectionPolicy(selection) && selection.modes.includes('rider-only') ? {
      pathway: selection.healthForRiderOnly ? 'Full underwriting' : product.underwritingType,
      applicants: product.applicants.filter(applicant => selection.riderOnlyApplicants.includes(applicant) && getRiderOnlyOptions(product, applicant).length),
    } : undefined;
    const routes = productHealthRoutes(library, product);
    return {
      product, policy, routes, riderOnly,
      underwriting: productBenefitDetails(product, productPolicy, policy).underwriting,
      source: libraryImplementation(productPolicy.journeyPolicies[0]?.provenance.at(-1)?.sourceReference ?? undefined, 'Effective product assignment'),
    };
  }) ?? [];

  return <Stack component="section" spacing={2} aria-labelledby="health-underwriting-paths">
    <Typography component="h2" id="health-underwriting-paths" variant="h6">Health and Underwriting paths</Typography>
    <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
      <LibraryLink domain="rules" filters={{ q: 'review-jurisdiction-and-consent', ...sharedScope }}>Review and consent</LibraryLink>
      <LibraryLink domain="rules" filters={{ view: 'submission' }}>Review through Receipt paths</LibraryLink>
      <LibraryLink domain="rules" filters={{ view: 'form-transitions' }}>Form transitions and saving</LibraryLink>
      <LibraryLink domain="rules" filters={{ view: 'coverage-quote' }}>Coverage elections</LibraryLink>
    </Stack>
    <OrderedRequirementCards ids={[intakePath, onlinePath]} details={id => id === intakePath
      ? <>
        <LibraryLink domain="validation" filters={{ view: 'pages', pages: 'coverage', q: 'underwriting' }}>Underwriting checks on Coverage Next</LibraryLink>
        <StoryExampleLinks stories={underwritingExamples} />
      </>
      : <>
        <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
          <LibraryLink domain="validation" filters={{ view: 'pages', pages: healthValidationKey }}>Shared questionnaire checks</LibraryLink>
          <LibraryLink domain="validation" filters={{ view: 'fields', pages: healthValidationKey }}>Effective fields and detail checks</LibraryLink>
        </Stack>
        <StoryExampleLinks stories={sharedExamples} />
      </>} />
    <EffectiveRequirementSettings page="Health and Underwriting" selected={!!library} rows={[
      ...settings.map(row => ({
        key: row.key, label: <LibraryLink domain="configurations" filters={{ view: 'portal', q: row.key }}>{row.name}</LibraryLink>,
        value: row.effectiveValue ?? row.values, source: row.valueSource ?? 'Global definitions',
      })),
      {
        key: healthHandoffPath, label: <LibraryLink domain="configurations" filters={{ view: 'portal', q: healthHandoffPath }}>QuickDecision prototype sequence</LibraryLink>,
        value: handoff.map(screen => `${screen.alt} · ${screen.src ? 'Image assigned' : screen.placeholder ?? 'Placeholder'}`).join('\n'),
        source: handoffSource,
      },
    ]} />
    <Stack component="section" spacing={1} aria-labelledby="health-page-order">
      <Typography id="health-page-order" component="h3" variant="subtitle1" fontWeight={700}>
        {library ? 'Effective Site Health page order' : 'Global Health page order'}
      </Typography>
      <TableContainer>
        <Table size="small" aria-label="Health page order" sx={{ '& td, & th': { verticalAlign: 'top' } }}>
          <TableHead><TableRow><TableCell>Page</TableCell><TableCell>Participation</TableCell><TableCell>Questionnaire or handoff</TableCell><TableCell>Details</TableCell></TableRow></TableHead>
          <TableBody>{pages.map(page => {
            const route = healthRoutingRows.find(row => row.pageId === page.key)!;
            const assignment = effective?.pages.find(row => row.key === page.key);
            const policies = library ? siteHealthQuestionnaires(library, page.key) : [];
            const qd = page.key === 'health-qd';
            const wouldRoute = productPaths.some(({ routes }) => routes.some(route => route.destinations.some(destination => destination === page.key)));
            return <TableRow key={page.key}>
              <TableCell component="th" scope="row">
                <LibraryLink domain="pages" filters={{ q: page.key, ...sharedScope }}>{route.pageLabel}</LibraryLink>
              </TableCell>
              <TableCell>
                {library && <Typography variant="body2" fontWeight={600}>
                  {assignment?.requirement === 'none' ? 'Disabled for this Site' : wouldRoute ? 'Available when assigned' : 'No assigned product or rider route'}
                </Typography>}
                <Typography variant="body2">{route.condition}</Typography>
              </TableCell>
              <TableCell>
                <Typography variant="body2">{route.purpose}</Typography>
                {qd && <Typography variant="body2">{handoff.length} configured prototype {handoff.length === 1 ? 'screen' : 'screens'}</Typography>}
                {policies.map(({ key, policy, provenance, active }) => <Box key={key} component="details">
                  <Box component="summary" sx={{ cursor: 'pointer', fontWeight: 600 }}>
                    {policy.whenRider ? productName(policy.whenRider.productKey) + ' · ' + policy.whenRider.riderId.toUpperCase()
                      : policy.whenProducts?.map(productName).join(', ') ?? 'Assigned questionnaire'} · {policy.variants.length} {policy.variants.length === 1 ? 'variant' : 'variants'}
                  </Box>
                  <Typography variant="body2">{!active || !wouldRoute ? 'Inactive · ' : ''}{policy.applicability === 'site' ? 'Site assignment' : policy.associationKeys.map(key => library?.associationContext.associations.find(row => row.id === key)?.name ?? key).join(', ')}</Typography>
                  {policy.whenProcessing && <Typography variant="body2">{humanize(policy.whenProcessing)}</Typography>}
                  <Box component="ul" sx={{ pl: 2, my: 0.5 }}>
                    {policy.variants.map(variant => <Typography key={variant.key} component="li" variant="body2">
                      <strong>{humanize(variant.key)}</strong>{` · ${variant.items.length} ordered items`}
                      {Object.entries(variant.when).map(([condition, products]) => <Box key={condition}>
                        {assignedProductConditions[condition as keyof typeof assignedProductConditions]} {products.map(productName).join(', ')}
                      </Box>)}
                      {!!variant.supersededPages?.length && <Box>Replaces {variant.supersededPages.map(pageLabel).join(', ')} for this adult</Box>}
                    </Typography>)}
                  </Box>
                  <Typography variant="caption">{libraryImplementation(provenance.at(-1)?.sourceReference ?? undefined, 'Effective questionnaire assignment')}</Typography>
                  <Box><LibraryLink domain="fields" filters={{ pages: page.key, ...sharedScope }}>Assigned question and field definitions</LibraryLink></Box>
                </Box>)}
              </TableCell>
              <TableCell><Stack spacing={0.5}>
                <LibraryLink domain={qd ? 'rules' : 'validation'} filters={qd ? { q: 'health-external-qd-boundary', ...sharedScope } : { view: 'pages', pages: page.key }}>
                  {qd ? 'Provider handoff' : 'Page validations'}
                </LibraryLink>
                {!qd && <LibraryLink domain="validation" filters={{ view: 'fields', pages: page.key }}>Field and detail checks</LibraryLink>}
                <StoryExampleLinks stories={storyExamples[page.key]} />
              </Stack></TableCell>
            </TableRow>;
          })}</TableBody>
        </Table>
      </TableContainer>
    </Stack>
    {library && <Box component="details">
      <Box component="summary" sx={{ cursor: 'pointer', color: 'primary.main', fontWeight: 600 }}>Effective underwriting by product</Box>
      <TableContainer>
        <Table size="small" aria-label="Effective underwriting by product" sx={{ '& td, & th': { verticalAlign: 'top' } }}>
          <TableHead><TableRow><TableCell>Product</TableCell><TableCell>Pathways and limits</TableCell><TableCell>Possible Health pages by applicant</TableCell></TableRow></TableHead>
          <TableBody>{productPaths.map(({ product, policy, routes, riderOnly, underwriting, source }) => <TableRow key={product.id}>
            <TableCell component="th" scope="row">
              <LibraryLink domain="coverage" filters={{ product: product.id, ...sharedScope }}>{product.name}</LibraryLink>
              <Typography variant="caption" display="block">{source}</Typography>
            </TableCell>
            <TableCell>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>{underwriting}</Typography>
              {!!policy?.provisional && <Typography variant="body2">Provisional product default</Typography>}
              {!!riderOnly?.applicants.length && <Typography variant="body2">
                Rider-only processing · {riderOnly.applicants.map(libraryApplicantLabel).join(', ')} · {riderOnly.pathway}
              </Typography>}
              {Object.entries(policy?.healthPageByUnderwriting ?? {}).map(([pathway, page]) =>
                <Typography variant="body2" key={pathway}>{pathway} · {pageLabel(page)}</Typography>)}
              {policy?.quickDecision && <Box component="details">
                <Box component="summary" sx={{ cursor: 'pointer', fontWeight: 600 }}>QuickDecision limits</Box>
                <Typography variant="body2">{policy.quickDecision.applicants.map(libraryApplicantLabel).join(', ')} · Ages {policy.quickDecision.minimumAgeYears}–{policy.quickDecision.maximumAgeYears}</Typography>
                <Typography variant="body2">{formatAmount(policy.quickDecision.minimumAmount)}–{formatAmount(policy.quickDecision.maximumAmount)}</Typography>
                {!!policy.quickDecision.excludedJurisdictions.length && <Typography variant="body2">Excluded in {policy.quickDecision.excludedJurisdictions.join(', ')}</Typography>}
                {policy.quickDecision.spouseRequiresMember && <Typography variant="body2">Spouse amount may not exceed elected member coverage</Typography>}
                {policy.quickDecision.aggregate && <Typography variant="body2">Maximum combined existing and requested coverage {formatAmount(policy.quickDecision.aggregate.maximum)} · {policy.quickDecision.aggregate.productKeys.map(productName).join(', ')}</Typography>}
              </Box>}
            </TableCell>
            <TableCell>
              {routes.map(({ applicant, destinations }) => <Typography variant="body2" key={applicant}>
                {libraryApplicantLabel(applicant)} · {destinations.length ? destinations.map(pageLabel).join(', ') : 'No assigned online Health page'}
              </Typography>)}
            </TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </TableContainer>
    </Box>}
    <Box component="section" aria-labelledby="express-underwriting-path">
      <Typography id="express-underwriting-path" component="h3" variant="subtitle1" fontWeight={700}>{expressReview.name}</Typography>
      <Typography variant="body2">{expressReview.detail}</Typography>
      <Box component="ol" sx={{ pl: 3 }}>
        {expressReview.steps?.map(step => <Typography key={typeof step === 'string' ? step : step.reference} component="li" variant="body2">
          {typeof step === 'string' ? step : <LibraryLink domain="rules" filters={{ q: step.reference, table: 'express-records', ...expressScope }}>{expressSetup.name}</LibraryLink>}
        </Typography>)}
      </Box>
      <LibraryLink domain="flows" filters={{ flow: 'express', ...expressScope }}>Express application and review</LibraryLink>
    </Box>
  </Stack>;
}
