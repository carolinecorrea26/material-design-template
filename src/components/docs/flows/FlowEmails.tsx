import { Stack, Typography } from "@mui/material";
import type { EmailTemplateRow } from "../emailTemplateRows";
import LibraryLink from "../../../pages/admin/library/LibraryLink";

export type FlowEmail = EmailTemplateRow & { key: string; label: string };

export default function FlowEmails({ emails }: { emails: FlowEmail[] }) {
  return <Stack spacing={1} aria-label="Email requirements">{emails.map(email =>
    <Stack key={`${email.key}:${email.recipient}`} spacing={0.25}>
      <Typography variant="body2">{email.recipient} · <LibraryLink domain="emails" filters={{ q: email.key }}>{email.label}</LibraryLink></Typography>
      <Typography variant="body2">{email.whenSent}</Typography>
    </Stack>,
  )}</Stack>;
}
