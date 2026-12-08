import { ruleTemplateDisplay, ruleTemplateFilterValues } from '../../../domain/ruleTemplates.mjs';
import { Stack, Typography } from '@mui/material';
import BrowseTable from '../../../components/docs/BrowseTable';
import LibraryLink from './LibraryLink';
import LibraryTag from '../../../components/docs/LibraryTag';
import { useLibraryCatalog } from './LibraryCatalogContext';

import { libraryRequirementRows } from './libraryRequirementRows';
import { ruleAuthority } from '../../../domain/ruleAuthority';
import { pageDisplayNames } from '../../../domain/pageCatalog';
import library from '../../../../requirements/global/admin/library.json';

export default function BusinessRulesLibrary({ siteKey, view = 'functional' }: { siteKey: string; view?: 'functional' | 'applicants' }) {
  const catalog = useLibraryCatalog();
  const { data } = catalog;
  const pageNames = pageDisplayNames(data);
  const functionalKeys = new Set(data.rules.filter(row => !['source-pattern', 'source-reference'].includes(ruleAuthority(row).kind)).map(row => row.key));
  const allRows = libraryRequirementRows(catalog, siteKey);
  for (const row of allRows) if (row.requirementsJson) functionalKeys.add(row.key);
  const rows = allRows.filter(row => {
    if (view === 'functional') return row.dataset === 'rules' && functionalKeys.has(row.key);
    return !!row.applicant || row.categories.includes('Eligibility');
  });
  const label = view === 'functional' ? 'Business rules' : 'Applicant eligibility';
  const names = new Map([...data.rules.map(row => [row.key, row.definition.rule] as const), ...allRows.filter(row => row.dataset === 'rules').map(row => [row.key, row.name] as const)]);
  return <Stack spacing={2}>
    <BrowseTable label={label} tableName="rules" hiddenColumns={["displayId"]} rows={rows} rowKey={row => row.id} columns={[
      { id: 'rule', label: 'Rule', width: 280, value: row => `${row.name} ${row.key}`, render: row => <Typography variant="body2" fontWeight={700}>{row.name}</Typography> },
      { id: 'categories', label: 'Category', width: 200, value: row => row.categories.join(', '), filter: true, filterValues: row => row.categories, render: row => <Stack spacing={0.5}>{row.categories.map(category => <LibraryTag key={category} label={category} />)}</Stack> },
      { id: 'behavior', label: 'Behavior', width: 420, value: row => row.behavior, expandable: true },
      { id: 'templates', label: 'Applies to layouts', width: 180, value: ruleTemplateDisplay, filter: true, filterValues: ruleTemplateFilterValues },
      { id: 'pages', label: library.labels.usedIn, width: 240, value: row => row.pages?.map(page => pageNames.get(page) ?? page).join(', ') || '—', render: row => row.pages?.length ? <Stack>{row.pages.map(page => <LibraryLink key={page} domain="pages" filters={{ q: page }}>{pageNames.get(page) ?? page}</LibraryLink>)}</Stack> : '—' },
      { id: 'site', label: library.labels.scope, width: 180, value: row => row.site === 'Global' ? library.labels.globalTemplate : row.site, filter: true, filterValues: row => [row.site], filterOptionLabel: value => value === 'Global' ? library.labels.globalTemplate : value },
      { id: 'product', label: 'Product', width: 220, value: row => row.product || '—', filter: true, render: row => row.product ? <LibraryLink domain="products" filters={{ dataset: 'products', q: row.product }}>{data.products.find(product => product.key === row.product)?.definition.name ?? row.product}</LibraryLink> : '—' },
      { id: 'applicant', label: 'Applicant', width: 140, value: row => row.applicant || '—', filter: true },
      { id: 'dependsOn', label: 'Depends on', width: 260, value: row => row.dependsOn.map(key => names.get(key) ?? key).join('; ') || '—' },
      { id: 'status', label: 'Status', width: 200, value: row => row.status, filter: true },
    ]} />
  </Stack>;
}
