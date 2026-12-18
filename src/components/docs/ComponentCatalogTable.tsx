import ComponentExamplePreview, { type ComponentPreviewExample } from './ComponentExamplePreview';
import { Box, Link, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import type { ComponentRow } from '../../persistence/types/library';
import type { LibraryApplication } from '../../domain/libraryProjectState';
import { componentDisplayName } from '../../domain/componentDisplayNames';
import { componentRoleLabels, componentRoles, componentUsages } from '../../domain/componentCatalog';
import { getStorybookStoryUrl } from '../../config/storybook';
import BrowseTable from './BrowseTable';

/** Both indexes project the same component records; reuse has no second copy. */
export type ComponentCatalogRow = ComponentRow & { projectApplications?: LibraryApplication[] };

export default function ComponentCatalogTable({
  rows, catalog = rows, reusable = false, renderPlacements, renderDependency, preferredExample, label,
  storyUrl = getStorybookStoryUrl, previewUrl, showPageExamples = true,
}: {
  rows: ComponentCatalogRow[];
  catalog?: ComponentRow[];
  reusable?: boolean;
  label?: string;
  storyUrl?: (storyId: string) => string;
  previewUrl?: (storyId: string) => string;
  renderPlacements?: (row: ComponentRow) => ReactNode;
  renderDependency?: (row: ComponentRow) => ReactNode;
  preferredExample?: (row: ComponentRow) => ComponentPreviewExample | undefined;
  showPageExamples?: boolean;
}) {
  const componentByKey = new Map(catalog.map(row => [row.key, row]));
  const componentName = (key: string) => componentByKey.has(key) ? componentDisplayName(componentByKey.get(key)!.definition) : key;
  return <Stack spacing={2}>
    <Typography variant="body2" fontWeight={700}>{rows.length} {reusable ? 'unique reusable components' : 'components'}</Typography>
    <BrowseTable label={label ?? (reusable ? 'Reusable components' : 'Components')} tableName="components" hiddenColumns={['displayId']} rows={[...rows].sort((a, b) => componentRoles.indexOf(a.definition.role) - componentRoles.indexOf(b.definition.role) || componentDisplayName(a.definition).localeCompare(componentDisplayName(b.definition)))} rowKey={row => row.key} columns={[
      { id: 'name', label: 'Name', width: 230, value: row => componentDisplayName(row.definition) },
      { id: 'description', label: 'Description', width: 340, value: row => row.definition.description, expandable: true },
      { id: 'category', label: 'Location', width: 300, value: row => row.definition.section, filter: true },
      { id: 'role', label: 'Role', width: 180, value: row => componentRoleLabels[row.definition.role], filter: true },
      { id: 'contains', label: 'Contains components', width: 260, value: row => row.definition.contains.map(componentName).join('\n'), expandable: true,
        render: row => row.definition.contains.length ? <Stack alignItems="flex-start" spacing={0.5}>{row.definition.contains.map(key => {
          const child = componentByKey.get(key);
          return child ? <Box key={key}>{renderDependency?.(child) ??
            <Link href={storyUrl(child.definition.storyId)} target="_blank" rel="noopener noreferrer">{componentDisplayName(child.definition)}</Link>}</Box> : key;
        })}</Stack> : '—' },
      { id: 'parts', label: 'Internal parts', width: 320, value: row => row.definition.parts.map(part => `${part.name} (${part.kind}): ${part.description}`).join('\n'), expandable: true },
      { id: 'usedIn', label: 'Used in', width: 320, value: row => componentUsages(row.definition).map(usage => usage.label).join('\n'), expandable: true,
        render: row => renderPlacements?.(row) ?? (componentUsages(row.definition).length ? <Typography component="ul" variant="body2" sx={{ m: 0, pl: 2 }}>{componentUsages(row.definition).map(usage => <li key={`${usage.pageKey}:${usage.source}`}>{usage.label}</li>)}</Typography> : 'No source placements recorded') },
      { id: 'usageCount', label: 'Source placements', width: 130, value: row => String(componentUsages(row.definition).length) },
      { id: 'storybook', label: 'Examples', width: 250, value: row => [row.definition.storyId, ...(row.definition.examples ?? []).map(example => example.storyId)].join('\n'), render: row => {
        const selected = preferredExample?.(row);
        const primary = selected?.storyId ?? row.definition.storyId;
        const examples = [...new Map((row.definition.examples ?? []).filter(example => example.storyId !== primary &&
          (showPageExamples || !example.section.endsWith('/ Whole page'))).map(example => [example.storyId, example])).values()];
        const links = (list: ComponentPreviewExample[]) => list.map(example =>
          <Link key={example.storyId} href={storyUrl(example.storyId)} target="_blank" rel="noopener noreferrer">{example.label}</Link>);
        const direct = examples.filter(example => !example.section.endsWith('/ Whole page'));
        const contextual = examples.filter(example => example.section.endsWith('/ Whole page'));
        return <Stack alignItems="flex-start" spacing={0.5}>
          <ComponentExamplePreview component={row} example={selected} storyUrl={storyUrl} previewUrl={previewUrl} />
          {!!direct.length && <Box component="details">
            <Box component="summary" sx={{ cursor: 'pointer' }}>More component examples</Box>
            <Stack spacing={0.5}>{links(direct)}</Stack>
          </Box>}
          {!!contextual.length && <Box component="details">
            <Box component="summary" sx={{ cursor: 'pointer' }}>Page compositions</Box>
            <Stack spacing={0.5}>{links(contextual)}</Stack>
          </Box>}
        </Stack>;
      } },
    ]} />
  </Stack>;
}
