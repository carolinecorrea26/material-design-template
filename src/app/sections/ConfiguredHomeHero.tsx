import type { ComponentProps } from "react";
import HomeHero, { HomeQuoteSection } from "../../components/home/HomeHero";
import { quoteEligibilityPresentation } from "./ConfiguredEligibilityFields";
import { getPagePath } from "../../config/pages";
import { resolveTemplate } from "../../content";
export default function ConfiguredHomeHero(props: ComponentProps<typeof HomeHero>) {
  return <HomeHero {...props} eligibilityPresentation={quoteEligibilityPresentation()} resumePath={getPagePath("resume")} description={resolveTemplate(props.content.home.hero.description, props.activeAssociationId)} />;
}

export function ConfiguredHomeQuoteSection(props: Pick<ComponentProps<typeof HomeQuoteSection>, "content" | "onOpenQuote">) {
  return <HomeQuoteSection {...props} eligibilityPresentation={quoteEligibilityPresentation()} />;
}
