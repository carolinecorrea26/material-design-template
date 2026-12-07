import AppModal from "../components/layout/AppModal";
import { Fragment, useState, type ReactNode, type MouseEvent } from "react";
import { keyframes } from "@mui/material/styles";
import VerifiedUserRoundedIcon from "@mui/icons-material/VerifiedUserRounded";
import {
  Box,
  Button,
  Chip,
  Link,
  Stack,
  Typography,
} from "@mui/material";
import { Link as RouterLink, useSearchParams, useNavigate } from "react-router-dom";
import QuoteCalculator from "../app/workflows/QuoteCalculator";
import type { QuoteCalculatorInitialValues } from "../app/workflows/QuoteCalculator";
import AppDrawer from "../components/layout/AppDrawer";
import HomeHero from "../components/home/HomeHero";
import HomeCoverageSection from "../components/home/HomeCoverageSection";
import { quoteEligibilityPresentation } from "../app/workflows/quoteEligibilityPresentation";
import AssociationIntroduction from "../components/home/AssociationIntroduction";
import UnderwriterCredentials from "../components/home/UnderwriterCredentials";
import { getApplyingWorksPresentation, showSinglePageArtwork, resolveHomePresentation, resolveHomePageSections } from "../config/homepagePresentation";
import HowApplyingWorksPanel from "../components/home/HowApplyingWorksPanel";
import QuickDecisionDrawerContent, {
  QuickDecisionMark,
} from "../components/content/QuickDecisionExplainer";
import { ApplicationReviewDrawerContent } from "../content/helpContent";
import { getContent, resolveBrandingTemplate, resolveTemplate } from "../content";
import { getActiveClient } from "../config/client/getActiveClient";
import { getActiveClientCoverages } from "../config/client/getActiveClientCoverages";
import { activeFeaturedProduct } from "../config/client/coverageProductScope";
import { getPagePath } from "../config/pages";
import type { ClientFeatures, HomePageVariant } from "../config/clients/types";
import { getFormTemplate } from "../config/template/resolveTemplate";
import SinglePageApplication from "../app/SinglePageApplication";
import HeroClouds from "../components/home/HeroClouds";
import type { PageId } from "../types";
import { useApplicationForm } from "../app/ApplicationFormContext";
import { useStartApplication } from "../app/useStartApplication";
import { getActiveSite, resolveEffectiveBranding } from "../data";

import { requirementText } from "../domain/requirementContent";
import homePresentation from "../../requirements/global/configurations/presentation.json";
import { getPrototypeLibrary, type PrototypeLibrary } from "../domain/prototypeLibrary";
import type { RatePresentationPolicy } from "../domain/ratePresentation";
import { homeQuoteSurfaceSx } from "../components/home/homeQuoteSurfaceSx";
import { requirementUrlValues } from '../domain/requirementUrlParameters';

type DrawerId = "application-review" | "quick-decision" | null;
const PAGE_MAX_WIDTH = 1200;
const QUOTE_FIRST_MAX_WIDTH = 1040;
const SINGLE_TEMPLATE_FORM_MAX_WIDTH = 800;

