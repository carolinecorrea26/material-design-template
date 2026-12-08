import analyticsReview from '../../../../requirements/global/planned/analytics-review.json';
import { useMemo, useState } from "react";
import { Box, Link, MenuItem, Stack, TextField, Typography } from "@mui/material";
import BrowseTable from "../../../components/docs/BrowseTable";
import LibraryTag from "../../../components/docs/LibraryTag";
import { analyticsLibraryRows } from "./analyticsLibraryRows";
import { getStorybookStoryUrl } from "../../../config/storybook";
import { pageDisplayNames } from "../../../domain/pageCatalog";
import library from "../../../../requirements/global/admin/library.json";
import { distinctLines } from "./coverageDetails";
import { useLibraryCatalog } from "./LibraryCatalogContext";
import LibraryLink from "./LibraryLink";


const reviewAreas = analyticsReview.areas;

export default function AnalyticsLibrary({ siteKey }: { siteKey: string }) {
  const [individualPlacements, setIndividualPlacements] = useState(false);
  const catalog = useLibraryCatalog();
  const rows = useMemo(() => analyticsLibraryRows(catalog, siteKey, individualPlacements), [catalog, siteKey, individualPlacements]);
  const pageNames = pageDisplayNames(catalog.data);
  return <Stack spacing={2}>
    <BrowseTable key={`${siteKey}:${individualPlacements}`} hiddenColumns={["displayId", ...(siteKey === "all" ? [] : ["sites"])]} label="Analytics" tableName="analytics"
      filterControls={<TextField select size="small" label="Placements" value={individualPlacements ? "individual" : "grouped"} onChange={event => setIndividualPlacements(event.target.value === "individual")}><MenuItem value="grouped">Grouped</MenuItem><MenuItem value="individual">Individual</MenuItem></TextField>}
      rows={rows} rowKey={row => JSON.stringify([row.id, row.label, row.appearances])} columns={[
        { id: "element", label: "Element", width: 240, value: row => `${row.label} ${row.placements.map(tag => tag.elementKey).join(" ")}`, render: row => <Typography variant="body2" fontWeight={700}>{row.label}</Typography> },
        { id: "kind", label: "Element type", width: 130, value: row => row.kind, filter: true, tag: true },
        { id: "component", label: "Component", width: 220, value: row => row.components.map(component => component.label).join("; ") || "—", missingDetails: row => row.kind !== "page" && !row.components.length ? "Component example unavailable." : undefined, render: row => row.components.length ? <Stack spacing={0.5}>{row.components.map(component => <Link key={component.storyId} href={getStorybookStoryUrl(component.storyId)} target="_blank" rel="noopener noreferrer">{component.label}</Link>)}</Stack> : "—" },
        { id: "appearance", label: library.labels.usedIn, width: 280, value: row => row.appearances.join("; ") || "—", filter: true, filterValues: row => row.appearances, missingDetails: row => row.placementMissing ? "Placement unavailable." : undefined, expandable: true, render: row => {
          return row.appearances.length ? <Stack spacing={0.5}>{row.appearances.map(surface => {
            const pages = [...(row.appearancePages.get(surface) ?? [])];
            return pages.length === 1 ? <LibraryLink key={surface} domain="pages" filters={{ q: pages[0] }}>{surface}</LibraryLink>
              : <Stack key={surface} spacing={0.25}><Typography variant="body2">{surface}</Typography>
                {pages.map(page => <LibraryLink key={page} domain="pages" filters={{ q: page }}>{pageNames.get(page)}</LibraryLink>)}
              </Stack>;
          })}</Stack> : "—";
        } },
        { id: "events", label: "Event types", width: 180, value: row => row.events.join(", "), filter: true, filterValues: row => row.events, render: row => <Stack direction="row" flexWrap="wrap" gap={0.5}>{row.events.map(event => <LibraryTag key={event} label={event} />)}</Stack> },
        { id: "status", label: "Tagging status", width: 200, value: row => row.status === "local-hook" ? "Local hook; vendor unverified" : "Proposed; not instrumented", filter: true, tag: true },
        { id: "description", label: "Description", width: 340, value: row => distinctLines(row.placements.map(tag => tag.description)), expandable: true },
        { id: "trigger", label: "Trigger", width: 260, value: row => distinctLines(row.placements.map(tag => tag.trigger)), expandable: true },
        { id: "adobe", label: "Adobe mapping", width: 220, value: row => row.adobe.mapping ?? "—" },
        { id: "contentsquare", label: "Contentsquare mapping", width: 220, value: row => row.contentsquare.mapping ?? "—" },
        { id: "condition", label: "When shown", width: 280, value: row => [...new Set(row.placements.map(tag => tag.condition))].join("\n") },
        { id: "properties", label: "Permitted properties", width: 260, value: row => row.permittedProperties.join(", ") },
        { id: "sites", label: "Sites", width: 180, value: row => row.sites.join(", "), filter: true, filterValues: row => row.sites, render: row => row.sites.join(", ") },
      ]} />
    <Box component="details" sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 2 }}>
      <Typography component="summary" fontWeight={700} sx={{ cursor: "pointer" }}>Planned tracking review</Typography>
      <Stack spacing={1.5} sx={{ mt: 1.5 }}>{reviewAreas.map(([label, description]) => <Box key={label}><Typography variant="body2" fontWeight={700}>{label}</Typography><Typography variant="body2" color="text.secondary">{description}</Typography></Box>)}</Stack>
    </Box>
  </Stack>;
}
