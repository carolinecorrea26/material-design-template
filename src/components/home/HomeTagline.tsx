import { Chip } from "@mui/material";
import VerifiedUserOutlinedIcon from "@mui/icons-material/VerifiedUserOutlined";

export default function HomeTagline({ label, quoteFirst = false }: { label: string; quoteFirst?: boolean }) {
  return (
    <Chip
      icon={<VerifiedUserOutlinedIcon />}
      label={label}
      variant="outlined"
      sx={{
        borderColor: "divider",
        bgcolor: "background.default",
        borderRadius: "999px",
        height: "auto",
        py: quoteFirst ? 0 : 0.5,
        fontWeight: 400,
        "& .MuiChip-label": {
          px: 1.5,
          py: quoteFirst ? 0.5 : 0.25,
          whiteSpace: "normal",
          overflowWrap: "anywhere",
        },
        "& .MuiChip-icon": { color: "primary.main", fontSize: "1.125rem", ml: 1 },
      }}
    />
  );
}
