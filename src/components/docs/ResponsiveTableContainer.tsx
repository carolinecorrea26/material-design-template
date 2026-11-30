import { withLibraryMetadata } from "./LibraryTableMetadata";
import type { ReactNode } from "react";
import { Paper, TableContainer } from "@mui/material";

export default function ResponsiveTableContainer({
  children, libraryTable, scrollLabel,
}: {
  children: ReactNode; libraryTable?: string; scrollLabel?: string;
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
        ...(scrollLabel && { maxHeight: { xs: "60vh", md: "65vh" } }),
        "& td, & th": { minWidth: 120 },
        "& td": { whiteSpace: "normal", overflowWrap: "break-word", wordBreak: "normal", verticalAlign: "top", maxWidth: 400 },
        "& td .MuiTypography-root, & td a": { overflowWrap: "break-word" },
        "& td a:not(.MuiLink-root)": { color: "primary.main" },
        "& td .MuiChip-root": { width: "fit-content", maxWidth: "100%", minWidth: 0, minHeight: 24, height: "auto" },
        "& td .MuiChip-label": { whiteSpace: "normal", overflowWrap: "anywhere", py: "3px" },
        "& th": { whiteSpace: "normal", overflowWrap: "anywhere" },
      }}
    >
      {libraryTable ? withLibraryMetadata(children, libraryTable) : children}
    </TableContainer>
  );
}
