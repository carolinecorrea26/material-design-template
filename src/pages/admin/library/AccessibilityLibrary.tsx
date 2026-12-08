import { Alert, Button, Link, Paper, Stack, Typography } from "@mui/material";
import BrowseTable from "../../../components/docs/BrowseTable";
import { accessibilityCriteria } from "../../../content/docs/accessibility";
import { accessibilityConcerns } from "../../../content/docs/accessibilityConcerns";

export default function AccessibilityLibrary({ siteKey }: { siteKey: string }) {
  return <Stack spacing={2.5}>
    <Paper variant="outlined" sx={{ p: 3 }}><Stack spacing={1.5}>
      <Typography variant="h6">Accessibility tracking setup pending</Typography>
      <Typography>No Siteimprove scan results are available. Assessment is pending for {siteKey === 'all' ? 'all prototype sites' : siteKey}.</Typography>
      <Typography variant="body2" color="text.secondary">WCAG 2.2 AA assessment covers the applicant flow.</Typography>
    </Stack></Paper>
    <Stack direction="row" gap={1} flexWrap="wrap">
      <Button component="a" href="https://developer.chrome.com/docs/lighthouse/overview" target="_blank" rel="noopener noreferrer" variant="outlined">Lighthouse in Chrome DevTools</Button>
      <Button component="a" href="https://www.w3.org/TR/WCAG22/" target="_blank" rel="noopener noreferrer">WCAG 2.2 AA reference</Button>
    </Stack>
    <Alert severity="info">Review keyboard and screen reader behavior across the full applicant journey alongside automated checks.</Alert>
    <Typography component="h3" variant="subtitle1" fontWeight={800}>Prototype review findings</Typography>
    <BrowseTable label="Accessibility concerns" rows={accessibilityConcerns} rowKey={row => row.area} acceptUrlFilters={false} hiddenColumns={['displayId']} columns={[
      { id: 'area', label: 'Area', width: 230, value: row => row.area },
      { id: 'concern', label: 'Concern', width: 420, value: row => row.concern },
      { id: 'criteria', label: 'WCAG criteria', width: 180, value: row => row.criteria.join(', '), render: row => <Stack>{row.criteria.map(id => <Link key={id} href={accessibilityCriteria.find(criterion => criterion.id === id)!.reference} target="_blank" rel="noopener noreferrer">{id}</Link>)}</Stack> },
      { id: 'status', label: 'Status', width: 240, value: row => row.status, filter: true },
      { id: 'evidence', label: 'Evidence', width: 260, value: row => row.evidence },
      { id: 'check', label: 'Next check', width: 400, value: row => row.check },
    ]} />
  </Stack>;
}
