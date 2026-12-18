import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import HelpRoundedIcon from '@mui/icons-material/HelpRounded';
import { Box, Button, Grow, IconButton, Paper, Stack, Typography, useMediaQuery } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { visuallyHidden } from '@mui/utils';
import { useCallback, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getActiveClientCoverages } from '../../config/client/getActiveClientCoverages';
import type { ClientConfig } from '../../config/clients/types';
import { supportAvailability } from '../../data/supportHours';
import { useInterfaceText } from '../content/useInterfaceText';
import AssociationContactDetails from './AssociationContactDetails';
import { PageBackButton } from './PageTitle';
import PageHelpChips, { type PageHelpItem } from '../content/PageHelpChips';
import { AssistantCoverageGuide, AssistantEligibilityGuide } from './AssistantCoverageTopics';
import AssistantSiteHelp from './AssistantSiteHelp';
import { DrawerNavigation, type DrawerView } from './DrawerNavigation';
import useInactivityHelp from '../../app/useInactivityHelp';

const chatTopics = ['coverage', 'eligibility', 'site-help', 'support'] as const;
type Topic = typeof chatTopics[number];
const coveragePageHelpId = 'coverage-options-available';
const noPageHelp: PageHelpItem[] = [];
const chatBottom = 'max(calc(var(--cookie-notice-height, 0px) + var(--chat-bottom-gap, 16px)), env(safe-area-inset-bottom, 0px))';
const chatTop = 'calc(var(--sticky-header-height, 0px) + 12px)';

