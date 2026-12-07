import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { Box, Button, Stack, ThemeProvider, Typography } from "@mui/material";
import ProgressStep, { Breadcrumbs } from "./ProgressStep";
import {
  ApplicationFormContext,
  type ApplicationFormValues,
} from "../../app/ApplicationFormContext";
import { generateFormDataUpToPage } from "../../dev/utils/generateFormData";
import { createAppTheme } from "../../app/theme";
import type { PageId } from "../../types";
import FormRoutePage from "../../app/RoutePage";
import { SinglePageFlowContext } from "../../app/SinglePageFlowContext";
import ApplicationPageExample from "../../../.storybook/applicationPageExample";
import { readSharedCatalog, type SharedCatalog } from "../../persistence/sharedCatalog";
import {
  ApplicationSessionContext,
  type ApplicationSessionContextValue,
} from "../../app/ApplicationSessionContext";

const meta = {
  id: "navigation-progressstep",
  title: "Components/Navigation/Main steps and breadcrumbs",
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: { docs: { description: { component: "Main steps show application progress; breadcrumbs show pages within the current main step." } }, layout: "fullscreen" },
} satisfies Meta;

export default meta;

type Story = StoryObj;

function withDemoValues(
  values: ApplicationFormValues,
  children: ReactNode,
  session: Partial<ApplicationSessionContextValue> = {},
) {
  const sessionValue: ApplicationSessionContextValue = {
    reviewSubmitted: false,
    advisorApplicantFlow: false,
    markReviewSubmitted: () => {},
    setAdvisorApplicantFlow: () => {},
    resetApplicationSession: () => {},
    ...session,
  };

  return (
    <ApplicationSessionContext.Provider value={sessionValue}>
      <ApplicationFormContext.Provider
        value={{ values, setPageValues: () => {}, resetValues: () => {} }}
      >
        {children}
      </ApplicationFormContext.Provider>
    </ApplicationSessionContext.Provider>
  );
}

