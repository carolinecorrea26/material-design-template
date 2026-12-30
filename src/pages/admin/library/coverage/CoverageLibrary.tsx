import { useMemo } from "react";
import { Alert, Link, Stack, Tab, Tabs, Typography } from "@mui/material";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import BrowseTable from "../../../../components/docs/BrowseTable";
import { compileLibraryCatalog } from "../../../../services/libraryCatalogService";
import { coverageProductRows, coverageRiderRows } from "./coverageProductRows";
import { detailBlock, distinctLines } from "./coverageDetails";
import { useLibraryCatalog } from "../shared/LibraryCatalogContext";
import LibraryLink from "../shared/LibraryLink";
import { resolveCompiledEffectiveSite } from "../../../../domain/effectiveSite";
import { templateLabels } from "../../../../domain/libraryProjectState";
import { libraryLayouts, routedHomeQuote } from "../pages/pageLibraryPaths";

type CoverageData = Parameters<typeof coverageProductRows>[0];
type CoverageRow = ReturnType<typeof coverageProductRows>[number];
type RiderRow = ReturnType<typeof coverageRiderRows>[number];
type RiderAssignment = RiderRow["assignments"][number];
type CoverageView = "coverages" | "riders" | "amounts";
type CoverageHref = (view: CoverageView, product?: string, rider?: string) => string;

function CoveragesTable({ rows, href, globalRiderProducts }: { rows: CoverageRow[]; href: CoverageHref; globalRiderProducts: Set<string> }) {
  const categoryNames = new Map<string, string>(rows.map(row => [row.categoryKey, row.category]));
  return <BrowseTable label="Coverages" tableName="products" rows={rows} rowKey={row => row.id} wideLayout hiddenColumns={["displayId"]} columns={[
    { id: "name", label: "Coverage", width: 244, value: row => row.name },
    { id: "category", label: "Category", width: 188, filter: true, filterValues: row => [row.categoryKey], filterOptionLabel: value => categoryNames.get(value) ?? value,
      value: row => distinctLines([[row.categoryKey, row.subtype].filter(Boolean).join(" · "), row.category]) },
    { id: "gNumber", label: "G-number", width: 290, value: row => row.gNumbers.inline },
    { id: "planCode", label: "Plan code", width: 250, value: row => row.planCodes.inline },
    { id: "brochure", label: "Brochure", width: 145, value: row => row.brochureUrl ?? "—",
      render: row => row.brochureUrl && /^(?:https?:\/\/|\/(?![/\\]))/i.test(row.brochureUrl)
        ? <Link href={row.brochureUrl} target="_blank" rel="noopener noreferrer" aria-label={`View brochure for ${row.name}`}>View brochure</Link> : "—" },
    { id: "applicant", label: "Applicant eligibility", width: 305, filter: true, filterLabel: "Applicant", filterValues: row => row.applicants,
      value: row => row.eligibility || "—" },
    { id: "amounts", label: "Coverage amount", width: 330,
      value: row => [row.amounts, ...row.associationAmounts].join("\n\n"),
      render: row => <Stack spacing={0.5} alignItems="start">
        <span>{row.amounts}</span>
        <Link component={RouterLink} to={href("amounts", row.id)}>Amount details</Link>
      </Stack> },
    { id: "amountControl", label: "Amount control", width: 250, value: row => row.amountControl || "—" },
    { id: "residency", label: "Product residency exclusions", width: 310, value: row => row.residency || "—" },
    { id: "aggregate", label: "Maximum aggregate", width: 270, value: row => row.aggregateDetails || "—" },
    { id: "situs", label: "Group policy situs", width: 195, value: row => row.situs || "—" },
    { id: "riders", label: "Riders", width: 240, value: row => distinctLines(row.riderDetails.map(rider => `${rider.name} · ${rider.inclusion}`)) || "—",
      render: row => row.riderDetails.length ? <Stack spacing={0.5} alignItems="start">{row.riderDetails.map(rider =>
        <span key={rider.key}><Link component={RouterLink} to={href("riders", row.id, rider.key)}>{rider.name}</Link>{` · ${rider.inclusion}`}</span>
      )}</Stack> : globalRiderProducts.has(row.id) ? <Link component={RouterLink} to={href("riders", row.id)}>Rider references</Link> : undefined },
    { id: "underwriting", label: "Underwriting", width: 280, value: row => row.underwriting || "—" },
    { id: "periods", label: "Waiting and benefit periods", width: 300, value: row => row.periods || "—" },
    { id: "paymentMethods", label: "Payment methods", width: 185, value: row => row.paymentMethods || "—" },
    { id: "paymentFrequencies", label: "Payment frequencies", width: 240, value: row => row.paymentFrequencies || "—" },
    { id: "billing", label: "Billing", width: 245, value: row => row.billing || "—" },
    { id: "rates", label: "Rate information", width: 308, value: row => row.rateDetails || "—" },
    { id: "notes", label: "Product description and notes", width: 385, value: row => row.notes || "—" },
  ]} />;
}

