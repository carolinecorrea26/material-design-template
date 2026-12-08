import { useEffect, useState } from "react";
import { Box, Link, Stack, Typography } from "@mui/material";
import { ContactDetails } from "./AssociationContactDetails";
import type { ClientConfig } from "../../config/clients/types";
import { getContent } from "../../content";
import AppModal from "../layout/AppModal";
import LegalDocList from "../content/LegalDocList";
import { getFormTemplate } from "../../config/template/resolveTemplate";
import PrintAction from '../content/PrintAction';

type AppFooterProps = {
  client: ClientConfig;
};

export default function AppFooter({ client }: AppFooterProps) {
  const [showTermsOfUse, setShowTermsOfUse] = useState(false);
  const [showPrivacyNotice, setShowPrivacyNotice] = useState(false);
  const content = getContent();
  const footerContent = content.footer;

  useEffect(() => {
    const handleOpenPrivacyNotice = () => setShowPrivacyNotice(true);
    window.addEventListener("app:open-privacy-notice", handleOpenPrivacyNotice);

    return () => {
      window.removeEventListener(
        "app:open-privacy-notice",
        handleOpenPrivacyNotice,
      );
    };
  }, []);

  return (
    <Box
      component="footer"
      sx={{
        mt: 4,
        py: 4,
        px: { xs: 2, sm: 3, md: 4 },
        color: "text.secondary",
      }}
    >
      <Box
        sx={{
          width: "100%",
          maxWidth: getFormTemplate() === "single" ? 800 : 1200,
          px: getFormTemplate() === "single" ? { xs: 2, sm: 3, md: 4 } : 0,
          marginLeft: "auto",
          marginRight: "auto",
          display: "grid",
          gridTemplateColumns: {
            sm: "1fr",
            md: "1fr minmax(0, 1fr)",
            lg: "minmax(0, 1fr) minmax(0, 1fr) minmax(0, 2fr)",
          },
          gap: 2,
        }}
      >
        {/* Column 1: Administered by (client-specific) */}
        <Box>
          <Stack spacing={1}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              {footerContent.administeredByLabel}
            </Typography>

            <ContactDetails name={client.branding.name} support={client.support} compact showHours />

            {client.licenseInfo && client.licenseInfo.length > 0 && (
              <Typography variant="body1" color="text.secondary" sx={{ mt: 2 }}>
                {client.licenseInfo.map((line, i) => (
                  <span key={i}>
                    {line}
                    {i < client.licenseInfo!.length - 1 && <br />}
                  </span>
                ))}
              </Typography>
            )}
          </Stack>
        </Box>

        {/* Column 2: Underwritten by (global NYL content) */}
        <Box>
          <Stack spacing={1}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              {footerContent.underwrittenBy.label}
            </Typography>

            <Typography variant="caption" color="text.secondary">
              {footerContent.underwrittenBy.name}
              <br />
              {footerContent.underwrittenBy.policyForm}
              <br />
              {footerContent.underwrittenBy.address
                .split("\n")
                .map((line, i) => (
                  <span key={i}>
                    {line}
                    {i <
                      footerContent.underwrittenBy.address.split("\n").length -
                        1 && <br />}
                  </span>
                ))}
            </Typography>

            <Box sx={{ mt: 2 }}>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ whiteSpace: "nowrap" }}
              >
                <Link
                  href="#"
                  onClick={(event) => {
                    event.preventDefault();
                    setShowTermsOfUse(true);
                  }}
                  sx={{ cursor: "pointer" }}
                >
                  {footerContent.links.termsOfUse}
                </Link>
                {" · "}
                <Link
                  href="#"
                  onClick={(event) => {
                    event.preventDefault();
                    setShowPrivacyNotice(true);
                  }}
                  sx={{ cursor: "pointer" }}
                >
                  {footerContent.links.privacyNotice}
                </Link>
              </Typography>
            </Box>

            {/* NYL ratings logo — global, not client-configurable */}
            <Box
              sx={{
                mt: 2,
                display: "flex",
                gap: 3,
                alignItems: "flex-start",
              }}
            >
              <Box sx={{ flexShrink: 0 }}>
                <Box
                  component="img"
                  src={content.shared.insurerLogo.src}
                  alt={content.shared.insurerLogo.alt}
                  sx={{ height: 50, width: "auto" }}
                />
              </Box>

              <Box>
                <Typography variant="caption">
                  {footerContent.ratings.map(({ grade, source }, i) => (
                    <span key={grade}>
                      {i > 0 && <br />}
                      <Box component="span" sx={{ fontWeight: 700 }}>
                        {grade}
                      </Box>{" "}
                      {source}
                    </span>
                  ))}
                </Typography>

                <Typography
                  variant="caption"
                  sx={{ display: "block", mt: 1 }}
                >
                  <sup>1</sup>{" "}
                  {footerContent.ratingsAsOf}
                </Typography>
              </Box>
            </Box>
          </Stack>
        </Box>

        {/* Column 3: Legal disclosures */}
        <Box>
          <Stack spacing={2}>
            {footerContent.legal.map((text, i) => (
              <Typography key={i} variant="caption" color="text.secondary">
                {text}
              </Typography>
            ))}
          </Stack>
        </Box>
      </Box>

      {/* Terms of Use modal */}
      <AppModal
        open={showTermsOfUse}
        onClose={() => setShowTermsOfUse(false)}
        title={footerContent.termsOfUseContent.title}
        maxWidth={700}
        footerActions={<PrintAction targetId="footer-terms-print" />}
        actions={[
          {
            label: "Close",
            onClick: () => setShowTermsOfUse(false),
            variant: "contained",
          },
        ]}
      >
        <Box id="footer-terms-print" aria-label={footerContent.termsOfUseContent.title}><LegalDocList doc={footerContent.termsOfUseContent} /></Box>
      </AppModal>

      {/* Privacy Notice modal */}
      <AppModal
        open={showPrivacyNotice}
        onClose={() => setShowPrivacyNotice(false)}
        title={footerContent.privacyNoticeContent.title}
        maxWidth={700}
        footerActions={<PrintAction targetId="footer-privacy-print" />}
        actions={[
          {
            label: "Close",
            onClick: () => setShowPrivacyNotice(false),
            variant: "contained",
          },
        ]}
      >
        <Box id="footer-privacy-print" aria-label={footerContent.privacyNoticeContent.title}><LegalDocList doc={footerContent.privacyNoticeContent} /></Box>
      </AppModal>
    </Box>
  );
}
