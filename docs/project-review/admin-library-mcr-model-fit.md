# Admin Center Library review against MCR v78

December 16, 2026. Most of the requirements checked in this pass have a
corresponding global definition or effective-Site assignment. The follow-up
confirmed global child eligibility and benefit-band behavior, shared product
reveal behavior, the AVMA Hospital Indemnity notice, and MCR ownership of the
AVMA work-hours value.

## Scope and disposition

This pass used the catalog served by the local Admin Center and reconstructed
its Library projection from the authored requirements. It covered all 13
enrolled Sites at the portfolio level, all 22 records in Rule coverage review,
and all 22 Site-authored planned requirements. Selected shared and historical
instructions were checked against the active owner or the recorded approval.
The Rules projection produced 2,215 rows before view and template filtering,
including rules, definitions, supporting records and assignments. Full
individual review of that projection, the other Library domains and every
applicable workbook clause remains open under AU-01.
[Current Site scope](../requirements-spec/sites.md) ·
[Source reconciliation](mcr-v78-site-reconciliation.md) ·
[Workbook clause inventory](step1-requirement-crosswalk.md) ·
[AU-01](full-project-audit.md#remaining-audit-work)

The [Health, Review and forms follow-up](admin-library-mcr-health-review.md)
continues the clause review using the current effective catalog and applicant
routing.

| Disposition | What to record |
| --- | --- |
| **Fits existing model** | Retain the business intent. Use the authored global definition or the effective Site's approved value, with product, applicant, Association or jurisdiction scope where needed. Check the execution owner independently of the Library wording. |
| **Current model limitation** | Record the supported case and the case the current model cannot represent. Ask for the intended behavior before specifying a change. |
| **Superseded or outside scope** | Keep the MCR reference and the decision that replaces it or the Site, offer, layout or revision to which it still applies. |
| **Decision or evidence pending** | Keep the specific question open. This includes missing production inputs, source conflicts and explicit deferrals. |

Use the exact approved decision where it conflicts with MCR wording. Read an
MCR cell as separate requirements when it mixes business policy, legal copy,
page instructions or service details. Inspect Multi-page and Single-page in
Current and use Both states for Express. Express inherits applicable intake
rules and places applicable Payment and Beneficiary collection after approval.
[Global resolution contract](../../requirements/global/rules/model.json) ·
[Express contract](../../requirements/global/express.json)

## Confirmed decisions and implementation

| Requirement | Decision and current behavior |
| --- | --- |
| **Global child product eligibility and bands.** | **Implemented in the shared Coverage evaluator.** Show one **Add Child** option per product when any added child is eligible. If one child qualifies only for product A and another only for product B, both products show **Add Child**. Each child's eligibility is evaluated independently. The eldest eligible child's age determines the applicable band for that product's child election. The mock estimate uses the resulting benefit amount. [Shared eligibility logic](../../src/domain/coverageRuntime.ts) · [Global Coverage rule](../../requirements/global/rules/coverage.json) |
| **AAFP family Life scheduled benefits.** | **Implemented using the existing Site schedules.** Main!AQ7:AQ9 specifies a $1,000 benefit from 14 days until six months and $10,000 from six months through age 24. When a four-month-old and an eight-month-old both qualify and the member has sufficient coverage, the eight-month-old determines the election's $10,000 benefit band. The earlier planned per-child election is superseded. [AAFP product schedules](../../requirements/parked/sites/aafpins/products.json) · [Scheduled election](../../src/domain/prototypeCoverageDecision.ts) |
| **AVMA Hospital Indemnity dependent coverage.** | **Fits the existing child section note.** Main!J198 says the child benefit cannot exceed the member's or spouse's benefit, whether already insured or applying now, and that a child can be covered by only one parent. The Site already assigns this note to the child section of the Hospital Indemnity product card. The earlier planned check of the other parent's coverage is superseded by the user's direction to use the existing note. [AVMA product policy and note](../../requirements/parked/sites/avmalifetrust/products.json) |
| **AVMA Basic Protection Package work hours.** | **Configured and linked in the Rule coverage review.** The enabled Basic Protection Package has the member's 20-hour minimum from Main!R197. Main!C197:D197 identifies the product. The Library points to the current eligibility owner for that package. [AVMA Coverage assignment](../../requirements/parked/sites/avmalifetrust/coverage.json) |
| **Coverage and Home Quote product display.** | **Implemented on Multi-page and Express Home.** Both quote entry layouts collect date of birth, state, and ZIP on the landing page and pass those values to the same drawer. In the drawer, applicable questions follow category selection. Products appear immediately when the category has no questions. Otherwise the drawer validates answers through **See my quote**, corresponding to **See my coverage options** on Coverage. Fast Track and Single-page use their existing entry flows. [Quote workflow](../../requirements/global/workflows/quoting.json) · [Home entry](../../src/pages/Home.tsx) · [Quote drawer](../../src/app/workflows/QuoteCalculator.tsx) |

### Other Site decisions

| Requirement | Decision and current behavior |
| --- | --- |
| **Unmarried-child wording.** | **Confirmed informational note.** AVMA Life Trust, ISI Trust and NSO display the shared wording as information in the child section. They can use the existing Eligibility note with their normal child details collection. [Shared wording](../../requirements/global/content/eligibility.json) · [Eligibility composition](../../src/components/eligibility/EligibilitySections.tsx) |
| **CSEA Disability residency.** | **Confirmed Site assignment.** New York, New Jersey, Vermont, Pennsylvania and Connecticut remain the allowed states for the current Disability offer. Main!M246 lists those eligible states. Main!N246 repeats them in the exclusions column. The current assignment records the user's confirmation. [CSEA Disability assignment](../../requirements/parked/sites/csea/products.json) |
| **NSO Direct Bill.** | **Configured as Payment copy.** Traditional Term Life shows a $5.00 Direct Bill fee note using the existing global Payment notes slot. The value comes from Main!AI318 and is displayed in that product's section. The amount does not enter calculation or collection. [NSO Payment assignment](../../requirements/parked/sites/nso/pages/payment.json) · [Payment note contract](payment-component-review.md) |

## Existing Rule coverage review records

The MCR locators below refer to individual clauses, even when the cell also
contains other instructions. The table accounts for all 22 records currently
shown in Rules → Rule coverage review. Fits indicates an ownership
determination. Review pending remains the Library's verification status.
The 19 verified records now point to the current authored policy projections.
Work-hours records use the Site, product and applicant constraint. AMA category
and active-work records and the WAEPA GI military requirement check the relevant
configuration value or field definition. The review remains scoped to these 19
requirements and the three accepted exceptions. Future changes to the reviewed
values return the affected record to Review pending.
[Review status resolver](../../src/domain/requirementCoverage.ts) ·
[Current catalog verification](../../src/domain/requirementCoverage.test.ts)

| Site and record group | Records | Clause and fit |
| --- | ---: | --- |
| ABE work hours | 4 | **Fits.** Main!R44:R46 and R48 support 30 hours for the member on LTD Plus, Group Disability Income, Mid-Term Disability and Office Overhead; the typed Coverage assignments hold these values. The spouse assignments have their own source. The R48 firm-size condition has its own applicability. [Assignments](../../requirements/parked/sites/abe/coverage.json) |
| AMA active work and membership categories | 3 | **Fits.** Main!R118:R119 uses an active-work answer for each Disability product. Attestation Online and PDF!C3 and the October 20 decision scope coverage categories by applicant type. The effective facts, shared question and category policy are present. [AMA assignments](../../requirements/parked/sites/ama/products.json) |
| ASCE Disability hours | 1 | **Fits.** Main!R169 and the confirmed member and spouse decision are represented by a 30-hour assignment. [Assignments](../../requirements/parked/sites/asce/coverage.json) |
| AVMA Life Trust work hours | 5 | **Fits.** Main!R192, R194 and R196 use the 20-hour member assignment. R193 explicitly removes a threshold on LTD Plus. The Main!R197 Library review is linked to the Basic Protection Package. [Assignments](../../requirements/parked/sites/avmalifetrust/coverage.json) |
| ISI Trust work hours | 3 | **Fits.** Main!R279:R281 supports the 20-hour member threshold on LTD, Overhead and STD. Preserve Association context for other differences. [Assignments](../../requirements/parked/sites/isitrust/coverage.json) |
| NSO Disability hours | 1 | **Fits.** Main!R321 supports the 20-hour member assignment. [Assignments](../../requirements/parked/sites/nso/coverage.json) |
| WAEPA STD hours | 1 | **Fits.** Main!R380 supports the 30-hour member assignment when that product is offered. [Assignments](../../requirements/parked/sites/waepa/coverage.json) |
| WAEPA GI military clause and entry exceptions | 4 | **One fits, three superseded by accepted exception.** Main!O386 and Attestation Online and PDF!C125 retain the GI military eligibility test. The October 20 decision replaces C125's active/uninsured employment entry gate, employer/start-date fields and acknowledgement with the accepted generic entry. [GI assignments](../../requirements/parked/sites/waepa-gi/products.json) · [Approved interpretation](rule-organization-and-interpretation.md) |

## Site portfolio and planned requirements

The product count is the enabled Site-product assignment count. Eleven of the
20 remaining planned rows belong to Graduate. Several planned statements describe
only the remaining evidence for partially implemented behavior.

| Site | Layout / products | Fit and outstanding evidence |
| --- | --- | --- |
| AAFP Insurance | Multi-page / 5 | **Fits** for offer scope, situs, Disability classifications and age schedules (Main!7:11, Disability!2:4). The global eldest-eligible-child rule handles mixed ages. **Pending** `final-rate-tables` and `group-forms-and-routing` require production rate, routing, form and signature inputs. [Site requirements](../../requirements/parked/sites/aafpins/products.json) |
| ABE | Multi-page / 11 | **Fits** for the approved portfolio, optional Membership ID, and restored Hospital Money child discharge question. Preserve the existing note-only unmarried-child treatment and the deferred riders. The duplicate email placement in Main!R44:R46 and R48 is superseded by the approved Membership collection and carry-forward. [Approved ABE decisions](abe-review-questions.md) · [MCR reconciliation](mcr-v78-site-reconciliation.md) |
| AMA | Multi-page / 10 | **Fits** for the two Disability offers, product-specific active work and category gating, and configured payment. **Evidence pending** for the blank situs in Main!F117. [Site requirements](../../requirements/parked/sites/ama/products.json) |
| AMA-GI | Single-page / 2 | **Fits** for individual limits and the name/date-of-birth mock lookup. **Pending** `ama-gi-medical-education-transfer` needs AMA's service contract and AMAI's XML element mapping. [Site requirements](../../requirements/parked/sites/ama-gi/products.json) |
| ASCE | Multi-page / 5 | **Fits** for the approved Level Term entry ages, dependent participation and optional Payment. The approved ages supersede the conflicting Main!165:170 ranges for the two Level Term plans. Review disclosure participation uses scoped underwriting and jurisdiction rules. [Site requirements](../../requirements/parked/sites/asce/products.json) · [Review dispositions](review-mcr-audit.md) |
| ASCE GI | Single-page / 1 | **Fits** for the approved fixed member-only benefit, no tobacco and skipped payment. **Pending** `asce-gi-current-offer` needs the current deadline and approved production form code. Main!171 and Read & Sign!C30 remain the offer sources. [Site requirements](../../requirements/parked/sites/asce-gi/products.json) |
| AVMA Life Trust | Multi-page / 12 | **Fits** for own-plan child prerequisites, current rider scope and the Hospital Indemnity child amount note. **Pending** `avma-45plus-portal-health-questions`, `avma-short-term-disability-portal-health-questions` and `avma-additional-ltd-riders` need portal question assignments or the receiving Own Occupation Plus code. Family Caregiver R45 is inactive. [Site requirements](../../requirements/parked/sites/avmalifetrust/products.json) · [Plan evidence](mcr-v78-site-reconciliation.md#plan-document-follow-up) |
| AVMA Life Trust Graduate | Multi-page / 11 | **Fits** for the package prerequisite and FPO structure. **Pending** `basic-protection-package`, `level-term-processing` and `graduate-production-assignments` retain form, attestation, routing, rate and integration questions. `family-group-life-chronic-illness-rider`, `large-scale-add-amounts`, `long-term-disability-and-riders`, `short-term-disability`, `professional-overhead-expense` and `critical-illness-spouse` retain policy value or assignment decisions. `student-loan-disability` and `hospital-indemnity-child-evidence` need evidence and verification decisions before determining additional model needs. [Planned rows](../../requirements/parked/sites/avmalifetrustgrad/products.json) · [Graduate evidence](../../requirements/parked/planned-sites/avmalifetrustgrad.md) |
| CSEA | Single-page / 2 | **Fits** for payroll collection and the confirmed five-state allowlist for the current Disability offer. **Pending** `csea-clerical-disability-rate-chart` needs corrected salary bands, the age-column marker and the premium period. [Site requirements](../../requirements/parked/sites/csea/products.json) · [MCR reconciliation](mcr-v78-site-reconciliation.md) |
| ISI Trust | Multi-page / 10 | **Fits** for Association-specific ATPE differences, the adopted residency lists and approved monthly payment. **Pending** `isi-ltd-rider-activation` needs a receiving-system rider code. Main!L279 and Riders!A52:B52 use R46 for different rider identities. [Site requirements](../../requirements/parked/sites/isitrust/products.json) |
| NSO | Multi-page / 6 | **Fits** for Senior Term TELE, covered-member prerequisites, student age extension and shared tobacco history. The duplicate TELE nicotine question is superseded. The Site assigns the Direct Bill note for Traditional Term Life through shared Payment content. [Site requirements](../../requirements/parked/sites/nso/products.json) · [Payment content](../../requirements/parked/sites/nso/pages/payment.json) |
| WAEPA | Multi-page / 2 | **Fits** for the approved six qualification options, accepted Associate Member entry, product-level restrictions and distinct CIR flow. The separate federal-annuitant entry is historical. The dedicated CIR questionnaire remains provisionally deferred. [Site requirements](../../requirements/parked/sites/waepa/products.json) · [Approved interpretation](rule-organization-and-interpretation.md) |
| WAEPA GI | Single-page / 1 | **Fits** for the accepted GI entry, eligibility and payment. Main!386 belongs to this offer. Older dated campaigns and the separate Whole Life offer are outside its current assignment. [Site requirements](../../requirements/parked/sites/waepa-gi/products.json) · [MCR reconciliation](mcr-v78-site-reconciliation.md) |

## Shared instructions whose disposition depends on scope

| Library area | Disposition |
| --- | --- |
| Pages, Forms, Fields, Flows and Validations | Use shared authored composition and current field mappings for current placements and requiredness. Retain the approved removal of the applicant-facing Membership lookup dialog. Keep the AMA-GI service lookup as its own integration requirement. Match any legacy placement instruction to the underlying collection purpose before proposing a replacement. [Membership decision](membership-component-review.md) · [Current page checkpoints](../requirements-spec/page-review.md) |
| Review, documents and content | Retain scoped disclosure and consent wording, triggers and signature placement. Map legacy screen-only directions to the reviewed global Review composition. Track PDF and production signing obligations at their document or service owner. The shared Important Notice viewer is implemented, and its uncovered effective-Site link assignments are in the follow-up. Custom consent remains deferred. [Review reconciliation](review-mcr-audit.md) · [Health, Review and forms follow-up](admin-library-mcr-health-review.md) |
| Configurations and URL Parameters | Assign canonical parameters and values using the shared contract. Review each old link for parameter semantics and current campaign/offer scope before reusing it. An old URL example or neighboring variant does not establish an assignment. [Current URL contract](../requirements-spec/coverage.md#global-url-parameter-contract) · [Source boundaries](step1-requirement-crosswalk.md#source-boundaries) |
| Components, artwork, accessibility, analytics and communications | Component behavior and page composition follow the current shared sources. Review any explicit accessibility, tracking, notification or branding obligation on its own evidence. Historical UX material remains reference-only. For example, New UX Multi-page Requirements!X30:Y30 corroborates the Graduate BPP aggregate exclusion recorded in the current Site review. [Source boundaries](step1-requirement-crosswalk.md#source-boundaries) · [Graduate plan](../../requirements/parked/planned-sites/avmalifetrustgrad.md) |

AU-01 closes when each applicable source instruction has an exact coordinate,
scope, disposition and current owner or decision reference. Each implemented
behavior also needs a consumer and verification case for each material scope
difference. The remaining Site-owned planned records and unreconciled source clauses
remain open until the relevant decisions or evidence are available.
