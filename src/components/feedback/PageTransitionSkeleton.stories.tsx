import type { Meta, StoryObj } from "@storybook/react-vite";
import { Stack, Typography } from "@mui/material";
import PageTransitionSkeleton from "./PageTransitionSkeleton";
import navigation from "../../../requirements/global/workflows/navigation.json";
import forms from "../../../requirements/global/rules/forms.json";

const transition = navigation.workflows.find(workflow => workflow.id === "form-next-transition")!;
const loading = forms.rules.find(rule => rule.id === "form-transition-loading")!;

export default {
  id: "feedback-pagetransitionskeleton",
  title: "Components/Feedback and overlays/Loading and processing/Page transition",
  component: PageTransitionSkeleton,
} satisfies Meta<typeof PageTransitionSkeleton>;

export const Default: StoryObj<typeof PageTransitionSkeleton> = {
  render: () => (
    <Stack spacing={2} sx={{ maxWidth: 700 }}>
      <PageTransitionSkeleton />
      <Typography variant="h6" component="h1">{transition.name}</Typography>
      <Typography variant="body2" sx={{ whiteSpace: "pre-line" }}>{transition.statement}</Typography>
      <Typography variant="body2">{loading.statement}</Typography>
    </Stack>
  ),
};
