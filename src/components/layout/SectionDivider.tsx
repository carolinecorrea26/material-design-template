import type { ReactNode } from "react";
import type { SvgIconComponent } from "@mui/icons-material";
import {
  Box,
  Chip,
  Divider,
  Stack,
  Typography,
  type SxProps,
  type Theme,
} from "@mui/material";
import { lighten, styled } from "@mui/material/styles";
import presentation from '../../../requirements/global/presentation-tokens.json';

export const FieldGroup = styled(Box)(({ theme }) => ({
  display: "grid",
  minWidth: 0,
  rowGap: theme.spacing(presentation.formFields.rowGap),
  backgroundColor: theme.palette.background.default,
  borderRadius: theme.spacing(2),
  padding: theme.spacing(1.5),
  [theme.breakpoints.up("sm")]: { padding: theme.spacing(2) },
}));

type SectionHeaderProps = {
  label: string;
  icon?: SvgIconComponent;
  /**
   * Semantic presets — use these instead of specifying chipVariant/chipColor/size individually:
   *  "subsection" — compact text for field groups
   */
  variant?: "subsection";
  /**
   * "filled"   — solid chip background
   * "outlined" — bordered chip (default)
   * "text"     — plain label text, no chip
   */
  chipVariant?: "filled" | "outlined" | "text";
  /**
   * "primary" (default) — theme primary color
   * "default"           — MUI default gray (for coverage question sub-sections)
   */
  chipColor?: "primary" | "default";
  /** "default" — larger (applicant + category)  "small" — smaller (sub-sections + standalone) */
  size?: "default" | "small";
  children?: ReactNode;
  note?: ReactNode;
  sx?: SxProps<Theme>;
};

/** Labeled divider with an optional shared field-group surface below it. */
export default function SectionDivider({
  label,
  icon: Icon,
  variant,
  chipVariant: chipVariantProp = "outlined",
  chipColor: chipColorProp = "primary",
  size: sizeProp = "default",
  children,
  note,
  sx,
}: SectionHeaderProps) {
  const chipVariant = variant === "subsection" ? "text" : chipVariantProp;
  const chipColor = variant === "subsection" ? "default" : chipColorProp;
  const size = variant === "subsection" ? "small" : sizeProp;
  const isSmall = size === "small";
  const chipSx = {
    typography: "overline",
    maxWidth: "100%",
    height: "auto",
    padding: isSmall ? "0.25rem 0.5rem" : "1rem 0.75rem",
    marginBottom: isSmall ? "0.5rem" : "0.25rem",
    "& .MuiChip-label": { whiteSpace: "normal", overflowWrap: "anywhere" },
    "& .MuiChip-icon": {
      fontSize: isSmall ? "0.95rem" : "1.25rem",
      marginRight: "0rem",
    },
  };

  const heading = (
    <Divider
      sx={[
        {
          mt: 2, mb: 2,
          "&::before, &::after": { flex: "1 1 0", width: "auto", minWidth: 0 },
          "& .MuiDivider-wrapper": { flex: "0 1 auto", minWidth: 0, maxWidth: "100%", whiteSpace: "normal", textAlign: "center" },
        },
        ...(sx ? (Array.isArray(sx) ? sx : [sx]) : []),
      ]}
    >
      {chipVariant === "text" ? (
        <Stack direction="row" alignItems="center" spacing={0.75} sx={{ px: 1 }}>
          {Icon && <Icon sx={{ fontSize: isSmall ? "0.95rem" : "1.25rem", color: "text.secondary" }} />}
          <Typography
            variant={variant === "subsection" ? "caption" : "overline"}
            color="text.secondary"
            sx={theme => ({
              minWidth: 0,
              overflowWrap: "anywhere",
              ...(variant === "subsection" && { color: subsectionTextColor(theme), fontWeight: 600, lineHeight: 1.25 }),
            })}
          >
            {label}
          </Typography>
        </Stack>
      ) : (
        <Chip
          label={label}
          color={chipColor}
          variant={chipVariant === "filled" ? "filled" : "outlined"}
          size="small"
          icon={Icon ? <Icon /> : undefined}
          sx={chipSx}
        />
      )}
    </Divider>
  );

  if (children === undefined) return heading;

  return (
    <Box component="section" aria-label={label} sx={{ mb: 4 }}>
      {heading}
      {note}
      <FieldGroup className="FieldGroup-root">
        {children}
      </FieldGroup>
    </Box>
  );
}

export const subsectionTextColor = (theme: Theme) => lighten(theme.palette.text.secondary, 0.15);
