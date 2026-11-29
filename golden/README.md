# Effective Site migration captures

The JSON files in [effective-sites](effective-sites/) record earlier prototype
projections. Use `npm run golden:compare` to see which sections of the current
projection differ. The comparison is read-only. Use `npm run test:fresh-start`
for ownership, inheritance and consumer parity, and focused tests for current
page, product and workflow behavior.

## November 29, 2026 review

Nine current Sites have historical captures. All nine now project shared
components, 57 field collections (previously 3), and 27 field surfaces
(previously 18). The global page set added `error-400`, `health-di-supp` and
`health-tele` and retired `application-unavailable`, `outcome-unknown`,
`health-ci`, `health-di` and `health-li`. The [recovery model](../requirements/global/recovery.json)
and the [DI supplement](../requirements/parked/health-di-supp.json) and
[tele-interview](../requirements/parked/health-tele.json) page definitions record
these shared changes.

- **Page assignments.** ASCE Beneficiary and Payment and WAEPA Beneficiary now
  resolve as optional. ABE's Health SI and CIR route records now resolve as
  enabled and required. Health journey rules still determine which Health route
  an applicant enters. Administrative route assignments also differ for AMA and
  both WAEPA Sites. [Page and Site ownership](../docs/requirements-spec/README.md)
- **Products.** The nine Sites retained their assigned product IDs and applicant
  lists. Selected AMA, ASCE and WAEPA product requirements changed. ASCE Term
  Life represents the same $10,000 child election as a fixed choice. AVMA Basic
  Protection Package (`li-term`) retains its member-only assignment. Its
  projection now omits the historical spouse and child amount schedules. AVMA
  Group Term Life (`li-group-term`) still includes both dependents. [Coverage
  requirements](../docs/requirements-spec/coverage.md), [AVMA assignments](../requirements/parked/sites/avma/products.json)
- **Enrollment.** AMA-GI resolves with Medical Student Group Disability
  Insurance (`di-short-term`) and Medical Student Group Term Life Insurance
  (`li-term`). AMA-GI has no migration capture. Demo has a capture from the
  earlier prototype.
  [Site enrollment](../docs/requirements-spec/sites.md)

Keep the captures as migration evidence. Current verification should assert
participant eligibility, page participation, selected coverage and shared
consumer behavior directly from the requirements.
