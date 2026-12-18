import { Stack, Typography } from "@mui/material";
import { errorMessages, errorMessagePageOrder } from "../../content/docs/errorMessages";
import { requirementPageValidations, requirementValidationPreview, requirementWorkflowValidations } from "../../domain/requirementValidations";
import BrowseTable from "./BrowseTable";
import { healthRoutingRows } from '../../content/docs/flows/healthRouting';

export default function ValidationReferenceList({ includedPageIds, level }: { includedPageIds?: ReadonlySet<string>; level?: "Page" | "Field" }) {
  const labels = Object.fromEntries(errorMessagePageOrder.map((page) => [page.key, page.label]));
  labels.profile = 'Profile';
  Object.assign(labels, { review: 'Review', docusign: 'DocuSign', receipt: 'Receipt' });
  for (const { pageId, pageLabel } of healthRoutingRows) labels[pageId] = pageLabel;
  const authored = new Map<string, { key: string; pages: string[]; level: string; uses: string[]; statement: string; message: string }>();
  for (const page of ['payment', 'beneficiary', 'membership', 'eligibility', 'coverage', 'profile', 'home', 'quote', 'review', 'docusign', 'receipt', ...healthRoutingRows.map(row => row.pageId)]) {
    const hostPage = page === 'quote' ? 'home' : page;
    if (includedPageIds && !includedPageIds.has(hostPage)) continue;
    const checks = page === 'home' || page === 'quote'
      ? requirementWorkflowValidations(page === 'home' ? 'home' : 'quote-calculator')
      : requirementPageValidations(page, 'binding');
    const label = page === 'quote' ? 'Quote drawer' : labels[page] ?? page;
    for (const check of checks) {
      const triggers = check.triggers.join(' / ').replaceAll('-', ' ');
      const entry = authored.get(check.id);
      if (entry) {
        entry.pages.push(hostPage);
        entry.uses.push(`${label} · ${triggers}`);
      } else {
        const message = check.message ? requirementValidationPreview(check.id) : '';
        authored.set(check.id, { key: check.id, pages: [hostPage], level: 'Page', uses: [`${label} · ${triggers}`], statement: check.statement, message });
      }
    }
  }
  const shared = [
    ...requirementWorkflowValidations('form-route-page').map(check => ({ page: 'global', check })),
    ...requirementWorkflowValidations('resume').map(check => ({ page: 'resume', check })),
  ].map(({ page, check }) => ({
    key: check.id, page, pages: [page], level: 'Page', trigger: check.statement,
    message: check.message ? requirementValidationPreview(check.id) : '—',
  }));
  return <Stack spacing={3}>
    {(["Page", "Field"] as const).filter((entry) => !level || entry === level).map((entry) => {
      const authoredRows = [...authored.values()].map(row => ({ ...row, trigger: [...row.uses, row.statement].join('\n') }));
      const rows = [...errorMessages.map((row, index) => ({ ...row, key: `${index}`, pages: [row.page] })), ...authoredRows, ...shared].filter((row) => row.level === entry && (!includedPageIds || row.pages.some(page => page === 'global' || includedPageIds.has(page))));
      const title = `${entry} validation`;
      return <Stack key={entry} spacing={1.5}>
        <Typography component="h2" variant="h6">{title}</Typography>
        <BrowseTable acceptUrlFilters={false} label={title} rows={rows} rowKey={(row) => row.key} columns={[
          { id: "page", label: "Page", width: 180, value: row => [...new Set(row.pages.map(page => labels[page] ?? page))].join(' / '), filterValues: row => row.pages.map(page => labels[page] ?? page), filter: true },
          { id: "trigger", label: "Trigger", width: 360, value: (row) => row.trigger },
          { id: "message", label: "Message", width: 360, value: (row) => row.message },
        ]} />
      </Stack>;
    })}
  </Stack>;
}
