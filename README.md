# Material Portal Prototype

## Local setup

From the project directory, use the Node version in [`.nvmrc`](.nvmrc).
Run `npm run init` to install locked dependencies, validate the catalog, and
seed local mock data. Dependency installation needs npm access or a populated
cache.

Run `npm run dev` and open the [local prototype](http://127.0.0.1:5180/).
Run `npm run storybook` to open the [component library](http://localhost:6006/).

In [Admin Center → Home → Templates](http://localhost:5180/admin-center/templates),
choose a Site to see its default and preview Multi-page, Single-page, or Express
with that Site’s configuration. Fast Track opens the standalone sample demo.

## One-file offline preview

Run `npm run build:offline-html` to create `dist/material-portal-offline.html`.
Double-click the file in a current browser to open Admin Center. Use **Portal**
to launch local prototypes or **Storybook** to browse and run the bundled
interactive stories. The file contains all three surfaces and uses the same
catalog as the regular release. The Sites workspace is read-only, and workflows
that call shared services still require those services.

## Local preview package for macOS

Run `npm run build:local-package` on a Mac using the Node.js distribution in
[`.nvmrc`](.nvmrc), including its `LICENSE` file. The ZIP in `dist/` includes
the standalone Admin Center, the matching Storybook build, and the runtime
for the Mac architecture used to build it.

Unzip the package and double-click `Open Admin Center.command`. It starts the
local preview and opens Admin Center in your browser. Use **Portal** to open
local prototypes and **Storybook** to open the bundled component library.
Keep the launcher's Terminal window open while you use the preview. Press
Control-C in that window when you're finished.

## Downloadable Admin Center HTML

Run `npm run build:admin-html` to create `dist/standalone/admin-center.html`.
Share that single file; recipients can double-click it to open Admin Center in
a modern browser without installing Node or starting a server. JavaScript must
be enabled. The file embeds the current public catalog, application code, styles,
and local images; rebuild it to distribute updated catalog content.

Navigation uses `#/admin-center` so links and reloads work under `file://`.
The **Portal** link opens the Sites workspace, which uses the read-only catalog
and opens prototypes from the same file. Operational demo changes stay in the local browser
profile. Browser settings can restrict persistence for local files.
Shared authentication, mock API workflows, Storybook, and external resources
still require their respective services. No local account credentials
or private mock-platform stores are included. `npm run build` replaces `dist`,
so run the standalone command afterward if you need both outputs.

## Current shared catalog

The prototype, Portal Library and generated ABE requirements tables use
[`public/catalog/portal.json`](public/catalog/portal.json). This checked-in JSON
file is the generated runtime bundle. Reviewed definitions are authored under
[`requirements/`](requirements/), following the
[fresh-start ownership specification](docs/requirements-spec/README.md). The section
files listed in [`public/catalog/manifest.json`](public/catalog/manifest.json) retain
identity records and historical evidence; they are not a second authoring source for
migrated requirements.

```text
public/catalog/portal.json
  ├── Application prototype: pages, fields, flows, rules and content
  ├── Portal Library: catalog tables, usage and configuration
  └── ABE requirements: generated Pages and Fields tables
```

Edit the owning requirements source, retaining stable IDs and relationships:

- Global definitions and defaults live under `requirements/global/`, organized by [Library subject](docs/requirements-spec/README.md#folder-layout).
- Effective-Site assignments, values, content selections and permitted overrides:
  `requirements/sites/<site>/`.
- Retained identities and historical evidence: the catalog section files, only for
  records that have not transferred to fresh-start ownership.

Run `npm run catalog:build` for value-only JSON changes that leave generated
indexes and documents unchanged. Run `npm run catalog:refresh` to regenerate
the bundle and derived indexes and documents together. `npm run catalog:check:source`
checks authored requirements and bundle parity.

`npm run dev` retains the local mock services for synthetic quotes, payments,
save/resume and Site Builder previews. Its base catalog is the same JSON file.
Reviewed requirements are reconstructed from fresh-start sources even when a
saved snapshot contains older records; saving a raw catalog row does not override
its authored owner. Local drafts, application saves, account state and
operational demo records stay in private local stores. The base requirements
document and public catalog come from the authored sources.

## Local catalog preview

Run `npm run dev:catalog` to preview the generated catalog without the mock
services. The Library shows that catalog. Site Builder saves drafts in browser
storage and opens draft previews in the same browser profile. Drafts stay with
the browser and site URL.

The authored JSON retains stable IDs and references for Sites, Associations,
TPAs, and products. Site Builder drafts are structured, versioned records
with a base catalog revision.

Startup accepts only active Sites in the loaded catalog. With no available Site
in the URL or session, it selects the catalog's first active Site and remembers
that choice. Parked Sites and stale aliases cannot become a startup fallback.
This applies to applicant, Admin Center and standalone entry points without
changing any Site's product assignments or policies.

### Pages and Fields source contract

The Library's Pages and Fields tables project the same compiled requirements as
the prototype and Storybook. Page definitions/layouts are authored in
`requirements/global/pages/definitions/<page>.json`; shared fields, options and validation definitions
have their fresh-start owners under `requirements/global/`, with field details
in `requirements/global/fields/definitions/`. Mappings bind those definitions to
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

Migration exports under `src/migration` remain only as
historical fixtures until the requirements refactor replaces them. Local startup does
not generate or validate those migration fixtures. `mock:seed` generates operational
examples only and does not overwrite the shared JSON catalog.

See the [full project audit](docs/project-review/full-project-audit.md) for
catalog ownership and consumer parity.

## Requirements (fresh start)

All 28 shared page definitions compile from fresh-start sources under
[`requirements/`](requirements/). AAFP Insurance, ABE, AMA, AMA-GI, ASCE, ASCE GI, AVMA Life Trust, AVMA Life
Trust Graduate, CSEA, ISI Trust, NSO, WAEPA and WAEPA GI are enrolled.
Business-rule reviews have their own acceptance checkpoints.
The model, naming and layering rules are in the
[requirements specification](docs/requirements-spec/README.md); explicitly requested
changes are recorded in [`requirements/changelog.json`](requirements/changelog.json)
and shown in Admin Center. `golden/` retains historical reference snapshots.
Use `npm run golden:compare` to report matching, changed, missing and historical-only
Sites. `npm run golden:check` requires every current Site to match its recorded
baseline. Use the fresh-start suite to verify current Site behavior.

## Prototype verification

Local configuration comes from the JSON catalog. Local operational demo data
stays in browser storage and `.mock-platform/`.
Use `npm run test:focus -- src/pages/Receipt.test.tsx` to run a single test file.
Pass additional paths for related files, or add `-t '<test name>'` to select a
scenario within a file. Run
`npm run test:fresh-start` explicitly for model boundary changes listed in
[the repository instructions](AGENTS.md#checks-and-reporting).

`npm test` runs the focused prototype suite: shared rules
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
Other Sites are retained as historical records in the catalog parts. `test:fresh-start` includes the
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

The generated JSON catalog supplies configuration. Local demo operations use
separate browser and mock-service stores.

For the browser fallback, call `resetLocalDemoData()` from
`src/persistence/reset.ts` in a developer console/tooling entry point. No reset
control is exposed in normal user UI.

## Component and Storybook conventions

Components are grouped by responsibility. `forms` owns FieldRenderer and its input primitives; `layout`, `navigation`, `feedback`, and `content` own reusable UI. `coverage`, `verification`, and `home` own composed application features. Demo helpers live in `demo`. Components, stories, and their tests stay together. Admin Center is outside this portal component refactor.

Storybook owns component browsing under **Layout**, **Forms**, **Pages**, **Dialogs**, **Feedback**, **Transitions**, and **Reusable components**. Each component has one canonical record; page examples and the reuse index reference it. Portal Library retains contextual Storybook links on Pages and Fields, with no separate Components section. Existing CSF `id` values preserve deep links. Admin Center stories are excluded.

Canonical component registrations, parts, roles and Storybook bindings are authored
in `requirements/global/components/registrations/`. The compiler reconstructs those records;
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

`npm run dev` (also `npm run mock:dev`) loads `public/catalog/portal.json` and
starts the local mock services for synthetic PRASE and payment responses.
Saved Site drafts remain in `.mock-platform/server-state.json`. Local previews
recompile reviewed requirements from their fresh-start owners.

Open the [local Future workspaces](http://localhost:5180/admin-center/future) to
use Applicant Admin, Advisor, TPA, and Underwriting with fictional cases.
Express setup answers remain in the browser session. Membership and underwriting
decisions are stored in the checkout's local mock data.

### Site build, review and prototype release

Site Builder now supports new/existing TPA and client selection, Site template selection, validated Library editing, full journey previews and revision-specific readiness review. Accepted snapshots stage in prototype UAT and can be scheduled into the next release, executed in Releases on the scheduled date, and rolled back to a previously launched prototype snapshot. Majesco implementation remains separately tracked in Migration schedule. Published-data activation remains gated.

Optional conversion of older JSON snapshots is documented in [Stored field collections](docs/stored-field-collections.md#older-json-snapshots).

## Portal Library requirements ownership

Open [Admin Center → Library](http://localhost:5180/admin-center/library). Choose
**Global template** to browse shared definitions and compare assigned values.
Choose a Site to inspect its effective values, including its overrides and the
defaults it inherits. A linked requirement stays selected when you change Site.

| What you need | Library view |
| --- | --- |
| Where a step fits and what happens next | **Flows**. Open a step in Diagram or Steps for its rules, settings and related pages. |
| What a page collects or displays | **Pages**. Follow the field and component links or the links to the page's rules, validations, content and collection setting. |
| The requirement behind a behavior | **Rules → Business rules**. Search by requirement name or ID. **Rule coverage review** shows reviewed clauses, workbook locations and current owners. |
| A default, Site assignment or campaign parameter | **Configurations**. Open Definition source and read the effective value alongside its assignment or inherited default. **Coverage** gives product and applicant applicability. |
| Form and wording definitions | **Forms** and **Content**. The same definitions link to the pages and components that use them. |

Choose **Current** for Multi-page or Single-page. Choose **Express** and
**Both states** to view applicable Multi-page requirements and the Future
post-approval steps together. Express links Payment and Beneficiary to the
existing form definitions and the Site's collection settings. Use **Templates**
in Admin Center Home for the full application previews.

Author shared definitions once in the owning requirements source. Assign
allowed values and overrides in the effective Site source. Express-specific
timing and lifecycle requirements live in the [Express contract](requirements/global/express.json).
The [rule coverage audit](docs/project-review/admin-library-mcr-model-fit.md)
records reviewed clauses and outstanding decisions.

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

`npm test` runs the focused prototype/rules/Library/component checks. It checks
shared rules globally and each enrolled Site's configuration separately.
Representative rendered journeys reach Receipt. Historical migrations, analytics,
servers and rate-service tests remain outside this routine suite.

<!--
Publishing instructions are inactive during local development.

## Getting the source on redesignv7

Clone the `redesignv7` branch or extract a source ZIP.

## Static Netlify prototype

Commit the source and generated catalog together and push `redesignv7` to
GitHub. Netlify builds the branch at the [redesignv7 prototype URL](https://redesignv7--material-design-template.netlify.app/).
The [branch configuration](netlify.toml) serves `dist/` with the same generated
catalog as local development and links to the matching Storybook branch.

## Storybook deployment

The Storybook Netlify project uses [its own configuration](netlify/storybook/netlify.toml).
Keep its production branch on `redesignv6` and enable `redesignv7` as a branch
deploy. After both v7 builds publish, run `npm run release:verify:static` from
the matching checkout to compare their public catalogs with the checked-in bundle.
-->
