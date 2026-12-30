import type { Meta, StoryObj } from "@storybook/react-vite";
import EligibilitySections from "./EligibilitySections";
import EligibilityStoryForm from "../../../.storybook/eligibilityStoryForm";

const meta = {
  id: "pages-eligibility-spouse-information",
  title: "Components/Pages/Eligibility/Sections/Spouse information",
  component: EligibilitySections,
  parameters: { standalone: true, catalog: { position: 2 }, layout: "fullscreen", docs: { description: { component: "Selecting spouse coverage reveals the configured membership question, name, date of birth and required gender." } } },
} satisfies Meta<typeof EligibilitySections>;
export default meta;

export const Default: StoryObj = {
  render: () => <EligibilityStoryForm initialValues={{ dependents: ["spouse"] }}>
    {props => <EligibilitySections {...props} pageSections={props.pageSections.filter(section => section.id === "spouseSection")} />}
  </EligibilityStoryForm>,
};
