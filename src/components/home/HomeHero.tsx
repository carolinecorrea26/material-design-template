import { useState, type MouseEvent } from "react";
import { Box, Button, Chip, CircularProgress, Link, Stack, Typography } from "@mui/material";
import VerifiedUserRoundedIcon from "@mui/icons-material/VerifiedUserRounded";
import { Link as RouterLink } from "react-router-dom";
import EligibilityFields, { validateEligibility, type EligibilityPresentation } from "../forms/EligibilityFields";
import type { QuoteCalculatorInitialValues } from "../../app/workflows/QuoteCalculator";
import type { SiteContent } from "../../content/types";
import type { ClientConfig, HomePageVariant } from "../../config/clients/types";
import type { AssociationId } from "../../data/model";
import { requirementText } from "../../domain/requirementContent";
import { resolveBrandingTemplate } from "../../content";
import { homeQuoteSurfaceSx } from "./homeQuoteSurfaceSx";
import InlineContentLinks from "../content/InlineContentLinks";

const SINGLE_TEMPLATE_FORM_MAX_WIDTH = 800;
type HomeContent = SiteContent;
type Branding = ClientConfig["branding"];

// ── Home page quote card ───────────────────────────────────────────────────
// Collects DOB/ZIP/State and passes them internally to the calculator.
type HomeQuoteSectionProps = {
  onOpenQuote: (eligibility: QuoteCalculatorInitialValues) => void;
  eligibilityPresentation?: EligibilityPresentation;
  content: HomeContent;
};

