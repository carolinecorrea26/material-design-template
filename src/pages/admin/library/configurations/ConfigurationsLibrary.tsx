import { Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, Typography } from '@mui/material';
import { useMemo } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import BrowseTable from '../../../../components/docs/BrowseTable';
import ExpandableCell from '../../../../components/docs/ExpandableCell';
import { useLibraryCatalog } from '../shared/LibraryCatalogContext';
import { configurationRows, type ConfigurationInspectionRow, type ProductConfigurationAssignment } from './configurationRows';
import { resolveCompiledEffectiveSite } from '../../../../domain/effectiveSite';
import { compileLibraryCatalog, type LibraryCatalog } from '../../../../services/libraryCatalogService';
import LibraryLink, { libraryHref } from '../shared/LibraryLink';
import LibrarySections from '../shared/LibrarySections';
import { GlobalEmailConfigurationTable, ClientEmailConfigurationTable } from '../../../../components/docs/EmailConfigurationTable';
import ThemesBrandingLibrary from './ThemesBrandingLibrary';
import UrlParametersLibrary from './UrlParametersLibrary';
import { libraryApplicantLabel } from '../shared/libraryApplicants';
import { libraryImplementation, readableValue } from '../shared/libraryRecordColumns';
import { eligibilityConfigurationPaths, membershipConfigurationPaths } from '../shared/entryEligibilityRequirements';
import { coverageQuoteConfigurationIds, coverageQuoteConfigurationPaths } from '../shared/coverageQuoteRequirements';
import { collectionRequirements } from '../shared/collectionRequirements';
import { contactConfigurationPaths, profileConfigurationPaths } from '../shared/applicationDetailRequirements';
import { healthDetailLimitKey, healthHandoffPath } from '../shared/healthRequirements';
import { reviewPresentationKey, signingPreviewPath } from '../shared/submissionRequirements';
import { homeNoticePath, resumeConfigurationPaths, sessionConfigurationPaths } from '../shared/workflowLibrary';
import library from '../../../../../requirements/global/admin/library.json';

const { labels, configurationViews } = library;

function configurationType(row: ConfigurationInspectionRow) {
  if (/^(emailSupport|coverages\.overrides)\./.test(row.path ?? '')) return;
  if (/^applicantExperience\.(contact|payment)\./.test(row.path ?? '')) return 'portal';
  if (/^applicant(Labels|Experience)\./.test(row.path ?? '') || row.path === 'applicantExperience') return 'applicants';
  if (row.group === 'Eligibility' || row.group === 'Membership') return 'applicants';
  if (row.owner === 'themes' || row.key === 'site.templateType') return 'theme';
  if (row.path?.startsWith('coverages.') || /^(Coverage|Category and product|Eligibility by product|Rates and presentation)/.test(row.group)) return 'coverage';
  return 'portal';
}

function ProductAssignments({ assignments, name, siteKey }: { assignments: ProductConfigurationAssignment[]; name: string; siteKey: string }) {
  return <TableContainer sx={{ maxHeight: 360 }}>
    <Table size="small" aria-label={`${name} assignments`} stickyHeader>
      <TableHead><TableRow>
        {siteKey === 'all' && <TableCell>Site</TableCell>}
        <TableCell>Product</TableCell><TableCell>Applicants</TableCell><TableCell>Ages</TableCell><TableCell>Value</TableCell><TableCell>Source</TableCell>
      </TableRow></TableHead>
      <TableBody>{assignments.map(assignment => <TableRow key={[assignment.siteKey, assignment.productKey, assignment.applicants, assignment.ages].join('/')}>
        {siteKey === 'all' && <TableCell>{assignment.site}</TableCell>}
        <TableCell><LibraryLink domain="coverage" filters={{ site: assignment.siteKey, product: assignment.productKey }}>{assignment.product}</LibraryLink></TableCell>
        <TableCell>{assignment.applicants}</TableCell><TableCell>{assignment.ages ?? '—'}</TableCell>
        <TableCell>{assignment.value}</TableCell><TableCell>{assignment.source}</TableCell>
      </TableRow>)}</TableBody>
    </Table>
  </TableContainer>;
}

