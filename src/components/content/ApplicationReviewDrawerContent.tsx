import { Box, Stack, Typography } from "@mui/material";
import { quickDecisionName } from "../../content/interactionLabels";
import QuickDecisionDrawerContent, { InlineDrawerLink, QuickDecisionMark } from "./QuickDecisionExplainer";
import { useComponentContent } from "./ComponentContentContext";
import { useDrawerNavigation } from "../layout/AppDrawer";
export default function ApplicationReviewDrawerContent() {
  const { applicationReview: reviewHelp, howApplyingWorks } = useComponentContent().help;
  const openDrawer = useDrawerNavigation();
  const openQuickDecision = openDrawer && (() => openDrawer({
    title: howApplyingWorks.subDrawerTitles.quickDecision,
    content: <QuickDecisionDrawerContent />,
  }));

  function formatEmphasis(text: string) {
    return text.split(/\*\*(.+?)\*\*/g).map((part, index) => {
      if (index % 2 === 0) return part;
      return <strong key={index}>
        {part === quickDecisionName && openQuickDecision ? (
          <InlineDrawerLink onClick={openQuickDecision}><QuickDecisionMark /></InlineDrawerLink>
        ) : part}
      </strong>;
    });
  }

  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        {formatEmphasis(reviewHelp.intro)}
      </Typography>

      <Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {reviewHelp.requirementsIntro}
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
        {formatEmphasis(reviewHelp.decision)}
      </Typography>

      <Typography variant="body2" color="text.secondary">
        {formatEmphasis(reviewHelp.closingNote)}
      </Typography>
    </Stack>
  );
}

