import type { AppShellVariant } from '../../domain/pages';
import { ComponentContentContext } from "../content/ComponentContentContext";
import { getContent } from "../../content";
import { ClientIconContext } from "../content/ClientIconContext";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from 'react-router-dom';
import { requirementText } from '../../domain/requirementContent';
import AppSnackbar from '../feedback/AppSnackbar';
import { Box } from "@mui/material";
import { getActiveClient } from "../../config/client/getActiveClient";
import CookieDialog from "./CookieDialog";
import DevTools from "../../dev/DevTools";
import AppHeader from "./AppHeader";
import AppBody from "./AppBody";
import AppFooter from "./AppFooter";
import { showSinglePageArtwork } from "../../config/homepagePresentation";
import FormUmbrella from "../home/FormUmbrella";
import { getFormTemplate, layoutForTemplate } from "../../config/template/resolveTemplate";
import ApplicationSessionGuard from '../../app/ApplicationSessionGuard';
import OfflineBanner from '../feedback/OfflineBanner';
import { resolveSiteId } from '../../data/activeSite';
import InactivityHelpChat from './InactivityHelpChat';
import { AssistantPageContext } from '../../app/AssistantPageContext';
import { pageHelpItems } from '../../content/helpContent';
import type { PageId } from '../../types';

/**
 * Controls which chrome elements AppLayout renders:
 *
 * - "applicationForm"  Full chrome: header with hamburger menu + cart icon +
 *   progress bar, footer. Used for all application form pages.
 *
 * - "homepage"  Marketing chrome: header with hamburger menu (no progress bar),
 *   footer. Used for the Home/Landing page.
 *
 * - "advisorLogin" | "advisorSend"  Utility chrome: header with logo only,
 *   no menu, no progress bar. Used for advisor flow pages.
 *
 * - "resumeEmailCode"  Utility chrome: header with logo only, no menu,
 *   no progress bar. Used for the resume magic-link / phone-code pages.
 */
export type { AppShellVariant } from '../../domain/pages';

type AppShellProps = {
  children: ReactNode;
  variant?: AppShellVariant;
  sessionActive?: boolean;
  pageId?: PageId;
};

export default function AppShell({
  children,
  variant = "applicationForm",
  pageId,
  sessionActive = variant === 'applicationForm' || variant === 'homepage' && getFormTemplate() === 'single',
}: AppShellProps) {
  const client = getActiveClient();
  const siteId = resolveSiteId();
  const location = useLocation();
  const navigate = useNavigate();
  const assistantEnabled = client.features?.virtualAssistantEnabled === true;
  const [embedded, setEmbedded] = useState<{ route?: PageId; page: PageId | null }>();
  const reportEmbeddedPage = useCallback((page: PageId | null) => setEmbedded({ route: pageId, page }), [pageId]);
  const helpPage = (embedded?.route === pageId ? embedded?.page : null) ?? pageId;
  const [showResumeLoaded, setShowResumeLoaded] = useState(Boolean((location.state as { resumeLoaded?: boolean } | null)?.resumeLoaded));
  useEffect(() => {
    if (!(location.state as { resumeLoaded?: boolean } | null)?.resumeLoaded) return;
    setShowResumeLoaded(true);
    const state = { ...(location.state as Record<string, unknown>) };
    delete state.resumeLoaded;
    navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true, state: Object.keys(state).length ? state : null });
  }, [location, navigate]);

  const [showCookieBanner, setShowCookieBanner] = useState(() => {
    return localStorage.getItem("cookieConsent") !== "accepted";
  });
  const shell = useRef<HTMLDivElement>(null);
  const cookieBanner = useRef<HTMLDivElement>(null);
  const stickyHeader = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!sessionActive || !("scrollRestoration" in window.history)) return;
    // The loader and the committed route own scrolling during an application transition.
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => { window.history.scrollRestoration = previous; };
  }, [location.key, sessionActive]);

  useLayoutEffect(() => {
    const header = stickyHeader.current;
    const container = shell.current;
    if (!header || !container) return;
    const viewport = document.documentElement;
    const previousPadding = viewport.style.scrollPaddingTop;
    const updateScrollPadding = () => {
      const height = header.offsetHeight;
      container.style.setProperty('--sticky-header-height', `${height}px`);
      viewport.style.scrollPaddingTop = height ? `${height}px` : previousPadding;
    };
    updateScrollPadding();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollPadding) : undefined;
    observer?.observe(header, { box: 'border-box' });
    return () => {
      observer?.disconnect();
      container.style.removeProperty('--sticky-header-height');
      viewport.style.scrollPaddingTop = previousPadding;
    };
  }, []);

  useLayoutEffect(() => {
    const notice = cookieBanner.current;
    const container = shell.current;
    if (!showCookieBanner || !notice || !container) return;
    const viewport = document.documentElement;
    const previousPadding = viewport.style.scrollPaddingBottom;
    const updateCookieHeight = () => {
      const height = `${notice.offsetHeight}px`;
      container.style.setProperty('--cookie-notice-height', height);
      viewport.style.scrollPaddingBottom = height;
    };
    updateCookieHeight();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateCookieHeight) : undefined;
    observer?.observe(notice, { box: 'border-box' });
    window.addEventListener('resize', updateCookieHeight);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateCookieHeight);
      container.style.removeProperty('--cookie-notice-height');
      viewport.style.scrollPaddingBottom = previousPadding;
    };
  }, [showCookieBanner]);

  function handleCloseCookieBanner() {
    localStorage.setItem("cookieConsent", "accepted");
    setShowCookieBanner(false);
  }
  return (
    <ComponentContentContext value={getContent()}><ClientIconContext value={client.branding}><Box
      ref={shell}
      sx={theme => ({
        minHeight: "100vh",
        position: "relative",
        isolation: "isolate",
        display: "flex",
        flexDirection: "column",
        backgroundColor: "background.default",
        paddingBottom: 'var(--cookie-notice-height, 0px)',
        ...(showCookieBanner && { [theme.breakpoints.up('md')]: { '--chat-bottom-gap': '44px' } }),
      })}
    >
      {variant === "homepage" && showSinglePageArtwork(layoutForTemplate(getFormTemplate()), client.features) && <FormUmbrella />}
      <Box ref={stickyHeader} sx={{ position: 'sticky', top: 0, zIndex: theme => theme.zIndex.appBar, flexShrink: 0 }}>
        <OfflineBanner />
        <AppHeader client={client} variant={variant} supportInAssistant={assistantEnabled} />
      </Box>
      <AppBody animateFormTransition={sessionActive && variant === "applicationForm"}>
        <ApplicationSessionGuard active={sessionActive}>
          <AssistantPageContext value={reportEmbeddedPage}>{children}</AssistantPageContext>
        </ApplicationSessionGuard>
      </AppBody>
      <AppFooter client={client} />
      {assistantEnabled && <InactivityHelpChat key={siteId} client={client} inactivitySiteId={siteId}
        pageId={helpPage} pageHelp={helpPage ? pageHelpItems(helpPage) : undefined} />}
      {showCookieBanner && <CookieDialog ref={cookieBanner} onClose={handleCloseCookieBanner} />}
      <DevTools />
      <AppSnackbar open={showResumeLoaded} onClose={() => setShowResumeLoaded(false)} message={requirementText('recovery.resume-loaded')} severity="success" autoHideDuration={4000} />
    </Box></ClientIconContext></ComponentContentContext>
  );
}
