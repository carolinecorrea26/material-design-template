import { Stack, Tab, Tabs, Typography } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import BrowseTable from '../../../components/docs/BrowseTable';
import { useLibraryCatalog } from './LibraryCatalogContext';
import { configurationRows, type ConfigurationInspectionRow } from './configurationRows';
import { resolveCompiledEffectiveSite } from '../../../domain/effectiveSite';
import { compileLibraryCatalog, type LibraryCatalog } from '../../../services/libraryCatalogService';
import LibraryLink from './LibraryLink';
import { GlobalEmailConfigurationTable, ClientEmailConfigurationTable } from '../../../components/docs/EmailConfigurationTable';
import ThemesBrandingLibrary from './ThemesBrandingLibrary';
import UrlParametersLibrary from './UrlParametersLibrary';
import { libraryApplicantLabel } from './libraryApplicants';
import { readableValue } from './libraryRecordColumns';
import library from '../../../../requirements/global/admin/library.json';

const { labels, configurationViews } = library;

function configurationType(row: ConfigurationInspectionRow) {
  if (/^(emailSupport|coverages\.overrides)\./.test(row.path ?? '')) return;
  if (/^applicantExperience\.(contact|payment)\./.test(row.path ?? '')) return 'portal';
  if (/^applicant(Labels|Experience)\./.test(row.path ?? '') || row.path === 'applicantExperience') return 'applicants';
  if (row.owner === 'themes' || row.key === 'site.templateType') return 'theme';
  if (row.path?.startsWith('coverages.') || /^Coverage|^Category and product/.test(row.group)) return 'coverage';
  return 'portal';
}

function SettingsTable({ rows, siteKey }: { rows: ConfigurationInspectionRow[]; siteKey: string }) {
  if (!rows.length) return null;
  return <BrowseTable wideLayout label="Configurations" tableName="configurationDefinitions" hiddenColumns={['displayId']} rows={rows} rowKey={row => row.key} columns={[
    { id: 'name', label: labels.setting, width: 250, value: row => row.name },
    { id: 'values', label: siteKey === 'all' ? labels.configuredValues : labels.effectiveValue, width: 340, value: row => row.values },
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
  const [search, setSearch] = useSearchParams();
  const requested = search.get('view') ?? (domain === 'themes' || domain === 'templates' ? 'theme' : domain === 'url-parameters' || domain === 'features' ? domain : 'portal');
  const view = Object.hasOwn(configurationViews, requested) ? requested : 'portal';
  const rows = ['applicants', 'coverage', 'portal', 'theme'].includes(view)
    ? configurationRows(catalog, siteKey).filter(row => configurationType(row) === view && (row.owner === 'configurations' || row.owner === 'themes'))
    : [];
  return <Stack spacing={3}>
    <Tabs value={view} aria-label="Configuration types" variant="scrollable" scrollButtons="auto" onChange={(_, next: string) => setSearch({ site: siteKey, view: next })}>
      {Object.entries(configurationViews).map(([id, label]) => <Tab key={id} value={id} label={label} />)}
    </Tabs>
    {view === 'applicants' ? <>
      <ApplicantsTable catalog={catalog} siteKey={siteKey} />
      <SettingsTable rows={rows} siteKey={siteKey} />
    </> : view === 'coverage' ? <>
      <Typography variant="body2"><LibraryLink domain="coverage">Browse products</LibraryLink></Typography>
      <SettingsTable rows={rows} siteKey={siteKey} />
    </> : view === 'theme' ? <ThemesBrandingLibrary rows={rows} siteKey={siteKey} /> : view === 'url-parameters' ? <UrlParametersLibrary siteKey={siteKey} /> : view === 'features' ? <FeaturesTable catalog={catalog} siteKey={siteKey} /> : view === 'contacts' ? <>
      {siteKey === 'all' ? <GlobalEmailConfigurationTable catalog={catalog} /> : <ClientEmailConfigurationTable siteId={siteKey} catalog={catalog} />}
    </> : <>
    <SettingsTable rows={rows} siteKey={siteKey} />
    </>}
  </Stack>;
}
