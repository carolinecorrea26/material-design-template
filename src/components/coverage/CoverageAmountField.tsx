import { Box, Typography } from "@mui/material";
import type { ComponentProps } from "react";
import { formatUSD } from "../../utils/formatUSD";
import ControlledFieldRenderer from "../forms/ControlledFieldRenderer";

type Props = ComponentProps<typeof ControlledFieldRenderer> & { displayAmount?: number };

/** Shared by application and quote product cards. */
export default function CoverageAmountField({ displayAmount, ...input }: Props) {
  if (input.field.inputType !== "dropdown" || displayAmount === undefined) {
    return <ControlledFieldRenderer {...input} />;
  }

  return (
    <Box component="dl" id={input.field.id} sx={{ m: 0, py: 1 }}>
      <Typography component="dt" variant="caption" color="text.secondary">{input.field.label}</Typography>
      <Typography component="dd" variant="body1" sx={{ m: 0 }}>{formatUSD(displayAmount, 0)}</Typography>
    </Box>
  );
}
