import type { ReactNode } from "react";
import { Box } from "@mui/material";
import PrintAction from './PrintAction';
import SectionHeading, { HeadingScope } from '../layout/SectionHeading';
import presentation from '../../../requirements/global/configurations/presentation-tokens.json';

/** Shared disclosure heading, bordered content surface and print action. Copy and print behavior are supplied. */
export default function LegalReviewSection({ id, title, maxHeight, onPrint, children }: {
  id: string; title: string; maxHeight?: number; onPrint?: () => void; children: ReactNode;
}) {
  return <Box data-legal-review-section={id}>
    <SectionHeading id={`${id}-heading`} variant="subtitle2" sx={{ mb: presentation.headings.contentGap, textAlign: "center", overflowWrap: "anywhere" }}>{title}</SectionHeading>
    <Box id={`${id}-print-content`} aria-labelledby={maxHeight ? `${id}-heading` : undefined} role={maxHeight ? 'region' : undefined} tabIndex={maxHeight ? 0 : undefined} sx={{ maxHeight, overflowY: maxHeight ? 'auto' : 'visible', border: "1px solid", borderColor: "divider", borderRadius: 1, p: 1.5, backgroundColor: "action.hover", '@media print': { maxHeight: 'none', overflow: 'visible' } }}>
      <HeadingScope>{children}</HeadingScope>
    </Box>
    <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 1 }}>
      <PrintAction targetId={`${id}-print-content`} onPrint={onPrint} />
    </Box>
  </Box>;
}
