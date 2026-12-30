import { useState, type ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box, Button } from "@mui/material";
import QuoteCalculator from "../../app/workflows/QuoteCalculator";
import ApplicationPageExample, { type ApplicationPageScenario } from '../../dev/preview/ApplicationPageExample';
import { readSharedCatalog, type SharedCatalog } from '../../persistence/sharedCatalog';
import { getPrototypeLibrary } from '../../domain/prototypeLibrary';
import { monthlyPremium, pricingFormulas } from '../../domain/pricingFormulas.mjs';
import pricingDocument from "../../../requirements/global/coverage/formulas/pricing.json";

const formulas = pricingFormulas(pricingDocument);
const estimate: ComponentProps<typeof ApplicationPageExample>['quote'] = async request => {
  const product = getPrototypeLibrary()?.products.find(product => product.id === request.productKey);
  if (!product) throw new Error(`Missing Storybook quote product: ${request.productKey}`);
  const monthly = monthlyPremium(formulas, product.categoryId, request.amount, request.riders);
  return { mode: 'mock', premiumCents: Math.round(monthly * 12 * 100), expiresAt: Date.now() + 60000, authority: 'Synthetic Storybook estimate; not an insurance quote' };
};

/**
 * QuoteCalculator is a self-contained drawer quote tool (it wraps its own
 * AppDrawer, unlike ProductCatalog which is fully prop-driven) — eligibility
 * → category selection → coverage questions → per-product estimate →
 * "Apply" hands off to the Membership page through ApplicationFormContext. Triggered
 * from the Home page. `collectEligibility` toggles
 * whether date of birth, ZIP, state and gender are collected inside the drawer itself
 * (standalone) versus assumed already known and passed via
 * `initialEligibility` (Home page trigger, where a card collects them
 * first).
 */
const meta = {
  id: "coverage-commerce-quotecalculator",
  title: "Components/Coverage and pricing/Quote calculator",
  component: QuoteCalculator,
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: { docs: { description: { component: "Collects eligibility and coverage choices to estimate an applicant's cost." } }, layout: "fullscreen", standalone: true },
} satisfies Meta<typeof QuoteCalculator>;

export default meta;

function QuoteCalculatorDemo(
  props: Omit<React.ComponentProps<typeof QuoteCalculator>, "open" | "onClose">,
) {
  const [open, setOpen] = useState(true);
  return (
    <Box sx={{ p: 2 }}>
      <Button variant="outlined" onClick={() => setOpen(true)}>
        Reopen quote calculator
      </Button>
      <QuoteCalculator {...props} open={open} onClose={() => setOpen(false)} />
    </Box>
  );
}

const answersFromHome = { birthday: '1990-05-14', zipCode: '10001', state: 'NY', gender: 'female' };
function quoteExample(capability: ApplicationPageScenario['capability'], collectEligibility: boolean): NonNullable<StoryObj['render']> {
  return (_args, context) =>
    <ApplicationPageExample key={context.id} catalog={context.loaded.catalog as SharedCatalog}
      scenario={{ capability, description: 'Estimate coverage with fictional answers and apply to the local Membership preview.', values: {} }} quote={estimate}>
      <QuoteCalculatorDemo collectEligibility={collectEligibility} initialEligibility={collectEligibility ? undefined : answersFromHome} />
    </ApplicationPageExample>;
}

export const CollectsEligibility: StoryObj = {
  name: 'Standalone quote with eligibility inputs',
  render: quoteExample('standard', true),
};

export const MultipleTermProducts: StoryObj = {
  name: 'Multiple term product estimates',
  render: quoteExample('multipleTerms', false),
  parameters: { docs: { description: { story: 'Compare the configured term products and the estimates for their elected amounts and riders.' } } },
};

export const EligibilityAlreadyKnown: StoryObj = {
  name: 'Apply with answers from Home',
  render: quoteExample('standard', false),
  parameters: { docs: { description: { story: 'Choose a Life category, answer its questions and reveal products. Apply checks for an election. Add coverage and apply to continue to Membership with the quote answers.' } } },
};
