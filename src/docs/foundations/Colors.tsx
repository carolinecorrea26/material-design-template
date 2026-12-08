import { useEffect, useState } from 'react';
import { Box, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { createAppTheme } from '../../app/theme';
import { readSharedCatalog } from '../../persistence/sharedCatalog';
import { freshStartLibraryData } from '../../domain/freshStartLibraryData';
import { resolveCompiledEffectiveSite } from '../../domain/effectiveSite';
import { projectSiteConfiguration } from '../../domain/siteRequirements';
import { themeColorLabels } from '../../domain/configuration';
import { DocsPage, DocsSection, SwatchRow } from '../shared/DocsBlocks';

const globalTheme = createAppTheme();

function Palette() {
  const { palette } = globalTheme;
  return <DocsPage title="Colors">
    <Typography component="h2" variant="h6">Global palette</Typography>
    <DocsSection title="Primary">
      <SwatchRow swatches={[
        { label: 'primary.main', value: palette.primary.main },
        { label: 'primary.light', value: palette.primary.light },
        { label: 'primary.dark', value: palette.primary.dark },
        { label: 'primary.contrastText', value: palette.primary.contrastText },
      ]} />
    </DocsSection>
    <DocsSection title="Text">
      <SwatchRow swatches={[
        { label: 'text.primary', value: palette.text.primary },
        { label: 'text.secondary', value: palette.text.secondary },
        { label: 'text.disabled', value: palette.text.disabled },
      ]} />
    </DocsSection>
    <DocsSection title="Background and divider">
      <SwatchRow swatches={[
        { label: 'background.default', value: palette.background.default },
        { label: 'background.paper', value: palette.background.paper },
        { label: 'divider', value: palette.divider },
      ]} />
    </DocsSection>
    <DocsSection title="Site colors"><SiteColors /></DocsSection>
  </DocsPage>;
}

type SiteColorRow = { key: string; name: string; theme: string; color: string; buttonOverride?: string };

function SiteColors() {
  const [rows, setRows] = useState<SiteColorRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    readSharedCatalog().then(catalog => {
      if (!active) return;
      const data = freshStartLibraryData(catalog.data, undefined, catalog.siteScope);
      const items = data.sites.filter(site => site.status === 'active' && !site.deletedAt).map(site => {
        const effective = resolveCompiledEffectiveSite(data, site.key);
        const config = projectSiteConfiguration(data, effective).client.theme;
        return {
          key: site.key, name: effective.name.value,
          theme: config?.type === 'custom' ? 'Custom' : themeColorLabels[config?.preset ?? 'default'],
          color: createAppTheme(config).palette.primary.main, buttonOverride: config?.primaryAction?.main,
        };
      });
      setRows(items.sort((a, b) => a.name.localeCompare(b.name)));
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  if (failed) return <Typography role="alert" color="error">Site colors could not be loaded.</Typography>;
  if (!rows) return <Typography role="status">Loading Site colors…</Typography>;
  const color = (value: string) => <Stack direction="row" spacing={1} alignItems="center"><Box aria-hidden="true" sx={{ width: 20, height: 20, flexShrink: 0, bgcolor: value, borderRadius: 0.5, border: '1px solid', borderColor: 'divider' }} /><Typography variant="body2">{value}</Typography></Stack>;
  return <TableContainer><Table size="small" aria-label="Site colors">
    <TableHead><TableRow><TableCell>Site</TableCell><TableCell>Theme</TableCell><TableCell>Theme color</TableCell><TableCell>Button color override</TableCell></TableRow></TableHead>
    <TableBody>{rows.map(row => <TableRow key={row.key} data-site={row.key}>
      <TableCell component="th" scope="row">{row.name}</TableCell><TableCell>{row.theme}</TableCell><TableCell>{color(row.color)}</TableCell><TableCell>{row.buttonOverride ? color(row.buttonOverride) : 'Uses theme color'}</TableCell>
    </TableRow>)}</TableBody>
  </Table></TableContainer>;
}

export const Colors = () => <Palette />;
