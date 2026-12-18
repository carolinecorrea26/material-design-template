import { Alert, Box, IconButton, Link, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import type { Ref } from "react";
import { getContent } from "../../content";
import { openPrivacyNoticeModal, privacyNoticeContentId } from "../../app/privacyNotice";

type CookieDialogProps = {
  onClose: () => void;
  ref?: Ref<HTMLDivElement>;
};

export default function CookieDialog({ onClose, ref }: CookieDialogProps) {
  const { message, learnMoreLabel } = getContent().shared.cookieBanner;

  return (
    <Alert
      ref={ref}
      severity="info"
      icon={false}
      sx={{
        position: "fixed",
        insetInline: 0,
        bottom: 0,
        zIndex: theme => theme.zIndex.drawer - 1,
        borderRadius: 0,
        bgcolor: "rgb(36 41 54)",
        color: "common.white",
        pt: { xs: 1.5, sm: 0.5 },
        pb: { xs: "calc(12px + env(safe-area-inset-bottom, 0px))", sm: "calc(4px + env(safe-area-inset-bottom, 0px))" },
        px: { xs: 1.5, sm: 1.25 },
        "& .MuiAlert-message": {
          width: "100%",
          minWidth: 0,
          p: 0,
        },
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: { xs: 0.5, sm: 1 } }}>
        <Typography variant="body2" sx={{ flex: 1, minWidth: 0, lineHeight: 1.35, overflowWrap: "anywhere" }}>
          {message}{" "}
          <Link
            href={`#${privacyNoticeContentId}`}
            aria-haspopup="dialog"
            onClick={event => {
              event.preventDefault();
              openPrivacyNoticeModal();
            }}
            color="inherit"
            sx={{ fontWeight: 700 }}
          >
            {learnMoreLabel}
          </Link>
        </Typography>
        <IconButton
          onClick={onClose}
          aria-label="Close cookie banner"
          size="small"
          sx={{ color: "inherit", p: 0.5, flexShrink: 0, width: 40, height: 40 }}
        >
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </Box>
    </Alert>
  );
}
