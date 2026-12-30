# MCR v78 Health, Review and forms follow-up

December 16, 2026. This pass compares the served Admin Center catalog with
its authored sources and applicant routing. It inspected the shared Forms
inventory and the effective Health and Review configuration of all 13
enrolled Sites. It checked the named clauses below in Main, QD LI, QD DI,
SUP DI Health questions, Health Questions, WAEPA CIR questions, Read & Sign,
ElectrConsent and Legal Disclosures. The decisions are scoped to the cited
clauses. Other source clauses remain in [AU-01](full-project-audit.md#remaining-audit-work).

## Decisions and implementation

| Requirement and MCR source | Source and prior behavior | Decision and current model |
| --- | --- | --- |
| **AAFP Traditional Term Life Payment** · Main!D9, Z9 and AG9 · QD LI!Z12 | Main lists payment frequencies and the QD LI row instructs the QuickDecision path to omit Payment. The prior Site already made Payment optional for both underwriting paths. | **Confirmed in the Site's product policy.** Keep optional Payment for QuickDecision Term Life. The older skip instruction is superseded by this decision. |
| **AAFP Disability Income questions (G-7201-0)** · Main!U10:AA10 · QD DI!A7:U7 · SUP DI Health questions!A1:A5 and A9:F9 | Main!U10 calls for member medical underwriting, and QD DI!U7 confirms QuickDecision for qualifying cases. Main!X10 leaves the health version blank. The combined QuickDecision Life and full-underwriting Disability table marks AAFP TELE-Supp as Yes and separate SUP DI as No. | **Implemented for mixed applications.** The Site's Disability product maps full underwriting to the existing shared TELE questionnaire when the same adult has QuickDecision Life. The Life election retains QuickDecision and this Disability election contributes no separate DI SUPP page. **Provisional for Disability-only.** DI SUPP is the current route. The MCR does not identify the online questionnaire for Disability-only full underwriting. |
| **Important Notice links in Site Review wording** · Read & Sign!B40:B41, B142:B162 and B187 · ElectrConsent!A2:A69 | CHG-060 implemented the shared viewer for the standard, New Mexico and Virginia documents. AAFP, ASCE, ASCE GI and AVMA Graduate already had document links. ABE, AMA, AMA-GI, AVMA Life Trust, CSEA, ISI Trust, NSO, WAEPA and WAEPA GI had references without a link assignment. | **Link presentation implemented.** The nine Sites assign the existing reference text in their Review policy and explicitly await the destination. The prototype shows a disabled link until the user supplies the destination. Sites with a document assignment continue to open the shared viewer. |
| **AVMA Graduate 10- and 20-Year Term with guaranteed-issue products** · Main!X206:Z207 and AA206:AA207 | AA206 and AA207 describe QuickDecision and a downstream form combination for Term Life without QuickDecision alongside other guaranteed-issue coverage. The Site also assigns a full-underwriting TELE path. | **Online behavior confirmed in the Site's product policies.** A QuickDecision election retains the QuickDecision components with guaranteed-issue products selected. The production form mapping remains an evidence item. |
| **Standard AVMA Student Loan Disability questionnaire** · Main!D193 and U193 · Health Questions!A106:C106 | The stored member question record names DI SUPP. The resolved full-underwriting path produces TELE at age 35 and $1,000. A106:C106 names EZ-3 for a student LTD offer for third- and fourth-year students and for VETSTEPP when underwriting applies. It also names a separate AVMA GI variation. | **Decision pending.** The user has no answer yet on applying EZ-3 to the current standard Student Loan Disability product. The offer and form assignment need confirmation. |

[AAFP product assignments](../../requirements/sites/aafpins/coverage/products/assignments.json) ·
[Payment route gate](../../src/config/flowGates.ts) ·
[Review resolver](../../src/config/reviewExperience.ts) ·
[Graduate product assignments](../../requirements/sites/avmalifetrustgrad/coverage/products/assignments.json) ·
[AVMA product assignments](../../requirements/sites/avmalifetrust/coverage/products/assignments.json)

## Resolved mismatches

| Finding | Evidence and disposition |
| --- | --- |
| **ABE separate CIR routing error.** | Selecting member Term Life with CIR reached a missing `health-chr-form-98` field. The October 23 decision now compiles from the ABE page assignment. Selecting CIR stays on the base product's Health route and skips the separate form. [ABE approved requirement](abe-template-requirements.md) · [ABE page assignment](../../requirements/sites/abe/pages/health-cir.json) · [Applicant gate](../../src/config/flowGates.ts) |
| **CIR page discovery overstated availability.** | Site Build and effective product inspection now use the assigned-questionnaire requirement along with Site page participation and the available adult rider. ASCE, AVMA Life Trust and WAEPA skip the separate questionnaire. The Forms Library continues to list the global form for Sites that assign it. [Discovery](../../src/domain/buildReviewPages.ts) · [Questionnaire resolver](../../src/domain/configuredHealthQuestionnaire.ts) |
| **ISI migration text appeared on unrelated product policies.** | Removed the copied instruction to use the ISI Association list from 48 product journey review entries across ABE, AMA, ASCE, AVMA Life Trust, CSEA, NSO, WAEPA and WAEPA GI. These policies had no product Association choices. Effective applicability comes from the Site's own assignments. [Journey model](../../src/domain/coverageJourneyPolicy.ts) · [Review provenance and scope](rule-organization-and-interpretation.md) |

## Clauses that fit the current model

| Clause | Disposition |
| --- | --- |
| **ASCE Disability Health** · Main!U169:V169 · SUP DI Health questions!A19:F19 | **Fits.** Main marks the adults for underwriting. The supplemental sheet marks no QD DI, TELE-Supp or SUP DI questionnaire. The effective DI-only route uses full underwriting without an online Health form. Applicable Life still opens the external Life questionnaire. Review continues to use the approved product-based underwriting flag. [Health checkpoint](health-component-review.md) · [Review MCR matrix](review-mcr-audit.md) |
| **ASCE GI and AMA Student GI** · Main!U129:W130 and U171:W171 | **Fits.** Both effective portfolios skip applicant Health pages. Production form identifiers and handoffs belong to the document and integration requirements. The Admin Center includes the shared form definitions even when they have no applicable Health route on a GI Site. [Site requirements](../requirements-spec/sites.md) · [Forms Library](../../src/pages/admin/library/forms/FormsLibrary.tsx) |
| **NSO Senior Term Health** · Main!U319:V319 and AA319 · Health Questions!A62:B75 | **Fits.** The sampled Senior Term request resolves to TELE. Effective questionnaire and field assignments support the Site's adult participation and source question set. The approved shared tobacco-history question replaces repeat nicotine collection. [NSO product assignments](../../requirements/sites/nso/coverage/products/assignments.json) · [MCR reconciliation](mcr-v78-site-reconciliation.md) |
| **WAEPA CIR** · Main!X381 · WAEPA CIR questions!A2:A9 | **Approved exception and explicit deferral.** The standalone CIR election remains excluded. The dedicated form is incomplete, and the approved shared Life questionnaire remains the interim path for eligible elections that include the rider. Existing rider participation does not authorize a separate Health page for this Site. [MCR interpretation](rule-organization-and-interpretation.md) · [Coverage authority review](shared-authority-review.md) |
| **Standard AVMA 45+ Term and STD** · Main!U190:X190 and U194:AA194 | **Evidence outstanding under the recorded provisional decisions.** 45+ Term resolves to Simplified Issue with no portal question assignment. Standard Short-Term Disability resolves provisionally to guaranteed issue and skips portal Health. The workbook marks medical underwriting but does not identify the online question set in X190 or X194. These two products retain separate Library planned records. [AVMA planned records](../../requirements/sites/avmalifetrust/coverage/products.json) · [Plan evidence](mcr-v78-site-reconciliation.md#plan-document-follow-up) |
| **ISI Trust Short-Term Disability** · Main!AA281 · Health Questions!A60:B61 | **Approved provisional exception.** Main names EZ-3 for this product. The effective STD route currently skips online Health under the recorded exception. The supporting sheet names different form or offer variants. Keep the exact STD source requirement and provisional decision linked so the question set can be assigned when the current form is confirmed. [ISI Trust assignments](../../requirements/sites/isitrust/coverage/products/assignments.json) · [Authority register](rule-organization-and-interpretation.md) |
| **Full financial questionnaire** · Main!R80 · Financial questions!B2:B10 | **Outside current Site scope.** R80 identifies ACS Long-Term Disability. The archived questionnaire assignment is to a different AANA product. Neither is an enabled product on the 13 Sites. Existing Profile income, financial disclosures and AVMA loan records have independent scope. [Source scope](step1-requirement-crosswalk.md#source-boundaries) |
| **CSEA payroll notices** · Read & Sign!B120:C120 and B122:C122 · Main!M246 | **Fits with separate applicability.** The existing payroll block below Electronic Consent applies to current Disability. The California-only block requires CA residence, outside the confirmed five-state Disability offer. Keep the California clause as conditional evidence. Standalone AD&D applicability retains its specific prior deferral. [Source decisions](step1-atomic-requirements.md#atomicadoptedcseapayroll-authorization) · [CSEA policy](../../requirements/sites/csea/configurations/settings.json) |
| **Review and production documents** · Read & Sign!B115:B119 · ElectrConsent!A2:A69 | **Fits as shared legal content and a downstream document requirement.** Review uses existing scoped policy predicates and placement slots. The confirmed Connecticut e-signature and supplemental-health 14pt requirements apply to their downstream documents. The local signing prototype is a handoff. It does not prove the provider received or rendered those clauses. [Review matrix](review-mcr-audit.md) · [Shared signing requirements](../../requirements/global/rules/docusign.json) |
| **AAFP Traditional Term Life (G-7200-0) spouse decision after a member denial** · QD LI!C12:D12 and K12 | **Fits the decision model.** When both the member and spouse applied, the source allows a spouse offer after a member's denial. It also limits the requested spouse amount at application time. The shared Receipt can show distinct outcomes for each product and applicant. The actual spouse approval remains an underwriting decision delivered by the provider. [Receipt decision model](receipt-component-review.md#content-and-mcr-reconciliation) |
| **Custom consent** · Legal Disclosures!A6, B6 and D6 | **Explicitly deferred.** The cell names a Custom Consent tab and does not supply wording or effective Site assignment. The Review policy already supports optional, scoped legal blocks. Preserve the recorded deferral until approved wording and applicability are supplied. [Prior decision](step1-requirement-crosswalk.md#reusable-global-configuration) |

## Payment, Beneficiary and entry URL follow-up

| Requirement and MCR source | Disposition |
| --- | --- |
| **NSO shared Payment** · Main!AE318 and AG318:AG323 | **Confirmed.** The six active products share one method and frequency control. The selected values are recorded for each collecting product. The method-specific frequency options and separate product costs remain visible as applicable. Traditional Term Life's fee stays in its configured note. [NSO product policies](../../requirements/sites/nso/coverage/products/policies/) · [Payment page](../../src/pages/Payment.tsx) |
| **AMA-GI annual billing** · Main!AG129:AG130 | **Source retained for downstream evidence.** The existing decision to skip Payment applies to both active products. The workbook's annual term does not require applicants to enter billing details. [AMA-GI Payment assignment](../../requirements/sites/ama-gi/pages/payment.json) |
| **Graduate Payment** · Main!AE205 and AF205:AG215 | **Fits.** The 10- and 20-Year Term collect payment with the same available terms and default. The other nine enabled products have no Payment collection. An application containing a collecting Term product opens Payment for that product. [Graduate product policies](../../requirements/sites/avmalifetrustgrad/coverage/products/policies/) |
| **Beneficiary designation wording** · Beneficiary Note!C2:C3, C6 and C11 | **Implemented.** Restored 31 approved product note groups from nine older Site assignments in the current Beneficiary page model. The confirmation to use the shared wording for matching product types adds nine groups on AAFP, ASCE GI and AVMA Graduate. The existing ASCE notes remain assigned. AMA-GI and CSEA retain their dedicated online wording. Applicant and coverage participation still govern display. [Global wording](../../requirements/global/content/wording/beneficiary.json) · [AAFP assignment](../../requirements/sites/aafpins/pages/beneficiary.json) · [ASCE GI assignment](../../requirements/sites/asce-gi/pages/beneficiary.json) · [Graduate assignment](../../requirements/sites/avmalifetrustgrad/pages/beneficiary.json) |
| **CSEA member-only campaign wording** · Main!C248, E248 and AB248 | **Outside the standard CSEA offer.** The row identifies the separate CSEACAP offer, G-30350-0. Standard CSEA uses the previously approved C6 member AD&D note. [Standard CSEA assignment](../../requirements/sites/csea/pages/beneficiary.json) |
| **Legacy entry links** · URLs!K3, K11, K24, K45, K104:K105 and adjacent M cells · URLs!G11 | **Current contract fits the entry intents.** Use `apply=form` for direct entry. The older `campaign=online` bypass examples are historical and `campaign` remains planned attribution. `featured_prod` with the G-number in G11 can promote ABE's 20-Year Term without making an election. Legacy `nsc=true` examples belong to their analytics verification scope. [Global URL contract](../requirements-spec/coverage.md#global-url-parameter-contract) · [Entry navigation](../../src/app/coverageEntryNavigation.ts) |

## Verification

The served catalog projected 78 enabled Site-product assignments and 21 global
Forms records, four of them external. Site product routes, questionnaire selection,
and the Payment gate were checked through the same Library and applicant
resolvers. The ABE, ASCE, AVMA, and WAEPA CIR samples selected an existing
member CIR rider on the active Life product. The AAFP samples used New York and
new member elections. These inspection-only probes establish resolver behavior
for the stated examples.

Regression coverage exercises ABE CIR, AAFP mixed underwriting and optional
Payment, Graduate QuickDecision with guaranteed-issue coverage, the pending
Notice presentation, and the Beneficiary note projection. The persisted AAFP
portfolio check supplies dates without precomputed age values.

Admin Center Rules shows each Beneficiary assignment with its product and
applicant scope and lists pending Important Notice links by Site. Coverage
inspection shows conditional portfolio Health routes and shared Payment choices.
Library Pages shows configured page requirements, including disabled assignments.

Forms describes the global components and hosting boundary. Applicability for
an individual Site comes from product assignments, questionnaire selection
and the effective applicant flow. For example, Forms lists the external
QuickDecision component when ASCE GI has no eligible Health path. Site Build
uses the effective applicability gate for the separate CIR page.
