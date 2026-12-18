import { Skeleton, Stack } from "@mui/material";
import { requirementText } from "../../domain/requirementContent";

export default function PageTransitionSkeleton() {
  return (
    <Stack role="status" aria-label={requirementText("interface.loading-page")} spacing={2} sx={{
      px: 1,
      py: 2,
      "@media (prefers-reduced-motion: reduce)": { "& .MuiSkeleton-root": { animation: "none" } },
    }}>
      <Skeleton aria-hidden="true" variant="rounded" height={50} />
      <Skeleton aria-hidden="true" variant="rounded" height={50} />
      <Skeleton aria-hidden="true" variant="rounded" height={50} />
    </Stack>
  );
}
