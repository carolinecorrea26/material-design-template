import { Box, Button, Stack, Typography } from '@mui/material';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import express from '../../../../../requirements/global/express.json';
import BrowseTable from '../../../../components/docs/BrowseTable';
import { getSiteTemplatePrototypeUrl } from '../../../../config/sitePrototype';
import type { FormTemplate } from '../../../../config/template/resolveTemplate';
import { useLibraryCatalog } from './LibraryCatalogContext';
import LibraryLink from './LibraryLink';
import library from '../../../../../requirements/global/admin/library.json';
import { confirmedRequirementBehaviors } from '../../../../domain/requirementBehaviors';
import { sharedPageLink } from '../pages/pageLibraryPaths';
import { pageLayoutStories } from '../pages/pageStoryExamples';
import StoryExampleLinks from './StoryExampleLinks';

type Props = { domain: string; siteKey: string };
type CollectionValues = Map<string, keyof typeof library.pageRequirements>;
const expressScope = { projectState: 'All', libraryTemplate: 'express' };

export function ScopedExpressLibraryRecords({ domain, siteKey }: Props) {
  const { data } = useLibraryCatalog();
  const collection = new Map(data.sitePages.filter(row => row.siteKey === siteKey).map(row => [row.pageKey, row.requirement]));
  return <ExpressLibraryRecords domain={domain} siteKey={siteKey} collection={collection} />;
}

export default function ExpressLibraryRecords({ domain, siteKey, collection }: Props & { collection?: CollectionValues }) {
  const rows = express.records.filter(row => row.domain === domain).map(row => ({ ...row, projectState: 'Future' as const }));
  const previewSite = siteKey === 'all' ? 'asce' : siteKey;
  const preview = (template: FormTemplate) => getSiteTemplatePrototypeUrl(previewSite, template);
  if (!rows.length) return null;
  return <Stack spacing={2}>
    {domain === 'overview' && <Stack direction="row" useFlexGap flexWrap="wrap" gap={1}>
      <Button href={preview('multi')} target="_blank" rel="noreferrer" endIcon={<OpenInNewRoundedIcon />}>Multi-page preview</Button>
      <Button href={preview('single')} target="_blank" rel="noreferrer" endIcon={<OpenInNewRoundedIcon />}>Single-page preview</Button>
      <Button href={preview('express')} target="_blank" rel="noreferrer" variant="contained" endIcon={<OpenInNewRoundedIcon />}>Express preview</Button>
    </Stack>}
    <BrowseTable label="Express records" tableName="express-records" rows={rows} rowKey={row => row.id} searchOnly columns={[
      { id: 'name', label: 'Record', width: 210, value: row => row.name },
      { id: 'detail', label: 'Details', width: 360, value: row => row.detail },
      ...(domain === 'pages' || domain === 'forms' ? [{
        id: 'collection', label: siteKey === 'all' ? 'Collection setting' : 'Site collection setting', width: 210,
        value: (row: typeof rows[number]) => {
          const mode = row.page && collection?.get(row.page);
          return mode ? library.pageRequirements[mode] : 'View collection setting';
        },
        render: (row: typeof rows[number]) => {
          const mode = row.page && collection?.get(row.page);
          return <LibraryLink domain="configurations" filters={{ ...expressScope, view: 'portal', q: `pages.requirements.${row.page}` }}>
            {mode ? library.pageRequirements[mode] : 'View collection setting'}
          </LibraryLink>;
        },
      }] : []),
      ...(rows.some(row => row.steps?.length) ? [{
        id: 'steps', label: 'Ordered steps', width: 360,
        value: (row: typeof rows[number]) => row.steps?.map(step => typeof step === 'string' ? step : step.reference).join('\n') ?? '',
        render: (row: typeof rows[number]) => row.steps && <Box component="ol" sx={{ my: 0, pl: 2 }}>
          {row.steps.map(step => <Typography key={typeof step === 'string' ? step : step.reference} component="li" variant="body2">
            {typeof step === 'string' ? step : <LibraryLink domain="rules" filters={express.records.some(record => record.id === step.reference)
              ? { q: step.reference, table: 'express-records', ...expressScope } : { q: step.reference }}>
              {express.records.find(record => record.id === step.reference)?.name ?? confirmedRequirementBehaviors().find(rule => rule.id === step.reference)?.name ?? step.reference}
            </LibraryLink>}
          </Typography>)}
        </Box>,
      }] : []),
      ...(domain === 'pages' ? [{
        id: 'shared', label: 'Shared definitions', width: 190,
        value: (row: typeof rows[number]) => row.page ?? '',
        render: (row: typeof rows[number]) => row.page && <Stack spacing={0.5}>
          <LibraryLink domain="pages" filters={sharedPageLink(row.page)}>Page definition</LibraryLink>
          <LibraryLink domain="forms" filters={{ pages: row.page, ...expressScope }}>Forms</LibraryLink>
          <LibraryLink domain="fields" filters={{ pages: row.page, ...expressScope }}>Fields</LibraryLink>
          <LibraryLink domain="components" filters={{ pages: row.page, ...expressScope }}>Components</LibraryLink>
          <StoryExampleLinks stories={pageLayoutStories(row.page, 'express')} />
        </Stack>,
      }] : []),
      ...(domain === 'forms' ? [{
        id: 'form', label: 'Shared definition', width: 180,
        value: (row: typeof rows[number]) => row.page ?? '',
        render: (row: typeof rows[number]) => <LibraryLink domain="forms" filters={{ ...expressScope, q: row.page ?? '' }}>Form definition</LibraryLink>,
      }] : []),
    ]} />
  </Stack>;
}
