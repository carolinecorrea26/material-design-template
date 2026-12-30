import type { ComponentProps } from "react";
import HomeHero, { HomeQuoteSection } from "../../components/home/HomeHero";
import { quoteEligibilityPresentation } from "./ConfiguredEligibilityFields";
import { getPagePath } from "../../config/pages";
import { resolveTemplate } from "../../content";
import type { PrototypeLibrary } from "../../domain/prototypeLibrary";
type Preview = { library?: PrototypeLibrary };

export default function ConfiguredHomeHero({ library, ...props }: ComponentProps<typeof HomeHero> & Preview) {
  return <HomeHero {...props} eligibilityPresentation={quoteEligibilityPresentation(library)} resumePath={getPagePath("resume")} description={resolveTemplate(props.content.home.hero.description, props.activeAssociationId)} />;
}

export function ConfiguredHomeQuoteSection({ library, ...props }: Pick<ComponentProps<typeof HomeQuoteSection>, "content" | "onOpenQuote"> & Preview) {
  return <HomeQuoteSection {...props} eligibilityPresentation={quoteEligibilityPresentation(library)} />;
}
