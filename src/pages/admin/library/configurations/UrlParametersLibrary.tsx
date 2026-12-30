import express from '../../../../../requirements/global/express.json';
import { Stack, Typography } from '@mui/material';
import BrowseTable from '../../../../components/docs/BrowseTable';
import { compileLibraryCatalog, type LibraryCatalog } from '../../../../services/libraryCatalogService';
import { useLibraryCatalog } from '../shared/LibraryCatalogContext';
import { defaultDetail } from "../shared/libraryRecordColumns";
import library from '../../../../../requirements/global/admin/library.json';

const { labels, configurationViews } = library;

export function urlParameterRows(catalog: LibraryCatalog, siteKey: string) {
  const { data } = compileLibraryCatalog(catalog, siteKey);
  if (siteKey !== 'all' && !data.sites.some(row => row.key === siteKey)) return [];
  const rows = data.urlParameters.map(parameter => {
    const assignments = data.siteUrlParameters.filter(row => row.urlParameterKey === parameter.key && (siteKey === 'all' || row.siteKey === siteKey));
    return { ...parameter, values: data.urlParameterValues.filter(row => row.urlParameterKey === parameter.key && !(parameter.parameter === 'template' && row.value === express.id)).map(row => row.value),
      siteSettings: assignments.length ? assignments.map(row => {
        const status = row.enabled ? labels.enabled : labels.disabled;
        const name = data.sites.find(site => site.key === row.siteKey)?.name ?? row.siteKey;
        return [siteKey === 'all' ? `${name}: ${status}` : status, row.defaultValue === null ? '' : defaultDetail(row.defaultValue)].filter(Boolean).join('\n');
      }).join('\n\n') : 'No site assignment recorded',
    };
  });
  const parameter = rows.find(row => row.parameter === 'template');
  const expressValue = parameter && data.urlParameterValues.find(row => row.urlParameterKey === parameter.key && row.value === express.id)?.value;
  return [
    ...rows,
    ...(parameter && expressValue ? [{ ...parameter, key: parameter.key + '.' + expressValue, values: [expressValue],
      behavior: 'Open the Express template.', projectState: 'Future' as const, templates: ['express' as const] }] : []),
  ];
}

export default function UrlParametersLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  return <Stack spacing={2}>
    <Typography variant="body2" color="text.secondary">Each parameter combines its behavior, allowed values and recorded site settings. A missing site assignment does not establish that a parameter is enabled or disabled.</Typography>
    <BrowseTable wideLayout label={configurationViews['url-parameters']} tableName="urlParameters" hiddenColumns={['displayId']} rows={urlParameterRows(catalog, siteKey)} rowKey={row => row.key} columns={[
      { id: 'parameter', label: 'Parameter', width: 180, value: row => row.parameter },
      { id: 'behavior', label: 'Behavior', width: 480, value: row => row.behavior },
      { id: 'values', label: labels.valuesAndExamples, width: 240, value: row => row.values.join('\n') || labels.notSpecified },
      { id: 'settings', label: siteKey === 'all' ? 'Site settings' : 'Site setting / default', width: 300, value: row => row.siteSettings },
      { id: 'status', label: 'Status', width: 180, value: row => row.status, filter: true },
    ]} />
  </Stack>;
}
