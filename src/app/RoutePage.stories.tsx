import { useRef } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, Stack, Typography } from "@mui/material";
import FormRoutePage, { type FormRouteRenderProps } from "./RoutePage";
import {
  ApplicationFormContext, useApplicationForm,
  type ApplicationFormValues,
} from "./ApplicationFormContext";
import ApplicationPageExample, { type ApplicationPageScenario } from '../dev/preview/ApplicationPageExample';
import { readSharedCatalog, type SharedCatalog } from '../persistence/sharedCatalog';
import FieldRenderer from "../components/forms/FieldRenderer";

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
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: { docs: { description: { component: "Application frame: shared page/form surfaces, steps and breadcrumbs, heading/Back, help slot, notices, validation, transitions, saved values and Next. Pages supply their sections and shared pieces through the content slot. The saved component catalog records this role, contained components and internal parts; it does not replace React composition." } },  layout: "fullscreen" },
} satisfies Meta<typeof FormRoutePage>;

export default meta;

type Story = StoryObj;

const blank: ApplicationPageScenario = {
  capability: 'multipleTerms', description: 'Shared form validation with a local draft.', values: {},
};
const answered: ApplicationFormValues = {
  membership: 'yes', 'first-name': 'Jordan', 'last-name': 'Example', email: 'jordan@example.com',
};

function DemoFields({
  control,
  errors,
  allFields,
}: FormRouteRenderProps) {
  return (
    <Stack spacing={2.5}>
      {allFields.slice(0, 3).map((field) => (
        <FieldRenderer
          key={field.id}
          field={field}
          control={control}
          errors={errors}
        />
      ))}
    </Stack>
  );
}

export const StandardFormPage: Story = {
  name: "Standard form page",
  render: (_args, context) =>
    <ApplicationPageExample catalog={context.loaded.catalog as SharedCatalog} scenario={blank}>
      <FormRoutePage pageId="membership">{props => <DemoFields {...props} />}</FormRoutePage>
    </ApplicationPageExample>,
  parameters: {
    docs: {
      description: {
        story:
          "The real first application step with live client field configuration. It demonstrates the complete template: responsive progress navigation and breadcrumbs, page heading, react-hook-form fields, validation summary, and the shared Continue action. Submit it empty to see field errors and the shared page alert.",
      },
    },
  },
};

function SavingProgressExample() {
  const form = useApplicationForm();
  const pending = useRef<{ succeed: () => void; fail: () => void } | undefined>(undefined);
  const saveApplication = () => new Promise<null>((resolve, reject) => {
    pending.current = { succeed: () => resolve(null), fail: () => reject(new Error('Example save failed')) };
  });
  const finish = (result: 'succeed' | 'fail') => {
    pending.current?.[result]();
    pending.current = undefined;
  };
  return (
    <ApplicationFormContext.Provider value={{ ...form, saveApplication }}>
      <FormRoutePage pageId="membership">{props => <DemoFields {...props} />}</FormRoutePage>
      <Stack direction="row" spacing={1}>
        <Button onClick={() => finish('succeed')}>Complete simulated save</Button>
        <Button onClick={() => finish('fail')}>Fail simulated save</Button>
      </Stack>
    </ApplicationFormContext.Provider>
  );
}

export const InitialTransition: Story = {
  name: "Saving progress",
  render: (_args, context) =>
    <ApplicationPageExample catalog={context.loaded.catalog as SharedCatalog}
      scenario={{ ...blank, values: answered, description: 'Shared save, failure and retry with sample answers.' }}>
      <SavingProgressExample />
    </ApplicationPageExample>,
  parameters: {
    docs: {
      description: {
        story: "Select Next to begin the simulated save. Fail it to see the technical error and retry with the same answers. Complete the save to advance.",
      },
    },
  },
};

export const StandaloneVariant: Story = {
  name: "Standalone variant — no progress or actions",
  render: (_args, context) =>
    <ApplicationPageExample catalog={context.loaded.catalog as SharedCatalog} scenario={blank}>
      <FormRoutePage
        pageId="advisor-login"
        title="Standalone form"
        subhead="The same template can omit flow navigation and provide a custom submit action."
        formMaxWidth={500}
        hideActions
      >
        <Typography variant="body2" color="text.secondary">
          Advisor and confirmation routes use these template options when the
          main application stepper and shared Continue action do not apply.
        </Typography>
      </FormRoutePage>
    </ApplicationPageExample>,
};
