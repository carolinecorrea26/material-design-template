import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box, Typography } from "@mui/material";
import HomeHero from "./HomeHero";
import type { PrototypeLibrary } from "../../domain/prototypeLibrary";
import ComponentFixture from "../../../.storybook/fixtures/ComponentFixture";
import { quoteEligibilityPresentation } from '../../app/sections/ConfiguredEligibilityFields';

const meta = {
  id: "pages-home-hero",
  title: "Components/Pages/Home/Sections/Hero",
  component: HomeHero,
  parameters: { standalone: true, catalog: { position: 0 },
    layout: "fullscreen",
    docs: { description: { component: "The Site photograph carries the member introduction and application actions, with an optional vertical quote form. Single-page omits the actions and hides the photograph on mobile. The whole-page example includes the next section and Explore more." } },
  },
} satisfies Meta<typeof HomeHero>;
export default meta;

function HeroExample({ variant, fixture, single = false }: { variant: "default" | "hero-image"; fixture: PrototypeLibrary; single?: boolean }) {
  const client = fixture.client;
  const [action, setAction] = useState("");
  return (
    <>
      <HomeHero
        content={fixture.content}
        client={client}
        effectiveBranding={client.branding}
        variant={variant}
        isSingleTemplate={single}
        eligibilityPresentation={quoteEligibilityPresentation(fixture)}
        onApply={() => setAction("Start my application selected.")}
        onOpenQuote={() => setAction("Quote requested. The quote workflow is reviewed in its integration examples.")}
      />
      <Box role="status" sx={{ mt: action ? 2 : 0 }}><Typography>{action}</Typography></Box>
    </>
  );
}

export const StandardQuote: StoryObj = { render: () => <ComponentFixture>{fixture => <HeroExample fixture={fixture} variant="default" />}</ComponentFixture> };
export const HeroImage: StoryObj = { render: () => <ComponentFixture>{fixture => <HeroExample fixture={fixture} variant="hero-image" />}</ComponentFixture> };
export const SinglePage: StoryObj = { render: () => <ComponentFixture>{fixture => <HeroExample fixture={fixture} variant="hero-image" single />}</ComponentFixture> };
