import type { Meta, StoryObj } from "@storybook/react-vite";
import HomeHero from "./HomeHero";
import withHomeStoryFrame from "../../../.storybook/homeSectionDecorator";
import ConfiguredHomeHero from '../../app/sections/ConfiguredHomeHero';
import { useStartApplication } from '../../app/useStartApplication';
import { getContent } from '../../content';
import { getActiveClient } from '../../config/client/getActiveClient';
import { readSharedCatalog, type SharedCatalog } from '../../persistence/sharedCatalog';
import ApplicationPageExample from '../../../.storybook/applicationPageExample';

const meta = {
  id: "pages-home-hero",
  title: "Components/Pages/Home/Sections/Hero",
  component: HomeHero,
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: { catalog: { position: 0 },
    layout: "fullscreen",
    docs: { description: { component: "Member badge, heading, introduction and entry actions, alongside either the instant-quote card or hero photograph. These pieces stay together as one section." } },
  },
  decorators: [withHomeStoryFrame],
} satisfies Meta<typeof HomeHero>;
export default meta;

function HeroExample({ variant }: { variant: 'default' | 'hero-image' }) {
  const startApplication = useStartApplication();
  return <ConfiguredHomeHero content={getContent()} effectiveBranding={getActiveClient().branding}
    variant={variant} isSingleTemplate={false} onApply={startApplication} />;
}

function example(variant: 'default' | 'hero-image'): StoryObj {
  return { render: (_args, context) => <ApplicationPageExample key={context.id} catalog={context.loaded.catalog as SharedCatalog}
    scenario={{ capability: 'multipleTerms', description: 'Home entry actions and quote calculator.', values: {}, estimatedRates: true }}>
    <HeroExample variant={variant} />
  </ApplicationPageExample> };
}
export const StandardQuote = example('default');
export const HeroImage = example('hero-image');
