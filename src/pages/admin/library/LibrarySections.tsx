import { Accordion, AccordionDetails, AccordionSummary, Stack } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';

export function LibrarySection({ parameter, id, label, children }: { parameter: string; id: string; label: string; children: ReactNode }) {
  const [search, setSearch] = useSearchParams();
  return <Accordion disableGutters variant="outlined" expanded={search.get(parameter) === id}
    onChange={(_, open) => setSearch(previous => {
      const next = new URLSearchParams(previous);
      if (open) next.set(parameter, id);
      else next.delete(parameter);
      return next;
    })} slotProps={{ transition: { unmountOnExit: true } }}>
    <AccordionSummary id={`${id}-heading`} aria-controls={id} expandIcon={<ExpandMoreIcon />}>{label}</AccordionSummary>
    <AccordionDetails sx={{ minWidth: 0 }}>{children}</AccordionDetails>
  </Accordion>;
}

export default function LibrarySections<T>({ parameter, rows, topic, render }: {
  parameter: string; rows: T[]; topic: (row: T) => string; render: (rows: T[]) => ReactNode;
}) {
  const sections = new Map<string, T[]>();
  for (const row of rows) {
    const name = topic(row);
    const section = sections.get(name);
    if (section) section.push(row);
    else sections.set(name, [row]);
  }
  return <Stack spacing={0.75}>
    {[...sections].sort(([first], [second]) => first.localeCompare(second)).map(([name, records]) => (
      <LibrarySection key={name} parameter={parameter} id={`${parameter}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} label={name}>
        {render(records)}
      </LibrarySection>
    ))}
  </Stack>;
}
