import { useLayoutEffect, type ReactNode } from "react";
import { Box } from "@mui/material";
import { useLocation } from "react-router-dom";
import { useFormPageHeight, usePendingFormLocation } from "../../app/formPageTransition";

type AppBodyProps = {
  children: ReactNode;
  animateFormTransition?: boolean;
};

export default function AppBody({ children, animateFormTransition = false }: AppBodyProps) {
  const { pathname } = useLocation();
  const pending = usePendingFormLocation();
  const body = useFormPageHeight(pathname, Boolean(pending), animateFormTransition);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);

  return (
    <Box
      component="main"
      ref={body}
      id="main-content"
      tabIndex={-1}
      sx={{
        width: "100%",
        maxWidth: { lg: 1200 },
        marginLeft: "auto",
        marginRight: "auto",
        px: { xs: 2, sm: 3, md: 4 },
        pt: 4,
        pb: 4,
        flex: 1,
        display: "flex",
        flexDirection: "column",
        minHeight: "85vh",
        boxSizing: "border-box",
        // The split landing page owns its gutters, including inside applicant previews.
        "&:has(.Home-split)": { maxWidth: "none", px: 0, pt: 0 },
      }}
    >
      {children}
    </Box>
  );
}
