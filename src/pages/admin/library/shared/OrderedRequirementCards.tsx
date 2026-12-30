import { Box, Link, Paper, Stack, Typography } from '@mui/material';
import { useMemo, type ReactNode } from 'react';
import { isCurrentIntakeOnlyRule, libraryTemplateNames, sharedPostApprovalRule } from '../../../../domain/libraryProjectState';
import { confirmedRequirementBehaviors } from '../../../../domain/requirementBehaviors';
import LibraryLink from './LibraryLink';

export default function OrderedRequirementCards({ ids, sharedRule, details }: {
  ids: readonly string[];
  sharedRule?: string;
  details?: (id: string) => ReactNode;
}) {
  const behaviors = useMemo(() => new Map(confirmedRequirementBehaviors().map(record => [record.id, record])), []);
  return ids.map(id => {
    const record = behaviors.get(id);
    if (!record) throw new Error(`Missing requirement ${id}`);
    const layouts = libraryTemplateNames({ ...record, key: id, expressPostApproval: sharedPostApprovalRule(id, record.pages) });
    const templateDescription = layouts.join(' / ') + (isCurrentIntakeOnlyRule(id) ? ' intake' : '');
    return <Paper key={id} variant="outlined" component="section" aria-labelledby={id} sx={{ p: 2 }}>
      <Stack spacing={0.75}>
        <Typography id={id} component="h3" variant="subtitle1" fontWeight={700} tabIndex={-1} sx={{ scrollMarginTop: 120 }}>{record.name}</Typography>
        <Typography variant="caption" color="text.secondary">{id === sharedRule ? 'Shared rule · Global template' : templateDescription}</Typography>
        <Typography variant="body2">{record.statement}</Typography>
        {details?.(id)}
        {record.steps && <Box component="ol" sx={{ pl: 3, my: 0, '& li + li': { mt: 0.5 } }}>
          {record.steps.map(step => <Typography key={typeof step === 'string' ? step : step.reference} component="li" variant="body2">
            {typeof step === 'string' ? step : ids.includes(step.reference) ? <Link component="button" type="button" sx={{ textAlign: 'left' }} onClick={() => {
              const heading = document.getElementById(step.reference);
              heading?.focus({ preventScroll: true });
              heading?.scrollIntoView?.({ block: 'start' });
            }}>{behaviors.get(step.reference)?.name}</Link>
              : <LibraryLink domain="rules" filters={{ q: step.reference }}>{behaviors.get(step.reference)?.name ?? step.reference}</LibraryLink>}
          </Typography>)}
        </Box>}
      </Stack>
    </Paper>;
  });
}
