import { Box, FormControlLabel, Radio, RadioGroup, Typography } from "@mui/material";
import { homeDefaults } from "../../content/defaults/home";
import type { HomeContent } from "../../content/types";
import { authoredRequirements } from "../../domain/globalRequirementSources";

type HeroImage = HomeContent["hero"]["image"];
const defaultImage = homeDefaults.hero.image;
const options = authoredRequirements.pages.home.contentSlots!["home.hero.image"].imageOptions ?? [];

/** Theme previews and draft edits share the same image and alternative text. */
export default function HeroImagePicker({ current, value, onChange }: {
  current: HeroImage;
  value: string;
  onChange: (image: HeroImage) => void;
}) {
  const images = [current, defaultImage, ...options].filter((image, index, all) =>
    all.findIndex(other => other.src === image.src) === index);
  return <RadioGroup aria-label="Hero image" value={value}
    sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 118px), 1fr))", gap: 1 }}>
    {images.map(image => (
      <FormControlLabel key={image.src} value={image.src}
        control={<Radio size="small" onChange={() => onChange(image)}
          slotProps={{ input: { "aria-label": image.alt } }}
          sx={{ position: "absolute", right: 5, top: 5, p: .25, bgcolor: "background.paper", "&:hover": { bgcolor: "background.paper" } }} />}
        disableTypography
        label={<>
          <Box component="img" alt="" src={image.src} sx={{ display: "block", width: "100%", aspectRatio: "1.65", maxHeight: 112, objectFit: "cover", objectPosition: "56% 24%" }} />
          {image === current || image.src === defaultImage.src ? <Typography variant="caption" sx={{
            position: "absolute", left: 0, bottom: 0, px: .75, py: .25, fontWeight: 600,
            bgcolor: "rgba(0,0,0,.72)", color: "common.white", borderTopRightRadius: 1,
          }}>{image === current ? "Current" : "Default"}</Typography> : null}
        </>}
        sx={{
          position: "relative", m: 0, overflow: "hidden", borderRadius: 1.5, border: "2px solid",
          borderColor: value === image.src ? "primary.main" : "divider",
          "&:hover": { borderColor: "primary.light" },
          "&:has(:focus-visible)": { outline: "2px solid", outlineColor: "primary.dark", outlineOffset: 2 },
        }}
      />
    ))}
  </RadioGroup>;
}
