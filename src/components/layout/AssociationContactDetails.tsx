import AccessTimeRoundedIcon from '@mui/icons-material/AccessTimeRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import EmailRoundedIcon from '@mui/icons-material/EmailRounded';
import LanguageRoundedIcon from '@mui/icons-material/LanguageRounded';
import PhoneRoundedIcon from '@mui/icons-material/PhoneRounded';
import SupportAgentRoundedIcon from '@mui/icons-material/SupportAgentRounded';
import { Box, Button, Link, Stack, Typography } from '@mui/material';
import { useState, type ReactNode } from 'react';
import type { ClientConfig } from '../../config/clients/types';
import { applicantSupportPhone } from '../../domain/configuration';
import { openRepresentativeChat, supportPhoneHref, supportWebsiteHref } from '../../data/siteSupport';
import { useComponentContent } from '../content/ComponentContentContext';
import { useInterfaceText } from '../content/useInterfaceText';
import SupportScheduleDialog from './SupportScheduleDialog';

const supportActionStyles = {
  alignSelf: 'flex-start', minHeight: 36, px: 0, textAlign: 'left',
  '& .MuiButton-startIcon': { ml: 0, mr: 1, flexShrink: 0 },
  '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
} as const;

function ContactLink({ icon, href, children, accessibleLabel, external = false, assistant = false }: {
  icon: ReactNode;
  href: string;
  children: ReactNode;
  accessibleLabel?: string;
  external?: boolean;
  assistant?: boolean;
}) {
  return (
    <Link href={href} aria-label={accessibleLabel} target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined} variant="body2"
      sx={{
        display: 'inline-flex', alignItems: 'center', alignSelf: 'flex-start', gap: 1,
        minHeight: assistant ? 36 : undefined, minWidth: 0, maxWidth: '100%', overflowWrap: 'anywhere',
        '& .MuiSvgIcon-root': { fontSize: 18, color: assistant ? 'primary.main' : 'text.secondary', flexShrink: 0 },
      }}>
      {icon}<Box component="span" sx={{ minWidth: 0 }}>{children}</Box>
    </Link>
  );
}

export default function AssociationContactDetails({ client, variant }: {
  client: ClientConfig;
  variant?: 'assistant-summary' | 'assistant-topic';
}) {
  const { website, email, phoneHours } = client.support;
  const { phone, phoneDisplay } = applicantSupportPhone(client.support);
  const { chat, chatUrl, scheduleUrl, linkUrl, linkLabel } = client.features ?? {};
  const { callLabel, emailLabel } = useComponentContent().shared.support;
  const text = useInterfaceText();
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const websiteHref = website && supportWebsiteHref(website);
  const number = phoneDisplay || phone;
  const call = phone && (
    <ContactLink icon={<PhoneRoundedIcon />} href={supportPhoneHref(phone)} assistant={!!variant}
      accessibleLabel={variant ? `${callLabel} ${number}` : undefined}>
      {number}
    </ContactLink>
  );
  const emailLink = email && (
    <ContactLink icon={<EmailRoundedIcon />} href={`mailto:${email}`} assistant={!!variant}
      accessibleLabel={variant ? `${emailLabel} ${email}` : undefined}>
      {email}
    </ContactLink>
  );
  const websiteLink = websiteHref && (
    <ContactLink icon={<LanguageRoundedIcon />} href={websiteHref} external assistant={!!variant}>
      {website}
    </ContactLink>
  );
  const representative = chat && chatUrl && (
    <Button variant="text" size="small" startIcon={<SupportAgentRoundedIcon />} onClick={() => openRepresentativeChat(chatUrl)}
      sx={supportActionStyles}>
      {text('inactivity-help-representative')}
    </Button>
  );
  const schedule = scheduleUrl && (
    <Button variant="text" size="small" startIcon={<CalendarMonthRoundedIcon />} onClick={() => setScheduleOpen(true)}
      sx={supportActionStyles}>
      {text('inactivity-help-specialist')}
    </Button>
  );
  const scheduleDialog = variant && scheduleUrl && <SupportScheduleDialog open={scheduleOpen} onClose={() => setScheduleOpen(false)} url={scheduleUrl} />;

  if (variant === 'assistant-summary') {
    return (
      <Stack component="section" aria-label={text('inactivity-help-support')} spacing={0.25} useFlexGap
        sx={{
          px: 2, py: 1, bgcolor: 'action.hover', borderBottom: 1, borderColor: 'divider',
          '& > a, & > .MuiButton-text': {
            minHeight: 28, minWidth: 0, maxWidth: '100%', p: 0, justifyContent: 'flex-start',
          },
        }}>
        <Typography component="p" variant="subtitle2" sx={{ overflowWrap: 'anywhere' }}>{client.branding.name}</Typography>
        {call}
        {emailLink}
        {representative}
        {schedule}
        {scheduleDialog}
      </Stack>
    );
  }

  return (
    <Stack spacing={1} sx={{ overflowWrap: 'anywhere' }}>
      <Typography variant="body2">{client.branding.name}</Typography>
      {websiteLink}
      {emailLink}
      {call}
      {phoneHours && (
        <Stack direction="row" spacing={1} alignItems="center">
          <AccessTimeRoundedIcon sx={{ fontSize: 18, color: variant ? 'primary.main' : 'text.secondary', flexShrink: 0 }} />
          <Typography variant="body2" color="text.secondary">{phoneHours}</Typography>
        </Stack>
      )}
      {variant === 'assistant-topic' && <>
        {representative}
        {schedule}
        {linkUrl && linkUrl !== websiteHref && (
          <ContactLink icon={<LanguageRoundedIcon />} href={linkUrl} external assistant>
            {linkLabel || text('help-link', { acronym: client.branding.acronym })}
          </ContactLink>
        )}
        {scheduleDialog}
      </>}
    </Stack>
  );
}
