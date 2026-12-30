import { useContext, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Alert, Box, Link, Stack, Typography } from "@mui/material";
import BrowseTable from "../../../../components/docs/BrowseTable";
import { getFieldStorybookReference } from "../../../../content/docs/fieldStorybook";
import { getStorybookStoryUrl } from "../../../../config/storybook";
import { compileLibraryCatalog } from "../../../../services/libraryCatalogService";
import { useLibraryCatalog } from "../shared/LibraryCatalogContext";
import { compiledFieldSurfaceRows, type FieldSurfaceRow } from "./fieldSurfaceRows";
import { fieldCatalogDefinition, fieldCatalogRows, fieldInputType, fieldKeyboard, fieldDefaultValue, fieldComponentName, fieldOptions } from "./fieldCatalogRows";
import { orderFieldsByPages, pageCatalogRows } from "../pages/pageCatalogRows";
import { pageFieldComponent, pageModalFields } from "../pages/pageFieldGroups";
import LibraryLink from "../shared/LibraryLink";
import { LibraryProjectContext, libraryTemplateNames, matchesLibraryProject } from "../../../../domain/libraryProjectState";
import { approvalPage, approvalPageLink, pageApplications, sharedPageLink } from "../pages/pageLibraryPaths";
import { resolveCompiledPrototypeLibrary } from "../../../../domain/prototypeLibrary";
import { effectiveHealthPages } from "../shared/healthRequirements";
import { fieldValidationChecks } from "../../../../utils/fieldValidation";

