import { useState } from "react";
import { Box, Button, CircularProgress, Stack, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import { Link as RouterLink } from "react-router-dom";
import EligibilityFields, { validateEligibility, type EligibilityPresentation } from "../forms/EligibilityFields";
import type { QuoteCalculatorInitialValues } from "../../app/workflows/QuoteCalculator";
import type { SiteContent } from "../../content/types";
import { resolveBrandingTemplate } from "../../content";
import type { ClientConfig, HomePageVariant } from "../../config/clients/types";
import type { AssociationId } from "../../data/model";
import { requirementText } from "../../domain/requirementContent";
import { homeQuoteSurfaceSx, homeSectionBodySx, homeSectionTitleSx, SIDE_BY_SIDE, splitQuoteSurfaceSx } from "./homeQuoteSurfaceSx";
import HomeTagline from "./HomeTagline";
import InlineContentLinks from "../content/InlineContentLinks";
import { usesSplitHero } from "../../config/homepagePresentation";
import UnderwriterCredentials from "./UnderwriterCredentials";

const SINGLE_TEMPLATE_FORM_MAX_WIDTH = 800;
type HomeContent = SiteContent;
type Branding = ClientConfig["branding"];

type HomeQuoteSectionProps = {
  onOpenQuote: (eligibility: QuoteCalculatorInitialValues) => void;
  eligibilityPresentation?: EligibilityPresentation;
  content: HomeContent;
  split?: boolean;
};

export function HomeQuoteSection({ onOpenQuote, content, eligibilityPresentation, split = false }: HomeQuoteSectionProps) {
  const [eligibilityValues, setEligibilityValues] = useState({
    birthday: "",
    zipCode: "",
    state: "",
    gender: "",
  });
  const [attempted, setAttempted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [eligibilityError, setEligibilityError] = useState("");

  function handleGetEstimate() {
    setAttempted(true);
    setEligibilityError("");
    const { eligibilityError: newEligibilityError, isValid } =
      validateEligibility(eligibilityValues, eligibilityPresentation);
    setEligibilityError(newEligibilityError);
    if (!isValid) return;

    setIsLoading(true);
    setTimeout(() => {
      setIsLoading(false);
      onOpenQuote(eligibilityValues);
    }, 600);
  }

  return (
    <Box className="HomeHero-quote" sx={split ? splitQuoteSurfaceSx : homeQuoteSurfaceSx}>
      <Stack spacing={split ? 0 : 2.25} sx={split
        ? { gap: "var(--quote-gap)" }
        : { p: { xs: 2.5, sm: 3 } }}>
        <Box>
          <Typography variant="h5" component="h2" paddingBottom={0.5} sx={split ? {
            ...homeSectionTitleSx, lineHeight: 1.11, pb: 1.25,
            "& span": { color: "primary.main" },
          } : undefined}>
            {split ? content.home.quoteSection.title.split(/\b(instant)\b/i).map((part, index) =>
              index % 2 ? <span key={index}>{part}</span> : part
            ) : content.home.quoteSection.title}
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={split ? { ...homeSectionBodySx, textWrap: "pretty" } : undefined}>
            {content.home.quoteSection.description}
          </Typography>
        </Box>

        <EligibilityFields {...eligibilityPresentation}
          values={eligibilityValues}
          onChange={(next) =>
            setEligibilityValues((prev) => ({ ...prev, ...next }))
          }
          attempted={attempted}
          eligibilityError={eligibilityError}
          idPrefix="home"
        />

        <Button
          variant="outlined"
          size="large"
          sx={split ? { minHeight: 48, py: 1.5, "&:not(.Mui-disabled)": { color: "primary.dark" } } : { py: "16px" }}
          onClick={handleGetEstimate}
          disabled={isLoading}
        >
          {isLoading ? (
            <CircularProgress size={20} color="inherit" />
          ) : (
            requirementText("home.quote-section.action")
          )}
        </Button>
      </Stack>
    </Box>
  );
}

type HomeHeroProps = {
  onExplore?: () => void;
  resumePath?: string;
  description?: string;
  eligibilityPresentation?: EligibilityPresentation;
  content: HomeContent;
  client: ClientConfig;
  effectiveBranding: Branding;
  variant: HomePageVariant;
  isSingleTemplate: boolean;
  showImage?: boolean;
  previewClient?: ClientConfig;
  activeAssociationId?: AssociationId | null;
  animationSx?: { opacity: number; animation: string };
  onApply: () => void;
  onOpenQuote: (eligibility: QuoteCalculatorInitialValues) => void;
};

// Quote-first and Welcome Back retain their paired filled and outlined buttons.
export function HomeHeroActions({ content, onApply, resumePath, photographic = false, welcomeBack = false }:
  Pick<HomeHeroProps, "content" | "onApply"> & { resumePath: string; photographic?: boolean; welcomeBack?: boolean }) {
  const start = (
    <Button size="large" variant={welcomeBack ? "outlined" : "contained"} onClick={onApply}
      disableElevation endIcon={!welcomeBack && <ArrowForwardRoundedIcon />}>
      {content.home.hero.ctaLabel}
    </Button>
  );
  const resume = (
    <Button size="large" variant={welcomeBack ? "contained" : photographic ? "text" : "outlined"}
      color={photographic ? "inherit" : "primary"} component={RouterLink}
      to={resumePath} disableElevation endIcon={(photographic || welcomeBack) && <ArrowForwardRoundedIcon />}>
      {content.home.hero.secondaryCtaLabel}
    </Button>
  );
  return (
    <Stack direction="row" useFlexGap flexWrap="wrap" spacing={photographic ? 0 : 2} sx={photographic ? {
      width: "100%", alignItems: "center", gap: ".375rem clamp(1.25rem, 2.2cqi, 2.625rem)",
      mt: "clamp(1.125rem, 1.8cqi, 2rem)",
      "& .MuiButton-root": {
        maxWidth: "100%", minHeight: 44, lineHeight: 1.4, overflowWrap: "anywhere",
      },
      "& .MuiButton-contained": { px: "clamp(1.25rem, 2cqi, 2rem)", py: 1.75 },
      "& .MuiButton-text": {
        px: 0, "& .MuiButton-endIcon": { mr: 0 },
        "&:hover": { textDecoration: "underline", textUnderlineOffset: ".3em" },
      },
      "& .MuiButton-root:focus-visible": { outline: "2px solid var(--hero-ink)", outlineOffset: 4 },
    } : {
      width: "fit-content", maxWidth: "100%",
      "& .MuiButton-root": {
        flex: "1 0 auto", maxWidth: "100%", overflowWrap: "anywhere",
        px: "clamp(1rem, 8cqi - 1rem, 1.75rem)", py: "1rem", lineHeight: 1.5,
      },
      "& .MuiButton-outlined": { borderColor: "currentColor", py: "calc(1rem - 1px)" },
    }}>
      {welcomeBack ? resume : start}
      {welcomeBack ? start : resume}
    </Stack>
  );
}

export default function HomeHero({ content, effectiveBranding, variant, isSingleTemplate,
  previewClient, showImage = true, animationSx, onApply, onOpenQuote, eligibilityPresentation,
  onExplore, resumePath = "/resume", description }: HomeHeroProps) {
  const welcomeBack = variant === "welcome-back";
  const photographic = usesSplitHero(variant, showImage);
  const quote = variant === "default";
  const hero = content.home.hero;
  const intro = welcomeBack ? requirementText("home.hero.welcome-description")
    : previewClient ? resolveBrandingTemplate(hero.description, previewClient.branding)
    : description ?? resolveBrandingTemplate(hero.description, effectiveBranding);
  const image = showImage && (
    <Box component="img" src={hero.image.src} alt={resolveBrandingTemplate(hero.image.alt, effectiveBranding)}
      sx={{
        display: "block", width: "100%", objectFit: "cover",
        ...(photographic ? {
          position: "absolute", inset: 0, height: "min(100%, max(19.375rem, 95cqi))",
          objectPosition: "50% 32%", maskImage: "linear-gradient(black 52%, transparent)",
          "@container home-hero (min-width: 35rem)": { height: "100%" },
          [SIDE_BY_SIDE]: { maskImage: "none", objectPosition: "56% 18%" },
        } : { maxWidth: 500, height: "auto", borderRadius: 4, mx: { xs: "auto", md: 0 } }),
      }} />
  );

  const photoColors = {
    color: "var(--hero-ink)",
    "& .MuiChip-root": {
      color: "inherit", bgcolor: "rgba(9,15,26,.42)", borderColor: "rgba(250,245,233,.6)",
      "& .MuiChip-icon": { color: "inherit" },
    },
    "& .MuiTypography-body1": {
      color: "inherit",
      "& a": { color: "inherit", textDecoration: "underline", textUnderlineOffset: ".18em" },
    },
  };
  const copy = (
    <Stack className="HomeHero-intro" spacing={photographic ? 0 : 2} sx={{
      minWidth: 0, overflowWrap: "anywhere",
      ...(photographic ? {
        position: "relative", alignItems: "flex-start", justifyContent: "flex-end",
        px: "var(--hero-gutter)", pb: isSingleTemplate ? 0 : "1.125rem",
        pt: isSingleTemplate ? 3 : "clamp(7.25rem, min(48cqi, var(--hero-height) * .35), 17.375rem)",
        ...(!isSingleTemplate && photoColors),
        [SIDE_BY_SIDE]: {
          ...(isSingleTemplate && photoColors),
          py: "clamp(1.5rem, var(--hero-height) * .072, 4.25rem)",
          pr: "2.8cqi",
        },
      } : {
        alignSelf: "start", width: "100%", alignItems: "flex-start", pb: 2,
        containerType: image ? "inline-size" : undefined,
      }),
    }}>
      <HomeTagline label={hero.tagline} />
      <Stack spacing={photographic ? 0 : 1.5} sx={{ width: "100%" }}>
        <Typography variant="h1" sx={photographic ? {
          lineHeight: 1.04, letterSpacing: "-.055em", fontWeight: 650, textWrap: "balance",
          maxWidth: isSingleTemplate ? "21ch" : "16ch",
          mt: "clamp(1rem, 1.4cqi, 1.625rem)", mb: "clamp(.75rem, 1.15cqi, 1.375rem)",
          "&&": {
            fontSize: isSingleTemplate ? "clamp(1.875rem, 8.5cqi, 2.875rem)" : "clamp(2rem, 9.5cqi, 3.375rem)",
            [SIDE_BY_SIDE]: {
              maxWidth: isSingleTemplate ? "23ch" : quote ? "15.5ch" : "19ch",
              fontSize: quote ? "clamp(2.625rem, min(5.1cqi, var(--hero-height) * .092), 5.625rem)"
                : "clamp(2.5rem, min(5cqi, var(--hero-height) * .107), 5rem)",
            },
          },
        } : undefined}>
          {welcomeBack ? requirementText("home.hero.welcome-title") : hero.title}
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={photographic ? {
          maxWidth: isSingleTemplate ? "74ch" : quote ? "62ch" : "65ch",
          textWrap: "pretty", lineHeight: 1.48, letterSpacing: 0,
          [SIDE_BY_SIDE]: { fontSize: "h6.fontSize" },
        } : undefined}>
          <InlineContentLinks text={intro} />
        </Typography>
      </Stack>
      {!isSingleTemplate && (
        <HomeHeroActions content={content} onApply={onApply} resumePath={resumePath}
          photographic={photographic} welcomeBack={welcomeBack} />
      )}
      {!photographic && <UnderwriterCredentials content={content} variant="hero" />}
    </Stack>
  );

  if (!photographic) return (
    <Box className="HomeHero-root" sx={theme => ({
      display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 2.5, alignItems: "start",
      width: "100%", maxWidth: isSingleTemplate ? SINGLE_TEMPLATE_FORM_MAX_WIDTH : undefined,
      mx: isSingleTemplate ? "auto" : undefined,
      ...(image && {
        [isSingleTemplate ? "@media (min-width: 56.25rem)" : theme.breakpoints.up("md")]: {
          gridTemplateColumns: isSingleTemplate ? "repeat(2, minmax(0, 1fr))" : "minmax(0, 450px) minmax(0, 500px)",
          gap: 3.5,
        },
      }),
      ...animationSx,
    })}>
      {copy}
      {image}
    </Box>
  );

  // Cap the preferred height only. Copy and validation feedback can grow the grid row.
  const height = isSingleTemplate ? "min(55svh, 480px)" : quote
    ? "min(100svh - var(--sticky-header-height, 0px) - var(--cookie-notice-height, 0px) - var(--explore-height, 0px), 840px)"
    : "min(75svh, 680px)";
  return (
    <Box className="HomeHero-root" sx={{
      container: "home-hero / inline-size", bgcolor: "background.default",
      "--explore-height": onExplore ? "2.25rem" : "0px", ...animationSx,
    }}>
      <Box sx={{
        "--hero-height": height, "--hero-ink": "#faf5e9",
        "--hero-gutter": "clamp(1.375rem, 3.3cqi, 2.5rem)",
        display: "grid", gridTemplateColumns: "minmax(0, 1fr)",
        ...(quote && { bgcolor: "background.quote" }),
        [SIDE_BY_SIDE]: {
          minHeight: "var(--hero-height)",
          ...(quote && { gridTemplateColumns: "minmax(0, 1fr) max(30%, 20rem)" }),
        },
        "@container home-hero (min-width: 68.75rem)": { "--hero-gutter": "clamp(2.25rem, 5cqi, 6.5rem)" },
      }}>
        <Box sx={{ position: "relative", display: "grid", minWidth: 0 }}>
          <Box sx={{
            position: "absolute", inset: 0, bgcolor: "#151d29",
            display: isSingleTemplate ? "none" : "block", [SIDE_BY_SIDE]: { display: "block" },
            "&::after": {
              content: '""', position: "absolute", inset: 0,
              background: "linear-gradient(0deg, rgba(6,14,26,.62), rgba(6,14,26,.3) 48%, transparent 84%), rgba(9,15,26,.42)",
            },
          }}>
            {image}
          </Box>
          {copy}
        </Box>
        {quote && <HomeQuoteSection split content={content} eligibilityPresentation={eligibilityPresentation} onOpenQuote={onOpenQuote} />}
      </Box>
      {onExplore && (
        <Button fullWidth onClick={onExplore} endIcon={<ExpandMoreRoundedIcon />} sx={theme => ({
          display: "none", [SIDE_BY_SIDE]: { display: "flex" },
          minHeight: "var(--explore-height)", py: .5, borderRadius: 1, fontWeight: 500,
          color: "primary.dark", bgcolor: alpha(theme.palette.primary.main, .08),
          "&:hover, &.Mui-focusVisible": { bgcolor: alpha(theme.palette.primary.main, .16) },
        })}>
          {requirementText("home.hero.explore")}
        </Button>
      )}
    </Box>
  );
}
