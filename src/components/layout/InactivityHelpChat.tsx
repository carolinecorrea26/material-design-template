import SupportAgentIcon from '@mui/icons-material/SupportAgentRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { Box, Button, IconButton, Paper, Stack, Typography } from '@mui/material';
import { visuallyHidden } from '@mui/utils';
import { useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { getActiveClientCoverages } from '../../config/client/getActiveClientCoverages';
import type { ClientConfig } from '../../config/clients/types';
import { useInterfaceText } from '../content/useInterfaceText';
import AssociationContactDetails from './AssociationContactDetails';
import { PageBackButton } from './PageTitle';
import PageHelpChips, { type PageHelpItem } from '../content/PageHelpChips';
import { AssistantCoverageGuide, AssistantEligibilityGuide } from './AssistantCoverageTopics';
import { DrawerNavigation, type DrawerView } from './DrawerNavigation';

type Topic = 'coverage' | 'eligibility' | 'support';
const noPageHelp: PageHelpItem[] = [];

export default function InactivityHelpChat({ client, openOnInactivity = false, onClose, notice, pageId, pageHelp = noPageHelp }: {
  client: ClientConfig;
  openOnInactivity?: boolean;
  onClose?: () => void;
  notice?: ReactNode;
  pageId?: string;
  pageHelp?: PageHelpItem[];
}) {
  const text = useInterfaceText();
  const [manualOpen, setManualOpen] = useState<boolean>();
  const [topic, setTopic] = useState<Topic | null>(null);
  const [pageTopic, setPageTopic] = useState<{ pageId?: string; id: string } | null>(null);
  const [nestedViews, setNestedViews] = useState<Array<DrawerView & { trigger: HTMLElement | null }>>([]);
  const activePageTopic = pageTopic?.pageId === pageId && pageTopic ? pageHelp.find(item => item.id === pageTopic.id) : undefined;
  const nested = activePageTopic ? nestedViews.at(-1) : undefined;
  const showDetails = Boolean(topic || activePageTopic);
  const open = manualOpen ?? openOnInactivity;
  const panelId = useId();
  const titleId = useId();
  const launcher = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLElement>(null);
  const topicTrigger = useRef<HTMLElement>(null);
  const nestedBackTarget = useRef<HTMLElement>(null);
  const { chat, chatUrl, scheduleUrl } = client.features ?? {};

  function showTopic(next: Topic, event: MouseEvent<HTMLButtonElement>) {
    topicTrigger.current = event.currentTarget;
    setTopic(next);
  }

  function close() {
    if (panel.current?.contains(document.activeElement)) launcher.current?.focus();
    topicTrigger.current = null;
    setTopic(null);
    setPageTopic(null);
    setNestedViews([]);
    setManualOpen(false);
    onClose?.();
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
    <Stack spacing={1.5} useFlexGap alignItems="flex-end" sx={{
      position: 'fixed', zIndex: theme => theme.zIndex.speedDial,
      left: { xs: 12, sm: 24 }, right: { xs: 12, sm: 24 },
      bottom: 'max(16px, env(safe-area-inset-bottom))',
      maxHeight: 'calc(100dvh - max(16px, env(safe-area-inset-bottom)) - 12px)',
      pointerEvents: 'none',
    }}>
      <Typography role="status" sx={visuallyHidden}>{manualOpen === undefined && openOnInactivity ? text('inactivity-help-prompt') : ''}</Typography>
      <Button
        ref={launcher}
        variant="contained"
        startIcon={<SupportAgentIcon />}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => open ? close() : setManualOpen(true)}
        sx={{ borderRadius: 8, order: 2, flexShrink: 0, pointerEvents: 'auto' }}
      >
        {text('inactivity-help-open')}
      </Button>
      {open && (
        <Paper
          component="aside"
          ref={panel}
          id={panelId}
          aria-labelledby={titleId}
          elevation={8}
          onKeyDown={event => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            close();
          }}
          sx={{
            width: 420, maxWidth: '100%', maxHeight: 'min(70dvh, 36rem)',
            display: 'flex', flexDirection: 'column', minHeight: 0,
            border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden',
            pointerEvents: 'auto',
          }}
        >
          <Stack direction="row" spacing={1} alignItems="center" sx={{ px: 2, py: 1, borderBottom: 1, borderColor: 'divider', flexShrink: 0 }}>
            {showDetails && <PageBackButton onBack={goBack} />}
            <SupportAgentIcon color="primary" />
            <Typography id={titleId} component="h2" variant="subtitle1" fontWeight={700} sx={{ flex: 1 }}>
              {text('inactivity-help-title')}
            </Typography>
            <IconButton aria-label={text('inactivity-help-close')} onClick={close}><CloseRoundedIcon /></IconButton>
          </Stack>
          <Box sx={{ overflowY: 'auto', p: 2 }}>
            <div hidden={showDetails}>
              <Stack spacing={1.25} sx={{ '& .MuiButton-root': { justifyContent: 'flex-start', textAlign: 'left' } }}>
                <Typography variant="body2" sx={{ alignSelf: 'flex-start', bgcolor: 'action.hover', borderRadius: 2, px: 1.75, py: 1.25 }}>
                  {text('inactivity-help-prompt')}
                </Typography>
                {pageHelp.length > 0 && (
                  <Box>
                    <Typography component="h3" variant="subtitle2">{text('assistant-page-topics')}</Typography>
                    <PageHelpChips items={pageHelp} wrap onSelect={(id, event) => {
                      topicTrigger.current = event.currentTarget;
                      setPageTopic({ pageId, id });
                    }} />
                  </Box>
                )}
                <Button variant="outlined" onClick={event => showTopic('coverage', event)}>{text('inactivity-help-coverage')}</Button>
                <Button variant="outlined" onClick={event => showTopic('eligibility', event)}>{text('inactivity-help-eligibility')}</Button>
                {scheduleUrl && (
                  <Button variant="outlined" href={scheduleUrl} target="_blank" rel="noopener noreferrer">
                    {text('inactivity-help-specialist')}
                  </Button>
                )}
                {chat && chatUrl && (
                  <Button variant="outlined" href={chatUrl} target="_blank" rel="noopener noreferrer">
                    {text('inactivity-help-representative')}
                  </Button>
                )}
                <Button variant="outlined" onClick={event => showTopic('support', event)}>{text('inactivity-help-support')}</Button>
              </Stack>
            </div>
            {showDetails && (
              <Typography ref={heading} component="h3" variant="subtitle1" fontWeight={700} tabIndex={-1} sx={{ mb: 1.5 }}>
                {nested?.title ?? activePageTopic?.title ?? (topic && text(`inactivity-help-${topic}`))}
              </Typography>
            )}
            {activePageTopic && (
              <DrawerNavigation value={openNested}>
                <div hidden={Boolean(nested)}>{activePageTopic.content}</div>
                {nestedViews.map((view, index) => <div key={index} hidden={view !== nested}>{view.content}</div>)}
              </DrawerNavigation>
            )}
            {topic === 'support' && <AssociationContactDetails client={client} />}
            {topic === 'coverage' && <AssistantCoverageGuide products={products} client={client} />}
            {topic === 'eligibility' && <AssistantEligibilityGuide products={products} />}
          </Box>
        </Paper>
      )}
      {notice && <Box sx={{
        order: 1, alignSelf: 'flex-start', width: 510, maxWidth: { xs: '100%', md: 'calc(100% - 444px)' },
        position: { xs: 'relative', md: 'absolute' }, left: { md: 0 }, bottom: { md: 0 },
        flexShrink: 0, pointerEvents: 'auto',
      }}>{notice}</Box>}
    </Stack>
  );
}