/** Print identical placement terms once, and label the products when terms differ. */
function placementDetails(row: RiderRow, value: (placement: RiderAssignment) => string, globalValue = "—") {
  if (!row.assignments.length) return globalValue;
  const groups = new Map<string, string[]>();
  for (const assignment of row.assignments) {
    const text = value(assignment) || "—";
    groups.set(text, [...(groups.get(text) ?? []), assignment.product.name]);
  }
  if (groups.size === 1) return groups.keys().next().value!;
  return Array.from(groups, ([text, names]) => detailBlock(names.join(", "), text)).join("\n\n");
}

function RidersTable({ rows, href, global, quoteAvailable }: { rows: RiderRow[]; href: CoverageHref; global: boolean; quoteAvailable?: boolean }) {
  const coverageNames = new Map(rows.flatMap(row => row.products.map(product => [product.id, product.name] as const)));
  return <BrowseTable label="Riders" tableName="riders" rows={rows} rowKey={row => row.id} wideLayout hiddenColumns={["displayId"]} columns={[
    { id: "name", label: "Rider", width: 250, value: row => row.name },
    { id: "description", label: "Rider description", width: 335, value: row => row.description || "—" },
    { id: "baseProduct", label: global ? "Product references" : "Base coverage", width: 245,
      value: row => distinctLines(row.products.map(product => product.name)) || "—",
      filter: true, filterValues: row => row.products.map(product => product.id), filterOptionLabel: value => coverageNames.get(value) ?? value,
      render: row => row.products.length ? <Stack spacing={0.5} alignItems="start">{row.products.map(product =>
        <Link key={product.id} component={RouterLink} to={href("coverages", product.id)}>{product.name}</Link>)}</Stack> : undefined },
    { id: "codes", label: "Rider code", width: 165, value: row => placementDetails(row, item => item.codes) },
    { id: "inclusion", label: "Participation", width: 165, value: row => placementDetails(row, item => item.inclusion, "Set by Site") },
    { id: "applicant", label: "Applicants", width: 160,
      value: row => placementDetails(row, item => distinctLines(item.applicants), distinctLines(row.applicants) || "Set by Site"),
      filter: true, filterValues: row => [...new Set([...row.applicants, ...row.assignments.flatMap(item => item.applicants)])] },
    { id: "amounts", label: "Rider amount", width: 235, value: row => placementDetails(row, item => item.amounts, row.amounts || "Set by Site") },
    { id: "eligibility", label: "Eligibility and requirements", width: 335, value: row => placementDetails(row, item =>
      distinctLines([item.eligibility, item.standaloneApplicants.length && `Standalone election · ${item.standaloneApplicants.join(", ")}` || ""])) },
    ...(quoteAvailable && !global ? [{ id: "quote", label: "Home Quote participation", width: 220, value: (row: RiderRow) =>
      placementDetails(row, item => item.quoteApplicant ? "Member, subject to Quote eligibility" : "Application only") }] : []),
    { id: "residency", label: "Rider residency exclusions", width: 280, value: row => placementDetails(row, item => item.residency) },
    { id: "notes", label: "Assignment notes", width: 340, value: row => placementDetails(row, item =>
      distinctLines([item.name !== row.name && item.name, item.description !== row.description && item.description, item.notes])) },
  ]} />;
}

function AmountsTable({ rows, href }: { rows: CoverageRow[]; href: CoverageHref }) {
  return <BrowseTable label="Coverage amounts" tableName="productAmountRules" rows={rows} rowKey={row => row.id} wideLayout hiddenColumns={["displayId"]} columns={[
    { id: "name", label: "Coverage", width: 245, value: row => row.name,
      render: row => <Link component={RouterLink} to={href("coverages", row.id)}>{row.name}</Link> },
    { id: "amounts", label: "Base application amounts", width: 330, value: row => row.amounts },
    { id: "associationAmounts", label: "Association amount assignments", width: 344, value: row => row.requiresAssociationForAmounts
      ? ["Select an association to resolve amounts. Applicant schedules below replace the corresponding base schedules.", ...row.associationAmounts].join("\n\n") : "—" },
    { id: "amountControl", label: "Base application control", width: 270, value: row => row.amountControl || "—" },
    { id: "otherConditions", label: "Verified coverage and rider-only conditions", width: 330,
      value: row => [row.verifiedMinimums, row.riderOnlyPolicy].filter(Boolean).join("\n\n") || "—" },
    { id: "aggregate", label: "Maximum aggregate", width: 270, value: row => row.aggregateDetails || "—" },
  ]} />;
}

