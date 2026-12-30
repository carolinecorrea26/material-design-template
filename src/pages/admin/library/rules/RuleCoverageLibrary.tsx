import { Stack, Typography } from "@mui/material";
import BrowseTable from "../../../../components/docs/BrowseTable";
import { coverageReviewLabels, requirementCoverageRows } from "../../../../domain/requirementCoverage";
import { useLibraryCatalog } from "../shared/LibraryCatalogContext";
import LibraryLink from "../shared/LibraryLink";

export default function RuleCoverageLibrary({ siteKey }: { siteKey: string }) {
  const { data } = useLibraryCatalog();
  const rows = requirementCoverageRows(data, siteKey);
  return <Stack spacing={2}>
    <Typography variant="body2" color="text.secondary">Each row reviews one requirement against its stored owner and application behavior. Owner changes reset verified requirements to review pending. Verification covers that requirement only. Areas and requirements absent from this register remain unreviewed.</Typography>
    <BrowseTable label="Rule coverage review" tableName="semanticRequirements" rows={rows} rowKey={row => row.id} columns={[
      { id: "area", label: "Area", value: row => row.area, filter: true },
      { id: "requirement", label: "Requirement", width: 270, value: row => row.title },
      { id: "scope", label: "Site", value: row => row.siteKey, filter: true },
      { id: "product", label: "Product", width: 220, value: row => row.productKey ?? "Site entry", render: row => row.productKey ? <LibraryLink domain="coverage" filters={{ site: row.siteKey, product: row.productKey }}>{data.products.find(product => product.key === row.productKey)?.definition.name ?? row.productKey}</LibraryLink> : "Site entry" },
      { id: "expected", label: "Expected behavior", width: 370, value: row => row.expectedBehavior },
      { id: "status", label: "Coverage status", width: 210, value: row => coverageReviewLabels[row.status], filter: true },
      { id: "finding", label: "Finding", width: 370, value: row => row.finding },
      { id: "owner", label: "Owning records", width: 300, value: row => row.owners.map(owner => `${owner.table}/${owner.key}${owner.column ? ` · ${owner.column}` : ""}`).join("\n") },
      { id: "related", label: "Related rules", width: 270, value: row => row.ruleKeys.map(key => data.rules.find(rule => rule.key === key)?.definition.rule ?? key).join("\n"),
        render: row => <Stack spacing={0.5}>{row.ruleKeys.map(key => <LibraryLink key={key} domain="rules" filters={{ site: row.siteKey, q: key }}>{data.rules.find(rule => rule.key === key)?.definition.rule ?? key}</LibraryLink>)}</Stack> },
      { id: "source", label: "Workbook / decision", width: 220, value: row => row.sourceReferences.join("\n") },
      { id: "evidence", label: "Verification evidence", width: 300, value: row => row.verificationReferences.join("; ") || "Pending" },
    ]} />
  </Stack>;
}
