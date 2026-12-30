import AppModal from "../components/layout/AppModal";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { keyframes } from "@mui/material/styles";
import {
  Box,
  Button,
  Stack,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { useSearchParams, useNavigate } from "react-router-dom";
import QuoteCalculator from "../app/workflows/QuoteCalculator";
import type { QuoteCalculatorInitialValues } from "../app/workflows/QuoteCalculator";
import AppDrawer from "../components/layout/AppDrawer";
import HomeHero, { ConfiguredHomeQuoteSection } from "../app/sections/ConfiguredHomeHero";
import { HomeHeroActions } from "../components/home/HomeHero";
import HomeTagline from "../components/home/HomeTagline";
import HomeCoverageSection from "../app/sections/ConfiguredHomeCoverageSection";
import AssociationIntroduction from "../components/home/AssociationIntroduction";
import UnderwriterCredentials from "../components/home/UnderwriterCredentials";
import { usesSplitHero, getApplyingWorksPresentation, showSinglePageArtwork, resolveHomePresentation, resolveHomePageSections } from "../config/homepagePresentation";
import HowApplyingWorksPanel from "../components/home/HowApplyingWorksPanel";
import QuickDecisionDrawerContent, {
  QuickDecisionMark,
} from "../components/content/QuickDecisionExplainer";
import { ApplicationReviewDrawerContent } from "../content/helpContent";
import { buildContentForClientAlias, getContent } from "../content";
import { getActiveClient } from "../config/client/getActiveClient";
import { getPagePath } from "../config/pages";
import type { ClientConfig, HomePageVariant } from "../config/clients/types";
import { getFormTemplate, DEFAULT_TEMPLATE } from "../config/template/resolveTemplate";
import SinglePageApplication from "../app/SinglePageApplication";
import HeroClouds from "../components/home/HeroClouds";
import type { PageId } from "../types";
import { useApplicationForm } from "../app/ApplicationFormContext";
import { useStartApplication } from "../app/useStartApplication";
import { getActiveSite, resolveEffectiveBranding } from "../data";

import { requirementText } from "../domain/requirementContent";
import homePresentation from "../../requirements/global/configurations/settings/presentation.json";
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

export default function Home({
  previewClient,
  previewLibrary,
  previewImage,
  initialFormPageId,
  previewTemplate = DEFAULT_TEMPLATE,
}: {
  previewClient?: ClientConfig;
  previewLibrary?: PrototypeLibrary;
  previewImage?: PrototypeLibrary["content"]["home"]["hero"]["image"];
  initialFormPageId?: PageId;
  previewTemplate?: "single" | "multi";
} = {}) {
  const isPreview = Boolean(previewClient);
  const isSingleTemplate = (isPreview ? previewTemplate : getFormTemplate()) === "single";
  const client = previewClient ?? getActiveClient();
  const { activeAssociationId } = useApplicationForm();
  const startApplication = useStartApplication();
  const effectiveBranding = previewClient
    ? previewClient.branding
    : resolveEffectiveBranding({
        siteId: getActiveSite().id,
        associationId: activeAssociationId,
      });
  const source = previewClient
    ? previewLibrary?.content ?? buildContentForClientAlias(previewClient.id)
    : getContent();
  const content = previewClient && previewImage
    ? { ...source, home: { ...source.home, hero: { ...source.home.hero, image: previewImage } } }
    : source;
  const [searchParams] = useSearchParams();
  const urlVariant = searchParams.get("variant") as HomePageVariant | null;
  const requestedVariant: HomePageVariant =
    !isPreview && urlVariant && VALID_VARIANTS.includes(urlVariant)
      ? urlVariant
      : (client.features?.homePageVariant ?? DEFAULT_VARIANT);
  const library = previewLibrary ?? getPrototypeLibrary();
  const variant = resolveHomePresentation(requestedVariant, library?.site.configuration.ratePresentationPolicies[0]?.value as RatePresentationPolicy | undefined, isSingleTemplate ? 'single' : 'multi');
  const showArtwork = showSinglePageArtwork(isSingleTemplate ? "single" : "multi", client.features);
  const showQuoteFirst = !isSingleTemplate && variant === "quoteFirst";
  const homeSections = resolveHomePageSections(isSingleTemplate ? "single" : "multi", variant, isPreview ? previewLibrary : library);
  const split = usesSplitHero(variant, !initialFormPageId);
  const heroIndex = homeSections.findIndex(section => section.components!.includes("HomeHero"));
  const nextSection = useRef<HTMLDivElement>(null);
  const sections = useRef<HTMLDivElement>(null);
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)", { noSsr: true });

  function explore() {
    const target = nextSection.current;
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth", block: "start" });
  }

  useEffect(() => {
    if (!split || reducedMotion || !sections.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("Home-visible");
          observer.unobserve(entry.target);
        }
      }
    });
    const targets = sections.current.querySelectorAll(".Home-reveal");
    targets.forEach(target => {
      target.classList.add("Home-waiting");
      observer.observe(target);
    });
    return () => {
      observer.disconnect();
      targets.forEach(target => target.classList.remove("Home-waiting", "Home-visible"));
    };
  }, [split, reducedMotion, variant, client.id]);
  const navigate = useNavigate();
  const [landingNoticeOpen, setLandingNoticeOpen] = useState(false);
  const landingNotice = client.features?.homeLandingNotice ? content.home.landingNotice : undefined;
  function enterMembership() {
    if (!isPreview) startApplication();
    navigate(getPagePath("membership"));
  }
  function handleApplyClick() {
    if (landingNotice) setLandingNoticeOpen(true);
    else enterMembership();
  }
  const [activeDrawer, setActiveDrawer] = useState<DrawerId>(null);
  const [quoteDrawerOpen, setQuoteDrawerOpen] = useState(false);
  const [quoteEligibility, setQuoteEligibility] =
    useState<QuoteCalculatorInitialValues | null>(null);

  function openQuote(eligibility: QuoteCalculatorInitialValues) {
    setQuoteEligibility(eligibility);
    setQuoteDrawerOpen(true);
  }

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
              sx={{ width: "100%" }}
            >
              <HomeTagline label={content.home.hero.tagline} quoteFirst />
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

                <ConfiguredHomeQuoteSection content={content} onOpenQuote={openQuote} library={previewLibrary} />
              </Box>
            </Box>

            <Box sx={{ alignSelf: "center", maxWidth: "100%" }}>
              <HomeHeroActions content={content} onApply={handleApplyClick} resumePath={getPagePath("resume")} />
            </Box>
          </Stack>
        ) : (
          <HomeHero
            content={content}
            client={client}
            effectiveBranding={effectiveBranding}
            variant={variant}
            isSingleTemplate={isSingleTemplate}
            showImage={!initialFormPageId}
            previewClient={previewClient}
            library={previewLibrary}
            activeAssociationId={activeAssociationId}
            animationSx={split ? undefined : FADE_IN_SECTION_SX(0)}
            onExplore={split && !isSingleTemplate && heroIndex < homeSections.length - 1 ? explore : undefined}
            onApply={handleApplyClick}
            onOpenQuote={openQuote}
          />
        )}

        {isSingleTemplate && !isPreview && (
          <Box sx={{ ...(!reducedMotion && FADE_IN_SECTION_SX(0.15)), width: "100%", maxWidth: SINGLE_TEMPLATE_FORM_MAX_WIDTH, mx: "auto", alignSelf: "center",
            ...(split && { width: "calc(100% - 2 * clamp(1rem, 5.5cqi, 2.75rem))", mt: "clamp(1.25rem, 3svh, 2rem)" }) }}>
            <SinglePageApplication initialPageId={initialFormPageId} />
          </Box>
        )}
    </>,
    HowApplyingWorksPanel: (<Box sx={split ? undefined : FADE_IN_SECTION_SX(0.15)}>
            <HowApplyingWorksPanel
              variant="page"
              fullWidth={split}
              presentation={getApplyingWorksPresentation(client.features)}
              onOpenApplicationReview={() =>
                setActiveDrawer("application-review")
              }
              onOpenQuickDecision={() => setActiveDrawer("quick-decision")}
            />
          </Box>),
    HomeCoverageSection: (<HomeCoverageSection content={content} sx={split ? { "& > :first-of-type": { textAlign: "center" } } : FADE_IN_SECTION_SX(0.3)} />),
    AssociationIntroduction: content.home.clientSection ? <AssociationIntroduction content={content} effectiveBranding={effectiveBranding} /> : null,
    UnderwriterCredentials: <UnderwriterCredentials content={content} />,
  };
  const renderSectionComponent = (component: string) => {
    if (!Object.hasOwn(sectionViews, component)) throw new Error(`Unsupported Home section component: ${component}`);
    return <Fragment key={component}>{sectionViews[component]}</Fragment>;
  };

  return (
    <Box className={split ? "Home-split" : undefined} sx={{ width: "100%", flex: 1, position: "relative", isolation: "isolate" }}>
      {showArtwork && <HeroClouds />}
      <Stack
        ref={sections}
        spacing={split ? 0 : isSingleTemplate ? 3 : { xs: 12, md: 10 }}
        sx={split ? {
          width: "100%", containerType: "inline-size", pb: 5, pt: showArtwork ? "110px" : 0,
          "& .Home-waiting:not(.Home-visible):not(:focus-within)": { opacity: 0 },
          "& .Home-visible": { animation: `${fadeInUp} .65s ease-out` },
          "& > .Home-contained": {
            width: "min(100% - clamp(2.25rem, 9cqi, 13.25rem), 71rem)",
            mx: "auto", mt: "clamp(3.25rem, 7cqi, 6.875rem)",
          },
        } : {
          position: "relative", width: "100%",
          maxWidth: isSingleTemplate ? SINGLE_TEMPLATE_FORM_MAX_WIDTH : PAGE_MAX_WIDTH,
          mx: "auto", px: { xs: 2, sm: 3, md: 4 },
          pt: showArtwork ? "110px" : { xs: 1.5, md: 3 }, pb: { xs: 4, md: 6 },
        }}
      >
        {isSingleTemplate && landingNotice && <Button variant="outlined" sx={split ? { alignSelf: "center", mt: 2 } : undefined} onClick={() => setLandingNoticeOpen(true)}>{requirementText("home.landing-notice.view", { title: landingNotice.title })}</Button>}
        {homeSections.map((section, index) => {
          const components = section.components!;
          const body = components.length === 1 ? renderSectionComponent(components[0]) : (
            <Stack spacing={2.5} sx={split ? undefined : FADE_IN_SECTION_SX(0.45)}>
              <Box sx={{ display: "grid", gridTemplateColumns: "1fr", gap: { xs: 3, md: 5 }, alignItems: "start" }}>
                {components.map(renderSectionComponent)}
              </Box>
            </Stack>
          );
          if (!split || index === heroIndex) return <Fragment key={section.id}>{body}</Fragment>;
          const steps = components.includes("HowApplyingWorksPanel");
          const destination = index === heroIndex + 1;
          return (
            <Box key={section.id} ref={destination ? nextSection : undefined} tabIndex={destination ? -1 : undefined}
              className={steps ? undefined : "Home-contained Home-reveal"}>
              {body}
            </Box>
          );
        })}
      </Stack>

      {landingNotice && <AppModal open={landingNoticeOpen} onClose={() => setLandingNoticeOpen(false)}
        title={<Typography component="span" variant="h6">{landingNotice.title}</Typography>} titleId="landing-notice-title"
        maxWidth={900} minHeight="auto" fullScreenOnMobile={false} showCloseIcon={false}
        footerActions={<><Button onClick={() => setLandingNoticeOpen(false)}>{requirementText("home.landing-notice.cancel")}</Button><Button variant="contained" onClick={() => { setLandingNoticeOpen(false); if (!isPreview && !isSingleTemplate) enterMembership(); }}>{requirementText("home.landing-notice.continue")}</Button></>}>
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

      {!isSingleTemplate && quoteEligibility && <QuoteCalculator
        open={quoteDrawerOpen}
        onClose={() => setQuoteDrawerOpen(false)}
        initialEligibility={quoteEligibility}
      />}
    </Box>
  );
}
