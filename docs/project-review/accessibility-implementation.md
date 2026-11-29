# Accessibility implementation checks

The prototype targets WCAG 2.2 Level AA. The Portal Library tracks the criteria
and pending assessment. Use this reference when implementing or reviewing shared
components and complete applicant journeys. [Criteria](../../src/content/docs/accessibility.ts),
[review concerns](../../src/content/docs/accessibilityConcerns.ts)

- **Structure and navigation.** Use native controls, one main landmark and a
  logical heading order. Check the skip link, meaningful control and icon-button
  names, and the active progress step's programmatic state.
- **Keyboard and focus.** Follow the task order with Tab and Shift+Tab. Check
  native activation keys, arrow keys for radio and tab groups, visible focus,
  and whether fixed headers obscure the focused control. Move focus to a stable
  destination when an action removes its trigger. Open and dismiss dialogs with
  the keyboard, and check initial focus, containment and restoration.
- **Forms and feedback.** Associate labels, required state, help and errors with
  their controls. Confirm that invalid submission brings the relevant control
  into view and that keyboard and screen reader users can reach its error.
  Announce meaningful progress and confirmations with a polite status region.
  Reserve alerts for errors or warnings that need immediate attention.
- **Visual and pointer access.** Give informative images descriptive text and
  hide decorative icons from assistive technology. Check text and UI contrast
  in each Site theme, zoom and narrow-viewport reflow, and pointer target sizes.
  Provide a button or another simple control for any operation that uses a gesture.
- **Authentication.** Exercise email links, verification codes, resend and error
  states. Check that users can paste or autofill codes where applicable and
  receive confirmation when a new code is sent.

Run the Storybook accessibility checks for representative component states and
an automated scan for each application page and important dynamic state. Walk
through complete application, quote, beneficiary and resume journeys with a
keyboard and with desktop and mobile screen readers. Repeat contrast and reflow
checks with the intended production themes. Record observed results in the
Library's assessment workflow when available.
