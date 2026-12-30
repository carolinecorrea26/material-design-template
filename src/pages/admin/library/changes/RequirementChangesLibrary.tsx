import { useContext } from 'react';
import { LibraryProjectContext, matchesLibraryProject } from '../../../../domain/libraryProjectState';
import ResponsiveTableContainer from "../../../../components/docs/ResponsiveTableContainer";
import { LibraryProjectCells, LibraryProjectHeaders } from '../../../../components/docs/LibraryProjectCells';
import { Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import changelog from "../../../../../requirements/changelog.json";

export const requirementChanges: { id: string; description: string; reason: string }[] = changelog.changes;

/** Agreed requirement changes from the fresh-start migration, read from requirements/changelog.json. */
export default function RequirementChangesLibrary() {
  const project = useContext(LibraryProjectContext);
  const rows = requirementChanges.filter(row => matchesLibraryProject(row, project));
  if (project?.state === 'Future' && !rows.length) return null;
  return <ResponsiveTableContainer variant="library" scrollLabel="Requirement changes table scroll area">
    <Table size="small" aria-label="Requirement changes">
      <TableHead><TableRow><TableCell>Change</TableCell><TableCell>Description</TableCell><TableCell>Reason</TableCell>{project && <LibraryProjectHeaders />}</TableRow></TableHead>
      <TableBody>{rows.map(change => <TableRow key={change.id}>
        <TableCell sx={{ whiteSpace: "nowrap" }}><Typography variant="body2" sx={{ fontFamily: "monospace" }}>{change.id}</Typography></TableCell>
        <TableCell>{change.description}</TableCell>
        <TableCell>{change.reason}</TableCell>
        {project && <LibraryProjectCells row={change} />}
      </TableRow>)}</TableBody>
    </Table>
  </ResponsiveTableContainer>;
}
