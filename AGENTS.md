# Fresh-start model

This is an established architecture, not an open design question.

- There is one global template. Shared page structure, fields, components,
  content definitions, rules, configuration definitions/defaults and URL
  parameter contracts belong to it.
- An effective Site is the global template plus assigned products, values,
  content selections and overrides. Site-specific data belongs under
  `requirements/parked/sites/<site>/`; do not add Site-specific implementations
  or visibility gates for shared capabilities.
- ASCE is the first effective Site being reviewed and rolled out. That does not
  make shared behavior ASCE-owned. ABE, AMA, AMA-GI, AVMA, CSEA, NSO, ISI Trust, WAEPA and WAEPA GI are also
  authorized for enrollment (user instruction November 23, 2026). Demo is not a
  business Site. Synthetic Sites are appropriate for inheritance checks.
- For each change, identify its owner: global definition/default or effective-Site
  assignment/override. Source references to ASCE or its MCR are provenance, not scope.
- Use the enrolled Site's lowercase acronym for its name, key, requirements folder
  and `site` URL value. Group Sites by their stored hosting Association. Preserve
  former keys as compatibility aliases for links and saved records.
- The Library states the finalized requirements from the global template and
  effective Site JSON. The prototype and Storybook consume that same source.
  Keep prototype behavior, fictional prices, mock-service outcomes, fixture
  details and runtime diagnostics out of the Library. Show confirmed business
  terms in plain language and keep technical metadata in source or developer
  tools. Reuse existing definitions and components. Avoid parallel constants,
  editable generated output and legacy fallbacks for reviewed surfaces.
  Shared Library definitions remain global under Site filters.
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
- Keep confirmed user exceptions intact and retain the distinction between
  confirmed requirements and planned work. The project audit covers
  architecture, ownership, reuse and consumer agreement against the finalized
  JSON. Keep the MCR and workbook reconciliation as provenance. Prototype rates
  are fictional and prototype email is simulated.
- The animated Home illustration and Fast Track are excluded from requirements
  and content-hardcoding audits. Leave their demonstration implementations out of
  these source migrations.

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
- Run `npm run test:focus -- <test-file> [<test-file>...]` for changed behavior.
  Run `npm run test:fresh-start` when changing ownership, inheritance, shared
  configuration, Library scope or the fresh-start compiler. Run each applicable
  check once for the final change and rerun it when an input changes or to confirm
  a fix. Broader suites are for changes with broader impact.
- Run tests explicitly during testing. Prototype and Storybook builds must not
  run test suites (user instruction November 24, 2026).
- Before calling a reviewed surface complete, verify it works without superseded
  authored records, that its consumers agree on the fresh-start projection, and
  that component reuse and any justified page-specific boundaries are accounted for.
- Report ownership, implementation status and relevant verification briefly.
  Do not reopen settled architecture or restart the page review.
- End the final reply for every completed project change with a clickable local
  test link, including changes to scripts, data or documentation. Link to the most
  relevant route or story. Use the prototype home when the change has no route.
  Reuse a server for this checkout or start `npm run dev` for the prototype
  (`http://127.0.0.1:5180/`) and Admin Center (`http://localhost:5180/admin-center`),
  or `npm run storybook` for stories (`http://localhost:6006/`). Verify the link
  responds and leave the server running. If startup is blocked, report the blocker
  and give the local URL with its startup command.

Ownership reference: `docs/requirements-spec/README.md`.
Coverage definitions and effective-site evidence: `docs/requirements-spec/coverage.md`.

## Development and publishing on redesignv6

- Clone `carolinecorrea26/material-design-template` on branch `redesignv6`.
  With Node from `.nvmrc`, run `npm run init` to install locked dependencies,
  validate the committed catalog and prepare the local mock data. Use
  `npm run dev` and `npm run storybook` for local work. For a dedicated local
  PostgreSQL instance, set its `DATABASE_URL` in the ignored `.env` and run
  `npm run db:setup` and `npm run db:check`.
- Edit the owning JSON or catalog source. Use `npm run catalog:build` for a
  value-only JSON edit that leaves derived indexes and documents unchanged.
  Use `npm run catalog:refresh` when those outputs also need to be regenerated.
  Commit the source and generated files together. Use `npm run build:release`
  when verifying release artifacts.
  It builds the prototype and Library in `dist/`, Storybook in `storybook-static/`,
  and `dist/standalone/admin-center.html` from the same catalog and checks parity.
  `release:publish` runs this build itself.
- Publishing requires GitHub and Netlify access for macOS, Linux or WSL.
  Authenticate with `gh auth login`, `gh auth setup-git` and `netlify login`.
  If linking this checkout for other Netlify commands, use
  `netlify link --id 86159baa-204c-4672-b586-00f5b8caa786` for the Portal.
  `npm run db:hosted:status` queries the hosted `redesignv6` PostgreSQL branch
  over verified TLS. `npm run db:hosted:check` also checks exact catalog parity.
- Publish from a clean, committed `redesignv6` checkout with
  `npm run release:publish`. It validates the builds, transactionally applies
  the checked-in schema and catalog to the hosted database branch, checks the
  stored bytes, and pushes the same commit to GitHub without force. Netlify
  builds `redesignv6` as a branch deploy on `material-design-template` and as
  the production deploy on `material-design-template-storybook`. Keep the
  Portal's production branch on `main`. Use the coordinated command for
  release pushes. It waits for both deploys and checks both public catalog
  copies against the Portal API. Resume monitoring with
  `npm run release:verify` from the release checkout.
- Run one release at a time. The hosted pilot serves one catalog revision, so
  Portal startup can report a revision mismatch between database import and its
  Netlify deploy. If the Git push fails after import, retry the same release
  after resolving the error. If a build fails after the push, fix the failure or
  retry the matching deploy in Netlify, then run `npm run release:verify`.
- Keep SQL in `netlify/database/migrations/`. Add new idempotent SQL files to the
  ordered import in `scripts/seed-portal-db.mjs` and test upgrades with
  `npm run test:db`. The published catalog flows from the committed JSON to
  PostgreSQL. Accounts, sessions, Site status, drafts and applicant records stay
  in their operational stores. Keep credentials, database dumps, local state
  and source ZIPs out of Git. The hosted release uses the Netlify CLI session;
  it does not need a saved database connection string or demo passwords.

Netlify project settings and database details are in
[`docs/project-review/portal-database.md`](docs/project-review/portal-database.md).
