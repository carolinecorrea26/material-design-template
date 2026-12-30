import { componentDisplayName } from '../../../../domain/componentDisplayNames';
import { useContext, useMemo } from "react";
import { Box, Link, Stack, Tab, Tabs, Typography } from "@mui/material";
import { useParams, useSearchParams } from 'react-router-dom';
import BrowseTable from "../../../../components/docs/BrowseTable";
import { getSitePagePrototypeUrl } from "../../../../config/sitePrototype";
import { useLibraryCatalog } from "../shared/LibraryCatalogContext";
import { pageCatalogRows } from "./pageCatalogRows";
import LibraryLink from "../shared/LibraryLink";
import ContentLibrary from '../content/ContentLibrary';
import { componentRoleLabels, componentRoles } from '../../../../domain/componentCatalog';
import { LibraryProjectContext, templateLabels } from "../../../../domain/libraryProjectState";
import { approvalPage, approvalPageLink, libraryLayouts, libraryPageDefaults, pageApplications } from './pageLibraryPaths';
import PageRequirementLinks from './PageRequirementLinks';
import { compileLibraryCatalog } from '../../../../services/libraryCatalogService';
import { compiledFieldSurfaceRows } from '../fields/fieldSurfaceRows';
import { resolveCompiledPrototypeLibrary } from '../../../../domain/prototypeLibrary';
import { applicationFormRows } from '../../../../domain/applicationForms';
import { pageLayoutStories, wholePageStory } from './pageStoryExamples';
import { componentPlacementContext, componentsForPage } from '../components/componentLibraryPlacements';
import StoryExampleLinks from '../shared/StoryExampleLinks';
import libraryLabels from '../../../../../requirements/global/admin/library.json';

const formPages = new Set(applicationFormRows().flatMap(form =>
  form.placements.filter(placement => placement.kind === 'page').map(placement => placement.key)));

