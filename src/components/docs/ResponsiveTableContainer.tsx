import { withLibraryMetadata } from "./LibraryTableMetadata";
import type { ReactNode } from "react";
import { Paper, TableContainer } from "@mui/material";

export default function ResponsiveTableContainer({
  children, libraryTable, scrollLabel, limitHeight = false, resizable = false, variant = "default",
}: {
  children: ReactNode; libraryTable?: string; scrollLabel?: string; limitHeight?: boolean; resizable?: boolean; variant?: "default" | "library";
}) {
  return (
    <TableContainer
      component={Paper}
      variant="outlined"
      role={scrollLabel ? "region" : undefined}
      aria-label={scrollLabel}
      tabIndex={scrollLabel ? 0 : undefined}
      sx={{
        overflowX: "auto",
        width: "100%",
        ...(limitHeight && { maxHeight: { xs: "60vh", md: "65vh" } }),
        ...(scrollLabel && { "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 } }),
        "& td, & th": { minWidth: resizable ? 0 : 120 },
        "& td": { whiteSpace: "normal", overflowWrap: "break-word", wordBreak: "normal", verticalAlign: "top", maxWidth: 400 },
        "& td .MuiTypography-root, & td a": { overflowWrap: "break-word" },
        "& td a:not(.MuiLink-root)": { color: "primary.main" },
        ...(variant === "default" && {
          "& td .MuiChip-root": { width: "fit-content", maxWidth: "100%", minWidth: 0, minHeight: 24, height: "auto" },
          "& td .MuiChip-label": { whiteSpace: "normal", overflowWrap: "break-word", py: "3px" },
        }),
        "& th": { whiteSpace: "normal", overflowWrap: "anywhere" },
        ...(variant === "library" && {
          "& > table > :is(thead, tbody) > tr > .MuiTableCell-root": { px: 1.5, py: 1.25, borderColor: "divider" },
          "& > table > thead .MuiTableCell-head": { bgcolor: "background.default", verticalAlign: "middle" },
          "& > table > tbody .MuiTableCell-body": { verticalAlign: "top", overflowWrap: "anywhere" },
          "& > table > tbody > tr > th[scope='rowgroup']": { bgcolor: "background.default", py: 0.75, fontWeight: 600, color: "text.secondary" },
          "& > table > tbody:last-of-type > tr:last-child > .MuiTableCell-root": { borderBottom: 0 },
        }),
      }}
    >
      {libraryTable ? withLibraryMetadata(children, libraryTable) : children}
    </TableContainer>
  );
}
