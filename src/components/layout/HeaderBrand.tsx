import { useState } from "react";
import { Box, Typography } from "@mui/material";
import type { ClientBranding } from "../../domain/configuration";

/** The applicant header and the theme preview use the same logo sizing and fallback. */
export default function HeaderBrand({ branding, onClick }: { branding: ClientBranding; onClick?: () => void }) {
  const [failedLogo, setFailedLogo] = useState<string>();
  const cursor = onClick ? "pointer" : "default";
  return <Box sx={{ display: "flex", alignItems: "center", minWidth: 0 }}>
    {failedLogo === branding.logo
      ? <Typography variant="h6" noWrap sx={{ cursor }} onClick={onClick}>{branding.name}</Typography>
      : <Box component="img" src={branding.logo} alt={branding.logoAlt}
          onError={() => setFailedLogo(branding.logo)} onClick={onClick}
          sx={{
            height: "auto", width: "auto", maxWidth: { xs: "min(100%, 200px)", sm: "min(100%, 250px)" },
            maxHeight: 35, display: "block", cursor,
          }} />}
  </Box>;
}
