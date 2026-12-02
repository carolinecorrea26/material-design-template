import { useInterfaceText } from '../content/useInterfaceText';
import { alpha } from '@mui/material/styles';
import AppModal from "./AppModal";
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

  const handleChat = () => {
    if (chatUrl) window.open(chatUrl, "ClientChat", "width=400,height=600,scrollbars=yes");
  };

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
              onClick={handleChat}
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

      {/* Schedule modal with Calendly embed */}
      <AppModal open={scheduleOpen} onClose={() => setScheduleOpen(false)}
        title={<Typography component="span" variant="h6">{text('help-schedule-title')}</Typography>} closeLabel={text('help-schedule-close')}
        maxWidth={600} minHeight="auto" fullScreenOnMobile={false} contentDividers={false}>
          <Box
            component="iframe"
            src={scheduleUrl}
            title={text('help-schedule-title')}
            sx={{ width: "100%", height: 500, border: "none" }}
          />
      </AppModal>
    </>
  );
}
