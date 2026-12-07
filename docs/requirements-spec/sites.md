# Effective Sites

The enrolled business Sites are `abe`, `ama`, `amagi`, `asce`, `avmalifetrust`,
`avmalifetrustgrad`, `csea`, `isitrust`, `nso`, `waepa` and `waepagi`.
The synthetic Demo fixture is excluded from deployment and Library Site selection.

A hosting Association can have several Sites. Each enrolled Site has one acronym
for its display name, catalog key, requirements folder and `site` URL value. Its
independent `hostingAssociationId` links to the Association. The `waepa` and
`waepagi` Sites share WAEPA. The `ama` and `amagi` Sites share AMA. The
`avmalifetrust` and `avmalifetrustgrad` Sites share AVMA. Each Site keeps its own
product assignments, rules and template layout. Former keys `waepa-gi`, `ama-gi`
and `avma` remain aliases for older links and saved records. The
[graduate product plan](../../requirements/parked/planned-sites/avmalifetrustgrad.md)
records BPP and the remaining product details.

The global template owns page structure, fields, components, rules, defaults and
URL contracts. Each Site's assignments and supported overrides live under
`requirements/parked/sites/<site>/`. Library, prototype and Storybook consume the
same compiled projection. No Site has its own page implementation.

Applicant Site lookups use the installed catalog revision. A named lookup can
read another Site within that scope while the open application keeps its own
Site. Host and administrator lookups belong to the open Site's Association.
Saved previews retain the published scope, with the selected Site Builder draft
available in its own preview. The Design System and Storybook use the same
compiled application fixture for detached visuals. Saved mock email records
retain their original identity. Reading an old client identifier uses the loaded
revision to find a unique Site in scope.

The static adapter supplies historical exports, seed fixtures and uninstalled
compatibility tests. Historical field, CMS and asset references use that adapter
explicitly. Current asset URLs come from the assigned content and branding.

The five newly transferred portfolios retain the previously reviewed captured
product, rider, eligibility, underwriting, Association and questionnaire values.
Existing approved exceptions and explicitly provisional policies are preserved;
source transfer does not turn provisional values into confirmed policies.
Shared pages inherit the current reviewed composition rather than old snapshots.
`asce` and `waepa` retain optional Beneficiary participation. Payment remains
optional for `asce`. The `amagi` Site applies individual product limits.

Routine verification enumerates every effective Site and groups application
journeys by meaningful configuration differences. Shared behavior runs once.
`?dev` opens internal scenario and product selection plus page jumps, using those
same resolved rules and scenario builders. No external service is required.
