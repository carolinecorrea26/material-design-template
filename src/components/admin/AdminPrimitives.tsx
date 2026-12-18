import type { ReactNode } from "react";
import { Box, Paper, Stack, Typography } from "@mui/material";
import LibraryTag from "../docs/LibraryTag";
import SectionHeading from "../layout/SectionHeading";
import presentation from "../../../requirements/global/presentation-tokens.json";

export function Workspace({ children }: { children: ReactNode }) {
  return <Stack spacing={presentation.headings.sectionGap} sx={{ p: { xs: 2, md: 3 }, maxWidth: 1500, mx: "auto" }}>{children}</Stack>;
}

export function WorkspaceHeader({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return <Stack direction={{ xs: "column", sm: "row" }} gap={2} justifyContent="space-between" alignItems={{ sm: "flex-start" }}>
    <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}><Typography component="h1" variant="h3">{title}</Typography><Typography variant="body2" color="text.secondary" sx={{ mt: presentation.headings.descriptionGap, maxWidth: "65ch" }}>{description}</Typography></Box>
    {actions}
  </Stack>;
}

export function Section({ title, description, action, children }: { title: string; description?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Box component="section">
      <Stack direction="row" alignItems="flex-end" justifyContent="space-between" gap={2} sx={{ mb: presentation.headings.contentGap }}>
        <Box>
          <SectionHeading>{title}</SectionHeading>
          {description && <Typography variant="body2" color="text.secondary" sx={{ mt: presentation.headings.descriptionGap }}>{description}</Typography>}
        </Box>
        {action}
      </Stack>
      {children}
    </Box>
  );
}

export function StatusChip({ label }: { label: string }) {
  return <LibraryTag label={label} />;
}

export function PlaceholderPanel({ children }: { children: ReactNode }) {
  return <Paper variant="outlined" sx={{ p: 2.5, borderStyle: "dashed", bgcolor: "background.paper" }}>{children}</Paper>;
}
