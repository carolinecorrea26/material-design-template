import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button, Link, Stack, Typography } from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import { createAppTheme } from '../../app/theme';
import { readSharedCatalog } from '../../persistence/sharedCatalog';
import { resolvePrototypeLibrary } from '../../domain/prototypeLibrary';
import { requirementText } from '../../domain/requirementContent';

const meta = {
  id: "forms-button",
  title: "Components/Actions/Buttons",
  component: Button,
  parameters: { standalone: true, layout: 'centered' },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Variants: Story = {
  render: () => <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
    <Button variant="contained">Primary action</Button>
    <Button variant="outlined">Secondary action</Button>
    <Button variant="text">Text action</Button>
  </Stack>,
};
export const ColorOverride: Story = {
  name: 'Theme color and button override',
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  render: (_args, context) => {
    const catalog = context.loaded.catalog as Awaited<ReturnType<typeof readSharedCatalog>>;
    const waepa = resolvePrototypeLibrary(catalog.data, 'waepa', catalog.revision);
    return <Stack spacing={4}>
      {[{ name: 'Theme color', theme: createAppTheme() }, { name: `${waepa.site.name.value} button color override`, theme: createAppTheme(waepa.client.theme) }].map(example =>
        <ThemeProvider key={example.name} theme={example.theme}>
          <Stack spacing={1.5}>
            <Typography variant="subtitle2">{example.name}</Typography>
            <Stack direction="row" spacing={2} useFlexGap flexWrap="wrap" alignItems="center">
              <Button variant="contained">{requirementText('navigation.next')}</Button>
              <Button variant="outlined">{requirementText('navigation.back')}</Button>
              <Link href="#" onClick={event => event.preventDefault()}>View details</Link>
            </Stack>
          </Stack>
        </ThemeProvider>)}
    </Stack>;
  },
};
export const States: Story = {
  render: () => <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
    <Button variant="contained" disabled>Disabled</Button>
    <Button variant="contained" loading>Saving</Button>
    <Button variant="contained" endIcon={<ArrowForwardRoundedIcon />}>{requirementText('navigation.next')}</Button>
  </Stack>,
};
export const Sizes: Story = {
  render: () => <Stack direction="row" spacing={2} alignItems="center">
    <Button variant="contained" size="small">Small</Button>
    <Button variant="contained" size="medium">Medium</Button>
    <Button variant="contained" size="large">Large</Button>
  </Stack>,
};

export const Corners: Story = {
  name: 'Button shape',
  render: () => <Stack spacing={3}>{(['pill', 'standard'] as const).map(buttonShape => (
    <ThemeProvider key={buttonShape} theme={createAppTheme({ type: 'preset', preset: 'default', buttonShape })}>
      <Stack spacing={1}>
        <Typography variant="body2">{buttonShape === 'pill' ? 'Pill' : 'Standard'}</Typography>
        <Stack direction="row" spacing={2} useFlexGap flexWrap="wrap">
          <Button variant="contained">Contained</Button>
          <Button variant="outlined">Outlined</Button>
        </Stack>
      </Stack>
    </ThemeProvider>
  ))}</Stack>,
};