export default function InactivityHelpChat({ client, inactivitySiteId, openOnInactivity = false, onClose, pageId, pageHelp = noPageHelp }: {
  client: ClientConfig;
  inactivitySiteId?: string;
  openOnInactivity?: boolean;
  onClose?: () => void;
  pageId?: string;
  pageHelp?: PageHelpItem[];
}) {
  const text = useInterfaceText();
  const inactivity = useInactivityHelp(inactivitySiteId, client.features?.inactivityHelpSeconds);
  const openedAutomatically = openOnInactivity || inactivity.openOnInactivity;
  const [manualOpen, setManualOpen] = useState<boolean>();
  const [topic, setTopic] = useState<Topic | null>(null);
  const [pageTopic, setPageTopic] = useState<{ pageId?: string; id: string } | null>(null);
  const [nestedViews, setNestedViews] = useState<Array<DrawerView & { trigger: HTMLElement | null }>>([]);
  const activePageTopic = pageTopic?.pageId === pageId && pageTopic ? pageHelp.find(item => item.id === pageTopic.id) : undefined;
  const nested = activePageTopic ? nestedViews.at(-1) : undefined;
  const showDetails = Boolean(topic || activePageTopic);
  const hasCoveragePageHelp = pageHelp.some(item => item.id === coveragePageHelpId);
  const open = manualOpen ?? openedAutomatically;
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const { phoneHours } = client.support;
  const subscribeToSupportHours = useCallback((update: () => void) => {
    if (!phoneHours || !open) return () => {};
    const interval = window.setInterval(update, 15_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', update);
    };
  }, [open, phoneHours]);
  const availability = useSyncExternalStore(subscribeToSupportHours,
    () => phoneHours ? supportAvailability(phoneHours, new Date(Date.now())) : undefined,
    () => undefined,
  );
  const panelId = useId();
  const titleId = useId();
  const launcher = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const panelBody = useRef<HTMLDivElement>(null);
  const topicTrigger = useRef<HTMLElement>(null);
  const nestedBackTarget = useRef<HTMLElement>(null);

  function showTopic(next: Topic, trigger: HTMLElement) {
    topicTrigger.current = trigger;
    setTopic(next);
  }

  function close() {
    launcher.current?.focus();
    topicTrigger.current = null;
    setManualOpen(false);
    inactivity.dismissInactivityHelp();
    onClose?.();
  }

  function openPanel() {
    if (panelBody.current) panelBody.current.scrollTop = 0;
    setTopic(null);
    setPageTopic(null);
    setNestedViews([]);
    setManualOpen(true);
  }

  function openNested(view: DrawerView) {
    const active = document.activeElement;
    setNestedViews(previous => [...previous, { ...view, trigger: active instanceof HTMLElement ? active : null }]);
  }

  function goBack() {
    if (nested) {
      nestedBackTarget.current = nested.trigger;
      setNestedViews(previous => previous.slice(0, -1));
    } else {
      setTopic(null);
      setPageTopic(null);
    }
  }

  useLayoutEffect(() => {
    if (nestedBackTarget.current?.isConnected) nestedBackTarget.current.focus();
    else if (showDetails) heading.current?.focus();
    else if (topicTrigger.current?.isConnected) {
      topicTrigger.current.focus();
    }
    if (!showDetails) topicTrigger.current = null;
    nestedBackTarget.current = null;
  }, [showDetails, nested]);

  if (pageTopic && pageTopic.pageId !== pageId) {
    setPageTopic(null);
    setNestedViews([]);
  }
  const products = topic === 'coverage' || topic === 'eligibility' ? getActiveClientCoverages() : [];

  return (
    <Stack spacing={1.5} useFlexGap alignItems="flex-end"
      onKeyDown={event => {
        if (!open || event.key !== 'Escape') return;
        event.stopPropagation();
        close();
      }}
      sx={{
        position: 'fixed', zIndex: theme => theme.zIndex.speedDial,
        left: { xs: 12, sm: 24 }, right: { xs: 12, sm: 24 },
        bottom: chatBottom,
        maxHeight: `calc(100dvh - ${chatBottom} - ${chatTop})`,
        pointerEvents: 'none',
      }}>
      <Typography role="status" sx={visuallyHidden}>{manualOpen === undefined && openedAutomatically ? text('inactivity-help-prompt') : ''}</Typography>
      <IconButton
        ref={launcher}
        aria-label={text(open ? 'inactivity-help-close' : 'inactivity-help-open')}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={open ? close : openPanel}
        sx={{
          width: 52, height: 52, bgcolor: 'primary.main', color: 'primary.contrastText', boxShadow: 5,
          '&:hover, &.Mui-focusVisible': { bgcolor: 'primary.dark' },
          order: 2, flexShrink: 0, pointerEvents: 'auto',
        }}
      >
        <HelpRoundedIcon fontSize="large" />
      </IconButton>
      <Grow in={open} timeout={reduceMotion ? 0 : { enter: 225, exit: 160 }} mountOnEnter unmountOnExit>
        <Paper
          component="aside"
          id={panelId}
          aria-labelledby={titleId}
          aria-hidden={!open || undefined}
          inert={!open || undefined}
          elevation={8}
          sx={{
            width: 560, maxWidth: '100%', height: '36rem',
            maxHeight: `calc(100dvh - ${chatBottom} - ${chatTop} - 64px)`,
            display: 'flex', flexDirection: 'column', minHeight: 0,
            border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden',
            pointerEvents: open ? 'auto' : 'none', transformOrigin: 'right bottom',
          }}
        >
          <Typography id={titleId} component="h2" sx={visuallyHidden}>
            {text('inactivity-help-title')}
          </Typography>
          <Stack component="header" direction="row" alignItems="flex-start" spacing={1} useFlexGap sx={theme => ({
            pl: 2, pr: 1, py: 1, flexShrink: 0,
            bgcolor: 'primary.dark', color: theme.palette.getContrastText(theme.palette.primary.dark),
          })}>
            {phoneHours && (
              <Stack direction="row" alignItems="baseline" spacing={1.25} useFlexGap sx={{ flex: 1, minWidth: 0, py: 0.75 }}>
                {availability && (
                  <Stack direction="row" alignItems="center" spacing={0.75} sx={{
                    flexShrink: 0, position: 'relative',
                    '&::after': {
                      content: '""', position: 'absolute', insetInlineEnd: '-5.5px',
                      top: '50%', transform: 'translateY(-50%)',
                      width: '1px', height: 12, bgcolor: 'currentColor', opacity: 0.3,
                    },
                  }}>
                    <Box component="span" aria-hidden="true" sx={theme => ({
                      width: 9, height: 9, flexShrink: 0, borderRadius: '50%',
                      bgcolor: availability === 'open' ? 'success.light' : 'error.light',
                      boxShadow: availability === 'open' ? `0 0 7px 2px ${alpha(theme.palette.success.light, 0.65)}` : undefined,
                    })} />
                    <Typography variant="body2" fontWeight={700} sx={{ alignSelf: 'baseline', whiteSpace: 'nowrap' }}>
                      {text(`assistant-support-${availability}`)}
                    </Typography>
                  </Stack>
                )}
                <Typography variant="body2" fontWeight="fontWeightRegular" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{phoneHours}</Typography>
              </Stack>
            )}
            <IconButton aria-label={text('inactivity-help-close')} color="inherit" onClick={close}
              sx={{ width: 36, height: 36, flexShrink: 0, marginInlineStart: 'auto' }}>
              <CloseRoundedIcon />
            </IconButton>
          </Stack>
          <Box ref={panelBody} sx={{ overflowY: 'auto', flex: 1, bgcolor: 'background.default' }}>
            <AssociationContactDetails client={client} variant="assistant-summary" />
            <Box sx={{ p: 2 }}>
              <div hidden={showDetails}>
                <Typography variant="body2" sx={{
                  width: 'fit-content', maxWidth: '100%', bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 2, px: 1.75, py: 1,
                }}>
                  {text('inactivity-help-prompt')}
                </Typography>
                <Stack role="group" aria-label={text('assistant-page-topics')} spacing={1.25} alignItems="flex-end" sx={{
                  mt: 3.25,
                  '& .MuiButton-root': { borderRadius: 999, maxWidth: '100%', px: 2, py: 0.75, overflowWrap: 'anywhere' },
                }}>
                  <PageHelpChips items={pageHelp} presentation="chat" onSelect={(id, event) => {
                    if (id === coveragePageHelpId) {
                      showTopic('coverage', event.currentTarget);
                      return;
                    }
                    topicTrigger.current = event.currentTarget;
                    setPageTopic({ pageId, id });
                  }} />
                  {(hasCoveragePageHelp ? chatTopics.slice(1) : chatTopics).map(next => (
                    <Button key={next} variant="contained" disableElevation onClick={event => showTopic(next, event.currentTarget)}>
                      {text(`inactivity-help-${next}`)}
                    </Button>
                  ))}
                </Stack>
              </div>
              {showDetails && (
                <Stack direction="row" spacing={0.75} alignItems="center" sx={{
                  position: 'sticky', top: 0, zIndex: 1, mb: 1.5, bgcolor: 'background.default',
                  '& .MuiIconButton-root': { color: 'text.secondary' },
                }}>
                  <PageBackButton onBack={goBack} />
                  <Typography ref={heading} component="h3" variant="subtitle1" fontWeight={700} tabIndex={-1}>
                    {nested?.title ?? activePageTopic?.title ?? (topic && text(`inactivity-help-${topic}`))}
                  </Typography>
                </Stack>
              )}
              {activePageTopic && (
                <DrawerNavigation value={openNested}>
                  <div hidden={Boolean(nested)}>{activePageTopic.content}</div>
                  {nestedViews.map((view, index) => <div key={index} hidden={view !== nested}>{view.content}</div>)}
                </DrawerNavigation>
              )}
              {topic === 'coverage' && <AssistantCoverageGuide products={products} client={client} />}
              {topic === 'eligibility' && <AssistantEligibilityGuide products={products} client={client} />}
              {topic === 'site-help' && <AssistantSiteHelp onResume={close} />}
              {topic === 'support' && <AssociationContactDetails client={client} variant="assistant-topic" />}
            </Box>
          </Box>
        </Paper>
      </Grow>
    </Stack>
  );
}
