import { Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { useContext, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import BrowseTable from '../../../../components/docs/BrowseTable';
import ExpandableCell from '../../../../components/docs/ExpandableCell';
import LibraryLink from '../shared/LibraryLink';
import LibrarySections from '../shared/LibrarySections';
import LibraryTag from '../../../../components/docs/LibraryTag';
import { useLibraryCatalog } from '../shared/LibraryCatalogContext';

import { libraryRequirementRows, type LibraryRequirementRow } from './libraryRequirementRows';
import { ruleAuthority } from '../../../../domain/ruleAuthority';
import { libraryImplementation } from '../shared/libraryRecordColumns';
import { expressLibraryPage, LibraryProjectContext, libraryRowScope, libraryTemplateNames, matchesLibraryProject } from '../../../../domain/libraryProjectState';
import type { LibraryCatalog } from '../../../../services/libraryCatalogService';

type RuleRow = LibraryRequirementRow & { assignments?: LibraryRequirementRow[]; noticePending?: boolean };

function withPolicyAssignments(rows: LibraryRequirementRow[], catalog: LibraryCatalog, siteKey: string): RuleRow[] {
  const definitions = new Map(catalog.data.configurationDefinitions.map(definition => [definition.key, definition]));
  const grouped = new Map<string, LibraryRequirementRow[]>();
  const pendingNoticeSites = new Set(rows.filter(row => row.status === 'Destination pending').map(row => row.site));
  for (const row of rows) {
    if (!row.businessAssignment || row.status === 'Compatibility reference' || row.status === 'Destination pending') continue;
    const target = definitions.get(row.key)?.definition.target;
    // Multiple Association selectors can use one policy for the same product.
    const key = target?.kind === 'product-association-amounts' ? `${target.kind}:${target.productKey}` : row.key;
    const group = grouped.get(key);
    if (group) group.push(row);
    else grouped.set(key, [row]);
  }
  return [
    ...rows.filter(row => !row.businessAssignment),
    ...[...grouped].map(([key, group]) => {
      const first = group[0];
      const definition = definitions.get(first.key);
      const global = group.find(row => row.assignmentScope === 'Global default');
      const displayed = siteKey === 'all' ? global : group.length === 1 ? first : undefined;
      const assignments = (siteKey === 'all' ? group.filter(row => row !== global) : group.length > 1 ? group : [])
        .map(row => ({
          ...row,
          behavior: siteKey === 'all' && row.assignmentScope === 'Inherited global default' ? 'Uses the global default above' : row.behavior,
          status: row.key === 'shared.review-policy' && pendingNoticeSites.has(row.site) ? 'Important Notice link · Destination pending' : row.status,
        }));
      return {
        ...first, id: `policy:${key}`,
        previousKeys: [...new Set(group.map(row => row.key))],
        site: 'Global template', status: 'Policy definition',
        behavior: displayed?.behavior ?? (siteKey === 'all' ? 'Assigned by Site or Association' : 'Effective assignments for this Site'),
        assignmentScope: displayed?.assignmentScope, assignments,
        noticePending: displayed?.key === 'shared.review-policy' && pendingNoticeSites.has(displayed.site),
        pages: [...new Set(group.flatMap(row => row.pages ?? []))],
        expressPostApproval: group.some(row => row.expressPostApproval),
        implementation: definition?.sourceReference ?? first.implementation,
        source: displayed
          ? libraryImplementation(displayed.source, libraryImplementation(displayed.implementation, displayed.key))
          : definition?.sourceReference ?? first.source,
      };
    }),
  ];
}

function RuleValues({ row }: { row: RuleRow }) {
  const assignments = row.assignments ?? [];
  return <ExpandableCell label={assignments.length ? `View ${assignments.length} assignments` : undefined}
    details={assignments.length ? <TableContainer sx={{ maxHeight: 360 }}>
      <Table size="small" stickyHeader aria-label={`${row.name} assignments`}>
        <TableHead><TableRow><TableCell>Scope</TableCell><TableCell>Product</TableCell><TableCell>Resolution</TableCell><TableCell>Value</TableCell><TableCell>Source</TableCell></TableRow></TableHead>
        <TableBody>{assignments.map(assignment => <TableRow key={assignment.id}>
          <TableCell>{assignment.site}{assignment.applicant && ` · ${assignment.applicant}`}</TableCell>
          <TableCell>{assignment.product || '—'}</TableCell>
          <TableCell>{assignment.assignmentScope}{assignment.status === 'Important Notice link · Destination pending' && <Typography variant="caption" display="block">{assignment.status}</Typography>}</TableCell>
          <TableCell sx={{ whiteSpace: 'pre-line' }}>{assignment.behavior}</TableCell>
          <TableCell>{libraryImplementation(assignment.source, libraryImplementation(assignment.implementation, assignment.key))}</TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </TableContainer> : undefined}>
    <Stack spacing={0.5}>
      {row.assignmentScope && <Typography variant="caption" color="text.secondary">{row.assignmentScope}</Typography>}
      {row.noticePending && <Typography variant="caption" color="text.secondary">Important Notice link · Destination pending</Typography>}
      {assignments.length ? <ExpandableCell>{row.behavior}</ExpandableCell>
        : <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>{row.behavior}</Typography>}
      {row.assignmentScope && <Typography variant="caption" color="text.secondary">{libraryImplementation(row.source, row.key)}</Typography>}
    </Stack>
  </ExpandableCell>;
}

export default function BusinessRulesLibrary({ siteKey, view = 'functional' }: { siteKey: string; view?: 'functional' | 'applicants' }) {
  const catalog = useLibraryCatalog();
  const { data } = catalog;
  const [search] = useSearchParams();
  const project = useContext(LibraryProjectContext);
  const functionalKeys = new Set(data.rules.filter(row => !['source-pattern', 'source-reference'].includes(ruleAuthority(row).kind)).map(row => row.key));
  const allRows = useMemo(() => libraryRequirementRows(catalog, siteKey), [catalog, siteKey]);
  for (const row of allRows) if (row.requirementsJson) functionalKeys.add(row.key);
  const applicable = allRows.filter(row => {
    if (!matchesLibraryProject(row, project)) return false;
    if (view === 'functional') return row.businessAssignment || row.dataset === 'rules' && functionalKeys.has(row.key) ||
      row.dataset === 'conditions' || row.dataset === 'flagDefinitions';
    return !row.businessAssignment && (!!row.applicant || row.categories.includes('Eligibility'));
  });
  const rows = withPolicyAssignments(applicable, catalog, siteKey);
  const label = view === 'functional' ? 'Business rules' : 'Applicant eligibility';
  const names = new Map([...data.rules.map(row => [row.key, row.definition.rule] as const), ...allRows.filter(row => row.dataset === 'rules').map(row => [row.key, row.name] as const)]);
  const linked = (!search.has('table') || search.get('table') === 'rules') &&
    ['q', 'pages', 'categories', 'hierarchy', 'filter.site', 'product', 'applicant', 'status', 'templates'].some(key => search.get(key));
  const linkedRows = search.has('pages') && !search.has('q')
    ? rows.toSorted((first, second) => Number(!!second.workflow) - Number(!!first.workflow))
    : rows;
  const table = (records: RuleRow[]) => <BrowseTable label={label} tableName="rules" hiddenColumns={["displayId"]} rows={records} rowKey={row => row.id} columns={[
      { id: 'sequence', label: 'Sequence', width: 120, value: row => String(row.sequence) },
      { id: 'hierarchy', label: 'Hierarchy', width: 300, value: row => (row.hierarchy ?? ['application', ...row.categories]).join(' / '), filter: true },
      { id: 'rule', label: 'Rule', width: 280, value: row => [row.name, row.key, row.noticePending ? 'Important Notice link' : '', ...(row.previousKeys ?? []), ...(row.assignments ?? []).map(assignment => `${assignment.name} ${assignment.status}`)].join(' '), render: row => <Typography variant="body2" fontWeight={700}>{row.name}</Typography> },
      { id: 'categories', label: 'Category', width: 200, value: row => row.categories.join(', '), filter: true, filterValues: row => row.categories, render: row => <Stack spacing={0.5}>{row.categories.map(category => <LibraryTag key={category} label={category} />)}</Stack> },
      { id: 'behavior', label: 'Behavior / effective values', width: 460,
        value: row => [row.behavior, ...(row.assignments ?? []).map(assignment => `${assignment.site} ${assignment.behavior}`)].join('\n'),
        render: row => <RuleValues row={row} /> },
      { id: 'templates', label: 'Applies to layouts', width: 180, value: row => libraryTemplateNames(row).join(' / '), filter: true,
        filterValues: row => libraryRowScope(row).templates.map(template => template === 'multi' ? 'Multi page' : template === 'single' ? 'Single page' : 'Express') },
      { id: 'pages', label: 'Used in', width: 240, value: row => row.pages?.join(', ') || '—', filter: true, filterValues: row => row.pages ?? [],
        filterOptionLabel: page => data.pages.find(record => record.key === page)?.definition.displayName ?? page,
        render: row => row.allPages ? 'All application pages' : <Stack>{row.pages?.map(page => {
          const deferred = row.expressPostApproval && expressLibraryPage(page, project);
          return deferred
            ? <LibraryLink key={page} domain="pages" filters={{ q: deferred.id, table: 'express-records', projectState: 'All', libraryTemplate: 'express' }}>{deferred.name}</LibraryLink>
            : <LibraryLink key={page} domain="pages" filters={{ q: page }}>{data.pages.find(record => record.key === page)?.definition.displayName ?? page}</LibraryLink>;
        })}</Stack> },
      { id: 'site', label: 'Site / scope', width: 180, value: row => row.site, filter: true,
        filterValues: row => [row.site, ...(row.assignments ?? []).map(assignment => assignment.site)] },
      { id: 'product', label: 'Product', width: 220, value: row => row.product || '—', filter: true,
        filterValues: row => [row.product, ...(row.assignments ?? []).map(assignment => assignment.product)],
        render: row => new Set((row.assignments ?? []).map(assignment => assignment.product).filter(Boolean)).size > 1 ? 'See assignments'
          : row.product ? <LibraryLink domain="products" filters={{ dataset: 'products', q: row.product }}>{data.products.find(product => product.key === row.product)?.definition.name ?? row.product}</LibraryLink> : '—' },
      { id: 'applicant', label: 'Applicant', width: 140, value: row => row.applicant || '—', filter: true,
        filterValues: row => [row.applicant, ...(row.assignments ?? []).map(assignment => assignment.applicant)].flatMap(applicant => applicant.split(', ')) },
      { id: 'dependsOn', label: 'Depends on', width: 260, value: row => row.dependsOn.map(key => names.get(key) ?? key).join('; ') || '—',
        render: row => row.dependsOn.length ? <Stack alignItems="flex-start" spacing={0.5}>{row.dependsOn.map(key =>
          names.has(key) ? <LibraryLink key={key} domain="rules" filters={{ q: key }}>{names.get(key)}</LibraryLink> : <span key={key}>{key}</span>
        )}</Stack> : '—' },
      { id: 'status', label: 'Status', width: 200, value: row => row.status, filter: true,
        filterValues: row => [row.status,
          ...(row.assignments ?? []).map(assignment => assignment.status === 'Important Notice link · Destination pending' ? 'Destination pending' : assignment.status),
          ...(row.noticePending ? ['Destination pending'] : []),
        ] },
      { id: 'owner', label: 'Owning definition', width: 340, value: row => libraryImplementation(row.implementation, row.businessAssignment ? row.key : row.dataset) },
    ]} />;
  return linked ? <Stack spacing={2}>
    <LibraryLink domain="rules">Browse all rules</LibraryLink>
    {table(linkedRows)}
  </Stack> : <LibrarySections parameter="ruleSection" rows={rows} topic={row => row.categories[0]} render={table} />;
}
