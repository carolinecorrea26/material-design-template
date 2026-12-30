import { useMemo } from "react";
import { Box, Stack, Tab, Tabs, Typography } from "@mui/material";
import { useSearchParams } from "react-router-dom";
import review from "../../../../../requirements/global/analytics/plan.json";
import { templateLabels } from "../../../../domain/libraryProjectState";
import BrowseTable from "../../../../components/docs/BrowseTable";
import ExpandableCell from "../../../../components/docs/ExpandableCell";
import { analyticsLibraryRows } from "./analyticsLibraryRows";
import { analyticsEventRows } from "./analyticsEventRows";
import { useLibraryCatalog } from "../shared/LibraryCatalogContext";
import LibraryLink from "../shared/LibraryLink";
import { libraryLayouts, sharedPageLink } from "../pages/pageLibraryPaths";

function AnalyticsComponents({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const rows = useMemo(() => analyticsLibraryRows(catalog, siteKey), [catalog, siteKey]);

  return <BrowseTable key={siteKey} label="Analytics" tableName="analytics" searchOnly
    hiddenColumns={["displayId"]} rows={rows} rowKey={row => row.key} columns={[
      { id: "component", label: "Component", width: 180, value: row => row.searchLabels, render: row => row.label },
      { id: "type", label: "Component type", width: 125, value: row => row.type },
      {
        id: "appearances", label: "Where it appears", width: 230,
        value: row => row.appearances.join("\n"),
        render: ({ appearances, sharedAppearance }) => {
          if (appearances.length === 1) return appearances[0];
          const items = sharedAppearance?.items ?? appearances;
          const unit = sharedAppearance?.unit ?? "locations";
          return <ExpandableCell label={`View ${items.length} ${unit}`} details={
            <Box component="ul" sx={{ m: 0, pl: 2 }}>
              {[...items].sort((a, b) => a.localeCompare(b)).map(item => <li key={item}>{item}</li>)}
            </Box>
          }>
            {sharedAppearance && <Box>{sharedAppearance.area}</Box>}
          </ExpandableCell>;
        },
      },
      { id: "tracking", label: "Tracking", width: 180, value: row => row.tracking.join("\n") || "—", expandable: true },
    ]} />;
}

type EventRow = ReturnType<typeof analyticsEventRows>[number];
type Placement = EventRow["placements"][number];
type Vendor = "adobe" | "contentsquare";
const status = (placement: Placement) => placement.tag.status === "local-hook" ? "Local prototype hook" : "Planned";
const placementLabel = ({ page, tag }: Placement) => tag.kind === "page" ? page : `${page} · ${tag.elementKey}`;
const values = (items: string[]) => [...new Set(items)].join("\n");
const triggerText = (tag: Placement["tag"]) => tag.kind === "page" && tag.sourceFile === "src/app/App.tsx"
  ? "Navigation commits to the route" : tag.trigger;
const vendorValue = (placement: Placement, vendor: Vendor) => {
  const direct = placement.tag[vendor].mapping;
  const inherited = placement.sharedTag?.[vendor].mapping;
  if (direct) return `${direct} · delivery unverified`;
  return inherited ? `${inherited} · inherited · delivery unverified` : "Unmapped";
};

function vendorCell(row: EventRow, vendor: Vendor) {
  const readings = new Map<string, string[]>();
  for (const item of row.placements) {
    const value = vendorValue(item, vendor);
    const places = readings.get(value) ?? [];
    places.push(placementLabel(item));
    readings.set(value, places);
  }
  return readings.size === 1 ? readings.keys().next().value! :
    Array.from(readings, ([value, locations]) => `${value}\n${values(locations)}`).join("\n\n");
}

function layoutText(placement: Placement) {
  const available = new Set(placement.scopes.flatMap(scope => scope.templates));
  return libraryLayouts.map(template => {
    const phase = template === "express" && placement.afterApproval ? "After approval · intake hook unavailable"
      : placement.tag.status === "local-hook" ? "Local prototype hook" : "Planned";
    return `${templateLabels[template]} · ${available.has(template) ? phase : "Unavailable"}`;
  }).join("\n");
}

function EventPlacements({ row, global }: { row: EventRow; global: boolean }) {
  const details = <Stack spacing={1.5}>{row.placements.map(item => <Stack key={item.tag.id} spacing={0.35}>
    {item.tag.pageId === "app-shell" ? <strong>{placementLabel(item)}</strong> :
      <LibraryLink domain="pages" filters={sharedPageLink(item.tag.pageId)}>{placementLabel(item)}</LibraryLink>}
    <Typography variant="body2" sx={{ whiteSpace: "pre-line" }}>{layoutText(item)}</Typography>
    {global && item.scopes.length > 0 && <Typography variant="caption">Sites with a placement · {item.scopes.map(scope => scope.site).join(", ")}</Typography>}
    {item.scopes.length > 0 && <Stack direction="row" gap={1.5} useFlexGap flexWrap="wrap" sx={{ typography: "body2" }}>
      {libraryLayouts.filter(layout => item.scopes.some(scope => scope.templates.includes(layout))).map(layout => {
        const flow = layout === "express" && item.afterApproval
          ? { flow: "express", stage: "after-submission", label: "After submission" }
          : item.flow;
        return flow && <LibraryLink key={layout} domain="flows" filters={{
          flow: flow.flow, ...(flow.stage ? { stage: flow.stage } : {}), projectState: "All", libraryTemplate: layout,
        }}>{templateLabels[layout]} · {flow.label}</LibraryLink>;
      })}
      {item.relatedFlow && <LibraryLink domain="flows" filters={{ flow: item.relatedFlow.flow, projectState: "All" }}>{item.relatedFlow.label}</LibraryLink>}
    </Stack>}
    <Typography variant="caption">{item.tag.condition}</Typography>
    <Typography variant="caption" sx={{ overflowWrap: "anywhere" }}>{item.tag.id}</Typography>
  </Stack>)}</Stack>;
  if (row.placements.length === 1) return details;
  const layouts = libraryLayouts.filter(layout => row.placements.some(item => item.scopes.some(scope => scope.templates.includes(layout))));
  return <ExpandableCell label={`View ${row.placements.length} event placements`} details={details}>
    {layouts.map(layout => templateLabels[layout]).join(", ") || "No effective placement"}
  </ExpandableCell>;
}

function AnalyticsEvents({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const rows = useMemo(() => analyticsEventRows(catalog, siteKey), [catalog, siteKey]);
  return <Stack spacing={1.5}>
    <Typography variant="body2" color="text.secondary">
      Local hooks record prototype events. Field hooks listen for native changes inside the page. Modal and custom-select delivery requires separate verification.
      Vendor columns show saved mappings and delivery status. A form submit event records a validated attempt to continue.
    </Typography>
    <BrowseTable label="Analytics events" tableName="analytics-events" rows={rows} rowKey={row => row.id} wideLayout
      hiddenColumns={["displayId", "projectState", "libraryTemplate"]} columns={[
        { id: "event", label: "Event", width: 205, value: row => values([row.name, row.kind, ...row.placements.map(item => item.tag.id)]),
          render: row => <Stack><span>{row.name}</span><Typography variant="caption" sx={{ textTransform: "capitalize" }}>{row.kind}</Typography></Stack> },
        { id: "triggers", label: "Action and trigger", width: 262, value: row => values(row.placements.map(({ tag }) => `${tag.events.join(", ")}\n${triggerText(tag)}`)) },
        { id: "status", label: "Implementation", width: 158, value: row => values(row.placements.map(status)) },
        { id: "placements", label: "Effective Site and layout placements", width: 335,
          value: row => values(row.placements.flatMap(item => [placementLabel(item), layoutText(item)])),
          render: row => <EventPlacements row={row} global={siteKey === "all"} /> },
        { id: "adobe", label: "Adobe Analytics", width: 200, value: row => vendorCell(row, "adobe") },
        { id: "contentsquare", label: "Contentsquare", width: 200, value: row => vendorCell(row, "contentsquare") },
      ]} />
  </Stack>;
}

const planFlows = [
  ["consumer", "Application"], ["advisor", "Advisor"], ["quote", "Home Quote"],
  ["autosave", "Save"], ["resume", "Resume"], ["tpaVerification", "TPA verification"],
] as const;

export default function AnalyticsLibrary({ siteKey }: { siteKey: string }) {
  const [search, setSearch] = useSearchParams();
  const requested = search.get("view");
  const view = requested === "plan" ? "plan" : requested === "components" || !requested && search.has("q") ? "components" : "events";
  return <Stack spacing={2}>
    <Tabs value={view} aria-label="Analytics views" onChange={(_, next: string) => setSearch(previous => {
      const params = new URLSearchParams(previous);
      params.set("view", next);
      params.delete("q");
      params.delete("table");
      return params;
    })}>
      <Tab value="events" label="Events" />
      <Tab value="components" label="Components" />
      <Tab value="plan" label="Review plan" />
    </Tabs>
    {view === "events" ? <AnalyticsEvents siteKey={siteKey} /> : view === "components" ? <Stack spacing={1.5}>
      <Typography variant="body2" color="text.secondary">Component inventory for the Site default layout. Open Events for effective placements in all three layouts.</Typography>
      <AnalyticsComponents siteKey={siteKey} />
    </Stack> : <Stack spacing={2}>
      <Typography variant="body2">Planned measurement and delivery checks</Typography>
      <Stack component="nav" aria-label="Flows for analytics review" direction="row" gap={2} useFlexGap flexWrap="wrap" sx={{ typography: "body2" }}>
        {planFlows.map(([flow, label]) => <LibraryLink key={flow} domain="flows"
          filters={{ flow, projectState: "All", ...(flow === "quote" ? { libraryTemplate: "multi" } : {}) }}>{label}</LibraryLink>)}
        <LibraryLink domain="flows" filters={{ flow: "express", stage: "after-submission", projectState: "All", libraryTemplate: "express" }}>Express after submission</LibraryLink>
      </Stack>
      <Stack component="ul" spacing={1.5} sx={{ pl: 3, my: 0 }}>
        {review.areas.map(([label, description]) => <Box component="li" key={label}>
          <Typography component="h3" variant="subtitle2">{label}</Typography>
          <Typography variant="body2">{description}</Typography>
        </Box>)}
      </Stack>
    </Stack>}
  </Stack>;
}
