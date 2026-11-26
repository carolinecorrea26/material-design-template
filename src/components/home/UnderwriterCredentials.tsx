import { Box, Stack, Typography } from "@mui/material";
import type { SiteContent } from "../../content/types";

export default function UnderwriterCredentials({ content }: { content: SiteContent }) {
  return (
              <Stack spacing={2}>
                <Stack direction="row" spacing={2} alignItems="center">
                  <Box
                    component="img"
                    src={content.shared.insurerLogo.src}
                    alt={content.shared.insurerLogo.alt}
                    sx={{
                      display: "block",
                      height: 40,
                      width: "auto",
                      objectFit: "contain",
                      flexShrink: 0,
                    }}
                  />
                  <Stack spacing={0.25}>
                    <Typography component="h2" variant="h5">
                      {content.home.nylCredentials.name}
                    </Typography>
                    <Typography variant="body1" color="text.secondary">
                      {content.home.nylCredentials.tagline}
                    </Typography>
                  </Stack>
                </Stack>

                <Stack spacing={1.25}>
                  <Typography variant="body2" sx={{ maxWidth: "65ch" }}>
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
