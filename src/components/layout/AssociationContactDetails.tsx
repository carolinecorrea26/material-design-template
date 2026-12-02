import AccessTimeRoundedIcon from '@mui/icons-material/AccessTimeRounded';
import EmailRoundedIcon from '@mui/icons-material/EmailRounded';
import LanguageRoundedIcon from '@mui/icons-material/LanguageRounded';
import PhoneRoundedIcon from '@mui/icons-material/PhoneRounded';
import { Link, Stack, Typography } from '@mui/material';
import type { ClientConfig } from '../../config/clients/types';
import { applicantSupportPhone } from '../../domain/configuration';
import { supportPhoneHref, supportWebsiteHref } from '../../data/siteSupport';

export default function AssociationContactDetails({ client }: { client: ClientConfig }) {
  const { website, email, phoneHours } = client.support;
  const { phone, phoneDisplay } = applicantSupportPhone(client.support);
  const iconSx = { fontSize: 18, color: 'text.secondary', flexShrink: 0 };
  return (
    <Stack spacing={1} sx={{ overflowWrap: 'anywhere' }}>
      <Typography variant="body2">{client.branding.name}</Typography>
      {website && (
        <Stack direction="row" spacing={1} alignItems="center">
          <LanguageRoundedIcon sx={iconSx} />
          <Link href={supportWebsiteHref(website)} target="_blank" rel="noopener noreferrer" variant="body2">{website}</Link>
        </Stack>
      )}
      {email && (
        <Stack direction="row" spacing={1} alignItems="center">
          <EmailRoundedIcon sx={iconSx} />
          <Link href={`mailto:${email}`} variant="body2">{email}</Link>
        </Stack>
      )}
      {phone && (
        <Stack direction="row" spacing={1} alignItems="center">
          <PhoneRoundedIcon sx={iconSx} />
          <Link href={supportPhoneHref(phone)} variant="body2">{phoneDisplay ?? phone}</Link>
        </Stack>
      )}
      {phoneHours && (
        <Stack direction="row" spacing={1} alignItems="center">
          <AccessTimeRoundedIcon sx={iconSx} />
          <Typography variant="body2" color="text.secondary">{phoneHours}</Typography>
        </Stack>
      )}
    </Stack>
  );
}
