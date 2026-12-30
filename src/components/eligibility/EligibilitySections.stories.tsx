import type { Meta, StoryObj } from "@storybook/react-vite";
import EligibilitySections from "./EligibilitySections";
import EligibilityStoryForm from "../../../.storybook/eligibilityStoryForm";

const meta = {
  id: "pages-eligibility-your-information",
  title: "Components/Pages/Eligibility/Sections/Your information",
  component: EligibilitySections,
  parameters: { standalone: true, catalog: { position: 1 }, layout: "fullscreen", docs: { description: { component: "The member enters date of birth, ZIP or postal code, state or province and gender before choosing dependent coverage. The Home quote card and quote calculator share these fields and their validation." } } },
} satisfies Meta<typeof EligibilitySections>;
export default meta;

export const Default: StoryObj = {
  render: () => <EligibilityStoryForm>
    {props => <EligibilitySections {...props} pageSections={props.pageSections.filter(section => section.id === "selfEligibility")} />}
  </EligibilityStoryForm>,
};
export const ZipDerivedState: StoryObj = {
  parameters: { docs: { description: { story: "ZIP derives State initially. Change State manually to retain your choice; changing ZIP again derives a fresh State, matching the quote input group." } } },
  render: () => <EligibilityStoryForm initialValues={{ "zip-postal-code": "10001", "birth-date": "1990-05-14" }}>
    {props => <EligibilitySections {...props} pageSections={props.pageSections.filter(section => section.id === "selfEligibility")} />}
  </EligibilityStoryForm>,
};

export const AllowedResidencyOptions: StoryObj = {
  render: () => <EligibilityStoryForm eligibility={{ eligibleStates: ['NY', 'CA'] }}>{props => <EligibilitySections {...props} pageSections={props.pageSections.filter(section => section.id === 'selfEligibility')} />}</EligibilityStoryForm>,
};
