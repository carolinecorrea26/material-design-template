# Architectural integrity and change scope

- The existing architecture is established and must be preserved unless the user explicitly requests an architectural change.
- Before implementing any change, inspect the relevant existing code and identify how the request fits within the established architecture.
- Reuse or extend existing mechanisms rather than introducing one-off implementations, duplicate logic, or parallel patterns.
- Preserve existing functionality, behavior, configuration, and design decisions outside the scope of the request.
- Do not proactively refactor, restructure, replace, simplify, or remove existing implementations unless explicitly requested.
- If a request requires an architectural deviation or a change to existing functionality beyond its stated scope, explain why and obtain approval before proceeding.
- Apply these instructions to every task, regardless of its size or complexity.

# Fresh-start model

This is an established architecture, not an open design question.

- There is one global template. Shared page structure, fields, components,
  content definitions, rules, configuration definitions/defaults and URL
  parameter contracts belong to it.
- An effective Site is the global template plus assigned products, values,
  content selections and overrides. Site-specific data belongs under
  `requirements/sites/<site>/`; do not add Site-specific implementations
  or visibility gates for shared capabilities.
- ASCE is the first effective Site being reviewed and rolled out. Shared
  behavior belongs to the global template. The other enrolled business Sites
  are AAFP Insurance, ABE, AMA, AMA-GI, ASCE GI, AVMA Life Trust, AVMA Life Trust Graduate, CSEA, NSO,
  ISI Trust, WAEPA and WAEPA GI. Demo is a test-only synthetic Site in
  `requirements/test-sites/demo/`, excluded from business enrollment and the
  deployment bundle. Synthetic Sites are appropriate for inheritance checks;
  tests compile them through `src/test/testSites.ts`.
- For each change, identify its owner: global definition/default or effective-Site
  assignment/override. Source references to ASCE or its MCR are provenance, not scope.
- Library, prototype and Storybook must use the same fresh-start source/projection.
  Do not add parallel constants, editable generated output, or legacy fallbacks
  for reviewed surfaces. Shared Library definitions remain global under Site filters.
- Apply shared changes across Multi-page, Single-page and Express, and carry them
  through to the Admin Center Library, applicable Admin Center previews and
  Storybook. Verify each affected entry point using the same authored requirements.
  Use the existing shared page, component, configuration or content owner.
- Multi-page and Single-page are Current templates. Express inherits applicable
  Current requirements through the multi-page shell. Express-specific Future
  requirements and post-approval behavior belong in `requirements/global/express.json`.
  In Admin Center, use Both states with Express to inspect its inherited and
  Future records together.
- Use the shared Site picker for Admin Center Site dropdowns. Group options by
  the Site's TPA and display the Site key, such as `ama` and `ama-gi`.
- Storybook examples must use real fresh-start fields and supported components.
  Keep variations only for meaningful differences in structure, configuration or
  behavior. Do not duplicate the same name layout by page or person; the Name
  group has only with-Title and without-Title examples.
- Component reuse is a required part of every page audit. Check existing shared
  components and repeated structure/interaction before adding or retaining a
  page-specific wrapper. Differences in wording, topic, applicant, product or Site
  values should use data, configuration or slots when the behavior is shared.
  Keep distinct components for meaningful composition or behavior, and document
  that boundary. Check page integration and shared variations without duplicating
  canonical components, stories or approval rounds.
- Keep confirmed user exceptions intact. Ask unresolved policy questions during the
  migration; do not defer them or call a reviewed page complete while they remain open. Use the MCR for
  effective-Site policy values. Record planned requirements separately from
  implemented behavior. Prototype rates are fictional; no real service is implied.
- The animated Home illustration and Fast Track are excluded from requirements
  and content-hardcoding audits. Leave their demonstration implementations out of
  these source migrations.

## Shared applicant startup and support

- Multi-page, Single-page and Express use the same Home startup loader. The
  ordered messages are authored in `requirements/global/content/wording/home.json` and
  are shown in Admin Center Library Content and the Storybook Loading indicator.
  The New York Life message can appear before the Site resolves. Use the resolved
  effective Site's branding acronym for the second message. Advance through the
  messages while loading, and render the application as soon as it is ready.
- The Virtual Application Assistant uses the global Support configuration in
  `requirements/global/application.json`. Its default is 10 seconds of inactivity
  in a visible tab, with at most one automatic prompt per Site per tab. The
  application shell and whole-page previews with the assistant use the same
  component and timer. Admin Center shows the setting in the Support category
  under Library → Configurations → Portal settings.

## Checks and reporting

