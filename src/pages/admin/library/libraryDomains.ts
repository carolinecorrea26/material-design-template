import { lazy, type ComponentType } from "react";
import LibraryOverview from "./overview/LibraryOverview";
import StoredPagesLibrary from "./pages/StoredPagesLibrary";
import FormsLibrary from "./forms/FormsLibrary";
import StoredFieldsLibrary from "./fields/StoredFieldsLibrary";
import StoredComponentsLibrary from "./components/StoredComponentsLibrary";
import CoverageLibrary from "./coverage/CoverageLibrary";
import RulesLibrary from "./rules/RulesLibrary";
import ValidationLibrary from "./validation/ValidationLibrary";
import ConfigurationsLibrary from "./configurations/ConfigurationsLibrary";
import ContentLibrary from "./content/ContentLibrary";
import AccessibilityLibrary from "./accessibility/AccessibilityLibrary";
import AnalyticsLibrary from "./analytics/AnalyticsLibrary";

const StoredFlowsLibrary = lazy(() => import("./flows/StoredFlowsLibrary"));
const CommunicationsLibrary = lazy(() => import("./emails/CommunicationsLibrary"));
const RequirementChangesLibrary = lazy(() => import("./changes/RequirementChangesLibrary"));

type LibraryTab = {
  id: string;
  label: string;
  description: string;
  view: ComponentType<{ siteKey: string; domain?: string }>;
  standalone?: boolean;
};

/** The Library and Admin Center home share navigation, descriptions and view ownership. */
export const libraryTabs: LibraryTab[] = [
  {
    id: "overview", label: "Overview", view: LibraryOverview,
    description: "Site, Association and TPA information, with an interactive Site preview.",
  },
  {
    id: "pages", label: "Pages", view: StoredPagesLibrary,
    description: "Browse pages by flow, requirement and available fields, grouped by page, modal and drawer. Select a Site to see its configured requirements, including pages set to none. Page sequence is defined by the navigation rules for each flow.",
  },
  {
    id: "forms", label: "Forms", view: FormsLibrary,
    description: "Inventory of application pages, calculators, dialogs and embedded forms, with internal or external hosting, providers and prototype implementation.",
  },
  {
    id: "fields", label: "Fields", view: StoredFieldsLibrary,
    description: "Browse field definitions and see which page sections, drawers, and modals use them.",
  },
  {
    id: "components", label: "Components", view: StoredComponentsLibrary,
    description: "The complete shared component reference used by Storybook, with examples and application placements.",
  },
  {
    id: "flows", label: "Flows", view: StoredFlowsLibrary,
    description: "Explore application journeys as branching diagrams or detailed steps.",
  },
  {
    id: "coverage", label: "Coverage", view: CoverageLibrary,
    description: "Browse products, riders, and amount schedules for the selected Site.",
  },
  {
    id: "rules", label: "Rules", view: RulesLibrary,
    description: "Review application behavior, coverage policies, and calculations.",
  },
  {
    id: "validation", label: "Validations", view: ValidationLibrary,
    description: "Page errors, field errors, and application recovery and processing states.",
  },
  {
    id: "configurations", label: "Configurations", view: ConfigurationsLibrary,
    description: "Applicant, coverage, theme and portal settings for the selected scope.",
  },
  {
    id: "content", label: "Content", view: ContentLibrary,
    description: "Shared wording, images, links and documents, with global defaults, effective Site values and all usage references.",
  },
  {
    id: "emails", label: "Emails", view: CommunicationsLibrary,
    description: "Inspect transactional email templates and their contact configuration.",
  },
  {
    id: "accessibility", label: "Accessibility", view: AccessibilityLibrary, standalone: true,
    description: "Accessibility tracking setup, prototype concerns and WCAG 2.2 AA review.",
  },
  {
    id: "analytics", label: "Analytics", view: AnalyticsLibrary,
    description: "Analytics events, effective placements, and vendor mappings.",
  },
  {
    id: "changes", label: "Fresh-start changelog", view: RequirementChangesLibrary, standalone: true,
    description: "Agreed requirement changes from the fresh-start migration: change ID, description and reason.",
  },
];
