import type { Meta, StoryObj } from "@storybook/react-vite";
import PageTransitionSkeleton from "./PageTransitionSkeleton";

export default {
  id: "feedback-pagetransitionskeleton",
  title: "Components/Feedback and overlays/Loading and processing/Page transition",
  component: PageTransitionSkeleton,
} satisfies Meta<typeof PageTransitionSkeleton>;

export const Default: StoryObj<typeof PageTransitionSkeleton> = {};
