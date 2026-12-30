import { Link, Stack, Typography } from '@mui/material';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { useContext, useMemo } from 'react';
import BrowseTable from '../../../../components/docs/BrowseTable';
import { useLibraryCatalog } from '../shared/LibraryCatalogContext';
import { contentGroups, contentUsageApplications } from './contentPresentation';
import { contentRows } from './contentRows';
import { readableValue } from '../shared/libraryRecordColumns';
import LibraryLink, { libraryHref } from '../shared/LibraryLink';
import { orderedContentLinks } from '../rules/orderedContentLinks';
import { LibrarySection } from '../shared/LibrarySections';
import { expressLibraryPage, LibraryProjectContext, matchesLibraryProject, templateLabels } from '../../../../domain/libraryProjectState';

type Row = ReturnType<typeof contentRows>[number];

function ContentTable({ rows, siteKey, label = 'Content' }: { rows: Row[]; siteKey: string; label?: string }) {
  const global = siteKey === 'all';
  const project = useContext(LibraryProjectContext);
  const activeApplications = (usage: Row['usages'][number]) => contentUsageApplications(usage).filter(application =>
    matchesLibraryProject({ projectApplications: [application] }, project));
  const visibleUsages = (row: Row) => row.usages.filter(usage => activeApplications(usage).length);
  return <BrowseTable label={label} tableName="content" hiddenColumns={['displayId']} rows={rows} rowKey={row => row.key} columns={[
    { id: 'content', label: 'Content', width: 270,
      value: row => [row.name, row.area, row.sourceFile, row.overrideFile, ...row.references, ...row.uses].join(' '),
      render: row => <Stack spacing={0.75}>
        <Typography variant="body2" fontWeight={600}>{row.name}</Typography>
        <details>
          <summary>Content record</summary>
          <Typography variant="caption" component="div">Global owner: {row.sourceFile}<br />Key: {row.key}</Typography>
          <Typography variant="caption" component="div">{row.configurable ? 'Site wording override supported' : 'Global wording'}</Typography>
          {row.references.length > 1 && <Typography variant="caption" component="div">References: {row.references.filter(key => key !== row.key).join(', ')}</Typography>}
        </details>
      </Stack> },
    { id: global ? 'default' : 'effective', label: global ? 'Global value' : 'Effective Site value', width: 470, expandable: true,
      value: row => readableValue(global ? row.defaultValue : row.value),
      render: row => <Stack spacing={0.75}>
        {!global && <Typography variant="caption" color="text.secondary">{row.status === 'Inherited' ? 'Inherited from global' : row.status}</Typography>}
        <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>{readableValue(global ? row.defaultValue : row.value)}</Typography>
        {!global && row.overrideFile && <Typography variant="caption" component="div">{row.overrideFile}</Typography>}
        {!global && (row.status === 'Site override' || row.status === 'Association override') &&
          <details><summary>Global default</summary><Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>{readableValue(row.defaultValue)}</Typography></details>}
      </Stack> },
    { id: 'usedInPage', label: 'Used in', width: 350, expandable: true, filter: true,
      filterValues: row => visibleUsages(row).flatMap(usage => usage.pageKey ? [usage.pageKey] : []),
      value: row => row.usages.map(usage => [row.placements.find(page => page.pageKey === usage.pageKey)?.label, usage.location, usage.component, usage.when, usage.channel].filter(Boolean).join(' › ')).join('\n'),
      render: row => <Stack spacing={1}>{visibleUsages(row).map(usage => {
        const page = row.placements.find(placement => placement.pageKey === usage.pageKey);
        const approvalScope = { state: 'All', template: 'express' } as const;
        const applications = activeApplications(usage);
        const hasApproval = contentUsageApplications(usage).some(application => application.postApproval);
        return <Stack key={JSON.stringify(usage)} spacing={0.25}>
          {usage.location !== 'Page content' && <Typography variant="body2">{usage.location}</Typography>}
          {page && applications.map(application => {
            const deferred = application.postApproval && expressLibraryPage(page.pageKey, approvalScope);
            const libraryTemplate = application.state === 'Future' ? 'express' : project?.template ?? 'all';
            const layouts = (hasApproval || usage.templates) && !deferred
              ? ` · ${application.templates.map(template => templateLabels[template]).join(' / ')}` : '';
            return <Typography key={`${application.state}:${application.postApproval}`} variant="body2">
              {deferred
                ? <LibraryLink domain="pages" filters={{ q: deferred.id, table: 'express-records', projectState: 'All', libraryTemplate: 'express' }}>{deferred.name}</LibraryLink>
                : <LibraryLink domain="pages" filters={{ q: page.pageKey, projectState: application.state === 'Future' ? 'All' : 'Current', libraryTemplate }}>{page.label}{hasApproval && ' intake'}</LibraryLink>}
              {layouts}
              {page.disabled && ' · Disabled for this Site'}
            </Typography>;
          })}
          {!page && usage.templates && <Typography variant="caption">{applications.flatMap(application => application.templates).map(template => templateLabels[template]).join(' / ')}</Typography>}
          {usage.channel === 'Email' && <Typography variant="caption">Email</Typography>}
          {usage.component && <Typography variant="caption"><LibraryLink domain="components" filters={{ q: usage.component, ...(project?.state === 'Future' ? { projectState: 'All', libraryTemplate: 'all' } : {}) }}>{usage.component}</LibraryLink></Typography>}
          {usage.when && <Typography variant="caption" color="text.secondary">{usage.when}</Typography>}
        </Stack>;
      })}</Stack> },
    { id: 'area', label: 'Page / area', width: 170, value: row => row.area, filter: true },
    { id: 'channel', label: 'Channel', width: 115, value: row => [...new Set(row.usages.map(usage => usage.channel))].join(', '),
      filterValues: row => [...new Set(row.usages.map(usage => usage.channel))], filter: true },
  ]} />;
}