function HomeQuoteSection({ onOpenQuote, content, eligibilityPresentation }: HomeQuoteSectionProps) {
  const [eligibilityValues, setEligibilityValues] = useState({
    birthday: "",
    zipCode: "",
    state: "",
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
    <Box
      sx={homeQuoteSurfaceSx}
    >
      <Stack spacing={2.25} sx={{ p: { xs: 2.5, sm: 3 } }}>
        <Box>
          <Typography variant="h5" component="h2" paddingBottom={0.5}>
            {content.home.quoteSection.title}
          </Typography>
          <Typography variant="body1" color="text.secondary">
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
          sx={{ py: "16px" }}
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
  paths?: { membership: string; resume: string };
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
  onApply: (event: MouseEvent<HTMLElement>) => void;
  onOpenQuote: (eligibility: QuoteCalculatorInitialValues) => void;
};

// The hero owns its existing pieces; they do not need separate component APIs.
export default function HomeHero({ content, effectiveBranding, variant, isSingleTemplate,
  previewClient, showImage = true, animationSx, onApply, onOpenQuote, eligibilityPresentation, paths = { membership: "/membership", resume: "/resume" }, description }: HomeHeroProps) {
  const showQuoteTool = !isSingleTemplate && variant === "default";
  const showHeroImage = showImage && (variant === "hero-image" || variant === "welcome-back");
  return (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns:
                showQuoteTool || showHeroImage
                  ? { xs: "1fr", md: "minmax(0, 450px) minmax(0, 500px)" }
                  : "1fr",
              gap: { xs: 2.5, md: 3.5 },
              alignItems: "start",
              width: "100%",
              maxWidth: isSingleTemplate
                ? SINGLE_TEMPLATE_FORM_MAX_WIDTH
                : undefined,
              mx: isSingleTemplate ? "auto" : undefined,
              ...animationSx,
            }}
          >
            <Stack
              spacing={2}
              sx={{
                alignSelf: "flex-start",
                width: isSingleTemplate ? "100%" : undefined,
                maxWidth: isSingleTemplate ? "100%" : showQuoteTool || showHeroImage ? 800 : 760,
                justifySelf:
                  showQuoteTool || showHeroImage
                    ? { xs: "center", md: "stretch" }
                    : "center",
                textAlign:
                  showQuoteTool || showHeroImage
                    ? "left"
                    : { xs: "left", md: "center" },
                alignItems:
                  showQuoteTool || showHeroImage
                    ? "flex-start"
                    : { xs: "flex-start", md: "center" },
                px: isSingleTemplate ? 0 : { xs: 1.5, sm: 3, md: 0 },
                pb: 2,
              }}
            >
              <Chip
                icon={
                  <VerifiedUserRoundedIcon
                    sx={{ fontSize: "1rem !important" }}
                  />
                }
                label={resolveBrandingTemplate(content.home.hero.tagline, previewClient?.branding ?? effectiveBranding)}
                variant="outlined"
                sx={{
                  borderColor: "divider",
                  bgcolor: "background.default",
                  height: "auto",
                  py: 0.5,
                  borderRadius: "999px",
                  "& .MuiChip-label": { px: 1.5, py: 0.25, whiteSpace: "normal", overflowWrap: "anywhere" },
                  "& .MuiChip-icon": { color: "primary.main" },
                }}
              />

              <Stack spacing={1.5}>
                <Typography variant="h1" sx={{ overflowWrap: "anywhere" }}>
                  {variant === "welcome-back"
                    ? requirementText("home.hero.welcome-title")
                    : content.home.hero.title}
                </Typography>
                <Typography variant="body1" color="text.secondary" sx={{ maxWidth: "65ch", mx: "auto" }}>
                  <InlineContentLinks text={variant === "welcome-back"
                    ? requirementText("home.hero.welcome-description")
                    : previewClient
                      ? content.home.hero.description
                          .replace(
                            /\{\{clientName\}\}/g,
                            previewClient.branding.name,
                          )
                          .replace(
                            /\{\{clientAcronym\}\}/g,
                            previewClient.branding.acronym,
                          )
                          .replace(
                            /\{\{associationName\}\}/g,
                            previewClient.branding.name,
                          )
                      : description ?? content.home.hero.description.replace(/\{\{(?:clientName|associationName)\}\}/g, effectiveBranding.name).replace(/\{\{clientAcronym\}\}/g, effectiveBranding.acronym ?? effectiveBranding.name)} />
                </Typography>
              </Stack>

              {!isSingleTemplate && (
                <Stack spacing={1.5} alignItems={showQuoteTool || showHeroImage ? "flex-start" : { xs: "flex-start", md: "center" }} sx={{ width: "100%" }}>
                  <Button component={RouterLink}
                    to={paths[variant === "welcome-back" ? "resume" : "membership"]}
                    onClick={variant === "welcome-back" ? undefined : onApply}
                    variant="contained" size="large"
                    sx={{ width: { xs: "100%", sm: "auto" }, maxWidth: "100%", px: 3.5, py: "16px" }}>
                    {variant === "welcome-back" ? requirementText("home.hero.continue-label") : content.home.hero.ctaLabel}
                  </Button>
                  <Typography variant="body2">
                    {requirementText(variant === "welcome-back" ? "home.hero.start-prefix" : "home.hero.resume-prefix")}{" "}
                    <Link component={RouterLink} to={paths[variant === "welcome-back" ? "membership" : "resume"]} onClick={variant === "welcome-back" ? onApply : undefined}>
                      {variant === "welcome-back" ? content.home.hero.ctaLabel : content.home.hero.secondaryCtaLabel}
                    </Link>
                  </Typography>
                </Stack>
              )}

            </Stack>

            {showQuoteTool && (
              <HomeQuoteSection content={content} eligibilityPresentation={eligibilityPresentation}
                onOpenQuote={onOpenQuote}
              />
            )}
            {showHeroImage && (
              <Box
                component="img"
                src={content.home.hero.image.src}
                alt={content.home.hero.image.alt.replace(/\{\{(?:clientName|associationName)\}\}/g, effectiveBranding.name).replace(/\{\{clientAcronym\}\}/g, effectiveBranding.acronym ?? effectiveBranding.name)}
                sx={{
                  display: "block",
                  width: "100%",
                  maxWidth: 500,
                  height: "auto",
                  borderRadius: 4,
                  objectFit: "cover",
                  mx: { xs: "auto", md: 0 },
                }}
              />
            )}
          </Box>
  );
}

