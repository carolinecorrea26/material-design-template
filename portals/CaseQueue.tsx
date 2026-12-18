import type { MouseEvent, ReactNode } from 'react';
import {
  Box, Button, Paper, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, Typography,
} from '@mui/material';
import ArrowForwardIosRoundedIcon from '@mui/icons-material/ArrowForwardIosRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import { useNavigation } from 'react-router-dom';
import EmptyState from '../src/components/feedback/EmptyState';
import { submissionDate } from './applicant/api';
import CaseStatus from './CaseStatus';
import useRefreshOnReturn from './useRefreshOnReturn';

export type CaseQueueView = {
  id: string;
  label: string;
  queueLabel: string;
  dateColumn: string;
  datePrefix: string;
  emptyTitle: string;
  emptyBody: string;
  records: { reference: string; name: string; status: string; secondary?: string; date?: string }[];
};

export default function CaseQueue({
  id, title, context, controls, active, primaryColumn, secondaryColumn, refreshLabel = 'Refresh queue', showReference = true, views, onViewChange, onOpenCase,
}: {
  id: string;
  title: string;
  context?: string;
  controls?: ReactNode;
  active: string;
  primaryColumn: string;
  secondaryColumn?: string;
  refreshLabel?: string;
  showReference?: boolean;
  views: CaseQueueView[];
  onViewChange?: (value: string) => void;
  onOpenCase: (reference: string, event?: MouseEvent<HTMLTableRowElement>) => void;
}) {
  const { revalidate, state } = useRefreshOnReturn();
  const navigation = useNavigation();
  const view = views.find(item => item.id === active) ?? views[0];
  const panelId = `${id}-queue`;

  return <>
    <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={2} flexWrap="wrap">
      <Box>
        <Typography component="h1" variant="h3">{title}</Typography>
        {context && <Typography color="text.secondary" sx={{ mt: 0.5 }}>{context}</Typography>}
      </Box>
      <Stack direction="row" gap={1} flexWrap="wrap">
        {controls}
        <Button startIcon={<RefreshRoundedIcon />} disabled={state === 'loading'} onClick={() => void revalidate()}>
          {refreshLabel}
        </Button>
      </Stack>
    </Stack>

    {onViewChange && <Tabs value={view.id} onChange={(_, value: string) => onViewChange(value)} aria-label="Case queues"
      variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile
      sx={{ borderBottom: '1px solid', borderColor: 'divider', '& .MuiTab-root': { minHeight: 44, textTransform: 'none' } }}>
      {views.map(item => <Tab key={item.id} value={item.id} id={`${id}-view-${item.id}`} aria-controls={panelId}
        label={<Stack component="span" direction="row" alignItems="center" gap={0.75}>{item.label}
          <Box component="span" sx={{ bgcolor: 'action.selected', px: 0.75, borderRadius: 2, fontVariantNumeric: 'tabular-nums' }}>{item.records.length}</Box>
        </Stack>} />)}
    </Tabs>}

    <Paper id={panelId} role={onViewChange ? 'tabpanel' : undefined} aria-labelledby={onViewChange ? `${id}-view-${view.id}` : undefined}
      variant="outlined" sx={{ overflow: 'hidden' }}>
      {view.records.length ? <TableContainer role="region" tabIndex={0} aria-label={view.queueLabel} aria-busy={navigation.state !== 'idle' || state === 'loading'}
        sx={{ maxHeight: { md: 'min(68vh, 660px)' } }}>
        <Table size="small" stickyHeader aria-label={view.queueLabel}>
          <TableHead>
            <TableRow>
              <TableCell scope="col" sx={{ fontWeight: 700 }}>{primaryColumn}</TableCell>
              {secondaryColumn && <TableCell scope="col" sx={{ display: { xs: 'none', md: 'table-cell' }, fontWeight: 700 }}>{secondaryColumn}</TableCell>}
              <TableCell scope="col" sx={{ fontWeight: 700 }}>Status</TableCell>
              <TableCell scope="col" sx={{ display: { xs: 'none', sm: 'table-cell' }, whiteSpace: 'nowrap', fontWeight: 700 }}>{view.dateColumn}</TableCell>
              <TableCell aria-label="Open case" sx={{ width: 28, px: 1 }} />
            </TableRow>
          </TableHead>
          <TableBody>
            {view.records.map(item => {
              const displayedDate = item.date ? submissionDate(item.date) : '—';
              return <TableRow key={item.reference} hover onClick={event => onOpenCase(item.reference, event)}
                sx={{ cursor: 'pointer', '&:focus-within': { bgcolor: 'action.hover' }, '&:last-child > *': { borderBottom: 0 } }}>
                <TableCell component="th" scope="row">
                  <Button aria-haspopup="dialog" aria-label={showReference ? `Open case ${item.reference} for ${item.name}` : `Open application ${item.name}`}
                    onClick={event => { event.stopPropagation(); onOpenCase(item.reference); }}
                    sx={{ px: 0, textAlign: 'left', textTransform: 'none', justifyContent: 'flex-start' }}>
                    <Box component="span">
                      <Typography component="span" display="block" variant="body2" fontWeight={700}>{item.name}</Typography>
                      {showReference && <Typography component="span" display="block" title={item.reference} variant="caption" color="text.secondary">
                        {item.reference.length > 20 ? item.reference.slice(0, 8) : item.reference}
                      </Typography>}
                      {showReference && <Typography component="span" variant="caption" color="text.secondary" sx={{ display: { xs: 'block', sm: 'none' } }}>
                        {view.datePrefix} {displayedDate}
                      </Typography>}
                    </Box>
                  </Button>
                </TableCell>
                {secondaryColumn && <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{item.secondary}</TableCell>}
                <TableCell><CaseStatus status={item.status} /></TableCell>
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' }, whiteSpace: 'nowrap' }}>{displayedDate}</TableCell>
                <TableCell sx={{ px: 1 }}><ArrowForwardIosRoundedIcon aria-hidden sx={{ fontSize: 12, color: 'text.secondary' }} /></TableCell>
              </TableRow>;
            })}
          </TableBody>
        </Table>
      </TableContainer> : <EmptyState title={view.emptyTitle} body={view.emptyBody} />}
    </Paper>
  </>;
}
