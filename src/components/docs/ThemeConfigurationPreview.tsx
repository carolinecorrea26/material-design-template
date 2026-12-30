import { useMemo, useRef, useState } from "react";
import { Box, Card, CardContent, Checkbox, FormControlLabel, Radio, RadioGroup, Stack, Typography } from "@mui/material";
import { ColorField } from "./ColorField";
import HeroImagePicker from "./HeroImagePicker";
import HeaderBrand from "../layout/HeaderBrand";
import { homeDefaults } from "../../content/defaults/home";
import type { PrototypeLibrary } from "../../domain/prototypeLibrary";
import { ThemeProvider } from "@mui/material/styles";
import { createAppTheme, defaultQuoteBackground } from "../../app/theme";
import { demoClient } from "../../config/clients/demo";
import { themeColorLabels, type HomePageVariant, type ClientThemeConfig, type ThemeColorId, type ClientConfig } from "../../config/clients/types";
import { ClientIconContext } from "../content/ClientIconContext";
import Home from "../../pages/Home";
import { getApplyingWorksPresentation } from '../../config/homepagePresentation';

const PRESET_IDS: ThemeColorId[] = ["default", "teal", "purple", "dark-blue"];
const HEX_COLOR_PATTERN = /^#[\da-f]{3}([\da-f]{3})?$/i;
type ThemeSelection = ThemeColorId | "custom";
const presetOptions = PRESET_IDS.map((id) => ({ id, label: themeColorLabels[id], color: createAppTheme({ type: "preset", preset: id }).palette.primary.main }));