- For every project change, assign a separate read-only agent to review the
  proposed diff against the fresh-start model before calling it complete. Give
  the reviewer the change scope and verification results. Check ownership,
  content and component reuse, and agreement across affected consumers. Resolve
  actionable findings in the same change. Reuse relevant verification results.
- Choose checks from the change's owner and affected behavior. For requirements
  edits, start with `npm run requirements:check`. Use `npm run catalog:check:source`
  to check authored contracts and bundle parity without analyzing every story or
  building artifacts. The full `catalog:check` includes both checks. For edits to
  handwritten documentation alone, review the changed text and links.
- Before calling a code, story, script or catalog change complete, run
  `npm run check` once (about a minute). It runs `catalog:check`, the Storybook
  and component-reuse audits, the global-template check, lint and the typecheck.
  If it reports stale generated evidence, run `npm run catalog:refresh` and
  include the regenerated files in the same change. Builds and `init` do not run
  the audits, the global-template check or lint.
- Run `npm run test:focus -- <test-file> [<test-file>...]` for changed behavior.
  Run `npm run test:fresh-start` when changing ownership, inheritance, shared
  configuration, Library scope or the fresh-start compiler. Run each applicable
  check once for the final change and rerun it when an input changes or to confirm
  a fix. Broader suites are for changes with broader impact.
- For every change that affects coverage behavior, rules, configurations,
  product assignments or verification fixtures, run both `npm run test:journeys`
  and `npm run test:fresh-start` in full before calling the change complete.
  Both checks must cover all 13 enrolled business Sites, even when the change
  is specific to one Site. Run focused tests as well when applicable, and report
  both full-suite results.
- Run tests explicitly during testing. Prototype and Storybook builds must not
  run test suites (user instruction November 24, 2026).
- Before calling a reviewed surface complete, verify it works without superseded
  authored records, that its consumers agree on the fresh-start projection, and
  that component reuse and any justified page-specific boundaries are accounted for.
- Report ownership, implementation status and relevant verification briefly.
  Do not reopen settled architecture or restart the page review.
- Close the final reply for every completed project change with a clickable local
  test link, including changes to scripts, data or documentation. Link to the most
  relevant route or story. Use the prototype home when the change has no route.
  Reuse a server for this checkout or start `npm run dev` for the prototype
  (`http://127.0.0.1:5180/`) and Admin Center (`http://localhost:5180/admin-center`),
  or `npm run storybook` for stories (`http://localhost:6006/`). Verify the link
  responds and leave the server running. If startup is blocked, report the blocker
  and give the local URL with its startup command.
- After the test link, end the final reply for every completed task with
  `# THIS TASK IS COMPLETE.` as the last line. Omit it while anything is still
  pending, such as an open question, a failing check or work awaiting approval.

Ownership reference: `docs/requirements-spec/README.md`.
Coverage definitions and effective-site evidence: `docs/requirements-spec/coverage.md`.

## Local development on redesignv7

- From the project directory, use Node from `.nvmrc` and run `npm run init` to
  install locked dependencies, validate the catalog and seed local mock data.
- Run `npm run dev` for the prototype and local mock services. This workflow
  uses the generated JSON catalog. Use `npm run storybook` for components or
  `npm run dev:catalog` to preview the static catalog workflow locally.

## Catalog changes and local builds

- Edit the owning JSON or catalog source. Use `npm run catalog:build` for a
  value-only JSON edit that leaves derived indexes and documents unchanged.
  Use `npm run catalog:refresh` when those outputs also need to be regenerated.
- Run `npm run build:release` to build the prototype and Library in `dist/`,
  Storybook in `storybook-static/`, and `dist/standalone/admin-center.html`.
  The build checks that the artifacts use the same catalog.
- The standalone Admin Center uses hash routes and opens applicant previews from
  the same file. The offline HTML and macOS preview package are derived from the
  same release build. Use the matching package build when those formats are
  requested.

<!--
Publishing instructions are inactive during local development.

## Getting the source on redesignv7

- Clone the `redesignv7` branch of `carolinecorrea26/material-design-template`
  or extract a source ZIP.

## Static publishing on redesignv7

1. Enable `redesignv7` branch deploys on both Netlify projects,
   `material-design-template` and `material-design-template-storybook`.
   Keep the Portal production branch on `main` and Storybook production on
   `redesignv6`.
2. Commit the source and generated files together and push to `redesignv7` on
   GitHub. The [Portal configuration](netlify.toml) builds `dist/` and links to
   the matching Storybook branch. The
   [Storybook configuration](netlify/storybook/netlify.toml) builds
   `storybook-static/`.
3. After both branch deploys finish, run `npm run release:verify:static` from
   the matching checkout to compare both published catalogs with the local
   `public/catalog/portal.json`.
-->
