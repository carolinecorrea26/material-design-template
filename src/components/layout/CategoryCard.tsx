import type { ReactNode } from "react";
import type { ElementType } from "react";
import { Box, Stack } from "@mui/material";
import CategoryHeader from "./CategoryHeader";
import { HeadingScope } from "./SectionHeading";
import { CATEGORY_SECTION_SX } from "../../config/constants";
import presentation from "../../../requirements/global/configurations/presentation-tokens.json";

type CategoryCardProps = {
  label: string;
  icon?: ElementType;
  children: ReactNode;
};

/**
 * Surface card wrapping a category header + content stack.
 * Used on Payment, Beneficiary, and ProductCatalog pages.
 */
export default function CategoryCard({
  label,
  icon: CatIcon,
  children,
}: CategoryCardProps) {
  return (
    <Box sx={CATEGORY_SECTION_SX}>
      <CategoryHeader label={label} icon={CatIcon} />
      <Stack spacing={2} sx={{ mt: presentation.headings.contentGap }}>
        <HeadingScope>{children}</HeadingScope>
      </Stack>
    </Box>
  );
}
