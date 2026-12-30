import { Box, Button, Stack, Typography } from "@mui/material";
import BrowseTable from "../../../../components/docs/BrowseTable";
import { BrandingGuidelines } from "../../../../components/docs/BrandingGuidelines";
import IconConfigurationPreview from "../../../../components/docs/IconConfigurationPreview";
import { getStorybookStoryUrl } from "../../../../config/storybook";
import { resolveCompiledEffectiveSite } from "../../../../domain/effectiveSite";
import { compileLibraryCatalog } from "../../../../services/libraryCatalogService";
import type { ClientBranding } from "../../../../domain/configuration";
import LibraryLink from '../shared/LibraryLink';
import { useLibraryCatalog } from "../shared/LibraryCatalogContext";
import { humanize, readableValue } from "../shared/libraryRecordColumns";
import type { ConfigurationInspectionRow } from "./configurationRows";
import library from "../../../../../requirements/global/admin/library.json";

const { labels, configurationViews } = library;

export default function ThemesBrandingLibrary({ siteKey, rows }: { siteKey: string; rows: ConfigurationInspectionRow[] }) {
  const catalog = useLibraryCatalog();
  const { data } = compileLibraryCatalog(catalog, siteKey);
  const site = data.sites.find(row => row.key === siteKey);
  const effective = site ? resolveCompiledEffectiveSite(data, siteKey).configuration : null;
  const branding = effective ? Object.fromEntries(effective.branding.map(row => [row.key, row.value])) as ClientBranding : null;
  const profiles = effective && site
    ? effective.branding.map(row => ({ key: `branding.${row.key}`, setting: humanize(row.key), value: readableValue(row.value), options: '—', scope: site.name }))
    : data.brandingProfiles.map(row => ({ key: row.key, setting: 'Branding profile', value: readableValue(row.definition), options: '—',
      scope: data.sites.find(site => site.key === row.siteKey)?.name ?? data.associationEntities.find(association => association.key === row.hostingAssociationKey)?.name ?? labels.globalTemplate }));
  const configurationSettings = rows.map(row => ({ ...row, setting: row.name, value: site ? row.effectiveValue ?? row.values : row.values }));
  const settings = [
    ...configurationSettings.filter(row => row.key === 'site.templateType'),
    ...profiles,
    ...configurationSettings.filter(row => row.key !== 'site.templateType'),
  ];
  return <Stack spacing={3}>
    <Typography variant="body2" color="text.secondary">Preview hero photos, colors and buttons with your Site logo in Site Builder’s Application theme preview. To save a photo in a draft, choose Hero image under Home page copy.</Typography>
    <Stack direction="row" gap={1} flexWrap="wrap">
      <Button component="a" href={getStorybookStoryUrl('foundations-typography--headings')} target="_blank" rel="noopener noreferrer" variant="outlined">Storybook: Typography</Button>
      <Button component="a" href={getStorybookStoryUrl('foundations-icons--icons')} target="_blank" rel="noopener noreferrer" variant="outlined">Storybook: Foundation icons</Button>
      <Button component="a" href={`/admin-center/site-builder?view=theme&site=${siteKey}`}>Application theme preview</Button>
    </Stack>
    {branding?.logo && <Box component="img" src={branding.logo} alt={branding.logoAlt || branding.name} sx={{ maxWidth: 280, maxHeight: 100, objectFit: 'contain', alignSelf: 'flex-start' }} />}
    <BrowseTable wideLayout tableName="themeSettings" label={`${configurationViews.theme} settings`} hiddenColumns={['displayId']} rows={settings} rowKey={row => row.key} columns={[
      { id: 'setting', label: labels.setting, width: 260, value: row => row.setting, render: row => row.key === 'site.templateType'
        ? <Stack spacing={0.5}><Typography variant="body2">{row.setting}</Typography>
          <LibraryLink domain="rules" filters={{ view: 'form-transitions' }}>Ordered form transition and save rules</LibraryLink>
        </Stack> : row.setting },
      { id: 'value', label: site ? labels.effectiveValue : labels.configuredValues, width: 480, value: row => row.value,
        render: row => <Stack spacing={0.5}><Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>{row.value}</Typography>
          {'valueSource' in row && typeof row.valueSource === 'string' && <Typography variant="caption" color="text.secondary">{row.valueSource}</Typography>}
        </Stack> },
      { id: 'options', label: labels.options, width: 160, value: row => row.options },
      { id: 'scope', label: labels.scope, width: 220, value: row => row.scope, filter: true },
    ]} />
    <Typography variant="body2" color="text.secondary">All Sites inherit the global typography scale.</Typography>
    {branding && <details><summary>Custom icons</summary><IconConfigurationPreview key={siteKey} branding={branding} /></details>}
    <details><summary>Branding guidelines</summary><BrandingGuidelines /></details>
  </Stack>;
}
