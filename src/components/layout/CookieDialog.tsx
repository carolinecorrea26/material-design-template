import { Alert, Box, IconButton, Link, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { getContent } from "../../content";

type CookieDialogProps = {
  onClose: () => void;
  inline?: boolean;
};

export default function CookieDialog({ onClose, inline = false }: CookieDialogProps) {
  const { message, learnMoreLabel, learnMoreHref } =
    getContent().shared.cookieBanner;
  const insurerLogo = getContent().shared.insurerLogo;

  return (
    <Alert
      severity="info"
      icon={false}
      sx={{
        borderRadius: 3,
        bgcolor: "rgb(37 43 56)",
        color: "common.white",
        ...(inline ? { width: "100%", boxSizing: "border-box" } : {
          position: "fixed",
          bottom: 16,
          left: { xs: 16, sm: "auto" },
          right: 16,
          zIndex: 1200,
          width: { xs: "auto", sm: "100%" },
        }),
        py: 2,
        px: 2,
        maxWidth: 510,
        boxShadow: 6,
        display: "flex",
        alignItems: "flex-start",
        "& .MuiAlert-message": {
          width: "100%",
          p: 0,
          display: "block",
        },
      }}
    >
      <Box sx={{ width: "100%" }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "flex-start",
            gap: 1.5,
            minWidth: 0,
            width: "100%",
          }}
        >
          <Box
            component="img"
              src={insurerLogo.src}
              alt={insurerLogo.alt}
            sx={{
              height: 48,
              width: "auto",
              flexShrink: 0,
              alignSelf: "flex-start",
              mt: 0.25,
            }}
          />

          <Typography
            variant="body2"
            sx={{
              flex: 1,
              minWidth: 0,
              color: "common.white",
              overflowWrap: "anywhere",
            }}
          >
            {message}{" "}
            <Link
              href={learnMoreHref}
              target="_blank"
              rel="noreferrer"
              color="inherit"
            >
              {learnMoreLabel}
            </Link>
          </Typography>

          <IconButton
            onClick={onClose}
            aria-label="Close cookie banner"
            size="small"
            sx={{
              color: "common.white",
              p: 0.5,
              flexShrink: 0,
            }}
          >
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </Box>
      </Box>
    </Alert>
  );
}