function DemoPageContent({ label }: { label: string }) {
  return (
    <Box sx={{ p: 3, border: "1px dashed", borderColor: "divider", borderRadius: 2 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
    </Box>
  );
}

export const CollapsedSteps: Story = {
  name: "No coverage selected",
  render: () => withDemoValues({}, (
    <ProgressStep pageId="eligibility">
      <DemoPageContent label="Eligibility page content" />
    </ProgressStep>
  )),
};

export const ExpandedWithHealthBreadcrumb: Story = {
  name: "Health breadcrumb",
  render: () => {
    const pageId = "health-si";
    return withDemoValues(generateFormDataUpToPage(pageId), (
      <ProgressStep pageId={pageId}>
        <Box sx={{ mb: 2 }}><Breadcrumbs pageId={pageId} /></Box>
        <DemoPageContent label="Health — Simplified Issue page content" />
      </ProgressStep>
    ));
  },
};

const navigationScenario = {
  capability: 'multipleTerms' as const,
  description: 'Main steps show application stages. Breadcrumbs show pages within the current main step. These examples use the real navigation and global template flow; permitted back navigation stops at a local message.',
  values: { membership: 'yes', 'birth-date': '1990-01-01', 'state-province': 'VA', 'zip-postal-code': '22101', dependents: [],
    coverageSelections: ['li-10yr'], productApplicants: { 'li-10yr': ['member'] }, coverageAmounts: { 'li-10yr:member': 100000 } },
};

function PendingCompletionControls() {
  return <Stack direction="row" spacing={2} sx={{ mt: 2 }}>
    <Button onClick={() => window.dispatchEvent(new CustomEvent('form:pendingbreadcrumbcompletion', { detail: 'contact' }))}>Mark Contact complete before navigation</Button>
    <Button onClick={() => window.dispatchEvent(new CustomEvent('form:pendingbreadcrumbcompletion', { detail: null }))}>Reset completion</Button>
  </Stack>;
}

type NavigationState = {
  pageId?: PageId;
  breadcrumbsOnly?: boolean;
  session?: Partial<ApplicationSessionContextValue>;
  navigationPending?: boolean;
  pendingCompletion?: boolean;
  mobile?: boolean;
  hidden?: boolean;
};

function NavigationStateExample({
  catalog, pageId = 'contact', breadcrumbsOnly = false, session = {}, navigationPending = false,
  pendingCompletion = false, mobile = false, hidden = false,
}: NavigationState & { catalog: SharedCatalog }) {
  const content = <><Breadcrumbs pageId={pageId} />{pendingCompletion && <PendingCompletionControls />}</>;
  const navigation = hidden ? <FormRoutePage pageId="advisor-login" hideActions><DemoPageContent label="Standalone page: main steps and breadcrumbs are omitted by the application frame." /></FormRoutePage>
    : breadcrumbsOnly ? <Box sx={{ p: 3 }}>{content}</Box>
    : <ProgressStep pageId={pageId}>{content}<DemoPageContent label="Page content supplied to the shared application frame." /></ProgressStep>;
  return <ApplicationPageExample catalog={catalog} scenario={navigationScenario}>
    {withDemoValues(navigationScenario.values,
      <SinglePageFlowContext.Provider value={navigationPending ? { pageId, navigationPending: true, goToSection: () => {}, completeSection: () => {}, setNavigationPending: () => {} } : null}>
        {mobile ? <ThemeProvider theme={createAppTheme('default', { forceMobileLayout: true })}>{navigation}</ThemeProvider> : navigation}
      </SinglePageFlowContext.Provider>, session)}
  </ApplicationPageExample>;
}

const mainStepStates = {
  current: {},
  first: { pageId: 'membership' },
  singlePageStep: { pageId: 'coverage' },
  submitted: { session: { reviewSubmitted: true } },
  advisorHandoff: { session: { advisorApplicantFlow: true } },
} satisfies Record<string, NavigationState>;

export const MainStepsStates: StoryObj<{ state: keyof typeof mainStepStates }> = {
  name: 'Main step states',
  args: { state: 'current' },
  argTypes: {
    state: {
      options: Object.keys(mainStepStates),
      control: { type: 'select', labels: {
        current: 'Completed, current and upcoming',
        first: 'First step active',
        singlePageStep: 'Step with one page',
        submitted: 'Locked after submission',
        advisorHandoff: 'Advisor handoff locks',
      } },
    },
  },
  render: ({ state }, { id, loaded }) => <NavigationStateExample key={`${id}:${state}`} catalog={loaded.catalog as SharedCatalog} {...mainStepStates[state]} />,
};

export const MainStepsHidden: Story = {
  name: 'Standalone page',
  render: (_args, context) => <NavigationStateExample key={context.id} catalog={context.loaded.catalog as SharedCatalog} hidden />,
};

const breadcrumbStates = {
  current: {},
  first: { pageId: 'beneficiary' },
  last: { pageId: 'profile' },
  pending: { navigationPending: true },
} satisfies Record<string, NavigationState>;

export const BreadcrumbStates: StoryObj<{ state: keyof typeof breadcrumbStates }> = {
  name: 'Breadcrumb states',
  args: { state: 'current' },
  argTypes: {
    state: {
      options: Object.keys(breadcrumbStates),
      control: { type: 'select', labels: {
        current: 'Completed, current and upcoming',
        first: 'First breadcrumb active',
        last: 'Last breadcrumb active',
        pending: 'Navigation pending',
      } },
    },
  },
  render: ({ state }, { id, loaded }) => <NavigationStateExample key={`${id}:${state}`} catalog={loaded.catalog as SharedCatalog} breadcrumbsOnly {...breadcrumbStates[state]} />,
};

export const BreadcrumbsPendingCompletion: Story = {
  name: 'Completion before navigation',
  render: (_args, context) => <NavigationStateExample key={context.id} catalog={context.loaded.catalog as SharedCatalog} breadcrumbsOnly pendingCompletion />,
};

export const MobileStates: Story = {
  name: 'Mobile accordion',
  render: (_args, context) => <NavigationStateExample key={context.id} catalog={context.loaded.catalog as SharedCatalog} mobile />,
};
