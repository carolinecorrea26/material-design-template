import { Link, Stack, Typography } from '@mui/material';
import { getStorybookStoryUrl } from '../../../../config/storybook';

export type StoryExampleLink = readonly [id: string, label: string];

export default function StoryExampleLinks({ stories, caption = 'Storybook examples with sample answers' }: {
  stories?: readonly StoryExampleLink[]; caption?: string;
}) {
  if (!stories?.length) return null;
  return <Stack spacing={0.25}>
    <Typography variant="caption" color="text.secondary">{caption}</Typography>
    <Stack direction="row" useFlexGap gap={1.5} flexWrap="wrap" sx={{ typography: 'body2' }}>
      {stories.map(([id, label]) => <Link key={id} href={getStorybookStoryUrl(id)} target="_blank" rel="noopener noreferrer">{label}</Link>)}
    </Stack>
  </Stack>;
}