const fadeInUp = keyframes`
  from {
    opacity: 0;
    transform: translateY(24px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

const FADE_IN_SECTION_SX = (delay: number) => ({
  opacity: 0,
  animation: `${fadeInUp} 0.7s ease-out ${delay}s forwards`,
});



const HOME_VARIANTS = homePresentation.configurations.find(configuration => configuration.id === "home-variant")!;
const VALID_VARIANTS = requirementUrlValues('variant');
const DEFAULT_VARIANT = HOME_VARIANTS.default as HomePageVariant;

type HomePreview = {
  library: PrototypeLibrary;
  template: "single" | "multi";
  features: Pick<ClientFeatures, "homePageVariant" | "applyingStepsPresentation" | "singlePageArtwork">;
};

export default function Home({
  preview,
  initialFormPageId,
}: { preview?: HomePreview; initialFormPageId?: PageId } = {}) {
  const isPreview = Boolean(preview);
  const previewLibrary = preview?.library;
  const library = previewLibrary ?? getPrototypeLibrary();
  const isSingleTemplate = (preview?.template ?? getFormTemplate()) === "single";
  const client = previewLibrary?.client ?? getActiveClient();
  const features = preview ? { ...client.features, ...preview.features } : client.features;
  const { activeAssociationId } = useApplicationForm();
  const startApplication = useStartApplication();
  const effectiveBranding = previewLibrary
    ? previewLibrary.client.branding
    : resolveEffectiveBranding({
        siteId: getActiveSite().id,
        associationId: activeAssociationId,
      });
  const content = previewLibrary?.content ?? getContent();
  const paths = isPreview ? { membership: "#", resume: "#" } : { membership: getPagePath("membership"), resume: getPagePath("resume") };
  const [searchParams] = useSearchParams();
  const urlVariant = searchParams.get("variant") as HomePageVariant | null;
  const requestedVariant: HomePageVariant =
    !isPreview && urlVariant && VALID_VARIANTS.includes(urlVariant)
      ? urlVariant
      : (features?.homePageVariant ?? DEFAULT_VARIANT);
  const variant = resolveHomePresentation(requestedVariant, library?.site.configuration.ratePresentationPolicies[0]?.value as RatePresentationPolicy | undefined, isSingleTemplate ? 'single' : 'multi');
  const showArtwork = showSinglePageArtwork(isSingleTemplate ? "single" : "multi", features);
  const showQuoteFirst = !isSingleTemplate && variant === "quoteFirst";
  const homeSections = resolveHomePageSections(isSingleTemplate ? "single" : "multi", variant, library);
  const navigate = useNavigate();
  const [landingNoticeOpen, setLandingNoticeOpen] = useState(false);
  const landingNotice = features?.homeLandingNotice ? content.home.landingNotice : undefined;
  function handleResumeClick(event: MouseEvent<HTMLElement>) {
    if (isPreview) event.preventDefault();
  }
  function handleApplyClick(event: MouseEvent<HTMLElement>) {
    if (isPreview) event.preventDefault();
    if (!landingNotice) { if (!isPreview) startApplication(); return; }
    event.preventDefault(); setLandingNoticeOpen(true);
  }
  const [activeDrawer, setActiveDrawer] = useState<DrawerId>(null);
  const [quoteDrawerOpen, setQuoteDrawerOpen] = useState(false);
  const [quoteEligibility, setQuoteEligibility] =
    useState<QuoteCalculatorInitialValues | null>(null);

  const DRAWER_CONFIG: Record<Exclude<DrawerId, null>, { title: ReactNode }> = {
    "application-review": {
      title: content.help.applicationReview.title,
    },
    "quick-decision": {
      title: (
        <>
          {content.help.quickDecision.titlePrefix} <QuickDecisionMark />?
        </>
      ),
    },
  };

  const drawerTitle =
    activeDrawer != null ? DRAWER_CONFIG[activeDrawer].title : "";

  const sectionViews: Record<string, ReactNode> = {
    HomeHero: <>
{showQuoteFirst ? (
          <Stack
            spacing={{ xs: 3, md: 4 }}
            sx={{
              width: "100%",
              maxWidth: QUOTE_FIRST_MAX_WIDTH,
              alignSelf: "center",
              ...FADE_IN_SECTION_SX(0),
            }}
          >
            <Stack
              spacing={1.5}
              alignItems="center"
              textAlign="center"
              sx={{ maxWidth: 760, width: "100%", alignSelf: "center" }}
            >
              <Chip
                icon={
                  <VerifiedUserRoundedIcon
                    sx={{ fontSize: "1rem !important" }}
                  />
                }
                label={resolveBrandingTemplate(content.home.hero.tagline, effectiveBranding)}
                variant="outlined"
                sx={{
                  borderColor: "divider",
                  bgcolor: "background.default",
                  borderRadius: "999px",
                  height: "auto",
                  "& .MuiChip-label": { py: 0.5, whiteSpace: "normal", overflowWrap: "anywhere" },
                  "& .MuiChip-icon": { color: "primary.main" },
                }}
              />
              <Typography variant="h1" sx={{ overflowWrap: "anywhere" }}>
                {requirementText("home.quote-first.title")}
              </Typography>
              <Typography variant="body1" color="text.secondary" sx={{ maxWidth: "65ch" }}>
                {requirementText("home.quote-first.description", { clientAcronym: client.branding.acronym ?? "" })}
              </Typography>
            </Stack>

            <Box
              sx={theme => ({
                ...homeQuoteSurfaceSx(theme),
                p: { xs: 2, sm: 3.5, md: 4 },
              })}
            >
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "minmax(0, 1fr)",
                    md: "minmax(280px, 0.72fr) minmax(0, 1.28fr)",
                  },
                  gap: { xs: 0, md: 3 },
                  alignItems: "stretch",
                }}
              >
                <Box
                  aria-hidden="true"
                  sx={{
                    display: { xs: "none", md: "block" },
                    position: "relative",
                    height: 560,
                    alignSelf: "start",
                    overflow: "hidden",
                    borderRadius: 3,
                    bgcolor: "grey.100",
                  }}
                >
                  <Box
                    component="img"
                    src="/quote.jpg"
                    alt=""
                    sx={{
                      position: "absolute",
                      inset: 0,
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      objectPosition: "center",
                    }}
                  />
                </Box>

                <QuoteCalculator
                  open
                  previewLibrary={previewLibrary}
                  onClose={() => undefined}
                  collectEligibility
                  displayMode="inline"
                />
              </Box>
            </Box>

            <Stack spacing={1.5} alignItems="center">
              <Button component={RouterLink} to={paths.membership} onClick={handleApplyClick} variant="contained" size="large">
                {content.home.hero.ctaLabel}
              </Button>
              <Typography variant="body2">{requirementText("home.hero.resume-prefix")}{" "}
                <Link component={RouterLink} to={paths.resume} onClick={handleResumeClick}>{content.home.hero.secondaryCtaLabel}</Link>
              </Typography>
            </Stack>
          </Stack>
        ) : (
          <HomeHero
            content={content}
            effectiveBranding={effectiveBranding}
            variant={variant}
            isSingleTemplate={isSingleTemplate}
            showImage={!initialFormPageId}
            paths={paths}
            description={isPreview ? undefined : resolveTemplate(content.home.hero.description, activeAssociationId)}
            eligibilityPresentation={quoteEligibilityPresentation(library)}
            animationSx={FADE_IN_SECTION_SX(0)}
            onApply={handleApplyClick}
            onResume={handleResumeClick}
            onOpenQuote={(eligibility) => {
              setQuoteEligibility(eligibility);
              setQuoteDrawerOpen(true);
            }}
          />
        )}

        {isSingleTemplate && !isPreview && (
          <Box sx={{ ...FADE_IN_SECTION_SX(0.15), width: "100%", maxWidth: SINGLE_TEMPLATE_FORM_MAX_WIDTH, mx: "auto", alignSelf: "center" }}>
            <SinglePageApplication initialPageId={initialFormPageId} />
          </Box>
        )}
    </>,
    HowApplyingWorksPanel: (<Box sx={FADE_IN_SECTION_SX(0.15)}>
            <HowApplyingWorksPanel
              variant="page"
              presentation={getApplyingWorksPresentation(features)}
              onOpenApplicationReview={() =>
                setActiveDrawer("application-review")
              }
              onOpenQuickDecision={() => setActiveDrawer("quick-decision")}
            />
          </Box>),
    HomeCoverageSection: (<HomeCoverageSection content={content} branding={client.branding} sx={FADE_IN_SECTION_SX(0.3)} coverageOptions={{
      coverages: previewLibrary?.products ?? getActiveClientCoverages(),
      coverageConfig: client.coverages,
      featuredProduct: isPreview ? null : activeFeaturedProduct(getActiveSite().id),
    }} />),
    AssociationIntroduction: content.home.clientSection ? <AssociationIntroduction content={content} effectiveBranding={effectiveBranding} /> : null,
    UnderwriterCredentials: <UnderwriterCredentials content={content} />,
  };
  const renderSectionComponent = (component: string) => {
    if (!Object.hasOwn(sectionViews, component)) throw new Error(`Unsupported Home section component: ${component}`);
    return <Fragment key={component}>{sectionViews[component]}</Fragment>;
  };

  return (
    <Box sx={{ width: "100%", flex: 1, position: "relative", isolation: "isolate" }}>
      {showArtwork && <HeroClouds />}
      <Stack
        spacing={isSingleTemplate ? 3 : { xs: 12, md: 10 }}
        sx={{
          position: "relative",
          width: "100%",
          maxWidth: isSingleTemplate
            ? SINGLE_TEMPLATE_FORM_MAX_WIDTH
            : PAGE_MAX_WIDTH,
          mx: "auto",
          px: { xs: 2, sm: 3, md: 4 },
          pt: showArtwork ? "110px" : { xs: 1.5, md: 3 },
          pb: { xs: 4, md: 6 },
        }}
      >
        {isSingleTemplate && landingNotice && <Button variant="outlined" onClick={() => setLandingNoticeOpen(true)}>{requirementText("home.landing-notice.view", { title: landingNotice.title })}</Button>}
        {homeSections.map(section => section.components!.length === 1
          ? <Fragment key={section.id}>{renderSectionComponent(section.components![0])}</Fragment>
          : <Stack key={section.id} spacing={2.5} sx={FADE_IN_SECTION_SX(0.45)}>
              <Box sx={{ display: "grid", gridTemplateColumns: "1fr", gap: { xs: 3, md: 5 }, alignItems: "start" }}>
                {section.components!.map(renderSectionComponent)}
              </Box>
            </Stack>)}
      </Stack>

      {landingNotice && <AppModal open={landingNoticeOpen} onClose={() => setLandingNoticeOpen(false)}
        title={<Typography component="span" variant="h6">{landingNotice.title}</Typography>} titleId="landing-notice-title"
        maxWidth={900} minHeight="auto" fullScreenOnMobile={false} showCloseIcon={false}
        footerActions={<><Button onClick={() => setLandingNoticeOpen(false)}>{requirementText("home.landing-notice.cancel")}</Button><Button variant="contained" onClick={() => { setLandingNoticeOpen(false); if (!isPreview && !isSingleTemplate) { startApplication(); navigate(getPagePath("membership")); } }}>{requirementText("home.landing-notice.continue")}</Button></>}>
        <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>{landingNotice.text}</Typography>
      </AppModal>}
      <AppDrawer
        open={activeDrawer !== null}
        title={drawerTitle}
        onClose={() => setActiveDrawer(null)}
      >
        {activeDrawer === "application-review" ? (
          <ApplicationReviewDrawerContent />
        ) : (
          <QuickDecisionDrawerContent />
        )}
      </AppDrawer>

      {(quoteDrawerOpen || !isPreview) && <QuoteCalculator
        open={quoteDrawerOpen}
        previewLibrary={previewLibrary}
        onClose={() => setQuoteDrawerOpen(false)}
        collectEligibility={false}
        initialEligibility={quoteEligibility ?? undefined}
      />}
    </Box>
  );
}
