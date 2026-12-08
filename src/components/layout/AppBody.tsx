import { useEffect, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { Box } from "@mui/material";

type AppBodyProps = {
  children: ReactNode;
};

export default function AppBody({ children }: AppBodyProps) {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pathname]);

  return (
    <Box
      component="main"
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
        // backgroundColor: "#f9fafc",
      }}
    >
      {children}
    </Box>
  );
}