export default function StoredPagesLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const [search, setSearch] = useSearchParams();
  const { domainId } = useParams();
  const project = useContext(LibraryProjectContext);
  const template = project?.template;
  const ruleScope = {
    ...(project && project.state !== 'All' ? { projectState: project.state } : {}),
    ...(template && template !== 'all' ? { libraryTemplate: template } : {}),
  };
  const view = search.get('pageView') ?? (['content', 'documents'].includes(domainId ?? '') ? 'content' : 'pages');
  const { rows, siteTemplate, componentContext } = useMemo(() => {
    const compiled = compileLibraryCatalog(catalog, siteKey);
    const site = siteKey === 'all' ? undefined : resolveCompiledPrototypeLibrary(compiled.data, siteKey, compiled.revision);
    const rows = pageCatalogRows(compiled, siteKey, compiledFieldSurfaceRows(compiled, siteKey, template === 'single' ? 'single' : 'multi'));
    return {
      rows: rows.map(row => ({ ...row, projectApplications: pageApplications(row.key) })),
      siteTemplate: compiled.data.sites.find(site => site.key === siteKey)?.templateType,
      componentContext: componentPlacementContext(compiled, site),
    };
  }, [catalog, siteKey, template]);
  const explicitTemplate = template === 'all' ? undefined : template;
  const selectedTemplate = explicitTemplate ?? siteTemplate;
  const { quote, health } = componentContext;
  const q = search.get('q');
  const focused = (!search.has('table') || search.get('table') === 'pages') && rows.find(row => row.key === q);
  const components = new Map(componentContext.pages.map(page => [
    page.key, componentsForPage(catalog.data.components, page, componentContext, selectedTemplate),
  ]));
  return <Stack spacing={2}>
    <Tabs value={view === 'content' ? 'content' : 'pages'} onChange={(_, value: string) => setSearch(previous => { const next = new URLSearchParams(previous); next.set('pageView', value); next.delete('q'); next.delete('table'); return next; })} aria-label="Page library views">
      <Tab value="pages" label="Pages" /><Tab value="content" label="Content" />
    </Tabs>
    {view === 'content' ? <ContentLibrary siteKey={siteKey} /> : search.get('table') !== 'express-records' && <BrowseTable label="Pages" tableName="pages" identityPosition="first" searchOnly
    rows={focused ? [focused] : rows} rowKey={row => row.key} columns={[
      { id: "displayId", label: "Page ID", width: 210, value: row => row.name, render: row => row.enabled && siteKey !== 'all'
        ? selectedTemplate === 'express' && approvalPage(row.key)
          ? <LibraryLink domain="pages" filters={approvalPageLink(row.key)}>{row.name}</LibraryLink>
          : <Link href={getSitePagePrototypeUrl(siteKey, row.definition.id, row.definition.path, selectedTemplate)} target="_blank" rel="noopener noreferrer">{row.name}</Link>
        : <Typography variant="body2" fontWeight={700}>{row.name}</Typography> },
      { id: "flow", label: "Flow", width: 180, value: row => row.flow, render: row => <Stack spacing={0.5}>
        <Typography variant="body2">{row.flow}</Typography>
        {row.enabled && siteKey !== 'all' && row.definition.flow === 'application' && <Box component="details">
          <Box component="summary" sx={{ cursor: 'pointer', typography: 'body2' }}>Layout previews</Box>
          <Stack alignItems="flex-start" spacing={0.5}>
            {libraryLayouts.filter(layout => layout !== 'express' || !approvalPage(row.key)).map(layout =>
              <Link key={layout} href={getSitePagePrototypeUrl(siteKey, row.definition.id, row.definition.path, layout)}
                target="_blank" rel="noopener noreferrer">{templateLabels[layout]}{layout === siteTemplate && ' · Site default'}</Link>)}
          </Stack>
        </Box>}
      </Stack> },
      { id: "requirement", label: "Requirement", width: 150, value: row => libraryLabels.pageRequirements[row.requirement as keyof typeof libraryLabels.pageRequirements] ?? row.requirement,
        render: row => <Stack spacing={0.5}>
          {libraryPageDefaults[row.key]?.siteRequirementOptions
            ? <LibraryLink domain="configurations" filters={{ view: 'portal', q: `pages.requirements.${row.key}` }}>
              {libraryLabels.pageRequirements[row.requirement as keyof typeof libraryLabels.pageRequirements] ?? 'Collection setting'}
            </LibraryLink> : libraryLabels.pageRequirements[row.requirement as keyof typeof libraryLabels.pageRequirements] ?? row.requirement}
          {row.key === 'home' && <Typography variant="caption">{quote ? 'Home Quote in Multi-page and Express' : 'No Home Quote for this Site'}</Typography>}
          {row.enabled && row.definition.groupId === 'health' && !health.has(row.key) &&
            <Typography variant="caption" color="text.secondary">Configured · No current product route</Typography>}
          {approvalPage(row.key) && <LibraryLink domain="pages" filters={approvalPageLink(row.key)}>Express after approval</LibraryLink>}
        </Stack> },
      { id: 'requirements', label: 'Related requirements', width: 190, value: () => 'Business rules, validations, content',
        render: row => <Stack spacing={0.5}>
          <LibraryLink domain="rules" filters={{ ...ruleScope, pages: row.key }}>Business rules</LibraryLink>
          <PageRequirementLinks page={row.key} group={row.definition.groupId} template={selectedTemplate} routedQuote={quote}
            participates={row.enabled && (row.definition.groupId !== 'health' || health.has(row.key))} />
          {formPages.has(row.key) && <LibraryLink domain="forms" filters={{ pages: row.key, projectState: 'All', libraryTemplate: 'all' }}>Forms on this page</LibraryLink>}
          {row.enabled && (row.definition.groupId !== 'health' || health.has(row.key)) &&
            <LibraryLink domain="validation" filters={{ view: 'pages', pages: row.key }}>Page validations</LibraryLink>}
          <LibraryLink domain="content" filters={{ usedInPage: row.key }}>Page content</LibraryLink>
        </Stack> },
      { id: 'sections', label: 'Sections', width: 250, expandable: true, value: row => row.sections.map(section => section.display ? `${section.display.label}: ${section.components?.join(', ') ?? ''} (${section.display.templates.join(' / ')})` : section.description ?? section.id).join('\n') },
      { id: "fields", label: "Fields", width: 290, value: row => row.fieldGroups.map(group => `${group.label}:\n${group.fields.map(field => field.name).join("\n")}`).join("\n\n"), expandable: true,
        render: row => row.fieldGroups.length ? row.fieldGroups.map(group => <Box key={group.label} sx={{ mb: 1.5, "&:last-child": { mb: 0 } }}>
          <Typography variant="body2" fontWeight={700}>{group.label}</Typography>
          <Typography component="ul" variant="body2" sx={{ m: 0, pl: 2 }}>{group.fields.map(field => <li key={field.key}>
            {field.definitionKey ? <LibraryLink domain="fields" filters={{ q: field.definitionKey, pages: row.key, projectState: 'All', libraryTemplate: explicitTemplate ?? 'all' }}>{field.name}</LibraryLink> : field.name}
          </li>)}</Typography>
        </Box>) : "—" },
      { id: 'components', label: 'Components', width: 260, expandable: true, value: row => components.get(row.key)?.map(component => componentDisplayName(component.definition)).join('\n') ?? '', render: row => {
        const shared = wholePageStory(row.key, catalog.data.components);
        const stories = pageLayoutStories(row.key, selectedTemplate) ?? (shared ? [shared] : undefined);
        return <Stack alignItems="flex-start" spacing={0.5}>
        <StoryExampleLinks stories={stories} />
        {componentRoles.map(role => {
          const group = components.get(row.key)?.filter(component => component.definition.role === role) ?? [];
          return group.length ? <Stack key={role} alignItems="flex-start" spacing={0.5}>
            <Typography variant="body2" fontWeight={700}>{componentRoleLabels[role]}</Typography>
            {group.map(component => <LibraryLink key={component.key} domain="components" filters={{
              q: component.key, pages: row.key, projectState: 'All', libraryTemplate: selectedTemplate ?? 'all',
            }}>{componentDisplayName(component.definition)}</LibraryLink>)}
          </Stack> : null;
        })}
      </Stack>; } },
    ]} />}
  </Stack>;
}
