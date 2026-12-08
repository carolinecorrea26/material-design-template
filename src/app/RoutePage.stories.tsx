import { useRef, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@mui/material";
import FormRoutePage from "./RoutePage";
import {
  ApplicationFormContext,
  type ApplicationFormValues,
} from "./ApplicationFormContext";
import AdvisorLogin from '../pages/AdvisorLogin';
import Membership from '../pages/Membership';

/**
 * FormRoutePage is the application's de-facto page template. Seventeen
 * routed pages use it to compose PageShell, FormShell, PageHeader, PageNav,
 * ProgressStep, react-hook-form state, validation feedback, transitions,
 * autosave persistence, and back/next routing. The individual pieces have
 * component stories; this page documents the real composition that binds
 * them together.
 */
const meta = {
  id: "application-patterns-application-page-template",
  title: "Components/Layout/Application page template",
  component: FormRoutePage,
  parameters: { docs: { description: { component: "Shared application form with navigation, validation, and save states. Each page supplies its own fields and content." } }, pageBody: true, layout: "fullscreen" },
} satisfies Meta<typeof FormRoutePage>;

export default meta;

type Story = StoryObj;

function withValues(values: ApplicationFormValues, children: ReactNode) {
  return (
    <ApplicationFormContext.Provider
      value={{ values, setPageValues: () => {}, resetValues: () => {} }}
    >
      {children}
    </ApplicationFormContext.Provider>
  );
}

export const StandardFormPage: Story = {
  name: "Standard form page",
  render: () => withValues({}, <Membership />),
  parameters: {
    docs: {
      description: {
        story:
          "Choose Next with the required fields empty to see the summary and field errors.",
      },
    },
  },
};

function SavingProgressExample() {
  const completeSave = useRef<(() => void) | null>(null);
  return (
    <ApplicationFormContext.Provider
      value={{
        values: {},
        setPageValues: () => {},
        resetValues: () => {},
        saveApplication: () => new Promise(resolve => { completeSave.current = () => resolve(null); }),
      }}
    >
      <Membership />
      <Button onClick={() => completeSave.current?.()}>Complete save</Button>
    </ApplicationFormContext.Provider>
  );
}

export const InitialTransition: Story = {
  name: "Saving progress",
  render: () => <SavingProgressExample />,
  parameters: {
    docs: {
      description: {
        story: "Fill in the required fields and submit to see the loading placeholders while the save is pending. Complete the save to finish navigation.",
      },
    },
  },
};

export const StandaloneVariant: Story = {
  name: "Advisor sign-in frame",
  tags: ['!dev'],
  render: () => withValues({}, <AdvisorLogin />),
};
