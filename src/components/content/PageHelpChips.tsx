import * as React from "react";
import { Box, Button, Chip, Stack, useMediaQuery, useTheme } from "@mui/material";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";

export type HelpChipItem = {
  id: string;
  label: string;
};

type PageHelpChipsProps = {
  items: HelpChipItem[];
  onSelect: (id: string, event: React.MouseEvent<HTMLElement>) => void;
  maxWidth?: number | string;
  wrap?: boolean;
  presentation?: "chips" | "chat";
};

export default function PageHelpChips({
  items,
  onSelect,
  maxWidth = "80ch",
  wrap = false,
  presentation = "chips",
}: PageHelpChipsProps) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up("md"));
  const scrollRef = React.useRef<HTMLDivElement | null>(null);
  const [hasOverflow, setHasOverflow] = React.useState(false);

  const updateOverflow = React.useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setHasOverflow(el.scrollWidth > el.clientWidth + 1);
  }, []);

  React.useEffect(() => {
    if (wrap || presentation === "chat") return;
    updateOverflow();
    const el = scrollRef.current;
    if (!el) return undefined;

    let resizeObserver: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(updateOverflow);
      resizeObserver.observe(el);
    }

    window.addEventListener("resize", updateOverflow);
    return () => {
      window.removeEventListener("resize", updateOverflow);
      resizeObserver?.disconnect();
    };
  }, [presentation, updateOverflow, wrap]);

  const showFade = !wrap && !isDesktop && hasOverflow;

  if (!items.length) return null;

  if (presentation === "chat") {
    return (
      <Stack spacing={1.25} alignItems="flex-end">
        {items.map(item => (
          <Button key={item.id} variant="contained" disableElevation onClick={event => onSelect(item.id, event)}>
            {item.label}
          </Button>
        ))}
      </Stack>
    );
  }

  return (
    <Stack spacing={2} sx={{ maxWidth, mt: 1.5, mb: 0 }}>
      <Box
        sx={{
          position: "relative",
          minWidth: 0,
          ...(showFade
            ? {
                "&::before, &::after": {
                  content: '""',
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  width: 24,
                  pointerEvents: "none",
                  zIndex: 1,
                },
                "&::before": {
                  left: 0,
                },
                "&::after": {
                  right: 0,
                  background:
                    "linear-gradient(270deg, rgba(255,255,255,0.9), rgba(255,255,255,0))",
                },
              }
            : {}),
        }}
      >
        <Stack
          ref={scrollRef}
          spacing={1}
          direction="row"
          useFlexGap
          sx={{
            overflowX: wrap ? "visible" : "auto",
            overflowY: "hidden",
            flexWrap: wrap ? "wrap" : "nowrap",
            justifyContent: "flex-start",
            scrollbarWidth: "none",
            msOverflowStyle: "none",
            WebkitOverflowScrolling: "touch",
            "&::-webkit-scrollbar": {
              display: "none",
            },
          }}
        >
          {items.map((item) => (
            <Chip
              key={item.id}
              className="PageHelpChip-root"
              variant="filled"
              clickable
              onClick={event => onSelect(item.id, event)}
              icon={<HelpOutlineRoundedIcon sx={{ fontSize: 16 }} />}
              label={item.label}
              sx={{
                flexShrink: 0,
                ...(wrap && { maxWidth: "100%", height: "auto", minHeight: 32, "& .MuiChip-label": { whiteSpace: "normal", overflowWrap: "anywhere", py: 0.5 } }),
              }}
            />
          ))}
        </Stack>
      </Box>
    </Stack>
  );
}

/** A help item that includes drawer content and title, extending the chip definition. */
export type PageHelpItem = HelpChipItem & {
  title: React.ReactNode;
  content: React.ReactNode;
};
