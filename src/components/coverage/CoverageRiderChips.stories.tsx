import type { Meta, StoryObj } from "@storybook/react-vite";
import portfolio from "../../../requirements/global/prototype-fixtures/portfolio.json";
import CoverageRiderChips from "./CoverageRiderChips";

const meta = {
  id: "coverage-commerce-coverageriderchips",
  title: "Components/Coverage and pricing/Rider chips",
  component: CoverageRiderChips,
  parameters: { standalone: true },
} satisfies Meta<typeof CoverageRiderChips>;

export default meta;

export const WithAndWithoutAmounts: StoryObj<typeof meta> = {
  args: {
    riders: portfolio.portfolios[0].coverages[0].riders,
  },
};
