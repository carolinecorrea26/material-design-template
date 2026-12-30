import { Fragment, useEffect, useState } from "react";
import { Box, Link, Stack, Typography } from "@mui/material";
import type { ClientConfig } from "../../config/clients/types";
import { getContent } from "../../content";
import { supportPhoneHref, supportWebsiteHref } from "../../data/siteSupport";
import { requirementText } from "../../domain/requirementContent";
import AppModal from "./AppModal";
import LegalDocList from "../content/LegalDocList";
import PrintAction from "../content/PrintAction";
import { openPrivacyNoticeEvent, privacyNoticeContentId } from "../../app/privacyNotice";

type AppFooterProps = {
  client: ClientConfig;
};

export default function AppFooter({ client }: AppFooterProps) {
  const { footer, shared } = getContent();
  const { links, underwrittenBy } = footer;
  const [active, setActive] = useState<keyof typeof links | null>(null);
  const close = () => setActive(null);

  useEffect(() => {
    const openPrivacy = () => setActive("privacyNotice");
    window.addEventListener(openPrivacyNoticeEvent, openPrivacy);
    return () => window.removeEventListener(openPrivacyNoticeEvent, openPrivacy);
  }, []);

  // The administrator's number can differ from the applicant help line.
  const { address, website, email, phone, phoneDisplay, phoneHours } = client.support;
  const locality = [address?.city, [address?.state, address?.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const administrator = [
    client.branding.name, address?.organization,
    [address?.street, locality].filter(Boolean).join(", "),
    ...(client.licenseInfo ?? []),
  ].filter(Boolean).join(" · ");

  const documents = [
    { key: "termsOfUse", id: "footer-terms-print", doc: footer.termsOfUseContent },
    { key: "privacyNotice", id: privacyNoticeContentId, doc: footer.privacyNoticeContent },
    { key: "disclosures", id: "footer-disclosures-print", doc: null },
  ] as const;

  return (
    <Box component="footer" sx={{
      mt: 4, borderTop: 1, borderColor: "divider", color: "text.secondary",
      display: "grid", gridTemplateColumns: "52px minmax(0, 1fr)", alignItems: "start", gap: 2,
      px: "clamp(1rem, 3.5vw, 1.875rem)", py: "1.375rem",
      typography: "caption", overflowWrap: "anywhere",
      "& a": { display: "inline-flex", alignItems: "center", minHeight: 32, color: "primary.dark", textDecoration: "underline", textUnderlineOffset: "3px" },
      // Leave room beside the text for the fixed help launcher, or below it on phones.
      "@media (width > 43.75rem)": { pr: "6rem" },
      "@media (max-width: 43.75rem)": {
        pb: "calc(4rem + var(--chat-bottom-gap, 16px))",
        "& a": { minHeight: 40 },
      },
    }}>
      <Box component="img" src={shared.insurerLogo.src} alt={shared.insurerLogo.alt}
        sx={{ width: 52, height: 52, objectFit: "contain" }} />
      <Box>
        <Box>{underwrittenBy.label} {underwrittenBy.name}</Box>
        <Box>{underwrittenBy.policyForm} · {underwrittenBy.address.replaceAll("\n", ", ")}</Box>
        <Stack direction="row" useFlexGap flexWrap="wrap" sx={{ columnGap: 2, my: .5 }}>
          {documents.map(({ key }) => (
            <Link key={key} variant="inherit" href="#" aria-haspopup="dialog" onClick={event => {
              event.preventDefault();
              setActive(key);
            }}>
              {links[key]}
            </Link>
          ))}
        </Stack>
        <Box>{footer.administeredByLabel} {administrator}</Box>
        <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" sx={{ columnGap: 2 }}>
          {website && (
            <Link variant="inherit" href={supportWebsiteHref(website)} target="_blank" rel="noopener noreferrer">
              {website}
            </Link>
          )}
          {email && (
            <Link variant="inherit" href={`mailto:${email}`}>
              <span>{email.split(/(?=@)/).map((part, index) => (
                <Fragment key={index}>{index > 0 && <wbr />}{part}</Fragment>
              ))}</span>
            </Link>
          )}
          {phone && <Link variant="inherit" href={supportPhoneHref(phone)}>{phoneDisplay ?? phone}</Link>}
          {phoneHours && <span>{phoneHours}</span>}
        </Stack>
        <Box sx={{ mt: .5 }}>© {new Date().getFullYear()} {underwrittenBy.name}</Box>
      </Box>

      {documents.map(({ key, id, doc }) => {
        const title = doc?.title ?? links[key];
        return (
          <AppModal key={key} open={active === key} onClose={close} title={title} maxWidth={700}
            footerActions={<PrintAction targetId={id} />}
            actions={[{ label: requirementText("action.close"), onClick: close, variant: "contained" }]}>
            <Box id={id} aria-label={title}>
              {doc ? <LegalDocList doc={doc} /> : (
                <Stack spacing={2}>
                  {footer.legal.map((text, index) => <Typography key={index}>{text}</Typography>)}
                  <Box>
                    {footer.ratings.map(({ grade, source }) => (
                      <Typography key={grade} variant="body2"><strong>{grade}</strong> {source}</Typography>
                    ))}
                    <Typography variant="caption" color="text.secondary"><sup>1</sup> {footer.ratingsAsOf}</Typography>
                  </Box>
                </Stack>
              )}
            </Box>
          </AppModal>
        );
      })}
    </Box>
  );
}
