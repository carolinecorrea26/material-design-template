import { Fragment } from "react";
import { Box, Link, Typography } from "@mui/material";

export default function SiteLaunchLink({ url, label, showLabel }: { url: string; label: string; showLabel?: boolean }) {
  const segments = url.split(/(?<=[./])(?!\/)|(?=[?&])/);
  return <Box>
    {showLabel && <Typography variant="caption" color="text.secondary">{label}</Typography>}
    <Link href={url} title={label} target="_blank" rel="noopener noreferrer" variant="body2"
      sx={{ display: "block", overflowWrap: "break-word" }}>
      {segments.map((segment, index) => <Fragment key={index}>{index > 0 && <wbr />}{segment}</Fragment>)}
    </Link>
  </Box>;
}
