import ComponentFixture from "../../../.storybook/fixtures/ComponentFixture";
import { useState } from "react";
import type { Meta } from "@storybook/react-vite";
import RateFrequencyControl, { type RateFrequency } from "./RateFrequencyControl";

const meta = {
  id: "coverage-commerce-ratefrequencycontrol",
  title: "Components/Coverage and pricing/Rate frequency/Selector",
  component: RateFrequencyControl,
  parameters: { standalone: true, docs: { description: { component: "Labeled monthly/annual control shared by quote and cart cost summaries." } }, layout: "padded" },
} satisfies Meta<typeof RateFrequencyControl>;

export default meta;

function Example({ aligned = false }: { aligned?: boolean }) {
  const [value, setValue] = useState<RateFrequency>(aligned ? "annual" : "monthly");
  return <ComponentFixture>{fixture => <RateFrequencyControl field={fixture.fieldSurfaces.coverageControls.mapping.fields.find(field => field.id === "rate-frequency")}
    value={value} onChange={setValue} justifyContent={aligned ? "end" : undefined} />}</ComponentFixture>;
}

export const Interactive = () => <Example />;
export const EndAligned = () => <Example aligned />;
