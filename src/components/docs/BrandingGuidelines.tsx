import { Alert, Box, Card, CardContent, Stack, Typography } from "@mui/material";
import { DocsPage, DocsSection, SourceNote } from "../../docs/shared/DocsBlocks";



export const BrandingGuidelines = () => (
  <DocsPage
    eyebrow="Foundations"
    title="Branding guidelines"
    intro="Presentation rules for client-provided logos, hero images, and brand colors. The CMS owns each client's actual editable assets and copy; this page owns how those values are rendered."
    maxWidth={1000}
  >
    <DocsSection
      title="Logo display"
      description="Representative content inside the same maximum display area used by the application header."
    >
      <Card variant="outlined" sx={{ maxWidth: 360 }}>
        <CardContent>
          <Box
            sx={{
              width: { xs: 200, sm: 250 },
              maxWidth: "100%",
              height: 35,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "1px dashed",
              borderColor: "divider",
              bgcolor: "background.default",
            }}
          >
            <Typography variant="caption" sx={{ fontWeight: 800 }}>
              CLIENT LOGO · NATURAL ASPECT RATIO
            </Typography>
          </Box>
        </CardContent>
      </Card>
      <Stack spacing={0.5} sx={{ mt: 2 }}>
        <Typography variant="body2" color="text.secondary">
          Maximum width is <strong>200px</strong> on mobile and{" "}
          <strong>250px</strong> from the small breakpoint upward. Maximum
          height is <strong>35px</strong>. Width and height remain automatic,
          so the source aspect ratio is never stretched.
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Every meaningful logo needs concise, purpose-driven alternative text.
          Do not repeat nearby copy or use a filename as the alt value.
        </Typography>
      </Stack>
      <SourceNote>
        src/components/layout/AppHeader.tsx — rendering constraints;
        ClientConfig.branding.logo / logoAlt — configured asset references
      </SourceNote>
    </DocsSection>

    <DocsSection title="Hero image display">
      <Typography variant="body2" color="text.secondary">
        The photo fills the space beside the Home calculator or the full width of the image hero.
        Check the crop at different widths and choose an image that keeps faces clear of the headline.
        Each photo needs a description for people using screen readers.
      </Typography>
      <SourceNote>src/components/home/HomeHero.tsx · Home hero image content</SourceNote>
    </DocsSection>

    <DocsSection title="Hero typography and copy fit">
      <Typography variant="body2" color="text.secondary">
        Hero titles use the theme&apos;s <code>h1</code> treatment. No hard copy
        limit is enforced; as authoring guidance, keep titles near 60
        characters and descriptions near 160 characters so each remains close
        to two desktop lines. The CMS owns the actual heading and description.
      </Typography>
    </DocsSection>

    <DocsSection title="Single-page branding">
      <Typography variant="body2" color="text.secondary">
        Single-page shows a compact, full-width photo on desktop. On narrow screens, only the introductory
        text appears above the application form. The theme preview shows the desktop photo at a reduced size.
      </Typography>
      <SourceNote>src/pages/Home.tsx · src/components/home/HomeHero.tsx</SourceNote>
    </DocsSection>

    <DocsSection title="Custom color themes">
      <Typography variant="body2" color="text.secondary">
        Clients can set the primary color, primary button color and quote background. Choose a light calculator background and check the contrast of labels and actions.
      </Typography>
    </DocsSection>

    <Alert severity="info" sx={{ maxWidth: 800 }}>
      Compare photos with the Site logo and copy in Site Builder’s Application theme preview.
      To save a selection in a Site draft, open Home, select Hero image, choose the photo and apply the copy.
    </Alert>
  </DocsPage>
);
