import type { AppShellVariant } from '../../domain/pages';
import { ComponentContentContext } from "../content/ComponentContentContext";
import { getContent } from "../../content";
import { ClientIconContext } from "../content/ClientIconContext";
import { useCallback, useEffect, useState, type ReactNode } from "react";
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
import { getFormTemplate } from "../../config/template/resolveTemplate";
import ApplicationSessionGuard from '../../app/ApplicationSessionGuard';
import OfflineBanner from '../feedback/OfflineBanner';
import { resolveSiteId } from '../../data/activeSite';
import useInactivityHelp from '../../app/useInactivityHelp';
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
  const { openOnInactivity, dismissInactivityHelp } = useInactivityHelp(siteId, assistantEnabled ? client.features?.inactivityHelpMinutes : undefined);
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

  function handleCloseCookieBanner() {
    localStorage.setItem("cookieConsent", "accepted");
    setShowCookieBanner(false);
  }
  const cookieNotice = showCookieBanner && <CookieDialog inline={assistantEnabled} onClose={handleCloseCookieBanner} />;

  return (
    <ComponentContentContext value={getContent()}><ClientIconContext value={client.branding}><Box
      sx={{
        minHeight: "100vh",
        position: "relative",
        isolation: "isolate",
        display: "flex",
        flexDirection: "column",
        backgroundColor: "background.default",
      }}
    >
      <OfflineBanner />
      {variant === "homepage" && showSinglePageArtwork(getFormTemplate(), client.features) && <FormUmbrella />}
      <AppHeader client={client} variant={variant} />
      <AppBody><ApplicationSessionGuard active={sessionActive}><AssistantPageContext value={reportEmbeddedPage}>{children}</AssistantPageContext></ApplicationSessionGuard></AppBody>
      <AppFooter client={client} />
      {assistantEnabled ? <InactivityHelpChat key={siteId} client={client} openOnInactivity={openOnInactivity} onClose={dismissInactivityHelp}
        pageId={helpPage} pageHelp={helpPage ? pageHelpItems(helpPage) : undefined}
        notice={cookieNotice} /> : cookieNotice}
      <DevTools />
      <AppSnackbar open={showResumeLoaded} onClose={() => setShowResumeLoaded(false)} message={requirementText('recovery.resume-loaded')} severity="success" autoHideDuration={4000} />
    </Box></ClientIconContext></ComponentContentContext>
  );
}