export default function ContentLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const [search] = useSearchParams();
  const project = useContext(LibraryProjectContext);
  const inventory = useMemo(() => contentRows(catalog, siteKey), [catalog, siteKey]);
  const rows = inventory.filter(row => matchesLibraryProject(row, project));
  const linkedPage = search.get('usedInPage');
  if (linkedPage) {
    const priority = (row: Row) => project?.template === 'express' && row.usages.some(usage =>
      usage.pageKey === linkedPage && usage.projectState === 'Future') ? 0 : row.pageKey === linkedPage ? 1 : 2;
    rows.sort((a, b) => priority(a) - priority(b));
  }
  const fromRule = search.get('fromRule');
  const orderedRule = fromRule ? orderedContentLinks.get(fromRule) : undefined;
  const linked = (!search.has('table') || search.get('table') === 'content') &&
    ['q', 'usedInPage', 'area', 'channel'].some(key => search.get(key));
  if (linked) return <Stack spacing={2}>
    <Stack direction="row" gap={2} useFlexGap flexWrap="wrap">
      <Link component={RouterLink} to={libraryHref('content', new URLSearchParams({ site: siteKey }))}>Browse all content</Link>
      {orderedRule && fromRule && <LibraryLink domain="rules" filters={{ view: fromRule }}>Ordered {orderedRule.name} rules</LibraryLink>}
    </Stack>
    <ContentTable rows={rows} siteKey={siteKey} />
  </Stack>;
  return <Stack spacing={2.5}>
    {contentGroups.map(group => {
      const sections = new Map<string, Row[]>();
      for (const row of rows) {
        if (row.group !== group) continue;
        const section = sections.get(row.section);
        if (section) section.push(row);
        else sections.set(row.section, [row]);
      }
      if (!sections.size) return null;
      return <section key={group} aria-label={group}>
        <Stack spacing={0.75}>
          <Typography component="h3" variant="h6">{group}</Typography>
          {[...sections].map(([name, records]) => {
            const id = `content-${records[0].key.replaceAll('.', '-')}`;
            return <LibrarySection key={name} parameter="contentSection" id={id} label={name}>
              <ContentTable rows={records} siteKey={siteKey} label={name} />
            </LibrarySection>;
          })}
          {group === 'Email wording' && <Typography variant="body2"><LibraryLink domain="emails">Email templates and previews</LibraryLink></Typography>}
        </Stack>
      </section>;
    })}
  </Stack>;
}
