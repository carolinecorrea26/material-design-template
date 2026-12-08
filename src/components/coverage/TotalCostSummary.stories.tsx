import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box } from "@mui/material";
import TotalCostSummary from "./TotalCostSummary";
import { requirementText } from '../../domain/requirementContent';

/**
 * TotalCostSummary is the shared "Total Estimated Cost" panel used by both
 * the Coverage page's estimated-cost panel and CoverageCart — already a
 * good single-component/multiple-consumer precedent. RateFrequencyControl is
 * the separate canonical owner of the labeled Monthly/Annual switch row.
 * `role="status"`/`aria-live="polite"` on the wrapping Box means any prop
 * change re-announces the whole panel to assistive tech, including
 * per-item recalculation spinners.
 */
const meta = {
  id: "coverage-commerce-totalcostsummary",
  title: "Components/Coverage and pricing/Total cost summary",
  component: TotalCostSummary,
  parameters: { standalone: true, docs: { description: { component: "Displays estimated costs on Coverage and in the coverage cart." } }, layout: "padded" },
} satisfies Meta<typeof TotalCostSummary>;

export default meta;

const sampleItems = [
  { id: "li", name: "Life Insurance", amount: 42.5 },
  { id: "di", name: "Disability Insurance", amount: 18.75 },
];
const monthlyTotal = sampleItems.reduce((total, item) => total + item.amount, 0);

export const Default: StoryObj = {
  render: () => (
    <Box sx={{ maxWidth: 360 }}>
      <TotalCostSummary items={sampleItems} total={monthlyTotal} />
    </Box>
  ),
};

export const AnnualSuffix: StoryObj = {
  name: 'Annual costs',
  render: () => (
    <Box sx={{ maxWidth: 360 }}>
      <TotalCostSummary items={sampleItems.map(item => ({ ...item, amount: item.amount * 12 }))} total={monthlyTotal * 12} totalSuffix="/yr" />
    </Box>
  ),
};

export const Calculating: StoryObj = {
  name: "Recalculating",
  render: () => (
    <Box sx={{ maxWidth: 360 }}>
      <TotalCostSummary
        items={sampleItems.map(item => ({ ...item, isCalculating: item.id === 'di' }))}
        total={monthlyTotal}
        isCalculating
      />
    </Box>
  ),
  parameters: { standalone: true,
    docs: {
      description: {
        story:
          "The disability estimate and the total update while the life estimate stays visible.",
      },
    },
  },
};

export const WithDisclaimer: StoryObj = {
  render: () => (
    <Box sx={{ maxWidth: 360 }}>
      <TotalCostSummary
        items={sampleItems}
        total={monthlyTotal}
        disclaimer={<><sup>1</sup>{requirementText('coverage.coverage-cart.quoted-cost-is-the-best-rate-available-final')}</>}
      />
    </Box>
  ),
};

export const TotalOnly: StoryObj = {
  render: () => <TotalCostSummary showItems={false} items={sampleItems} total={monthlyTotal} />,
};
