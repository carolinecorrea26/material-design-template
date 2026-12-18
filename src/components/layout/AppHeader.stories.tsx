import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import AppHeader from "./AppHeader";
import { getActiveClient } from "../../config/client/getActiveClient";
import {
  ApplicationFormContext,
  type ApplicationFormValues,
} from "../../app/ApplicationFormContext";

const meta = {
  id: "layout-appheader",
  title: "Components/Layout/Header",
  component: AppHeader,
  parameters: { docs: { description: { component: "Displays the portal brand, help actions, application menu, cart, and progress." } }, layout: "fullscreen" },
} satisfies Meta<typeof AppHeader>;

export default meta;

function LocalFormProvider({
  initialValues = {},
  children,
}: {
  initialValues?: ApplicationFormValues;
  children: React.ReactNode;
}) {
  const [values, setValues] = useState<ApplicationFormValues>(initialValues);
  return (
    <ApplicationFormContext.Provider
      value={{
        values,
        setPageValues: (pageValues) =>
          setValues((current) => ({ ...current, ...pageValues })),
        resetValues: () => setValues({}),
      }}
    >
      {children}
    </ApplicationFormContext.Provider>
  );
}

export const HomepageVariant: StoryObj = {
  render: () => <LocalFormProvider><AppHeader client={getActiveClient()} variant="homepage" /></LocalFormProvider>,
};
export const RecoveryVariant: StoryObj = {
  name: 'Recovery header — logo only',
  render: () => <LocalFormProvider><AppHeader client={getActiveClient()} variant="recovery" /></LocalFormProvider>,
};

export const ApplicationFormVariant: StoryObj = {
  name: "applicationForm variant, mid-flow with coverage in cart",
  render: () => (
      <LocalFormProvider
        initialValues={{
          coverageSelections: ["li-term"],
          productApplicants: { "li-term": ["member"] },
          coverageAmounts: { "li-term:member": 100000 },
        }}
      >
        <AppHeader client={getActiveClient()} variant="applicationForm" />
      </LocalFormProvider>
  ),
  parameters: {
    router: { initialEntries: ["/coverage"] },
    docs: {
      description: {
        story:
          "On the coverage page with one product already added: the progress bar reflects real getFormProgressPercent() output for this page, and the cart icon shows a real badge count from the seeded coverageSelections.",
      },
    },
  },
};

export const UtilityVariant: StoryObj = {
  name: 'variant="advisorLogin" (logo only, no menu/progress/cart)',
  render: () => <LocalFormProvider><AppHeader client={getActiveClient()} variant="advisorLogin" /></LocalFormProvider>,
  parameters: { router: { initialEntries: ["/advisor-login"] } },
};
