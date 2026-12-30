import { Box, Stack, Typography } from '@mui/material';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import ComponentCatalogTable from '../../../../components/docs/ComponentCatalogTable';
import { componentDisplayName } from '../../../../domain/componentDisplayNames';
import { libraryTemplateNames, LibraryProjectContext, projectScopeFromSearch } from '../../../../domain/libraryProjectState';
import { applicationFormRows } from '../../../../domain/applicationForms';
import { requirementComponentKey } from '../../../../domain/requirementComponents.mjs';
import { resolveCompiledPrototypeLibrary } from '../../../../domain/prototypeLibrary';
import { compileLibraryCatalog } from '../../../../services/libraryCatalogService';
import { useLibraryCatalog } from '../shared/LibraryCatalogContext';
import LibraryLink from '../shared/LibraryLink';
import StoryExampleLinks, { type StoryExampleLink } from '../shared/StoryExampleLinks';
import { componentPagePlacements, componentPlacementContext, componentsForPage } from './componentLibraryPlacements';
import { approvalPageLink, pageApplications, sharedPageLink } from '../pages/pageLibraryPaths';
import { pageLayoutStories } from '../pages/pageStoryExamples';
import libraryLabels from '../../../../../requirements/global/admin/library.json';

const allLayouts = { state: 'All', template: 'all' } as const;
const forms = applicationFormRows();

export default function StoredComponentsLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const [search] = useSearchParams();
  const pageKey = search.get('pages');
  const fieldKey = search.get('field');
  const exampleId = search.get('example');
  const q = search.get('q');
  const scope = projectScopeFromSearch(search);
  const layout = scope.template === 'all' ? scope.state === 'Future' ? 'express' : undefined : scope.template;
  const { rows, context } = useMemo(() => {
    const compiled = compileLibraryCatalog(catalog, siteKey);
    const library = siteKey === 'all' ? undefined : resolveCompiledPrototypeLibrary(compiled.data, siteKey, compiled.revision);
    return { rows: compiled.data.components, context: componentPlacementContext(compiled, library) };
  }, [catalog, siteKey]);
  const exact = rows.find(row => row.key === q);
  const page = context.pages.find(page => page.key === pageKey);
  const selected = exact ? [exact] : page ? componentsForPage(rows, page, context, layout) : rows;
  const placements = new Map(selected.map(row => [row.key, componentPagePlacements(row, context)]));
  const displayed = selected.map(row => {
    const projectApplications = placements.get(row.key)?.flatMap(placement => placement.projectApplications);
    return projectApplications?.length ? { ...row, projectApplications } : row;
  });
  const contextLink = { projectState: 'All', libraryTemplate: layout ?? 'all' };
  return <Stack spacing={2}>
    <Typography variant="body2" color="text.secondary">
      Components are shared across Sites. Page placements reflect the selected Site. Storybook uses sample data.
    </Typography>
    {(q || page || fieldKey) && <Stack direction="row" gap={2} useFlexGap flexWrap="wrap" sx={{ typography: 'body2' }}>
      {page && <LibraryLink domain="pages" filters={{ ...sharedPageLink(page.key), ...contextLink }}>Page definition</LibraryLink>}
      {fieldKey && <LibraryLink domain="fields" filters={{ q: fieldKey, ...(page && { pages: page.key }), ...contextLink }}>Field definition</LibraryLink>}
      <LibraryLink domain="components" filters={allLayoutsLink}>Browse all components</LibraryLink>
    </Stack>}
    <LibraryProjectContext.Provider value={allLayouts}>
      <ComponentCatalogTable rows={displayed} catalog={rows} showPageExamples={false}
        preferredExample={row => row.definition.examples?.find(example => example.storyId === exampleId)}
        renderDependency={child => <LibraryLink domain="components" filters={{ q: child.key, ...(page && { pages: page.key }), ...contextLink }}>
          {componentDisplayName(child.definition)}
        </LibraryLink>}
        renderPlacements={row => {
          const grouped = placements.get(row.key) ?? [];
          const relatedForms = forms.filter(form => {
            const isOwner = form.target.component && requirementComponentKey(form.target.component) === row.key;
            const containingComponent = form.placements.some(placement => placement.kind === 'component' && requirementComponentKey(placement.key) === row.key);
            const pageForm = row.definition.role === 'page-section' && form.target.page &&
              grouped.some(({ page }) => page.key === form.target.page);
            if (!(isOwner || containingComponent || pageForm)) return false;
            return !layout || form.placements.some(placement => pageApplications(placement.key, form.id === 'quote-calculator')
              .some(application => application.templates.includes(layout) && (!application.postApproval || form.expressPostApproval)));
          });
          if (!grouped.length && !relatedForms.length) return undefined;
          return <Stack spacing={1}>
            {relatedForms.map(form => <LibraryLink key={form.id} domain="forms" filters={{ q: form.id, ...contextLink }}>{form.name} form</LibraryLink>)}
            {grouped.map(({ page: placement, projectApplications, reason }) => {
              const approval = projectApplications.some(application => application.postApproval);
              const layouts = libraryTemplateNames({ projectApplications });
              const collection = approval && placement.requirement && libraryLabels.pageRequirements[placement.requirement];
              const intake = projectApplications.find(application => !application.postApproval);
              const pageLayout = layout && intake?.templates.includes(layout) ? layout
                : intake?.templates.length === 1 ? intake.templates[0] : undefined;
              const links: StoryExampleLink[] = row.definition.examples?.filter(example =>
                example.pageKey === placement.key && example.section.endsWith('/ Whole page')).map(example => [example.storyId, example.label]) ?? [];
              for (const template of ['single', 'express'] as const) if (projectApplications.some(application => application.templates.includes(template))) {
                if (template === 'single' && placement.key === 'home' && row.definition.name !== 'SinglePageSections') continue;
                for (const example of pageLayoutStories(placement.key, template) ?? []) {
                  if (!links.some(([id]) => id === example[0]) && row.definition.storyId !== example[0]) links.push(example);
                }
              }
              return <Box key={placement.key}>
                <LibraryLink domain="pages" filters={{ ...sharedPageLink(placement.key), libraryTemplate: pageLayout ?? 'all' }}>{placement.definition.displayName}</LibraryLink>
                <Typography variant="caption" display="block" color="text.secondary">{reason ?? [collection, layouts.join(' / ')].filter(Boolean).join(' · ')}</Typography>
                {approval && <Typography variant="body2"><LibraryLink domain="pages" filters={approvalPageLink(placement.key)}>Express after approval</LibraryLink></Typography>}
                {(page?.key === placement.key || grouped.length === 1) && <StoryExampleLinks stories={links} caption="Page examples in Storybook" />}
              </Box>;
            })}
          </Stack>;
        }} />
    </LibraryProjectContext.Provider>
  </Stack>;
}

const allLayoutsLink = { projectState: 'All', libraryTemplate: 'all' };
