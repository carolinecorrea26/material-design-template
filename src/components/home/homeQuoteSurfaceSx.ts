import { alpha, lighten, type Theme } from "@mui/material/styles";
import type { SystemStyleObject } from "@mui/system";
import { SURFACE_SX } from "../../config/constants";

export const SIDE_BY_SIDE = "@container home-hero (min-width: 51.25rem)";

const quoteGutter = "clamp(1.25rem, 1.45cqi, 2.5rem)";

// All homepage sections switch MUI roles together, regardless of column width.
export const homeSectionTitleSx = {
  fontSize: { xs: "h6.fontSize", sm: "h2.fontSize" },
  letterSpacing: "-.04em",
  textWrap: "balance",
};

export const homeSectionBodySx = { fontSize: { xs: "body2.fontSize", sm: "body1.fontSize" } };
export const homeSectionTextSx = {
  "& .MuiTypography-body1, & .MuiTypography-body2": homeSectionBodySx,
  "& .MuiTypography-subtitle2": { fontSize: { xs: "body1.fontSize", sm: "h6.fontSize" } },
};

export const splitQuoteSurfaceSx = {
  width: "min(100% - 2 * var(--hero-gutter), 36.5rem)",
  mx: "auto",
  pt: 4,
  pb: 5,
  minWidth: 0,
  alignSelf: "center",
  containerType: "inline-size",
  overflowWrap: "anywhere",
  "--quote-gap": "1.125rem",
  "& .FieldGrid-root": { rowGap: "var(--quote-gap)" },
  [SIDE_BY_SIDE]: {
    width: `min(100% - 2 * ${quoteGutter}, 31.25rem)`,
    py: "clamp(.875rem, var(--hero-height) * .032, 1.5rem)",
    // On short screens, reserve the fixed support launcher's corner beside the action.
    "& .MuiButton-outlined": {
      maxWidth: "clamp(100% - 4rem, 100% + var(--hero-height) - 48rem, 100%)",
    },
    "&:has(.Mui-error) .MuiButton-outlined": {
      maxWidth: "clamp(100% - 4rem, 100% + var(--hero-height) - 52rem, 100%)",
    },
    "--quote-gap": "clamp(.625rem, (var(--hero-height) - 32rem) / 11, 1.375rem)",
  },
};

export const homeQuoteSurfaceSx = (theme: Theme) => ({
  ...(SURFACE_SX as SystemStyleObject<Theme>),
  width: "100%",
  borderColor: alpha(theme.palette.primary.main, 0.14),
  background: `linear-gradient(135deg, ${lighten(theme.palette.primary.main, 0.92)} 0%, ${theme.palette.background.paper} 52%, ${lighten(theme.palette.primary.main, 0.96)} 100%)`,
});
