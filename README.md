# Material Portal Prototype

## Save a local copy

Clone the `redesignv7` branch or extract a source ZIP. With Node from
`.nvmrc`, run `npm run init` and then `npm run dev`. Use `npm run storybook`
to open the local component library. The source includes the authored
requirements, generated public catalog, database migrations, and Netlify
functions. Dependency installation needs npm access or a populated cache.
Local mock development reads the included catalog without database credentials.
See [the static Netlify prototype](#static-netlify-prototype) for the hosted workflow.

## Downloadable Admin Center, Storybook and Site prototypes

Run `npm run build:admin-html` to create `dist/standalone/admin-center.html`.
Recipients can double-click the file to open Admin Center in a modern browser
with JavaScript enabled. Open **Storybook** from the sidebar to browse and
interact with the existing stories. Open **Sites** and select a Site's
**Prototype / Sandbox** link to launch its applicant prototype. The Portal
Library's Storybook links and example previews also open from the same file.
Recipients need only the HTML file. Rebuild it to share an updated catalog or
Storybook version.

Navigation uses `#/admin-center` so links and reloads work under `file://`.
Catalog data remains read-only, as in the hosted static build. Operational demo
changes use browser storage; they do not change the downloaded file or sync to
other people. Browser settings can restrict persistence for local files.
Shared authentication, mock API workflows, publishing, and external resources
still require their respective services. The export uses the public catalog and
demo data. `npm run build` replaces `dist`, so run the standalone command
afterward if you need both outputs.

## Current shared catalog

The prototype, Portal Library and generated ABE requirements tables use
[`public/catalog/portal.json`](public/catalog/portal.json). This checked-in JSON
file is the generated runtime bundle. Reviewed definitions are authored under
[`requirements/`](requirements/), following the
[fresh-start ownership specification](docs/requirements-spec/README.md). The section
files listed in [`public/catalog/manifest.json`](public/catalog/manifest.json) retain
identity records and parked evidence; they are not a second authoring source for
migrated requirements. No database connection or additional account is required.

```text
public/catalog/portal.json
  ├── Application prototype: pages, fields, flows, rules and content
  ├── Portal Library: catalog tables, usage and configuration
  └── ABE requirements: generated Pages and Fields tables
```

Edit the owning requirements source, retaining stable IDs and relationships:

- Global definitions/defaults: `requirements/global/`, the shared page files in
  `requirements/parked/`, and `requirements/mappings/`.
- Effective-Site assignments, values, content selections and permitted overrides:
  `requirements/parked/sites/<site>/`.
- Retained identities and parked evidence: the catalog section files, only for
  records that have not transferred to fresh-start ownership.

Run `npm run catalog:build` for value-only JSON changes that leave generated
indexes and documents unchanged. Run `npm run catalog:refresh` to regenerate
the bundle and derived indexes and documents together. `npm run catalog:check:source`
checks authored requirements and bundle parity.

`npm run dev` retains the local mock services for synthetic quotes, payments,
save/resume and Site Builder previews. Its base catalog is the same JSON file.
Reviewed requirements are reconstructed from fresh-start sources even when a
saved snapshot contains older records; saving a raw catalog row does not override
its authored owner. Local drafts are not deployed or included in the base requirements document. Local
application saves, account state and operational demo records stay in their
existing private local stores and are not part of the public catalog.

## Static Netlify prototype

Commit the source and generated catalog together and push `redesignv7` to
GitHub. Netlify builds the branch at the [redesignv7 prototype URL](https://redesignv7--material-design-template.netlify.app/).

The `redesignv7` branch build serves `dist/` with the same generated catalog
as local development. The [branch configuration](netlify.toml) disables
database mode and omits the Portal functions. Site Builder saves drafts in
IndexedDB and opens draft previews in the same browser profile. Drafts stay
with the browser and site URL. The Library shows the published catalog.
`npm run dev:catalog` uses this workflow locally.

The authored JSON retains stable IDs and references for Sites, Associations,
TPAs, and products. Site Builder drafts are structured, versioned records
with a base catalog revision. Importing drafts into a future shared store
would be a separate migration. The [redesignv6 database workflow](docs/project-review/portal-database.md)
documents the existing catalog import and hosted operational services.

Startup accepts only active Sites in the loaded catalog. With no available Site
in the URL or session, it selects the catalog's first active Site and remembers
that choice. Parked Sites and stale aliases cannot become a startup fallback.
This applies to applicant, Admin Center and standalone entry points without
changing any Site's product assignments or policies.

### Pages and Fields source contract

The Library's Pages and Fields tables project the same compiled requirements as
the prototype and Storybook. Page definitions/layouts are authored in
`requirements/parked/<page>.json`; shared fields, options and validation definitions
have their fresh-start owners under `requirements/global/`, with field details
in `requirements/parked/field-details.json`. Mappings bind those definitions to
pages/components and people. Stable table names, applicant-facing labels, field
defaults and input metadata project from these sources into the catalog records.

The compiler generates `sitePages`, `pageFields`, `pageSections`,
`pageSectionFields`, field surfaces and collections from these authored layouts,
mappings and permitted Site assignments. Global page order and fixed requirements
remain global; only declared Site options may override them. Home's inline fields,
modal groups and repeated-record placement use the same projection. Input-type
and keyboard names in tables are generic display formatting.

`npm run test:fresh-start` verifies reconstruction, ownership, inheritance and
Library/prototype/Storybook parity. Run focused tests for affected behavior;
`npm run test:source-propagation` covers the migrated shared content readers.
`catalog:check` also rejects missing display names and defaults outside authored options.

The prior SQL migrations, Supabase adapter and Postgres verification scripts were archived
in the `redesignv6` refactor. The last snapshot before their removal is
[commit `b6276f9`](https://github.com/carolinecorrea26/material-design-template/tree/b6276f9b262b8c03cf775778103f40a0a673bf12/supabase).
Migration exports under `src/migration` remain only as
historical fixtures until the requirements refactor replaces them. Local startup does
not generate or validate those migration fixtures. `mock:seed` generates operational
examples only and does not overwrite the shared JSON catalog.

Current architecture review: [project structure and Library review](docs/project-review/README.md).
Its table counts, SQL dictionaries and relationship diagrams describe the archived schema.

## Requirements (fresh start)

All 28 shared page definitions compile from fresh-start sources under
[`requirements/`](requirements/). The enrolled Site acronyms are `asce`, `abe`, `ama`, `amagi`, `avmalifetrust`, `avmalifetrustgrad`, `csea`, `nso`, `isitrust`, `waepa` and `waepagi`.
Business-rule reviews have their own acceptance checkpoints.
The model, naming and layering rules are in the
[requirements specification](docs/requirements-spec/README.md); explicitly requested
changes are recorded in [`requirements/changelog.json`](requirements/changelog.json)
and shown in Admin Center. `golden/effective-sites/` retains historical reference
snapshots. `npm run golden:compare` reports changes against the current
[effective Site baseline](golden/effective-site-baseline.json), including the
projection sections that changed and Sites added or removed. `npm run golden:check`
requires a match. After reviewing an intended change and running its relevant
journey checks, `npm run golden:write` records the new baseline. Run
`node scripts/golden-effective-sites.mjs --report` to refresh the separate
[historical comparison](docs/project-review/effective-site-delta-evidence.json).

## Prototype verification

Local configuration comes from the JSON catalog. Local operational demo data
stays in browser storage and `.mock-platform/`.
Use `npm run test:focus -- src/pages/Receipt.test.tsx` to run a single test file.
Pass additional paths for related files, or add `-t '<test name>'` to select a
scenario within a file. Run
`npm run test:fresh-start` explicitly for model boundary changes listed in
[the repository instructions](AGENTS.md#checks-and-reporting).

`npm test` (also `npm run test:all`) runs the focused prototype suite: shared rules
and inheritance, effective Site configuration, representative
member/spouse/child product journeys, invalid inputs, and Review/signing/Receipt
end states. Shared mechanics run once; Site-specific checks cover actual overrides.
No analytics, HTTP-server, pricing calculation or historical migration suites run.
The existing `test:journeys` and `test:fresh-start` commands select smaller subsets.
`npm run storybook:template:check` checks real component/example bindings and
Storybook organization without running the test archive.

Use `npm run test:archive` for the historical and out-of-scope suites, or select
individual files with `test:focus`. Catalog validation also runs in prototype and
Storybook builds.

Prototype, Library and Storybook enrollment derives from the fresh-start Site source folders.
Adding a Site requires migrating its assignments.
Other Sites remain parked in the catalog parts. `test:fresh-start` includes the
restoration cases. Application builds type-check source and stories; Vitest owns
the focused test selection.
See the [restoration scope and ownership](docs/requirements-spec/sites.md).

Current ASCE scope and open corrections are in the
[execution register](docs/asce-follow-up-execution.md). Still-binding decisions:
[approved ASCE business decisions](docs/asce-business-decisions.md),
[provisional source decisions](docs/step3-provisional-decisions.md) and the
[Portal Library acceptance criteria](docs/portal-library-acceptance.md).
The accepted scope is the local mock prototype; real PRASE remains excluded.
Account sign-in is temporarily disabled in the local development startup until
the user requests restoration. Document actions on Review and Receipt are placeholders.

## Persistent portal data

The generated JSON catalog supplies configuration. Hosted PostgreSQL mode
stores a published copy of that configuration along with hosted operational
records. Local demo operations use separate browser and mock-service stores.

For the browser fallback, call `resetLocalDemoData()` from
`src/persistence/reset.ts` in a developer console/tooling entry point. No reset
control is exposed in normal user UI.

## Component and Storybook conventions

Components are grouped by responsibility. `forms` owns FieldRenderer and its input primitives; `layout`, `navigation`, `feedback`, and `content` own reusable UI. `coverage`, `verification`, and `home` own composed application features. Demo helpers live in `demo`. Components, stories, and their tests stay together. Admin Center is outside this portal component refactor.

Storybook owns component browsing under **Layout**, **Forms**, **Pages**, **Dialogs**, **Feedback**, **Transitions**, and **Reusable components**. Each component has one canonical record; page examples and the reuse index reference it. Portal Library retains contextual Storybook links on Pages and Fields, with no separate Components section. Existing CSF `id` values preserve deep links. Admin Center stories are excluded.

Canonical component registrations, parts, roles and Storybook bindings are authored
in `requirements/global/components.json`. The compiler reconstructs those records;
`node scripts/generate-component-catalog.mjs --write-catalog` refreshes generated
usage/example annotations from source. Run `npm run docs:abe` afterward.
`catalog:check` rejects differences between the generated inventory, saved catalog
and generated document. Do not author another component definition in the bundle.

Reuse counts distinct page/source compositions, includes conditional variants, and excludes stories, tests and internal reference pages. Repeated records do not inflate totals. The final index is derived from canonical records with at least two uses; no second inventory is maintained.

Standard action buttons use pill shapes by default. An explicit `theme.buttonShape: "standard"` retains the standard radius. WAEPA's shared Client configuration applies that override to both regular and GI sites.

Review pages as main sections with their pieces inside. Give each shared component or pattern one reference location; page stories show its actual content and behavior in context. Keep section names unnumbered and ordered as they appear on the page. Track reuse and page-specific differences in the [cross-page reuse register](docs/project-review/page-reuse-review.md). Use these existing groups and avoid adding extra abstraction or documentation layers.

Use a typed CSF meta with the actual `component`, a short `parameters.docs.description.component`, editable `args`/`argTypes`, and named stories for meaningful states. Interactive harnesses should forward args and own only example state. Use the shared preview providers and application theme. Historical implementation notes belong in project documentation, not extra sidebar stories.

Application form fields use **FieldRenderer** with their authored field definitions and React Hook Form control. Components whose values are owned by a parent can use **ControlledFieldRenderer**, a small adapter to the same renderer. Input primitives such as RadioSelectionGroup are implementation details of the renderer. Presentation controls such as the monthly/annual display switch and documentation filters do not collect application answers.

Storybook uses CSF descriptions and the repository review tables. A generated Docs tab requires the official `@storybook/addon-docs` package.

## Storybook deployment

The Storybook Netlify project uses [its own configuration](netlify/storybook/netlify.toml).
Keep its production branch on `redesignv6` for the coordinated database release.
Enable `redesignv7` as a branch deploy on the same Storybook project. The static
Portal's branch configuration links to that matching Storybook branch.
After both v7 builds publish, run `npm run release:verify:static` from the matching
checkout to compare their public catalogs with the checked-in bundle. Local
development defaults to `http://localhost:6006`.

## Generated files and retained evidence

`dist/` and `storybook-static/` are disposable build output, recreated by
`npm run build` and `npm run build-storybook`. Root ZIP snapshots are local
backups and are ignored by Git.

Historical compatibility exports in `migration-artifacts/` can be recreated with
`npm run migration:export`; `npm run migration:semantic-gate` regenerates them
before checking readiness. `npm run mock:seed` regenerates only
`migration-artifacts/mock/operations-data.json` for local development; Library and
prototype definitions come from `public/catalog/portal.json`.

Keep the original requirements workbooks, review evidence and
`.mock-platform/` saved state. Historical reports retain source decisions and
acceptance evidence even where their runtime descriptions have been superseded.

## Local development

### Local mock platform

`npm run mock:dev` starts a separate preview at `http://127.0.0.1:5180`, with
synthetic PRASE/payment endpoints and Caroline's local password/TOTP/recovery
setup with an authenticator QR code (`caroline@example.invalid`; no emails sent).
Mock mode uses local data and does not call any database.

Prototype startup: `npm run dev` loads `public/catalog/portal.json` with the local
mock services at [localhost:5180](http://127.0.0.1:5180/). `npm run mock:dev` is the
equivalent explicit command. Saved Site drafts remain in
`.mock-platform/server-state.json`; local previews still recompile reviewed
requirements from their fresh-start owners. `npm run dev:catalog` runs the shared
catalog directly without mock services. Both use the same base JSON file as the
Netlify build. Real PRASE remains excluded.

### Site build, review and prototype release

Site Builder now supports new/existing TPA and client selection, Site template selection, validated Library editing, full journey previews and revision-specific readiness review. Accepted snapshots stage in prototype UAT and can be scheduled into the next release, executed in Releases on the scheduled date, and rolled back to a previously launched prototype snapshot. Majesco implementation remains separately tracked in Migration schedule. Published-data activation remains gated.

Optional conversion of older JSON snapshots is documented in [Stored field collections](docs/stored-field-collections.md#older-json-snapshots).

## Portal Library requirements ownership

Portal Library documents Site requirements and design guidance. Storybook contains component examples. Rules & configuration groups Business rules, Products & riders, Configurations, URL parameters and Validations. Site acronyms are the catalog keys and `site` URL values. The Library groups Sites by their hosting Association. Former keys such as `waepa-gi` and `ama-gi` still resolve through bookmarks.

Portal Library uses one Effective Site scope selector, initially All. All browses the full catalog and preserves default field placements independently of client overrides. Site scope shows enabled applicant pages/products, effective fields/rules and applicable shared standards. The Templates domain presents Multi-page and Single-page layout previews, plus a planned Fast Track entry; a selected Site shows its configured default template. Legacy scope query parameters remain readable, while new Library links preserve only the selected Site and domain filters. This inspection change does not activate the reviewed migration in the live applicant form.

## Historical migration reviews

Earlier phase, Step 3–6, canonical/MCR, active-site and ASCE handoff reports are kept in
[`docs/archive/`](docs/archive/) for traceability only. They predate the fresh-start
requirements model and do not describe current behavior. Code and generated catalog
records still cite them as `source`/`reference` evidence.

## Internal prototype scenarios

Add `&dev` to a Site URL (for example `/?site=asce&dev`), then open Dev Tools.
Select an applicant/error/Receipt scenario and an offered product, then use
Jump to Page or Submit Full Application. Seeds use the effective Site configuration;
nonparticipating pages are rejected. `&dev=false` hides the tools.

`npm test` runs the focused prototype/rules/Library/component checks. Shared rules
are checked globally, all ten Site configurations are checked separately, and
representative rendered journeys reach Receipt. Historical migrations, analytics,
servers and rate-service tests remain outside this routine suite.