/** The published Library and the saved Site Builder preview use the same tables and projection. */
export function CoverageTables({ siteKey, data, error, quoteAvailable }: { siteKey: string; data?: CoverageData; error?: string; quoteAvailable?: boolean }) {
  const [search, setSearch] = useSearchParams();
  const requestedView = search.get("view");
  const view: CoverageView = requestedView === "riders" || requestedView === "amounts" ? requestedView : "coverages";
  const product = search.get("product");
  const rider = search.get("rider");
  const result = useMemo(() => {
    if (!data) return { error };
    try {
      const coverages = coverageProductRows(data, siteKey);
      return { coverages, riders: coverageRiderRows(data, coverages, siteKey) };
    } catch (failure) {
      return { error: failure instanceof Error ? failure.message : String(failure) };
    }
  }, [data, error, siteKey]);
  const viewSearch = (next: CoverageView, product?: string, rider?: string) => {
    const query = new URLSearchParams(search);
    for (const key of ["q", "table", "product", "rider", "category", "applicant", "baseProduct", "view"]) query.delete(key);
    if (next !== "coverages") query.set("view", next);
    if (product) query.set("product", product);
    if (rider) query.set("rider", rider);
    return query;
  };
  const href: CoverageHref = (...args) => `?${viewSearch(...args)}`;
  const coverageRows = result.coverages?.filter(row => !product || row.id === product);
  const riderRows = result.riders?.flatMap(row => {
    if (rider && row.id !== rider || product && !row.products.some(item => item.id === product)) return [];
    if (!product) return [row];
    const assignments = row.assignments.filter(item => item.product.id === product);
    return [{
      ...row, assignments, products: row.products.filter(item => item.id === product),
      name: assignments[0]?.name ?? row.name, description: assignments[0]?.description ?? row.description,
    }];
  });
  const globalRiderProducts = new Set(siteKey === "all" ? result.riders?.flatMap(row => row.products.map(item => item.id)) : []);
  const missingRecord = (product || rider) && (view === "riders" ? !riderRows?.length : !coverageRows?.length);
  return <Stack spacing={2}>
    <Tabs value={view} onChange={(_, next: CoverageView) => setSearch(viewSearch(next))} aria-label="Coverage views" variant="scrollable" scrollButtons="auto">
      <Tab value="coverages" label="Coverages" />
      <Tab value="riders" label="Riders" />
      <Tab value="amounts" label="Amounts" />
    </Tabs>
    {siteKey === "all" && <Typography variant="body2" color="text.secondary">Choose a Site to see its effective coverage and rider assignments.</Typography>}
    {(product || rider || search.has("q")) && <Link component={RouterLink} to={href(view)} sx={{ alignSelf: "start" }}>
      Browse all {{ coverages: "coverages", riders: "riders", amounts: "amounts" }[view]}
    </Link>}
    {!coverageRows ? <Alert severity="error">Coverage could not be resolved. {result.error}</Alert> : missingRecord
      ? <Alert severity="info">{siteKey === "all" ? "This record has no matching global reference." : "This record has no matching assignment for the selected Site."}</Alert>
      : view === "riders" ? <RidersTable rows={riderRows ?? []} href={href} global={siteKey === "all"} quoteAvailable={quoteAvailable} />
      : view === "amounts" ? <AmountsTable rows={coverageRows} href={href} />
      : <CoveragesTable rows={coverageRows} href={href} globalRiderProducts={globalRiderProducts} />}
  </Stack>;
}

export default function CoverageLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const compiled = useMemo(() => {
    try {
      const projection = compileLibraryCatalog(catalog, siteKey);
      const effective = siteKey === "all" ? undefined : resolveCompiledEffectiveSite(projection.data, siteKey);
      return { data: projection.data, quoteAvailable: routedHomeQuote(projection, effective) };
    }
    catch (error) { return { error: error instanceof Error ? error.message : String(error) }; }
  }, [catalog, siteKey]);
  return <Stack spacing={2}>
    <Stack component="nav" aria-label="Related Coverage requirements" direction="row" gap={2} useFlexGap flexWrap="wrap" sx={{ typography: "body2" }}>
      <LibraryLink domain="rules" filters={{ view: "coverage-quote" }}>Coverage and Quote paths</LibraryLink>
      <LibraryLink domain="configurations" filters={{ view: "coverage" }}>Coverage settings</LibraryLink>
      <LibraryLink domain="validation" filters={{ view: "pages", pages: "coverage-quote" }}>Coverage and Quote validations</LibraryLink>
    </Stack>
    <Stack component="nav" aria-label="Coverage flow diagrams" direction="row" gap={2} useFlexGap flexWrap="wrap" sx={{ typography: "body2" }}>
      {libraryLayouts.map(layout => <LibraryLink key={layout} domain="flows" filters={{
        flow: "consumer", stage: "coverage-options", projectState: "All", libraryTemplate: layout,
      }}>{templateLabels[layout]} Coverage</LibraryLink>)}
      {compiled.quoteAvailable && <LibraryLink domain="flows" filters={{ flow: "quote", projectState: "All", libraryTemplate: "multi" }}>Home Quote flow</LibraryLink>}
    </Stack>
    {compiled.quoteAvailable !== undefined && <Typography variant="body2" color="text.secondary">
      Single-page embeds Coverage. Multi-page and Express open it on a separate page.{" "}
      {siteKey === "all" ? "Configured Multi-page and Express Home pages can offer standalone Quote."
        : compiled.quoteAvailable ? "This Site offers standalone Quote on Multi-page and Express Home."
        : "This Site has no standalone Home Quote entry."}
      {compiled.quoteAvailable && " Home Quote starts with the first displayed amount for the member."}
    </Typography>}
    <CoverageTables siteKey={siteKey} {...compiled} />
  </Stack>;
}
