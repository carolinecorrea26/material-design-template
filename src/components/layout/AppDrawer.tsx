import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import {
  Box,
  Drawer,
  IconButton,
  Stack,
  SwipeableDrawer,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { PageBackButton } from "./PageTitle";
import { HeadingScope } from "./SectionHeading";
import { DrawerNavigation, type DrawerView } from './DrawerNavigation';
export { useDrawerNavigation } from './DrawerNavigation';

type DrawerEntry = DrawerView & { returnFocus: HTMLElement | null; returnScroll: number };

type AppDrawerProps = {
  open: boolean;
  onClose: () => void;
  /** Optional title shown in the standard drawer header with a close button.
   *  Omit when the content manages its own header. */
  title?: ReactNode;
  /** Accessible name for the drawer when `title` is omitted or is not plain text. */
  ariaLabel?: string;
  closeLabel?: string;
  /** Use SwipeableDrawer on mobile (recommended for user-initiated drawers). */
  swipeable?: boolean;
  mobilePresentation?: "bottom-sheet" | "side-panel";
  children: ReactNode;
};

export default function AppDrawer({
  open,
  onClose,
  title,
  ariaLabel,
  closeLabel = "Close drawer",
  swipeable = false,
  mobilePresentation = "bottom-sheet",
  children,
}: AppDrawerProps) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up("md"));
  const anchor = isDesktop || mobilePresentation === "side-panel" ? "right" : "bottom";
  const titleId = useId();
  const [history, setHistory] = useState<DrawerEntry[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const pendingPosition = useRef<{ focus: HTMLElement | null; scroll: number } | null>(null);
  const active = history.at(-1);
  const visibleTitle = active ? active.title : title;

  if (!open && history.length) setHistory([]);

  function openDrawer(view: DrawerView) {
    const trigger = document.activeElement;
    pendingPosition.current = { focus: null, scroll: 0 };
    setHistory(entries => [...entries, {
      ...view,
      returnFocus: trigger instanceof HTMLElement ? trigger : null,
      returnScroll: body.current?.scrollTop ?? 0,
    }]);
  }

  function goBack() {
    if (!active) return;
    pendingPosition.current = { focus: active.returnFocus, scroll: active.returnScroll };
    setHistory(entries => entries.slice(0, -1));
  }

  useLayoutEffect(() => {
    const position = pendingPosition.current;
    if (!position) return;
    pendingPosition.current = null;
    if (body.current) body.current.scrollTop = position.scroll;
    const target = position.focus?.isConnected ? position.focus : heading.current;
    target?.focus({ preventScroll: true });
  }, [history]);

  const paperAriaProps =
    visibleTitle != null
      ? { "aria-labelledby": titleId }
      : ariaLabel
        ? { "aria-label": ariaLabel }
        : {};

  const content = (
    <Box
      role="presentation"
      sx={{
        width: anchor === "right" ? { xs: "100vw", sm: 420, md: 480 } : "100%",
        height: anchor === "bottom" ? "75vh" : isDesktop ? "100%" : "100dvh",
        maxWidth: "100%",
        display: "flex",
        flexDirection: "column",
        bgcolor: "background.paper",
        borderTopLeftRadius: anchor === "bottom" ? 12 : 0,
        borderTopRightRadius: anchor === "bottom" ? 12 : 0,
      }}
    >
      {visibleTitle != null && (
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          spacing={2}
          sx={{
            px: 3,
            py: 2,
            borderColor: "divider",
            bgcolor: "background.paper",
          }}
        >
          <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
            {active && <PageBackButton onBack={goBack} />}
            <Typography component="h2" variant="h6" id={titleId} ref={heading} tabIndex={-1} sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
              {visibleTitle}
            </Typography>
          </Stack>
          <IconButton onClick={onClose} aria-label={closeLabel}>
            <CloseRoundedIcon />
          </IconButton>
        </Stack>
      )}
      <Box
        ref={body}
        sx={{
          px: 3,
          pb: 3,
          pt: visibleTitle != null ? 1 : 3,
          overflowY: "auto",
          flex: 1,
          bgcolor: "background.paper",
        }}
      >
        <DrawerNavigation.Provider value={openDrawer}>
          <HeadingScope level={visibleTitle != null ? 3 : 2}>
            <div hidden={Boolean(active)}>{children}</div>
            {history.map((entry, index) => (
              <div key={index} hidden={entry !== active}>{entry.content}</div>
            ))}
          </HeadingScope>
        </DrawerNavigation.Provider>
      </Box>
    </Box>
  );

  if (anchor === "bottom" && swipeable) {
    return (
      <SwipeableDrawer
        anchor="bottom"
        open={open}
        onClose={onClose}
        onOpen={() => {}}
        disableSwipeToOpen
        slotProps={{ paper: { ...paperAriaProps } }}
        sx={{
          "& .MuiDrawer-paper": {
            borderTopLeftRadius: 16,
            borderTopRightRadius: 16,
          },
        }}
      >
        {content}
      </SwipeableDrawer>
    );
  }

  return (
    <Drawer
      anchor={anchor}
      open={open}
      onClose={onClose}
      slotProps={{ paper: { ...paperAriaProps } }}
    >
      {content}
    </Drawer>
  );
}