export default function ThemeConfigurationPreview({ library, client = library?.client ?? demoClient }: {
  library?: PrototypeLibrary;
  client?: ClientConfig;
}) {
  const currentImage = library?.content.home.hero.image ?? homeDefaults.hero.image;
  const [image, setImage] = useState(currentImage);
  const gallery = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const [themeSelection, setThemeSelection] = useState<ThemeSelection>(client.theme?.type === "custom" ? "custom" : client.theme?.preset ?? "default");
  const [template, setTemplate] = useState<"single" | "multi">(client.features?.defaultTemplate ?? "multi");
  const [singlePageArtwork, setSinglePageArtwork] = useState<"none" | "clouds-cat-umbrella">(client.features?.singlePageArtwork ?? "none");
  const [homePageVariant, setHomePageVariant] = useState<HomePageVariant>(client.features?.homePageVariant ?? "default");
  const [customColor, setCustomColor] = useState(client.theme?.type === "custom" ? client.theme.primary : createAppTheme(client.theme).palette.primary.main);
  const [overrideButtons, setOverrideButtons] = useState(Boolean(client.theme?.primaryAction));
  const [quoteBackground, setQuoteBackground] = useState(client.theme?.quoteBackground ?? defaultQuoteBackground);
  const [overrideQuote, setOverrideQuote] = useState(quoteBackground !== defaultQuoteBackground);
  const [primaryAction, setPrimaryAction] = useState<NonNullable<ClientThemeConfig["primaryAction"]>>(client.theme?.primaryAction ?? { main: customColor as `#${string}`, tone: "dark" });
  const [buttonShape, setButtonShape] = useState<NonNullable<ClientThemeConfig["buttonShape"]>>(client.theme?.buttonShape ?? "pill");
  const [applyingStepsPresentation, setApplyingStepsPresentation] = useState<'static' | 'animated'>(getApplyingWorksPresentation(client.features));
  const customColorIsValid = HEX_COLOR_PATTERN.test(customColor);
  const previewTheme = useMemo(() => {
    const config: ClientThemeConfig = themeSelection === "custom" && customColorIsValid
      ? { type: "custom", primary: customColor as `#${string}` }
      : { type: "preset", preset: themeSelection === "custom" ? "default" : themeSelection };
    return createAppTheme({
      ...config, primaryAction: overrideButtons ? primaryAction : undefined, buttonShape,
      quoteBackground: overrideQuote ? quoteBackground as `#${string}` : undefined,
    });
  }, [customColor, customColorIsValid, themeSelection, overrideButtons, primaryAction, buttonShape, overrideQuote, quoteBackground]);

  return <Stack spacing={2.5}>
    <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 900 }}>
      Preview changes here without changing the live Site. To save a photo, select Hero image in the draft’s Home page copy.
    </Typography>
    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1fr) 340px" }, gap: 3, alignItems: "start" }}>
      <Stack ref={gallery} spacing={1.5} sx={{ minWidth: 0, scrollMarginTop: 88, position: { lg: "sticky" }, top: { lg: 88 } }}>
        <Box>
          <Typography variant="h6" component="h2">Hero image</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Select a photo to preview it. Choose Current to restore the Site image.
            {template === "single" && " Single-page shows the photo on desktop only."}
          </Typography>
          <HeroImagePicker current={currentImage} value={image.src} onChange={next => {
            setImage(next);
            if (homePageVariant === "quoteFirst") setHomePageVariant("default");
            if (preview.current) preview.current.scrollTop = 0;
            gallery.current?.scrollIntoView?.({ block: "nearest" });
          }} />
        </Box>
        <Card variant="outlined" sx={{ container: "theme-preview / inline-size" }}>
          <ThemeProvider theme={previewTheme}>
            <Box ref={preview} sx={{ maxHeight: "clamp(22rem, 100svh - 22rem, 47.5rem)", overflow: "auto", bgcolor: "background.default", color: "text.primary" }}>
              <Box sx={{
                // Keep the desktop photo visible when the editor is narrower than Single-page Home.
                zoom: template === "single" ? .25 : 1,
                "@container theme-preview (min-width: 28rem)": { zoom: template === "single" ? .5 : 1 },
                "@container theme-preview (min-width: 36rem)": { zoom: .625 },
                "@container theme-preview (min-width: 44rem)": { zoom: .75 },
                "@container theme-preview (min-width: 60rem)": { zoom: 1 },
                "--sticky-header-height": "56px",
              }}>
                <Box sx={{ display: "flex", alignItems: "center", height: 56, px: 3, bgcolor: "background.paper" }}>
                  <HeaderBrand branding={client.branding} />
                </Box>
                <ClientIconContext value={client.branding}>
                  <Home key={homePageVariant} previewTemplate={template} previewLibrary={library} previewImage={image}
                    previewClient={{ ...client, features: { ...client.features, homePageVariant, applyingStepsPresentation, singlePageArtwork } }} />
                </ClientIconContext>
              </Box>
            </Box>
          </ThemeProvider>
        </Card>
      </Stack>
      <Card variant="outlined">
        <CardContent>
          <Typography variant="h6" component="h2">Preview color theme</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>Select a preset or enter one custom theme color.</Typography>
          <RadioGroup value={themeSelection} onChange={(event) => { const selection = event.target.value as ThemeSelection; setThemeSelection(selection); if (selection !== "custom") { setCustomColor(createAppTheme(selection).palette.primary.main); } }} aria-label="Theme color">
            <Stack spacing={1}>
              {presetOptions.map((option) => <Box key={option.id} sx={{ border: "1px solid", borderColor: themeSelection === option.id ? "primary.main" : "divider", borderRadius: 2, px: 1 }}>
                <FormControlLabel value={option.id} control={<Radio />} sx={{ width: "100%", minHeight: 54 }} label={<Stack direction="row" spacing={1.25} alignItems="center"><Box aria-hidden="true" sx={{ width: 26, height: 26, borderRadius: "50%", bgcolor: option.color, border: "1px solid rgba(0,0,0,0.15)", flexShrink: 0 }} /><Box><Typography variant="body2" sx={{ fontWeight: 700 }}>{option.label}</Typography><Typography variant="caption" color="text.secondary" sx={{ fontFamily: "monospace" }}>{option.color}</Typography></Box></Stack>} />
              </Box>)}
              <Box sx={{ border: "1px solid", borderColor: themeSelection === "custom" ? "primary.main" : "divider", borderRadius: 2, p: 1 }}>
                <FormControlLabel value="custom" control={<Radio />} label="Custom" sx={{ minHeight: 38 }} />
                {themeSelection === "custom" && <ColorField label="Theme color" color={customColor} onChange={setCustomColor} />}
              </Box>
            </Stack>
          </RadioGroup>

          <Typography variant="h6" component="h2" sx={{ mt: 3 }}>Button color</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 1 }}>Buttons use the theme color unless an override is enabled.</Typography>
          <FormControlLabel control={<Checkbox checked={overrideButtons} onChange={event => setOverrideButtons(event.target.checked)} />} label="Override button color" />
          {overrideButtons && <Stack spacing={1} sx={{ mt: 1 }}>
            <ColorField label="Button color override" color={primaryAction.main} onChange={main => setPrimaryAction({ ...primaryAction, main: main as `#${string}` })} />
            <RadioGroup aria-label="Button text contrast" value={primaryAction.tone} onChange={event => setPrimaryAction({ ...primaryAction, tone: event.target.value as "light" | "dark" })}>
              <FormControlLabel value="light" control={<Radio />} label="Dark text" />
              <FormControlLabel value="dark" control={<Radio />} label="White text" />
            </RadioGroup>
          </Stack>}
          <Typography variant="h6" component="h2" sx={{ mt: 3 }}>Quote background</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 1 }}>
            The Home calculator uses {defaultQuoteBackground} by default. Choose a light color to keep the labels readable.
          </Typography>
          <FormControlLabel control={<Checkbox checked={overrideQuote} onChange={event => setOverrideQuote(event.target.checked)} />} label="Override quote background" />
          {overrideQuote && <Box sx={{ mt: 1 }}>
            <ColorField label="Quote background color" color={quoteBackground} onChange={setQuoteBackground} />
          </Box>}
          <Typography variant="h6" component="h2" sx={{ mt: 3 }}>Buttons</Typography>
          <Typography variant="subtitle2" sx={{ mt: 1 }}>Button shape</Typography>
          <RadioGroup row value={buttonShape} onChange={event => setButtonShape(event.target.value as "standard" | "pill")} aria-label="Button shape">
            <FormControlLabel value="standard" control={<Radio />} label="Standard" />
            <FormControlLabel value="pill" control={<Radio />} label="Pill" />
          </RadioGroup>

          <Typography variant="h6" component="h2" sx={{ mt: 3 }}>Form template</Typography>
          <RadioGroup value={template} onChange={event => setTemplate(event.target.value as "single" | "multi")} aria-label="Form template"><FormControlLabel value="multi" control={<Radio />} label="Multi-page"/><FormControlLabel value="single" control={<Radio />} label="Single-page"/></RadioGroup>
          {template === "single" && <><Typography variant="subtitle2">Single-page artwork</Typography><RadioGroup value={singlePageArtwork} onChange={event => setSinglePageArtwork(event.target.value as "none" | "clouds-cat-umbrella")} aria-label="Single-page artwork"><FormControlLabel value="none" control={<Radio />} label="No decorative artwork (default)"/><FormControlLabel value="clouds-cat-umbrella" control={<Radio />} label="Clouds, cat and umbrella"/></RadioGroup><Typography variant="caption" color="text.secondary">Hero preview. Open the Site preview to inspect application sections and the desktop umbrella/cat scene.</Typography></>}
          <Typography variant="h6" component="h2" sx={{ mt: 3 }}>Preview homepage</Typography>
          <RadioGroup value={homePageVariant} onChange={(event) => setHomePageVariant(event.target.value as HomePageVariant)} aria-label="Homepage variant">
            <FormControlLabel value="default" control={<Radio />} label="Default" />
            <FormControlLabel value="quoteFirst" control={<Radio />} label="Quote first" />
            <FormControlLabel value="hero-image" control={<Radio />} label="Hero image" />
            <FormControlLabel value="welcome-back" control={<Radio />} label="Welcome back" />
          </RadioGroup>
          <Typography variant="subtitle2" sx={{mt:2}}>Applying steps</Typography>
          <RadioGroup value={applyingStepsPresentation} onChange={event => setApplyingStepsPresentation(event.target.value as 'static' | 'animated')} aria-label="Applying steps presentation"><FormControlLabel value="static" control={<Radio />} label="Images (default)"/><FormControlLabel value="animated" control={<Radio />} label="Animated preview"/></RadioGroup>
        </CardContent>
      </Card>
    </Box>
  </Stack>;
}