function SettingsTable({ rows, siteKey }: { rows: ConfigurationInspectionRow[]; siteKey: string }) {
  if (!rows.length) return null;
  const displayedValue = (row: ConfigurationInspectionRow) => siteKey === 'all' ? row.values : row.effectiveValue ?? row.values;
  return <BrowseTable wideLayout label="Configurations" tableName="configurationDefinitions" hiddenColumns={['displayId']} rows={rows} rowKey={row => row.key} columns={[
    { id: 'name', label: labels.setting, width: 250, value: row => `${row.name} ${row.path ?? ''} ${row.source}`, render: row => <Stack spacing={0.5}>
      <Typography variant="body2" fontWeight={600}>{row.name}</Typography>
      <details><summary>Definition source</summary><Typography variant="caption">{libraryImplementation(row.source, row.referenceKey || row.key)}</Typography></details>
      {Object.entries(collectionRequirements).filter(([page, { name, mapping }]) =>
        row.key === `pages.requirements.${page}` || row.group === name || mapping.configurations.includes(row.referenceKey))
        .map(([page, { name, view }]) => <LibraryLink key={page} domain="rules" filters={{ view }}>Ordered {name} rules</LibraryLink>)}
      {row.path && [...eligibilityConfigurationPaths, ...membershipConfigurationPaths].includes(row.path) &&
        <LibraryLink domain="rules" filters={{ view: 'entry-eligibility' }}>Ordered Membership and Eligibility rules</LibraryLink>}
      {row.path && [...profileConfigurationPaths, ...contactConfigurationPaths].includes(row.path) &&
        <LibraryLink domain="rules" filters={{ view: 'application-details' }}>Ordered Profile and Contact rules</LibraryLink>}
      {(row.key === healthDetailLimitKey || row.key === 'pages.requirements.health-cir' || row.path === healthHandoffPath) &&
        <LibraryLink domain="rules" filters={{ view: 'health-underwriting' }}>Ordered Health and Underwriting rules</LibraryLink>}
      {(row.key === reviewPresentationKey || row.path === signingPreviewPath) &&
        <LibraryLink domain="rules" filters={{ view: 'submission' }}>Ordered Review through Receipt rules</LibraryLink>}
      {(coverageQuoteConfigurationIds.has(row.referenceKey) || row.path && coverageQuoteConfigurationPaths.has(row.path) || row.name === labels.ratePresentation) &&
        <LibraryLink domain="rules" filters={{ view: 'coverage-quote' }}>Ordered Coverage and Quote rules</LibraryLink>}
      {row.path === homeNoticePath && <LibraryLink domain="rules" filters={{ view: 'start-new' }}>Ordered Start new application rules</LibraryLink>}
      {row.path && resumeConfigurationPaths.includes(row.path) && <LibraryLink domain="rules" filters={{ view: 'resume' }}>Ordered Resume rules</LibraryLink>}
      {row.path && sessionConfigurationPaths.includes(row.path) && <LibraryLink domain="rules" filters={{ view: 'form-transitions' }}>Ordered form transition and save rules</LibraryLink>}
      {row.key === 'pages.requirements.payment' && <LibraryLink domain="coverage" filters={{ projectState: 'All', libraryTemplate: 'all' }}>Product payment policies</LibraryLink>}
      {row.contentQuery && <LibraryLink domain="content" filters={{ q: row.contentQuery }}>Shared wording and Site values</LibraryLink>}
    </Stack> },
    { id: 'values', label: siteKey === 'all' ? labels.configuredValues : labels.effectiveValue, width: 340,
      value: row => [displayedValue(row), row.valueSource, ...(row.productAssignments ?? []).map(assignment =>
        [assignment.site, assignment.product, assignment.applicants, assignment.ages, assignment.value].filter(Boolean).join(' ')),
        ...(row.assignments ?? []).map(assignment => `${assignment.scope} ${assignment.value}`)].filter(Boolean).join('\n'),
      render: row => {
        const count = (row.assignments?.length ?? 0) + (row.productAssignments?.length ?? 0);
        const label = row.productAssignments?.length && !row.assignments?.length ? `View ${count} product assignments` : `View ${count} assignments`;
        return <ExpandableCell label={count ? label : undefined} details={count ? <Stack spacing={1}>
          {!!row.assignments?.length && <TableContainer sx={{ maxHeight: 360 }}>
            <Table size="small" aria-label={`${row.name} settings by scope`} stickyHeader>
              <TableHead><TableRow><TableCell>Scope</TableCell><TableCell>Value</TableCell><TableCell>Source</TableCell></TableRow></TableHead>
              <TableBody>{row.assignments.map(assignment => <TableRow key={assignment.key}>
                <TableCell>{assignment.scope}</TableCell><TableCell>{assignment.value}</TableCell><TableCell>{assignment.source}</TableCell>
              </TableRow>)}</TableBody>
            </Table>
          </TableContainer>}
          {!!row.productAssignments?.length && <ProductAssignments assignments={row.productAssignments} name={row.name} siteKey={siteKey} />}
        </Stack> : undefined}>
        <Stack spacing={0.5}>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>{displayedValue(row)}</Typography>
          {row.valueSource && <Typography variant="caption" color="text.secondary">{row.valueSource}</Typography>}
        </Stack>
      </ExpandableCell>;
      } },
    { id: 'options', label: labels.options, width: 240, value: row => row.options },
    { id: 'description', label: labels.description, width: 380, value: row => row.description },
    { id: 'group', label: labels.category, width: 180, value: row => row.group, filter: true, tag: true },
    { id: 'scope', label: labels.scope, width: 180, value: row => row.scope, filter: true, tag: true },
    { id: 'usedIn', label: labels.usedIn, width: 240, value: row => row.usedIn },
  ]} />;
}

