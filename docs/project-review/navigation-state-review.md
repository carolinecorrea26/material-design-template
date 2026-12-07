# Main steps and breadcrumbs: state review

October 27, 2026. Main steps show overall application stages; breadcrumbs show pages within the current main step. Both belong to the application frame and use the production `ProgressStep` and `Breadcrumbs` implementations. There is one canonical component owner, with Breadcrumbs recorded as a named export in its internal parts.

The current examples live under **Components → Navigation → Main steps and breadcrumbs**. The global template supplies the flow, and fictional answers put the navigation in the selected state. Completion uses the shared flow and transient submit event.

| Example | States and behavior |
| --- | --- |
| [No coverage selected](http://localhost:6006/?path=/story/navigation-progressstep--collapsed-steps) | Main steps reflect the pages available before an applicant selects Coverage. |
| [Health breadcrumb](http://localhost:6006/?path=/story/navigation-progressstep--expanded-with-health-breadcrumb) | Health pages appear as a single breadcrumb within Review. |
| [Main step states](http://localhost:6006/?path=/story/navigation-progressstep--main-steps-states) | Use the State control to compare progress, the first step, a step with one page, submission locks, and advisor handoff locks. The one-page step omits its breadcrumb trail. |
| [Standalone page](http://localhost:6006/?path=/story/navigation-progressstep--main-steps-hidden) | The shared page frame omits main steps and breadcrumbs outside the application flow. |
| [Breadcrumb states](http://localhost:6006/?path=/story/navigation-progressstep--breadcrumb-states) | Use the State control to see the first, middle, and last breadcrumb active, or a transition with navigation temporarily disabled. |
| [Completion before navigation](http://localhost:6006/?path=/story/navigation-progressstep--breadcrumbs-pending-completion) | The story buttons dispatch the shared completion and reset events. The current breadcrumb can show completion before navigation. |
| [Mobile accordion](http://localhost:6006/?path=/story/navigation-progressstep--mobile-states) | The mobile layout expands the active step and places content beneath it. |

Stage 45 moved data-only variants into the State controls above. Main steps and breadcrumbs expose named navigation landmarks, and current entries carry `aria-current`. Permitted story navigation stops at a local completion message.

Seven focused production-component tests cover current/completed/upcoming semantics, completed navigation, first/last entry states, both session locks, pending-navigation lock, hidden/showing breadcrumbs and transient completion/reset/page changes. Contact’s existing six regression tests cover its extracted section renderer through the real page. Broader Site-wide and accessibility acceptance remains separate; these examples close the explicit navigation state-example gap.

The October 27 review passed 38 focused tests, TypeScript, and targeted ESLint. The build audit at that checkpoint found all 334 story exports and zero invalid saved examples. Browser checks verified completed, current, and upcoming breadcrumbs, transient completion and reset, and Contact’s isolated business-address copying. See the [current audit tracker](full-project-audit.md#stage-45-storybook-navigation-and-alerts) for Stage 45 checks.
