import { Box, Stack, Typography } from "@mui/material";
import type { SiteContent } from "../../content/types";
import { requirementText } from "../../domain/requirementContent";
import { homeSectionTextSx, homeSectionTitleSx } from "./homeQuoteSurfaceSx";

type UnderwriterCredentialsProps = {
  content: SiteContent;
  variant?: "full" | "hero";
};

export default function UnderwriterCredentials({ content, variant = "full" }: UnderwriterCredentialsProps) {
  const hero = variant === "hero";
  const identity = (
    <Stack direction="row" spacing={hero ? 1.75 : 2} alignItems="center" sx={hero ? {
      width: "100%", borderTop: 1, borderColor: "divider", pt: "clamp(1rem, 2.3vw, 1.625rem)",
      textAlign: "left", overflowWrap: "anywhere",
    } : undefined}>
      <Box
        component="img"
        src={content.shared.insurerLogo.src}
        alt={content.shared.insurerLogo.alt}
        sx={{ display: "block", height: hero ? 48 : 40, width: "auto", objectFit: "contain", flexShrink: 0 }}
      />
      <Stack spacing={0.25}>
        {hero && <Typography variant="body2" color="text.secondary">{requirementText("home.hero.underwritten-by")}</Typography>}
        <Typography component={hero ? "p" : "h2"} variant={hero ? "body1" : "h5"}
          sx={hero ? { fontWeight: 500, lineHeight: 1.4 } : homeSectionTitleSx}>
          {content.home.nylCredentials.name}
        </Typography>
        {!hero && <Typography variant="body1" color="text.secondary">{content.home.nylCredentials.tagline}</Typography>}
      </Stack>
    </Stack>
  );
  if (hero) return identity;

  return (
              <Stack spacing={2} sx={homeSectionTextSx}>
                {identity}

                <Stack spacing={1.25}>
                  <Typography variant="body2">
                    {content.home.nylCredentials.description}
                  </Typography>
                </Stack>

                <Stack
                  direction="row"
                  spacing={2}
                  flexWrap="wrap"
                  useFlexGap
                  sx={{ rowGap: 1 }}
                >
                  {content.home.nylCredentials.ratings.map(
                    ({ grade, source }) => (
                      <Stack
                        key={grade + source}
                        direction="row"
                        spacing={0.75}
                        alignItems="baseline"
                      >
                        <Typography
                          variant="body2"
                          sx={{ fontWeight: "fontWeightBold", color: "primary.dark" }}
                        >
                          {grade}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {source}
                        </Typography>
                      </Stack>
                    ),
                  )}
                </Stack>

                <Typography variant="caption" color="text.secondary">
                  <sup>1</sup>
                  {content.home.nylCredentials.ratingsNote}
                </Typography>
              </Stack>
  );
}
