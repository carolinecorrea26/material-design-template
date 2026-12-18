import { useInterfaceText } from '../content/useInterfaceText';
import { alpha } from '@mui/material/styles';
import SupportScheduleDialog from './SupportScheduleDialog';
import { useState } from "react";
import {
  Box,
  Button,
  Typography,
} from "@mui/material";
import PhoneRoundedIcon from "@mui/icons-material/PhoneRounded";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import type { ClientConfig } from "../../config/clients/types";
import { applicantSupportPhone } from "../../domain/configuration";
import { openRepresentativeChat } from '../../data/siteSupport';

type ClientHelpBannerProps = {
  client: ClientConfig;
};

export default function ClientHelpBanner({ client }: ClientHelpBannerProps) {
  const text = useInterfaceText();
  const [scheduleOpen, setScheduleOpen] = useState(false);

  const { phoneHours } = client.support;
  const { phone, phoneDisplay } = applicantSupportPhone(client.support);
  const { chat, chatUrl, scheduleUrl, linkUrl, linkLabel } =
    client.features ?? {};

  if (!phone) return null;

  return (
    <>
      <Box sx={{ width: "100%", bgcolor: "primary.dark" }}>
        <Box sx={{
          boxSizing: "border-box",
          px: { xs: 1.5, sm: 2 }, py: 0.75,
          display: "flex", alignItems: "center", justifyContent: "center", flexWrap: "wrap",
          gap: { xs: 0.75, sm: 1 },
          "& .ClientHelpBanner-action": { minWidth: 0, maxWidth: "100%" },
        }}>
          <Button
            className="ClientHelpBanner-action"
            variant="outlined"
            size="small"
            href={`tel:${phone}`}
            startIcon={<PhoneRoundedIcon />}
          >
            {text('help-call', { phone: phoneDisplay || phone })}
          </Button>
          {chat && chatUrl && (
            <Button
              className="ClientHelpBanner-action"
              variant="outlined"
              size="small"
              onClick={() => openRepresentativeChat(chatUrl)}
              startIcon={<ChatBubbleOutlineRoundedIcon />}
            >
              {text('help-chat')}
            </Button>
          )}
          {linkUrl && (
            <Button
              className="ClientHelpBanner-action"
              variant="outlined"
              size="small"
              href={linkUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {linkLabel || text('help-link', { acronym: client.branding.acronym })}
            </Button>
          )}
          {scheduleUrl && (
            <Button
              className="ClientHelpBanner-action"
              variant="outlined"
              size="small"
              onClick={() => setScheduleOpen(true)}
              startIcon={<CalendarMonthRoundedIcon />}
            >
              {text('help-schedule')}
            </Button>
          )}
          {phoneHours && (
            <Typography
              variant="caption"
              sx={theme => ({
                flexBasis: { xs: "100%", sm: "auto" },
                textAlign: "center",
                color: alpha(theme.palette.getContrastText(theme.palette.primary.dark), 0.85),
              })}
            >
              {phoneHours}
            </Typography>
          )}
        </Box>
      </Box>

      {scheduleUrl && <SupportScheduleDialog open={scheduleOpen} onClose={() => setScheduleOpen(false)} url={scheduleUrl} />}
    </>
  );
}
