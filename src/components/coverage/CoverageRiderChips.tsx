import { Chip, Stack, type SxProps, type Theme } from "@mui/material";
import { formatUSD } from "../../utils/formatUSD";

type CoverageRiderChipsProps = {
  riders?: readonly { name: string; amount?: number | null }[];
  sx?: SxProps<Theme>;
};

export default function CoverageRiderChips({ riders, sx }: CoverageRiderChipsProps) {
  if (!riders?.length) return null;

  return (
    <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" sx={sx}>
      {riders.map(({ name, amount }) => (
        <Chip
          key={name}
          label={amount == null ? name : `${name}: ${formatUSD(amount, 0)}`}
          size="small"
          variant="outlined"
        />
      ))}
    </Stack>
  );
}
