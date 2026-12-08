import { useMemo } from "react";
import { Alert, Link, Stack, Tab, Tabs, Typography } from "@mui/material";
import { useSearchParams } from "react-router-dom";
import BrowseTable from "../../../components/docs/BrowseTable";
import { compileLibraryCatalog } from "../../../services/libraryCatalogService";
import { coverageProductRows, coverageRiderRows } from "./coverageProductRows";
import { distinctLines } from "./coverageDetails";
import { useLibraryCatalog } from "./LibraryCatalogContext";

type CoverageData = Parameters<typeof coverageProductRows>[0];
type CoverageRow = ReturnType<typeof coverageProductRows>[number];
type RiderRow = ReturnType<typeof coverageRiderRows>[number];

function CoveragesTable({ rows }: { rows: CoverageRow[] }) {
  const categoryNames = new Map<string, string>(rows.map(row => [row.categoryKey, row.category]));
  return <BrowseTable label="Coverages" tableName="products" rows={rows} rowKey={row => row.id} wideLayout hiddenColumns={["displayId"]} columns={[
    { id: "name", label: "Coverage", width: 244, value: row => row.name },
    { id: "category", label: "Category", width: 188, filter: true, filterValues: row => [row.categoryKey], filterOptionLabel: value => categoryNames.get(value) ?? value,
      value: row => `${row.categoryKey} ${row.category} ${row.subtype ?? ''}`,
      render: row => distinctLines([row.category, row.subtype ?? '']) },
    { id: "gNumber", label: "G-number", width: 290, value: row => row.gNumbers.inline },
    { id: "planCode", label: "Plan code", width: 250, value: row => row.planCodes.inline },
    { id: "brochure", label: "Documents", width: 175,
      value: row => distinctLines([row.brochureUrl ?? "", ...row.referenceDocuments.map(document => document.label)]) || "—",
      render: row => {
        const brochure = row.brochureUrl && /^(?:https?:\/\/|\/(?![/\\]))/i.test(row.brochureUrl) ? row.brochureUrl : null;
        if (!brochure && !row.referenceDocuments.length) return "—";
        return <Stack spacing={0.5}>
          {brochure && <Link href={brochure} target="_blank" rel="noopener noreferrer" aria-label={`View brochure for ${row.name}`}>View brochure</Link>}
          {row.referenceDocuments.filter(document => document.url !== brochure).map(({ label, url }) => <Link key={url} href={url} target="_blank" rel="noopener noreferrer">{label}</Link>)}
        </Stack>;
      } },
    { id: "applicant", label: "Applicant eligibility", width: 305, filter: true, filterLabel: "Applicant", filterValues: row => row.applicants,
      value: row => row.eligibility || "—" },
    { id: "amounts", label: "Coverage amount", width: 330,
      value: row => [row.amounts, ...row.associationAmounts].join("\n\n") },
    { id: "amountControl", label: "Amount control", width: 250, value: row => row.amountControl || "—" },
    { id: "residency", label: "Residency exclusions", width: 310, value: row => row.residency || "—" },
    { id: "aggregate", label: "Maximum aggregate", width: 270, value: row => row.aggregateDetails || "—" },
    { id: "situs", label: "Group policy situs", width: 195, value: row => row.situs || "—" },
    { id: "riders", label: "Riders", width: 240, value: row => distinctLines(row.riderDetails.map(rider => `${rider.name} · ${rider.inclusion}`)) || "—" },
    { id: "underwriting", label: "Underwriting", width: 280, value: row => row.underwriting || "—" },
    { id: "periods", label: "Waiting and benefit periods", width: 300, value: row => row.periods || "—" },
    { id: "paymentMethods", label: "Payment methods", width: 185, value: row => row.paymentMethods || "—" },
    { id: "paymentFrequencies", label: "Payment frequencies", width: 240, value: row => row.paymentFrequencies || "—" },
    { id: "billing", label: "Billing", width: 245, value: row => row.billing || "—" },
    { id: "notes", label: "Description and notes", width: 385, value: row => row.notes || "—" },
  ]} />;
}

function RidersTable({ rows }: { rows: RiderRow[] }) {
  const coverageNames = new Map(rows.map(row => [row.baseId, row.baseProduct]));
  return <BrowseTable label="Riders" tableName="riders" rows={rows} rowKey={row => row.id} wideLayout hiddenColumns={["displayId"]} columns={[
    { id: "name", label: "Rider", width: 250, value: row => row.name },
    { id: "baseProduct", label: "Base coverage", width: 245, value: row => row.baseProduct || "—",
      filter: rows.some(row => row.baseId), filterValues: row => [row.baseId], filterOptionLabel: value => coverageNames.get(value) ?? value },
    { id: "codes", label: "Rider code", width: 165, value: row => row.codes || "—" },
    { id: "inclusion", label: "Participation", width: 165, value: row => row.inclusion },
    { id: "applicant", label: "Applicants", filterLabel: "Applicant", width: 160, value: row => distinctLines(row.applicants) || "—",
      filter: rows.some(row => row.applicants.length), filterValues: row => row.applicants },
    { id: "amounts", label: "Rider amount", width: 235, value: row => row.amounts || "—" },
    { id: "eligibility", label: "Eligibility and requirements", width: 335, value: row => row.eligibility || "—" },
    { id: "residency", label: "Residency exclusions", width: 280, value: row => row.residency || "—" },
    { id: "notes", label: "Description and notes", width: 380, value: row => row.notes || "—" },
  ]} />;
}

/** The published Library and the saved Site Builder preview use the same tables and projection. */
export function CoverageTables({ siteKey, data, error }: { siteKey: string; data?: CoverageData; error?: string }) {
  const [search, setSearch] = useSearchParams();
  const view = search.get("view") === "riders" ? "riders" : "coverages";
  const product = search.get("product");
  const result = useMemo(() => {
    if (!data) return { error };
    try {
      const coverages = coverageProductRows(data, siteKey);
      return { coverages, riders: coverageRiderRows(data, coverages, siteKey) };
    } catch (failure) {
      return { error: failure instanceof Error ? failure.message : String(failure) };
    }
  }, [data, error, siteKey]);
  const changeView = (next: string) => {
    const query = new URLSearchParams(search);
    for (const key of ["q", "table", "product", "category", "applicant", "baseProduct", "view"]) query.delete(key);
    if (next === "riders") query.set("view", next);
    setSearch(query);
  };
  return <Stack spacing={2}>
    <Tabs value={view} onChange={(_, next: string) => changeView(next)} aria-label="Coverage views" variant="scrollable" scrollButtons="auto">
      <Tab value="coverages" label="Coverages" />
      <Tab value="riders" label="Riders" />
    </Tabs>
    {siteKey === "all" && <Typography variant="body2" color="text.secondary">Choose a Site to see its effective coverage and rider assignments.</Typography>}
    {!result.coverages ? <Alert severity="error">Coverage could not be resolved. {result.error}</Alert> : view === "riders"
      ? <RidersTable rows={product ? result.riders.filter(row => row.baseId === product) : result.riders} />
      : <CoveragesTable rows={product ? result.coverages.filter(row => row.id === product) : result.coverages} />}
  </Stack>;
}

export default function CoverageLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const compiled = useMemo(() => {
    try { return { data: compileLibraryCatalog(catalog, siteKey).data }; }
    catch (error) { return { error: error instanceof Error ? error.message : String(error) }; }
  }, [catalog, siteKey]) satisfies { data?: CoverageData; error?: string };
  return <CoverageTables siteKey={siteKey} {...compiled} />;
}
