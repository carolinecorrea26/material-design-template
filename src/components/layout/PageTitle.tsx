import { requirementText } from "../../domain/requirementContent";
import { Box, IconButton, Stack, Typography } from "@mui/material";
import ArrowBackIosRoundedIcon from "@mui/icons-material/ArrowBackIosRounded";
import type { ReactNode } from "react";
import presentation from "../../../requirements/global/configurations/presentation-tokens.json";

type PageTitleProps = {
  title: ReactNode;
  subhead?: ReactNode;
  onBack?: () => void;
  headingLevel?: 1 | 2;
};

export function PageBackButton({ onBack }: { onBack: () => void }) {
  return (
    <IconButton
      onClick={onBack}
      aria-label={requirementText("navigation.back")}
      sx={{ color: "#8fa1b9", ml: "-8px !important", p: 0.75 }}
    >
      <ArrowBackIosRoundedIcon sx={{ fontSize: "1rem" }} />
    </IconButton>
  );
}

export default function PageTitle({
  title,
  subhead,
  onBack,
  headingLevel = 1,
}: PageTitleProps) {
  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={1}>
        {onBack && <PageBackButton onBack={onBack} />}
        <Typography variant="h3" component={`h${headingLevel}`} sx={{ minWidth: 0, overflowWrap: "anywhere" }}>{title}</Typography>
      </Stack>
      {subhead ? (
        <Typography
          component="p"
          variant="subtitle1"
          color="text.secondary"
          sx={{ mt: presentation.headings.descriptionGap, maxWidth: "65ch", overflowWrap: "anywhere" }}
        >
          {subhead}
        </Typography>
      ) : null}
    </Box>
  );
}
