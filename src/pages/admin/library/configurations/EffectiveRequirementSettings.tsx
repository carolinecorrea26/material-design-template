import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material';
import type { ReactNode } from 'react';
import type { ConfigurationInspectionRow } from './configurationRows';
import LibraryLink from '../shared/LibraryLink';

export type RequirementSetting = { key: string; label: ReactNode; value: ReactNode; source: string };

export function linkedRequirementSettings(settings: ConfigurationInspectionRow[], paths: readonly string[]): RequirementSetting[] {
  return paths.flatMap(path => {
    const row = settings.find(item => item.path === path || item.key === path);
    if (!row) return [];
    const template = path === 'site.templateType';
    return [{
      key: row.key,
      label: <LibraryLink domain="configurations" filters={template ? { view: 'theme', table: 'themeSettings', q: path } : { view: 'portal', q: path }}>{row.name}</LibraryLink>,
      value: row.effectiveValue ?? row.values,
      source: row.valueSource ?? 'Global definition',
    }];
  });
}

export default function EffectiveRequirementSettings({ page, selected, rows }: {
  page: string;
  selected: boolean;
  rows: RequirementSetting[];
}) {
  return <Box component="details">
    <Box component="summary" sx={{ cursor: 'pointer', color: 'primary.main', fontWeight: 600 }}>
      {selected ? 'Effective Site' : 'Global'} {page} settings
    </Box>
    <TableContainer>
      <Table size="small" aria-label={`${page} settings`} sx={{ '& td': { verticalAlign: 'top' } }}>
        <TableHead><TableRow><TableCell>Setting</TableCell><TableCell>{selected ? 'Effective value' : 'Global value'}</TableCell><TableCell>Source</TableCell></TableRow></TableHead>
        <TableBody>{rows.map(row => <TableRow key={row.key}>
          <TableCell>{row.label}</TableCell>
          <TableCell sx={{ whiteSpace: 'pre-line' }}>{row.value}</TableCell>
          <TableCell>{row.source}</TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </TableContainer>
  </Box>;
}
