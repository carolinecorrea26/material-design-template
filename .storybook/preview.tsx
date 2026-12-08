import withGlobalTemplate from "./globalTemplateDecorator";
import type { Preview } from "@storybook/react-vite";
import { CssBaseline, ThemeProvider } from "@mui/material";
import { MemoryRouter } from "react-router-dom";
import { createAppTheme } from "../src/app/theme";
import { themeColorLabels, type ThemeColorId } from "../src/config/clients/types";
import AppBody from "../src/components/layout/AppBody";

/**
 * Shared app chrome for every story: router context (many shared components
 * read route/location), the real MUI theme (never a second hand-authored
 * token set), and CssBaseline. Individual stories should not re-wrap this —
 * add story-specific providers via that story's own decorators only.
 *
 * The theme is built live from `createAppTheme` using the toolbar's "Theme"
 * global, so switching client presets in the toolbar re-themes every story
 * with the exact theme the app would use for that client.
 */
const preview: Preview = {
  decorators: [
    withGlobalTemplate,
    (Story, context) => (
      <MemoryRouter key={context.id} initialEntries={context.parameters.router?.initialEntries}>
          <ThemeProvider
            theme={createAppTheme(context.globals.themeColor as ThemeColorId, { forceMobileLayout: context.parameters.formTemplate === 'single' })}
          >
            <CssBaseline />
            {context.parameters.pageBody ? <AppBody><Story /></AppBody> : <Story />}
          </ThemeProvider>
      </MemoryRouter>
    ),
  ],
  parameters: {
    // Whole-page examples each own an effective runtime in their preview document.
    docs: { story: { inline: false } },
    controls: {
      expanded: true,
    },
    layout: "centered",
    // Non-blocking by default (`test: "todo"`): violations surface in the
    // Accessibility panel and as a status dot on the story, without failing
    // `storybook test`/CI. Flip a specific story to "error" once its a11y
    // behavior is verified, so a regression there does fail the build.
    a11y: {
      test: "todo",
    },
    options: {
      storySort: {
        order: [
          "Foundations", ["Overrides", "Component inventory", "Typography", "Colors", "Icons", "Responsive layout"],
          "Components", [
            "Actions", ["Buttons", "Links"],
            "Forms", ["Individual fields", "Field groups", ["Name", "Phone", "Address", "Height", "Layout"], "Selection rows", "Conditional groups", "Repeated records"],
            "Navigation", "Layout", "Content and data display", "Coverage and pricing",
            "Feedback and overlays", ["Banners", "Alerts", "Notifications", "Dialogs and drawers", ["Containers", "Application dialogs"], "Loading and processing", "Empty states"],
            "Pages", [
              "Home", ["Whole page", "Sections"], "Membership", ["Whole page", "Sections"],
              "Eligibility", ["Whole page", "Sections"], "Coverage", ["Whole page", "Sections"],
              "Beneficiary", ["Whole page", "Sections"], "Contact", ["Whole page", "Sections"],
              "Profile", ["Whole page", "Sections"], "Review", ["Whole page", "Sections"],
              "Health", ["Whole page", "Sections"], "Payment", ["Whole page", "Sections"],
              "E-sign", ["Whole page"], "Receipt", ["Whole page", "Sections"],
              "Resume", ["Whole page"], "Advisor", ["Whole page"], "Error pages", ["Whole page"],
            ],
          ],
          "Reference",
        ],
      },
    },
  },
  globalTypes: {
    themeColor: {
      description: "Theme color preset for component examples",
      toolbar: {
        title: "Theme",
        icon: "paintbrush",
        items: Object.entries(themeColorLabels).map(([value, title]) => ({ value, title })),
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    themeColor: "default",
  },
};

export default preview;
