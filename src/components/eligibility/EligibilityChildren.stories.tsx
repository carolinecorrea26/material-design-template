import type { Meta, StoryObj } from "@storybook/react-vite";
import EligibilitySections from "./EligibilitySections";
import EligibilityStoryForm from "../../../.storybook/eligibilityStoryForm";

const meta = {
  id: "pages-eligibility-children-information",
  title: "Components/Pages/Eligibility/Sections/Children information",
  component: EligibilitySections,
  parameters: { standalone: true, catalog: { position: 3 }, layout: "fullscreen", docs: { description: { component: "Add, edit and remove child records with the shared DynamicList. The whole-page notice-only example shows the configured alternative." } },
    review: { scope: 'section-example', references: [{ label: 'Child notice without collection', storyId: 'pages-eligibility-whole-page--notice-only-children' }] } },
} satisfies Meta<typeof EligibilitySections>;
export default meta;

export const Empty: StoryObj = {
  render: () => <EligibilityStoryForm initialValues={{ dependents: ["child"], children: [] }}>
    {props => <EligibilitySections {...props} pageSections={props.pageSections.filter(section => section.id === "childSection")} />}
  </EligibilityStoryForm>,
};
export const WithChild: StoryObj = {
  render: () => <EligibilityStoryForm initialValues={{ dependents: ["child"], children: [{ "child-first-name": "Avery", "child-last-name": "Morgan", "child-birth-date": "2015-05-14", "child-gender": "female", "child-full-time-student": "yes" }] }}>
    {props => <EligibilitySections {...props} pageSections={props.pageSections.filter(section => section.id === "childSection")} />}
  </EligibilityStoryForm>,
};

export const WithoutStudentQuestion: StoryObj = {
  render: () => <EligibilityStoryForm eligibility={{ includeStudent: false }} initialValues={{ dependents: ['child'] }}>{props => <EligibilitySections {...props} pageSections={props.pageSections.filter(section => section.id === 'childSection')} />}</EligibilityStoryForm>,
};
export const AdditionalChildQuestions: StoryObj = {
  render: () => <EligibilityStoryForm eligibility={{ includeStudent: true, includeArmedForces: true }} initialValues={{ dependents: ['child'] }}>{props => <EligibilitySections {...props} pageSections={props.pageSections.filter(section => section.id === 'childSection')} />}</EligibilityStoryForm>,
};
