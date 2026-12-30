import { useId, type ReactNode } from "react";
import {
  Alert,
  Box,
  Typography,
  type SxProps,
  type Theme,
} from "@mui/material";
import type { SvgIconComponent } from "@mui/icons-material";
import {
  getResolvedApplicantSectionTitles,
  applicantIcons,
  type ApplicantSectionId,
} from "../../config/formSectionTitle";
import type { ClientApplicantLabels } from "../../config/clients/types";
import SectionHeading, { HeadingScope } from "./SectionHeading";
import presentation from "../../../requirements/global/configurations/presentation-tokens.json";

export function ApplicantSectionLabel({
  label,
  icon: Icon,
  sx,
  headingId,
}: {
  label: string;
  icon?: SvgIconComponent;
  sx?: SxProps<Theme>;
  headingId?: string;
}) {
  const labelSx = { textAlign: "center", minWidth: 0, overflowWrap: "anywhere" } as const;
  return (
    <Box
      sx={[
        {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 0.75,
          borderRadius: "8px",
          backgroundColor: "action.hover",
          padding: "0.5rem",
        },
        ...(sx ? (Array.isArray(sx) ? sx : [sx]) : []),
      ]}
    >
      {Icon && (
        <Icon
          sx={{
            fontSize: "1.25rem",
            color: "primary.main",
            backgroundColor: "grey.200",
            borderRadius: "9999px",
            padding: "2px",
            width: "1.25rem",
            height: "1.25rem",
            flexShrink: 0,
          }}
        />
      )}
      {headingId
        ? <SectionHeading id={headingId} sx={labelSx}>{label}</SectionHeading>
        : <Typography component="p" variant="subtitle2" sx={labelSx}>{label}</Typography>}
    </Box>
  );
}

type ApplicantSectionDividerProps = {
  applicant: ApplicantSectionId;
  children: ReactNode;
  showLabel?: boolean;
  labels?: ClientApplicantLabels;
  /** Optional info note displayed below the section header and above the children. */
  note?: string;
};

export default function ApplicantSectionDivider({
  applicant,
  children,
  showLabel = true,
  labels,
  note,
}: ApplicantSectionDividerProps) {
  const headingId = useId();
  const sectionTitles = getResolvedApplicantSectionTitles(
    labels,
  );
  const title = sectionTitles[applicant];
  const Icon = applicantIcons[applicant];

  if (!showLabel) {
    return (
      <>
        {note && (
          <Alert severity="info" sx={{ mb: 2 }}>
            {note}
          </Alert>
        )}
        {children}
      </>
    );
  }

  return (
    <Box component="section" aria-labelledby={headingId} data-applicant-section={applicant} sx={{ mt: 1 }}>
      <ApplicantSectionLabel label={title} icon={Icon} headingId={headingId} sx={{ mb: presentation.headings.contentGap }} />

      {note && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {note}
        </Alert>
      )}

      <HeadingScope>{children}</HeadingScope>
    </Box>
  );
}
