import { Box, Stack, Typography } from "@mui/material";
import { quickDecisionName } from "../../content/interactionLabels";
import QuickDecisionDrawerContent, { InlineDrawerLink, QuickDecisionMark } from "./QuickDecisionExplainer";
import { useComponentContent } from "./ComponentContentContext";
import { useDrawerNavigation } from "../layout/AppDrawer";
export default function ApplicationReviewDrawerContent() {
  const { applicationReview: reviewHelp, howApplyingWorks } = useComponentContent().help;
  const openDrawer = useDrawerNavigation();
  const [beforeMark, ...afterMark] = reviewHelp.closingNote.split(quickDecisionName);
  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        {reviewHelp.intro}
      </Typography>

      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
          {reviewHelp.whatToExpectTitle}
        </Typography>
        <Stack component="ul" spacing={1} sx={{ m: 0, pl: 2.5 }}>
          {reviewHelp.whatToExpectItems.map((item, i) => (
            <Typography
              key={i}
              component="li"
              variant="body2"
              color="text.secondary"
            >
              {item}
            </Typography>
          ))}
        </Stack>
      </Box>

      <Typography variant="body2" color="text.secondary">
        {openDrawer && afterMark.length ? <>
          {beforeMark}
          <InlineDrawerLink onClick={() => openDrawer({
            title: howApplyingWorks.subDrawerTitles.quickDecision,
            content: <QuickDecisionDrawerContent />,
          })}>
            <QuickDecisionMark />
          </InlineDrawerLink>
          {afterMark.join(quickDecisionName)}
        </> : reviewHelp.closingNote}
      </Typography>
    </Stack>
  );
}

