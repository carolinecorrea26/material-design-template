import { Stack, TableCell } from '@mui/material';
import LibraryTag from './LibraryTag';
import { libraryRowScope, libraryTemplateNames } from '../../domain/libraryProjectState';

export function LibraryTemplateTags({ row }: { row: unknown }) {
  return <Stack direction="row" useFlexGap flexWrap="wrap" gap={0.5}>
    {libraryTemplateNames(row).map(name => <LibraryTag key={name} label={name} />)}
  </Stack>;
}

export function LibraryProjectHeaders() {
  return <><TableCell>Project state</TableCell><TableCell>Template</TableCell></>;
}

export function LibraryProjectCells({ row }: { row: unknown }) {
  return <><TableCell><LibraryTag label={libraryRowScope(row).state} /></TableCell>
    <TableCell><LibraryTemplateTags row={row} /></TableCell></>;
}
