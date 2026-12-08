import AccessTimeRoundedIcon from '@mui/icons-material/AccessTimeRounded';
import EmailRoundedIcon from '@mui/icons-material/EmailRounded';
import LanguageRoundedIcon from '@mui/icons-material/LanguageRounded';
import PhoneRoundedIcon from '@mui/icons-material/PhoneRounded';
import { Link, Stack, Typography } from '@mui/material';
import { Fragment } from 'react';
import type { ClientConfig } from '../../config/clients/types';
import { applicantSupportPhone, supportAddressLines, type ClientSupportContact } from '../../domain/configuration';
import { supportPhoneHref, supportWebsiteHref } from '../../data/siteSupport';

export function ContactDetails({ name, support, compact = false, showHours = false }: {
  name: string;
  support: ClientSupportContact;
  compact?: boolean;
  showHours?: boolean;
}) {
  const { contactName, address, phone, phoneDisplay, email, website, phoneHours } = support;
  const addressLines = [contactName !== name ? contactName : undefined, ...supportAddressLines(address, name, contactName ?? '')].filter(Boolean);
  const links = [
    { label: 'Phone', text: phoneDisplay ?? phone, href: phone && supportPhoneHref(phone), Icon: PhoneRoundedIcon },
    { label: 'Email', text: email, href: email && `mailto:${email}`, Icon: EmailRoundedIcon },
    { label: 'Website', text: website, href: website && supportWebsiteHref(website), Icon: LanguageRoundedIcon, external: true },
  ];
  const variant = compact ? 'caption' : 'body2';
  const iconSx = { fontSize: compact ? 16 : 18, color: 'text.secondary', flexShrink: 0 };
  return <Stack spacing={0.5} sx={{ overflowWrap: 'anywhere' }}>
    <Typography variant={variant} fontWeight={600}>{name}</Typography>
    {addressLines.length > 0 && <Typography variant={variant} sx={{ whiteSpace: 'pre-line' }}>{addressLines.join('\n')}</Typography>}
    {links.map(({ label, text, href, Icon, external }) => <Fragment key={label}>
      {text && <Stack direction="row" spacing={1} alignItems="center">
        <Icon sx={iconSx} />
        {href ? <Link href={href} variant={variant} aria-label={`${label} ${text}`} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined}>{text}</Link>
          : <Typography variant={variant}>{text}</Typography>}
      </Stack>}
      {label === 'Phone' && showHours && phoneHours && <Stack direction="row" spacing={1} alignItems="center">
        <AccessTimeRoundedIcon sx={iconSx} />
        <Typography variant={variant} color="text.secondary">{phoneHours}</Typography>
      </Stack>}
    </Fragment>)}
  </Stack>;
}

export default function AssociationContactDetails({ client }: { client: ClientConfig }) {
  return <ContactDetails name={client.branding.name} support={{ ...client.support, ...applicantSupportPhone(client.support) }} showHours />;
}
