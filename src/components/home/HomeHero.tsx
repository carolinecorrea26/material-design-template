import { useState } from "react";
import { Box, Button, CircularProgress, Link, Stack, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import EligibilityFields, { validateEligibility, type EligibilityPresentation } from "../forms/EligibilityFields";
import type { QuoteCalculatorInitialValues } from "../../app/workflows/QuoteCalculator";
import type { SiteContent } from "../../content/types";
import type { ClientConfig, HomePageVariant } from "../../config/clients/types";
import type { AssociationId } from "../../data/model";
import { requirementText } from "../../domain/requirementContent";
import { homeQuoteSurfaceSx } from "./homeQuoteSurfaceSx";
import HomeTagline from "./HomeTagline";
import InlineContentLinks from "../content/InlineContentLinks";

const SINGLE_TEMPLATE_FORM_MAX_WIDTH = 800;
const primaryActionProps = {
  variant: "contained",
  size: "large",
  sx: { width: { xs: "100%", sm: "auto" }, maxWidth: "100%", px: 3.5, py: "16px" },
} as const;
type HomeContent = SiteContent;
type Branding = ClientConfig["branding"];

// ── Home page quote card ───────────────────────────────────────────────────
// Collects DOB/ZIP/State and passes them internally to the calculator.
type HomeQuoteSectionProps = {
  onOpenQuote: (eligibility: QuoteCalculatorInitialValues) => void;
  eligibilityPresentation?: EligibilityPresentation;
  content: HomeContent;
};

export function HomeQuoteSection({ onOpenQuote, content, eligibilityPresentation }: HomeQuoteSectionProps) {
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

// The hero owns its existing pieces; they do not need separate component APIs.
export default function HomeHero({ content, effectiveBranding, variant, isSingleTemplate,
  previewClient, showImage = true, animationSx, onApply, onOpenQuote, eligibilityPresentation, resumePath = "/resume", description }: HomeHeroProps) {
  const welcomeBack = variant === "welcome-back";
  const showQuoteTool = !isSingleTemplate && variant === "default";
  const showHeroImage = showImage && (variant === "hero-image" || variant === "welcome-back");
  const splitLayout = showQuoteTool || showHeroImage;
  return (
          <Box
            sx={theme => ({
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr)",
              gap: 2.5,
              ...(splitLayout && {
                // The single-page form theme shifts md to keep its fields stacked.
                [isSingleTemplate ? "@media (min-width: 56.25rem)" : theme.breakpoints.up("md")]: {
                  gridTemplateColumns: isSingleTemplate
                    ? "repeat(2, minmax(0, 1fr))"
                    : "minmax(0, 450px) minmax(0, 500px)",
                  gap: 3.5,
                },
              }),
              alignItems: "start",
              width: "100%",
              maxWidth: isSingleTemplate
                ? SINGLE_TEMPLATE_FORM_MAX_WIDTH
                : undefined,
              mx: isSingleTemplate ? "auto" : undefined,
              ...animationSx,
            })}
          >
            <Stack
              spacing={2}
              sx={{
                alignSelf: "flex-start",
                width: isSingleTemplate || splitLayout ? "100%" : undefined,
                maxWidth: isSingleTemplate || splitLayout ? undefined : 760,
                justifySelf: splitLayout ? "stretch" : "center",
                textAlign:
                  splitLayout
                    ? "left"
                    : { xs: "left", md: "center" },
                alignItems:
                  splitLayout
                    ? "flex-start"
                    : { xs: "flex-start", md: "center" },
                px: isSingleTemplate || splitLayout ? 0 : { xs: 1.5, sm: 3, md: 0 },
                pb: 2,
              }}
            >
              <HomeTagline label={content.home.hero.tagline} />

              <Stack spacing={1.5} sx={{ width: splitLayout ? "100%" : undefined }}>
                <Typography variant="h1" sx={{ overflowWrap: "anywhere" }}>
                  {variant === "welcome-back"
                    ? requirementText("home.hero.welcome-title")
                    : content.home.hero.title}
                </Typography>
                <Typography variant="body1" color="text.secondary" sx={splitLayout ? undefined : { maxWidth: "65ch", mx: "auto" }}>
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
                <Stack spacing={1.5} alignItems={splitLayout ? "flex-start" : { xs: "flex-start", md: "center" }} sx={{ width: "100%" }}>
                  {welcomeBack
                    ? <Button component={RouterLink} to={resumePath} {...primaryActionProps}>{requirementText("home.hero.continue-label")}</Button>
                    : <Button onClick={onApply} {...primaryActionProps}>{content.home.hero.ctaLabel}</Button>}
                  <Typography variant="body2">
                    {requirementText(welcomeBack ? "home.hero.start-prefix" : "home.hero.resume-prefix")}{" "}
                    {welcomeBack
                      ? <Link component="button" type="button" variant="inherit" onClick={onApply}>{content.home.hero.ctaLabel}</Link>
                      : <Link component={RouterLink} to={resumePath}>{content.home.hero.secondaryCtaLabel}</Link>}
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

