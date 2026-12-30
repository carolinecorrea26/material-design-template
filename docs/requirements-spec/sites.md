# Effective Sites

The enrolled business Sites are AAFP Insurance, ABE, AMA, AMA-GI, ASCE, ASCE GI, AVMA Life Trust,
AVMA Life Trust Graduate, CSEA, NSO, ISI Trust, WAEPA and WAEPA GI.
The synthetic Demo Site is test-only. Its authored files are in `requirements/test-sites/demo/`,
including its own Association and TPA identity. Tests add it through `src/test/testSites.ts` and
compile it with the shared compiler. It is excluded from enrollment, the deployment bundle and
Library Site selection.

A hosting Association can have several Sites. Each Site has its own key and
references the shared Association by `hostingAssociationId`. WAEPA Standard
and WAEPA Guaranteed Issue share WAEPA. AMA and AMA-GI share AMA. ASCE and
ASCE GI share the American Society of Civil Engineers. Each Site keeps its own product and rule assignments and template layout selection. The
AVMA Life Trust (`avmalifetrust`) and AVMA Life Trust Graduate
(`avmalifetrustgrad`) share AVMA. The former `avma` Site key remains an alias for
AVMA Life Trust. The [graduate product plan](../../requirements/sites/avmalifetrustgrad/coverage/plan.md)
records the verified Graduate package rules and the remaining product decisions.

The global template owns page structure, fields, components, rules, defaults and
URL contracts. Each Site's assignments and supported overrides live under
`requirements/sites/<site>/`. Library, prototype and Storybook consume the
same compiled projection. No Site has its own page implementation.

Each Site's `overview/site.json` establishes enrollment. Its ID and key must
match the folder name and its hosting Association must exist in the catalog.
The optional `fields/overrides.json` only records changes to shared field
definitions. Omitting it leaves the Site enrolled with inherited field defaults.

For settings bound by `global/configurations/bindings.json`, the compiler emits
one global default and a Site value only where the Site source explicitly
assigns one. The effective value retains the assignment's source path. An
explicit assignment can match the global default and still has independent
provenance. Shared application rules and configuration definitions are authored
globally. Site application records can assign their values and rules.

In Admin Center Library, select the Site and template when tracing requirements.
Pages links to the rules, validations and content associated with each page.
Configurations displays the selected value with its origin and the global
default where defined. Coverage overrides are grouped by their shared setting
and identify the product and applicant. Express's Future page records link to
the same effective Beneficiary and Payment settings used by Current templates.

The five newly transferred portfolios retain the previously reviewed captured
product, rider, eligibility, underwriting, Association and questionnaire values.
Existing approved exceptions and explicitly provisional policies are preserved;
source transfer does not turn provisional values into confirmed policies.
Shared pages inherit the current reviewed composition rather than old snapshots.
ASCE and WAEPA retain optional Beneficiary participation; ASCE Payment remains
optional. AMA-GI retains individual product limits only, without an aggregate cap.

Routine verification enumerates every effective Site and groups application
journeys by meaningful configuration differences. Shared behavior runs once.
`?dev` opens internal scenario and product selection plus page jumps, using those
same resolved rules and scenario builders. No external service is required.

## Requirement closeout

The planned Eligibility availability check recorded in CHG-136 is implemented
under CHG-146 and CHG-148. Eligibility stops when every offered product is ruled
out for the participating applicants. Coverage reevaluates availability as it
collects additional answers. Both use the shared eligibility message and the
effective Site's contact information. The shared Coverage confirmation for
dependent-only elections is documented and exercised through Next, Cancel and
Continue. See the [Eligibility](../../src/pages/Eligibility.validation.test.tsx)
and [Coverage](../../src/pages/Coverage.scenarios.test.tsx) regressions.

AVMA Life Trust now assigns Family Group Life to its Life campaign and the
Basic Protection Package to Disability. The package uses the $1,000 monthly
Disability Income prerequisite from MCR Main!H197. [AVMA campaign and package](coverage.md#g-number-variants-and-backend-identifiers)

AAFP Insurance (`aafpins`) uses the shared multipage template. MCR `Main!7:11`
provides its three family life plans and two member-only disability products.
The Site assigns the Disability Income classifications in `Disability!B2:I4`
and the six-month child benefit transition confirmed on December 11, 2026.
[AAFP Insurance product assignments](../../requirements/sites/aafpins/coverage/products/assignments.json)

ASCE GI (`asce-gi`) uses the shared single-page template. MCR v78 `Main!171`
provides the member-only Traditional Term Life Insurance plan, group policy
G-10500-1, plan code 101, residency exclusions, optional Membership ID, required
masked SSN and beneficiary participation. The user confirmed a fixed $100,000
benefit for ages 17–49 and omitted the tobacco question on December 11, 2026.
The site includes beneficiary designation and omits online payment and rate
quotes. Review uses the offer and initial-contribution disclosure in MCR
`Read & Sign!C30`. The supplied FAQ confirms the $100,000 offer for members
under 50 and lists a January 8, 2026 response deadline. The local prototype
uses that FAQ. A production offer needs current dates and verification of the
GMA-GI L/H1 submission mapping. [ASCE GI product assignments](../../requirements/sites/asce-gi/coverage/products/assignments.json) [ASCE GI offer FAQ](https://asceinsurance.com/Downloads/ASCE/251997-ASCE-GI-OFFER-FAQ.pdf)

The following items still require policy or source evidence.

| Scope | Pending decision or evidence |
| --- | --- |
| AVMA Life Trust Graduate | The Basic Protection Package requires a new member election of at least $1,000 per month in Graduate Long-Term Disability and carries no separate amount election. Package-only campaign links show the required member LTD election. Guaranteed acceptance caps FPO at $2,000 and combined LTD and FPO at $5,500, including LTD alone. Full underwriting caps combined LTD and FPO at $12,500 per month for eligible members under age 50. The Site register tracks outstanding production assignments and other product decisions. [Graduate requirements](../../requirements/sites/avmalifetrustgrad/coverage/plan.md) |
| CSEA Disability | Both supplied PDF copies contain the same clerical rate table with the same $35,000–$37,499 band for $1,600 and $1,700 benefits. An authoritative correction is needed for the bands, the meaning of the two asterisks beside ages 60–64 and the period covered by each quoted premium. Payment is collected through payroll deduction. [Supplied clerical rate table](../../public/client/csea/rates/DI-Clerical.pdf) |
| All enrolled Sites | The [MCR v78 reconciliation](../project-review/mcr-v78-site-reconciliation.md) records the product findings for the 12 sites outside Graduate and the decisions that remain open. Full clause-by-clause source disposition remains tracked in [Audit AU-01](../project-review/full-project-audit.md#remaining-audit-work). |
