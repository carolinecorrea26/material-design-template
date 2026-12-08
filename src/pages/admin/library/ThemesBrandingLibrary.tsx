import { Box, Button, Stack, Typography } from "@mui/material";
import BrowseTable from "../../../components/docs/BrowseTable";
import { BrandingGuidelines } from "../../../components/docs/BrandingGuidelines";
import IconConfigurationPreview from "../../../components/docs/IconConfigurationPreview";
import { getStorybookStoryUrl } from "../../../config/storybook";
import { resolveCompiledEffectiveSite } from "../../../domain/effectiveSite";
import { compileLibraryCatalog } from "../../../services/libraryCatalogService";
import type { ClientBranding } from "../../../domain/configuration";
import { useLibraryCatalog } from "./LibraryCatalogContext";
import { humanize, readableValue } from "./libraryRecordColumns";
import type { ConfigurationInspectionRow } from "./configurationRows";
import library from "../../../../requirements/global/admin/library.json";

const { labels, configurationViews } = library;

export default function ThemesBrandingLibrary({ siteKey, rows }: { siteKey: string; rows: ConfigurationInspectionRow[] }) {
  const catalog = useLibraryCatalog();
  const { data } = compileLibraryCatalog(catalog, siteKey);
  const site = data.sites.find(row => row.key === siteKey);
  const effective = site ? resolveCompiledEffectiveSite(data, siteKey).configuration : null;
  const branding = effective ? Object.fromEntries(effective.branding.map(row => [row.key, row.value])) as ClientBranding : null;
  const profiles = effective && site
    ? effective.branding.filter(row => row.key !== 'icons').map(row => ({ key: `branding.${row.key}`, setting: row.key === 'logoAlt' ? 'Logo alt text' : humanize(row.key), value: readableValue(row.value), options: '—', scope: site.name }))
    : [];
  const settings = [...rows.filter(row => row.key === 'site.templateType').map(row => ({ ...row, setting: row.name, value: row.values })), ...profiles,
    ...rows.filter(row => row.key !== 'site.templateType').map(row => ({ ...row, setting: row.name, value: row.values }))];
  return <Stack spacing={3}>
    {!site && <Typography variant="body2" color="text.secondary">Select a Site for its branding.</Typography>}
    <Stack direction="row" gap={1} flexWrap="wrap">
      <Button component="a" href={getStorybookStoryUrl('foundations-typography--headings')} target="_blank" rel="noopener noreferrer" variant="outlined">Storybook: Typography</Button>
      <Button component="a" href={getStorybookStoryUrl('foundations-icons--icons')} target="_blank" rel="noopener noreferrer" variant="outlined">Storybook: Foundation icons</Button>
      <Button component="a" href={`/admin-center/site-builder?view=theme&site=${siteKey}`}>Application theme preview</Button>
    </Stack>
    <BrowseTable wideLayout label={`${configurationViews.theme} settings`} hiddenColumns={['displayId']} rows={settings} rowKey={row => row.key} columns={[
      { id: 'setting', label: labels.setting, width: 260, value: row => row.setting },
      { id: 'value', label: site ? labels.effectiveValue : labels.configuredValues, width: 480, value: row => row.value,
        render: row => row.key === 'branding.logo' && branding?.logo ? <Box component="img" src={branding.logo} alt={branding.logoAlt || branding.name} sx={{ maxWidth: 180, maxHeight: 64, objectFit: 'contain' }} /> : row.value },
      { id: 'options', label: labels.options, width: 160, value: row => row.options },
      { id: 'scope', label: labels.scope, width: 220, value: row => row.scope, filter: true },
    ]} />
    {branding?.icons && <details><summary>Custom icons</summary><IconConfigurationPreview key={siteKey} branding={branding} /></details>}
    <details><summary>Branding guidelines</summary><BrandingGuidelines /></details>
  </Stack>;
}
