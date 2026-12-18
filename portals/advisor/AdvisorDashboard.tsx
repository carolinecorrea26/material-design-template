import { type FormEvent } from 'react';
import {
  Alert, Box, Button, InputAdornment, MenuItem, Paper, Stack,
  Tab, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TableSortLabel,
  Tabs, TextField, Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ArrowForwardIosRoundedIcon from '@mui/icons-material/ArrowForwardIosRounded';
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import ViewListOutlinedIcon from '@mui/icons-material/ViewListOutlined';
import { useLoaderData, useNavigation, useSearchParams } from 'react-router-dom';
import type { LoaderFunctionArgs } from 'react-router-dom';
import EmptyState from '../../src/components/feedback/EmptyState';
import { advisorRequest, PortalError, withDemo, type DemoAccount, type PortalCase } from '../access/api';
import DemoSelector from '../access/DemoSelector';
import CaseSidePanel, { useCasePanel } from '../CaseSidePanel';
import useRefreshOnReturn from '../useRefreshOnReturn';
import { AdvisorCaseSummary, CaseStatus, caseDate, caseDates, nextMove } from './AdvisorCaseSummary';
import { advisorStartApplicationUrl } from './startApplication';

import AdvisorTutorial from './AdvisorTutorial';
const navItem = {
  justifyContent: 'flex-start', textAlign: 'left', whiteSpace: 'nowrap', textTransform: 'none',
  borderRadius: 1.5, px: 1.25, py: 1,
  color: 'text.secondary', '&[aria-current="page"]': { color: 'primary.dark', bgcolor: 'action.selected', fontWeight: 700 },
};
const views = [
  { id: 'action', label: 'Needs your action' },
  { id: 'all', label: 'All cases' },
  { id: 'applicant', label: 'With applicant' },
  { id: 'review', label: 'In review' },
  { id: 'decisions', label: 'Decisions' },
] as const;
const dateColumns = [caseDates[1], caseDates[2], caseDates[0]];
const columns = [
  { key: 'applicant', label: 'Applicant', compact: true },
  { key: 'status', label: 'Status', compact: true },
  { key: 'nextMove', label: 'Next action', compact: false },
  ...dateColumns.map(column => ({ ...column, compact: false })),
] as const;

type DashboardData = {
  viewer: DemoAccount;
  cases: PortalCase[];
  counts: Record<(typeof views)[number]['id'], number>;
  statuses: string[];
  total: number;
  page: number;
  pageSize: number;
};

export async function loadAdvisorDashboard({ request }: LoaderFunctionArgs) {
  const requested = new URL(request.url).searchParams;
  const query = new URLSearchParams(requested);
  if (!views.some(view => view.id === query.get('view'))) query.set('view', 'action');
  if (!query.has('sort')) {
    query.set('sort', 'startedAt');
    query.set('order', 'desc');
  }
  const [dashboard, accounts] = await Promise.all([
    advisorRequest<DashboardData>(`dashboard?${query}`),
    advisorRequest<DemoAccount[]>('demo-accounts'),
  ]);
  const reference = requested.get('case');
  const selection = reference ? await advisorRequest<PortalCase>(withDemo(`case?reference=${encodeURIComponent(reference)}`, dashboard.viewer.id))
    .then(record => ({ record })).catch((reason: unknown) => {
      if (reason instanceof PortalError && reason.status === 404) return { record: undefined };
      throw reason;
    }) : undefined;
  return { dashboard, accounts, selection, view: query.get('view'), sort: query.get('sort'), order: query.get('order') };
}

export default function AdvisorDashboard() {
  const { dashboard, accounts, selection, view, sort, order } = useLoaderData<Awaited<ReturnType<typeof loadAdvisorDashboard>>>();
  const { viewer, cases, counts, statuses, page, pageSize, total } = dashboard;
  const [params, setParams] = useSearchParams();
  const { openCase, closeCase } = useCasePanel();
  const { state } = useNavigation();
  useRefreshOnReturn();
  const guide = params.get('section') === 'guide';
  const search = params.get('q') ?? '';
  const status = params.get('status') ?? 'all';

  function update(values: Record<string, string | null>, replace = true) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      for (const [key, value] of Object.entries(values)) {
        if (value === null) next.delete(key);
        else next.set(key, value);
      }
      return next;
    }, { replace, preventScrollReset: true });
  }

  function sortBy(key: string) {
    const direction = sort === key ? (order === 'asc' ? 'desc' : 'asc')
      : key === 'applicant' || key === 'status' ? 'asc' : 'desc';
    update({ sort: key, order: direction, page: null });
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get('caseSearch') ?? '').trim();
    update({ q: value || null, page: null });
  }

  return <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: '200px minmax(0, 1fr)' }, gap: { xs: 2, lg: 3 } }}>
    <Stack component="nav" aria-label="Advisor workspace" direction={{ xs: 'row', lg: 'column' }} gap={0.5}
      sx={{ alignSelf: 'start', borderBottom: { xs: '1px solid', lg: 0 }, borderRight: { lg: '1px solid' }, borderColor: 'divider', pr: { lg: 2 }, pb: { xs: 1, lg: 0 } }}>
      <Button aria-current={!guide ? 'page' : undefined}
        startIcon={<ViewListOutlinedIcon />} onClick={() => update({ section: null })} sx={navItem}>Cases</Button>
      <Button aria-current={guide ? 'page' : undefined}
        startIcon={<MenuBookOutlinedIcon />} onClick={() => update({ section: 'guide', case: null })} sx={navItem}>Tutorial</Button>
    </Stack>

    <Stack gap={2.5} sx={{ minWidth: 0 }}>
      {guide ? <AdvisorTutorial /> : <>
        <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} justifyContent="space-between" gap={2}>
          <Typography component="h1" variant="h3">Advisor cases</Typography>
          <Stack direction="row" gap={1.5} flexWrap="wrap" alignItems="center">
            <DemoSelector accounts={accounts} viewer={viewer.id} label="Demo advisor" />
            <Button href={advisorStartApplicationUrl} variant="contained" startIcon={<AddRoundedIcon />} disableElevation>Start an application</Button>
          </Stack>
        </Stack>
        <Tabs value={view} onChange={(_, value: string) => update({ view: value, page: null, status: null })}
          aria-label="Case queues" variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile
          sx={{ borderBottom: '1px solid', borderColor: 'divider', '& .MuiTab-root': { minHeight: 44, textTransform: 'none' } }}>
          {views.map(item => <Tab key={item.id} value={item.id} id={`advisor-view-${item.id}`} aria-controls="advisor-queue"
            label={<Stack component="span" direction="row" alignItems="center" gap={0.75}>{item.label}
              <Box component="span" sx={{ bgcolor: 'action.selected', px: 0.75, borderRadius: 2, fontVariantNumeric: 'tabular-nums' }}>{counts[item.id]}</Box>
            </Stack>} />)}
        </Tabs>
        <Paper id="advisor-queue" role="tabpanel" aria-labelledby={`advisor-view-${view}`} variant="outlined" sx={{ overflow: 'hidden' }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={1.5}
            sx={{ p: { xs: 1.5, sm: 2 }, alignItems: { sm: 'center' } }}>
            <Stack key={search} component="form" direction="row" gap={0.75} alignItems="center" onSubmit={submitSearch}>
              <TextField type="search" name="caseSearch" label="Search cases" placeholder="Name or reference" size="small" defaultValue={search}
                slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }}
                sx={{ minWidth: 0, flex: 1, width: { sm: 220 } }} />
              <Button type="submit">Search</Button>
            </Stack>
            <TextField select label="Status" size="small" value={status} onChange={event => update({ status: event.target.value === 'all' ? null : event.target.value, page: null })}
              sx={{ minWidth: { sm: 166 } }}>
              <MenuItem value="all">All statuses</MenuItem>
              {[...new Set([...statuses, ...(status === 'all' ? [] : [status])])].map(item => <MenuItem key={item} value={item}>{item}</MenuItem>)}
            </TextField>
          </Stack>
          {cases.length ? <>
            <TableContainer tabIndex={0} role="region" aria-label="Advisor case results" aria-busy={state !== 'idle'} sx={{ maxHeight: { md: 'min(65vh, 660px)' } }}>
              <Table size="small" stickyHeader aria-label="Advisor cases" sx={{ minWidth: { md: 875 } }}>
                <TableHead>
                  <TableRow>
                    {columns.map(({ key, label, compact }) => <TableCell key={key} scope="col" sortDirection={sort === key && key !== 'nextMove' ? (order === 'asc' ? 'asc' : 'desc') : false}
                      sx={{ display: compact ? undefined : { xs: 'none', md: 'table-cell' }, whiteSpace: 'nowrap', fontWeight: 700 }}>
                      {key === 'nextMove' ? label : <TableSortLabel active={sort === key} direction={sort === key && order === 'desc' ? 'desc' : 'asc'}
                        onClick={() => sortBy(key)}>{label}</TableSortLabel>}
                    </TableCell>)}
                    <TableCell aria-label="Open case" sx={{ width: 28, px: 1 }} />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {cases.map(record => <TableRow key={record.reference} hover onClick={event => openCase(record.reference, event)}
                    sx={{ cursor: 'pointer', '&:focus-within': { bgcolor: 'action.hover' } }}>
                    <TableCell component="th" scope="row">
                      <Button aria-haspopup="dialog" aria-label={`Open case ${record.reference} for ${record.applicant.name}`}
                        onClick={event => { event.stopPropagation(); openCase(record.reference); }}
                        sx={{ px: 0, textAlign: 'left', textTransform: 'none', justifyContent: 'flex-start' }}>
                        <Box component="span">
                          <Typography component="span" display="block" variant="body2" fontWeight={700}>{record.applicant.name}</Typography>
                          <Typography component="span" display="block" title={record.reference} variant="caption" color="text.secondary">
                            {record.reference.length > 20 ? record.reference.slice(0, 8) : record.reference}
                          </Typography>
                          <Typography component="span" variant="caption" color="text.secondary" sx={{ display: { xs: 'block', md: 'none' } }}>
                            {nextMove(record)}
                          </Typography>
                        </Box>
                      </Button>
                    </TableCell>
                    <TableCell><CaseStatus record={record} /></TableCell>
                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{nextMove(record)}</TableCell>
                    {dateColumns.map(({ key }) => <TableCell key={key}
                      sx={{ display: { xs: 'none', md: 'table-cell' }, whiteSpace: 'nowrap', color: record[key] ? 'text.primary' : 'text.secondary' }}>
                      {record[key] ? <Box component="span"
                        sx={key === 'deletionAt' && Date.parse(record[key]) - Date.now() <= 3 * 24 * 60 * 60 * 1000 ? { color: 'warning.dark', fontWeight: 700 } : undefined}>
                        {caseDate(record[key])}
                      </Box> : <span title="Date unavailable">—</span>}
                    </TableCell>)}
                    <TableCell sx={{ px: 1 }}><ArrowForwardIosRoundedIcon aria-hidden sx={{ fontSize: 12, color: 'text.secondary' }} /></TableCell>
                  </TableRow>)}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination component="div" count={total} page={page - 1} rowsPerPage={pageSize} rowsPerPageOptions={[]}
              onPageChange={(_, index) => update({ page: String(index + 1) })} />
          </> : search || status !== 'all'
            ? <EmptyState title="No matching cases" body="Try a different name, reference, or status." />
            : <EmptyState title={view === 'action' ? 'No cases need your action' : 'No cases in this view'}
                body={counts.all > 0 && view !== 'all' ? 'Use All cases to see the rest of your applications.' : 'Applications assigned to you appear here.'} />}
        </Paper>
      </>}
    </Stack>

    <CaseSidePanel open={Boolean(selection) && !guide} onClose={closeCase}
      title={selection?.record?.applicant.name ?? 'Application case'} reference={selection?.record?.reference}>
      {selection?.record ? <>
        <Box><CaseStatus record={selection.record} /></Box>
        <AdvisorCaseSummary record={selection.record} sidePanel demo={viewer.id} />
      </> : <Alert severity="info">This case is unavailable for the selected demo advisor.</Alert>}
    </CaseSidePanel>
  </Box>;
}
