import type { ElementType } from "react";
import { Stack } from "@mui/material";
import SectionHeading from "./SectionHeading";

type CategoryHeaderProps = {
  label: string;
  icon?: ElementType;
};

/**
 * Heading with an optional icon for coverage category sections.
 * Icon renders in primary color; label renders in default text color.
 */
export default function CategoryHeader({
  label,
  icon: Icon,
}: CategoryHeaderProps) {
  return (
    <Stack direction="row" alignItems="center" gap={1}>
      {Icon && (
        <Icon
          sx={{
            color: "primary.main",
            fontSize: "2.125rem",
            flexShrink: 0,
          }}
        />
      )}
      <SectionHeading sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
        {label}
      </SectionHeading>
    </Stack>
  );
}
