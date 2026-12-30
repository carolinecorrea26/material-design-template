import type { Meta, StoryObj } from "@storybook/react-vite";
import { Stack, Typography } from "@mui/material";
import LibraryTag from "../../components/docs/LibraryTag";
import { siteMigrationStages } from "../../domain/sites";
import presentation from "../../../requirements/global/configurations/presentation-tokens.json";

const meta = {
  id: "admin-tags",
  title: "Foundations/Colors/Status tags",
  component: LibraryTag,
  parameters: { standalone: true, layout: "padded" },
} satisfies Meta<typeof LibraryTag>;
export default meta;

export const SemanticColors: StoryObj<typeof meta> = {
  args: { label: "Requirements" },
  render: () => <Stack spacing={3}>
    {Object.values(presentation.tags).map(group => <Stack key={group.meaning} spacing={0.75}>
      <Typography variant="subtitle2">{group.meaning}</Typography>
      <Stack direction="row" useFlexGap flexWrap="wrap" gap={1}>
        {group.examples.map(label => <LibraryTag key={label} label={label} />)}
      </Stack>
    </Stack>)}
  </Stack>,
};

export const MigrationStages: StoryObj<typeof meta> = {
  args: { label: "Stakeholder review" },
  render: () => <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="flex-start" gap={1} sx={{ maxWidth: 420 }}>
    {siteMigrationStages.map(label => <LibraryTag key={label} label={label} />)}
  </Stack>,
};