function ApplicantsTable({ catalog, siteKey }: { catalog: LibraryCatalog; siteKey: string }) {
  const { data } = compileLibraryCatalog(catalog, siteKey);
  const productsByApplicant = new Map<string, Set<string>>();
  for (const site of data.sites.filter(row => siteKey === 'all' || row.key === siteKey)) {
    const effective = resolveCompiledEffectiveSite(data, site.key);
    for (const product of effective.products) {
      const presentation = effective.configuration.products.find(row => row.productKey === product.productKey)?.presentation;
      const name = String(presentation?.find(row => row.key === 'name')?.value ?? product.productKey);
      for (const applicant of product.applicants) {
        const names = productsByApplicant.get(applicant.applicantKey) ?? new Set<string>();
        names.add(name);
        productsByApplicant.set(applicant.applicantKey, names);
      }
    }
  }
  const applicants = Array.from(productsByApplicant, ([key, names]) => ({
    key, label: libraryApplicantLabel(key) ?? key, products: [...names].sort().join('\n'),
  }));
  return <BrowseTable wideLayout label="Applicant types" hiddenColumns={['displayId']} rows={applicants} rowKey={row => row.key} columns={[
    { id: 'name', label: 'Applicant', width: 180, value: row => row.label },
    { id: 'products', label: 'Assigned products', width: 420, value: row => row.products },
  ]} />;
}

function FeaturesTable({ catalog, siteKey }: { catalog: LibraryCatalog; siteKey: string }) {
  const { data } = compileLibraryCatalog(catalog, siteKey);
  const sites = new Map(data.sites.map(site => [site.key, site.name]));
  const rows = data.features.map(feature => {
    const assignments = data.siteFeatures.filter(row => row.featureKey === feature.key && sites.has(row.siteKey) && (siteKey === 'all' || row.siteKey === siteKey));
    return { ...feature, settings: assignments.map(row => {
      const status = row.enabled ? labels.enabled : labels.disabled;
      return siteKey === 'all' ? `${sites.get(row.siteKey)}: ${status}` : status;
    }).join('\n') || labels.notConfigured };
  });
  return <BrowseTable wideLayout label={configurationViews.features} tableName="features" hiddenColumns={['displayId']} rows={rows} rowKey={row => row.key} columns={[
    { id: 'name', label: 'Feature', width: 260, value: row => row.definition.name },
    { id: 'settings', label: siteKey === 'all' ? labels.configuredValues : labels.effectiveValue, width: 260, value: row => row.settings },
    { id: 'description', label: labels.description, width: 420, value: row => readableValue(row.definition.descriptionHtml) },
    { id: 'areas', label: 'Impacted areas', width: 280, value: row => readableValue(row.definition.impactedAreasHtml) },
  ]} />;
}

export default function ConfigurationsLibrary({ siteKey, domain }: { siteKey: string; domain?: string }) {
  const catalog = useLibraryCatalog();
  const [search] = useSearchParams();
  const requested = search.get('view') ?? (domain === 'themes' || domain === 'templates' ? 'theme' : domain === 'url-parameters' || domain === 'features' ? domain : 'portal');
  const view = Object.hasOwn(configurationViews, requested) ? requested : 'portal';
  const showsSettings = ['applicants', 'coverage', 'portal', 'theme'].includes(view);
  const settings = useMemo(() => showsSettings ? configurationRows(catalog, siteKey) : [], [catalog, siteKey, showsSettings]);
  const rows = settings.filter(row => configurationType(row) === view && (row.owner === 'configurations' || row.owner === 'themes'));
  const linked = (!search.has('table') || search.get('table') === 'configurationDefinitions') &&
    ['q', 'group', 'filter.scope'].some(key => search.get(key));
  const table = linked ? <Stack spacing={1}>
    <LibraryLink domain="configurations" filters={{ view }}>Browse all settings in this section</LibraryLink>
    <SettingsTable rows={rows} siteKey={siteKey} />
  </Stack> : <LibrarySections parameter="configurationSection" rows={rows} topic={row => row.group}
    render={records => <SettingsTable rows={records} siteKey={siteKey} />} />;
  return <Stack spacing={3}>
    <Tabs value={view} aria-label="Configuration types" variant="scrollable" scrollButtons="auto">
      {Object.entries(configurationViews).map(([id, label]) => <Tab key={id} value={id} label={label} component={RouterLink} to={libraryHref('configurations', search, { view: id })} />)}
    </Tabs>
    {view === 'applicants' ? <>
      <ApplicantsTable catalog={catalog} siteKey={siteKey} />
      {table}
    </> : view === 'coverage' ? <>
      <Typography variant="body2"><LibraryLink domain="coverage">Browse products</LibraryLink></Typography>
      {table}
    </> : view === 'theme' ? <ThemesBrandingLibrary rows={rows} siteKey={siteKey} /> : view === 'url-parameters' ? <UrlParametersLibrary siteKey={siteKey} /> : view === 'features' ? <FeaturesTable catalog={catalog} siteKey={siteKey} /> : view === 'contacts' ? <>
      {siteKey === 'all' ? <GlobalEmailConfigurationTable catalog={catalog} /> : <ClientEmailConfigurationTable siteId={siteKey} catalog={catalog} />}
    </> : <>
      {table}
    </>}
  </Stack>;
}
