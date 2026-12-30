import { Chip, type ChipProps } from "@mui/material";
import { darken, getContrastRatio, lighten, type Theme } from "@mui/material/styles";
import presentation from "../../../requirements/global/configurations/presentation-tokens.json";

type TagTone = keyof typeof presentation.tags;
const tagTones = new Map(Object.entries(presentation.tags).flatMap(([tone, group]) =>
  group.labels.map(label => [label.toLowerCase(), tone as TagTone] as const),
));

export function libraryTagTone(label: string): TagTone {
  return tagTones.get(label.trim().toLowerCase()) ?? "neutral";
}

export function libraryTagColors(label: string, theme: Theme) {
  const tone = libraryTagTone(label);
  if (tone === "neutral") return { backgroundColor: "action.selected", color: "text.secondary" };
  const palette = theme.palette[tone === "info" ? "primary" : tone];
  const backgroundColor = lighten(palette.main, 0.88);
  const foreground = darken(palette.dark, 0.30);
  const color = getContrastRatio(foreground, backgroundColor) >= 4.5 ? foreground : theme.palette.text.primary;
  return { backgroundColor, color };
}

export default function LibraryTag({ label, ...props }: ChipProps) {
  return <Chip {...props} label={label} size="small" variant="filled" clickable={false} onClick={undefined} onDelete={undefined}
    sx={theme => ({
      ...libraryTagColors(String(label), theme),
      width: "fit-content",
      maxWidth: "100%",
      minHeight: 24,
      height: "auto",
      borderRadius: 999,
      fontWeight: theme.typography.fontWeightMedium,
      "& .MuiChip-label": { px: 1, py: 0.375, lineHeight: 1.35, whiteSpace: "normal", wordBreak: "normal", overflowWrap: "break-word" },
    })}
  />;
}
