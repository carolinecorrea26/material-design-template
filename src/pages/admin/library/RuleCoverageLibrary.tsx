import { Stack, Typography } from "@mui/material";
import BrowseTable from "../../../components/docs/BrowseTable";
import { coverageReviewLabels, requirementCoverageRows } from "../../../domain/requirementCoverage";
import { useLibraryCatalog } from "./LibraryCatalogContext";
import LibraryLink from "./LibraryLink";

export default function RuleCoverageLibrary({ siteKey }: { siteKey: string }) {
  const { data } = useLibraryCatalog();
  const rows = requirementCoverageRows(data, siteKey);
  return <Stack spacing={2}>
    <Typography variant="body2" color="text.secondary">A requirement returns to Review pending when its definition changes.</Typography>
    <BrowseTable label="Rule coverage review" tableName="semanticRequirements" rows={rows} rowKey={row => row.id} hiddenColumns={['displayId']} columns={[
      { id: "area", label: "Area", value: row => row.area, filter: true },
      { id: "requirement", label: "Requirement", width: 270, value: row => row.title },
      { id: "scope", label: "Site", value: row => row.siteKey, filter: true },
      { id: "product", label: "Product", width: 220, value: row => data.products.find(product => product.key === row.productKey)?.definition.name ?? row.productKey ?? "—", render: row => row.productKey ? <LibraryLink domain="coverage" filters={{ site: row.siteKey, product: row.productKey }}>{data.products.find(product => product.key === row.productKey)?.definition.name ?? row.productKey}</LibraryLink> : "—" },
      { id: "expected", label: "Expected behavior", width: 370, value: row => row.expectedBehavior },
      { id: "status", label: "Review status", width: 210, value: row => coverageReviewLabels[row.status], filter: true },
      { id: "finding", label: "Finding", width: 370, value: row => row.finding },
    ]} />
  </Stack>;
}