export default function StoredFieldsLibrary({ siteKey }: { siteKey: string }) {
  const savedCatalog = useLibraryCatalog();
  const [search] = useSearchParams();
  const project = useContext(LibraryProjectContext);
  const selectedPage = search.get("pages");
  const q = search.get("q");
  const { rows, exact } = useMemo(() => {
    const catalog = compileLibraryCatalog(savedCatalog, siteKey);
    const exact = q ? catalog.data.fields.find(row => row.key === q) : undefined;
    const library = siteKey === 'all' ? undefined : resolveCompiledPrototypeLibrary(catalog.data, siteKey, catalog.revision);
    const health = effectiveHealthPages(library);
    const pages = new Map(catalog.data.pages.map(page => [page.key, page.definition]));
    const placementsByField = new Map<string, Map<string, {
      page: string; label: string; projectApplications: ReturnType<typeof pageApplications>;
      healthExcluded: boolean; variants: FieldSurfaceRow[];
    }>>();
    const modals = pageModalFields(catalog, siteKey);
    const usages = compiledFieldSurfaceRows(catalog, siteKey, 'multi').flatMap(usage => {
      if (!usage.definitionKey || exact && usage.definitionKey !== exact.key) return [];
      const definitionKey = usage.definitionKey;
      const placements = placementsByField.get(definitionKey) ?? new Map();
      const retainedPages = usage.pages.filter(page => {
        if (selectedPage && page !== selectedPage) return false;
        const projectApplications = pageApplications(page, page === 'home' && (!usage.tool || usage.toolKey === 'quote-calculator'));
        if (!matchesLibraryProject({ projectApplications }, project)) return false;
        const label = usage.tool ? usage.surface : pageFieldComponent(modals, page, usage) ?? usage.surface;
        const key = `${page}:${label}`;
        const placement = placements.get(key) ?? {
          page, label, projectApplications, healthExcluded: !!library && pages.get(page)?.groupId === 'health' && !health.has(page), variants: [],
        };
        placement.variants.push(usage);
        placements.set(key, placement);
        return true;
      });
      placementsByField.set(definitionKey, placements);
      return retainedPages.length || (!usage.pages.length && !selectedPage) ? [{ ...usage, pages: retainedPages }] : [];
    });
    const definitions = fieldCatalogRows(catalog, siteKey, usages).filter(row => !exact || row.key === exact.key);
    const rows = orderFieldsByPages(definitions, pageCatalogRows(catalog, siteKey, usages)).flatMap(row => {
      const placements = [...(placementsByField.get(row.key)?.values() ?? [])];
      if (selectedPage && !placements.length) return [];
      const variants = new Map<string, { field: ReturnType<typeof fieldCatalogDefinition>; placements: Set<string> }>();
      for (const placement of placements) for (const usage of placement.variants) {
        const field = fieldCatalogDefinition({ ...usage.field, id: row.key });
        const key = JSON.stringify(field);
        if (key === JSON.stringify(row.field)) continue;
        const variant = variants.get(key) ?? { field, placements: new Set() };
        variant.placements.add(placement.label);
        variants.set(key, variant);
      }
      return [{
        ...row, placements, variants: [...variants.values()],
        projectApplications: placements.length ? placements.flatMap(placement => placement.projectApplications) : undefined,
      }];
    });
    return { rows, exact };
  }, [savedCatalog, siteKey, selectedPage, project, q]);
  return <Stack spacing={2}>
    {(selectedPage || q) && <Stack direction="row" gap={2} sx={{ typography: 'body2' }}>
      {selectedPage && <LibraryLink domain="pages" filters={sharedPageLink(selectedPage)}>Page definition</LibraryLink>}
      <LibraryLink domain="fields" filters={{ projectState: 'All', libraryTemplate: 'all' }}>Browse all fields</LibraryLink>
    </Stack>}
    {exact && !rows.length && <Alert severity="info">
      This field has no placement in the selected Site and layout.{' '}
      <LibraryLink domain="fields" filters={{ q: exact.key, projectState: 'All', libraryTemplate: 'all', ...(siteKey !== 'all' && { site: 'all' }) }}>Global field definition</LibraryLink>
    </Alert>}
    {!exact && selectedPage && !rows.length && <Alert severity="info">This page has no field placements in the selected Site and layout.</Alert>}
    <BrowseTable label="Fields" tableName={search.get("table") === "field-usage" ? "field-usage" : "fields"}
      identityPosition="first" searchOnly rows={rows} rowKey={row => row.key} columns={[
        { id: "displayId", label: "Field ID", width: 210, value: row => row.key },
        { id: "field", label: "Input label", width: 300, value: row => row.field.label || "—", expandable: true, render: row => <Stack spacing={0.5}>
          <Typography variant="body2">{row.field.label || "—"}</Typography>
          {!!row.variants.length && <Box component="details">
            <Box component="summary" sx={{ cursor: 'pointer', typography: 'body2' }}>Values by placement</Box>
            <Typography variant="caption" color="text.secondary">The row shows the global field values.</Typography>
            {row.variants.map(({ field, placements }, index) => <Stack key={index} spacing={0.25} sx={{ mt: 0.75 }}>
              <Typography variant="caption" fontWeight={700}>{[...placements].join(' · ')}</Typography>
              {field.label !== row.field.label && <Typography variant="body2">{field.label}</Typography>}
              {fieldInputType(field) !== fieldInputType(row.field) && <Typography variant="body2">{fieldInputType(field)}</Typography>}
              {fieldKeyboard(field) !== fieldKeyboard(row.field) && <Typography variant="body2">{fieldKeyboard(field)} keyboard</Typography>}
              {fieldOptions(field) !== fieldOptions(row.field) && <Typography variant="body2">Options · {fieldOptions(field)}</Typography>}
              {fieldDefaultValue(field) !== fieldDefaultValue(row.field) && <Typography variant="body2">Default · {fieldDefaultValue(field)}</Typography>}
              {field.helperText !== row.field.helperText && <Typography variant="body2">Helper text · {field.helperText || 'None'}</Typography>}
            </Stack>)}
          </Box>}
        </Stack> },
        { id: "placements", label: "Appears in", width: 300, expandable: true,
          value: row => row.placements.map(placement => placement.label).join("\n") || "—",
          render: row => row.placements.length ? <Stack spacing={0.75}>{row.placements.map(placement => <Stack key={`${placement.page}:${placement.label}`} spacing={0.25} alignItems="flex-start">
            <LibraryLink domain="pages" filters={sharedPageLink(placement.page)}>{placement.label}</LibraryLink>
            {approvalPage(placement.page) && <LibraryLink domain="pages" filters={approvalPageLink(placement.page)}>Express after approval</LibraryLink>}
            {(placement.projectApplications[0].templates.length !== 3 || placement.healthExcluded) &&
              <Typography variant="caption" color="text.secondary">
                {placement.healthExcluded ? 'Configured · No current product route' : libraryTemplateNames({ projectApplications: placement.projectApplications }).join(' / ')}
              </Typography>}
            {!placement.healthExcluded && placement.variants.some(({ field, tool, toolKey }) =>
              (!tool || toolKey === 'quote-calculator') && (field.required || fieldValidationChecks(field).length > 0)) &&
              <LibraryLink domain="validation" filters={{
                pages: placement.variants.some(usage => usage.toolKey === 'quote-calculator') ? 'quote' : placement.page,
                q: row.key, view: 'fields',
              }}>Field validations</LibraryLink>}
          </Stack>)}</Stack> : "—" },
        { id: "input", label: "Input type", width: 140, value: row => fieldInputType(row.field) },
        { id: "inputComponent", label: "Input component", width: 180, value: row => fieldComponentName(row.field), render: row => {
          const story = getFieldStorybookReference(row.field);
          return story ? <Stack alignItems="flex-start" spacing={0.5}>
            <Link href={getStorybookStoryUrl(story.storyId)} target="_blank" rel="noopener noreferrer">{fieldComponentName(row.field)}</Link>
            <LibraryLink domain="components" filters={{
              q: story.componentKey, example: story.storyId, field: row.key, ...(selectedPage && { pages: selectedPage }),
              projectState: 'All', libraryTemplate: project?.template ?? 'all',
            }}>Component definition</LibraryLink>
          </Stack> : "—";
        } },
        { id: "keyboard", label: "Keyboard", width: 140, value: row => fieldKeyboard(row.field) },
        { id: "options", label: "Options", width: 260, expandable: true,
          value: row => row.field.options?.map(option => `${option.label} (value="${option.value}")`).join("\n") || "—", render: row => {
            const options = row.field.options ?? [];
            return options.length ? <Typography component="ul" variant="body2" sx={{ m: 0, pl: 2 }}>{options.map((option, index) => <li key={`${option.value}:${index}`}>{option.label} (value="{option.value}")</li>)}</Typography> : "—";
          } },
        { id: "default", label: "Default option", width: 150, value: row => fieldDefaultValue(row.field) },
        { id: "helper", label: "Helper text", width: 300, value: row => row.field.helperText || "—", expandable: true },
      ]} />
    <Typography variant="body2">Required fields and visibility behavior are documented under <LibraryLink domain="rules">Business rules</LibraryLink> and <LibraryLink domain="validation">Validations</LibraryLink>.</Typography>
  </Stack>;
}
