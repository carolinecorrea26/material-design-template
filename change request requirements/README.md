# UAT change request requirements

The 17 requests in scope map to 16 PDFs. Items 8 and 9 share the optional benefit rule. A 17th PDF from GitHub covers category eligibility and supports the review of items 8, 9 and 11. Item 1 is complete and outside this review.

The **GitHub** documents are the original files from `portal` commit `20bc01a`. The **New** documents describe the expected UAT behavior and acceptance checks. They include existing POC behavior where it answers the request. The checks describe what to verify in UAT.

| UAT item | Requirement | Source | Review notes |
| --- | --- | --- | --- |
| 2 | [Single-page template](single-page-template-requirements.pdf) | GitHub | Use SP-01 through SP-04 for the CR to be created. |
| 3 | [Global email template requirements](email-template-requirements.pdf) | Revised from GitHub | Use the existing 2027 project and Jira ticket. The [shared specification](../docs/requirements-spec/email-templates.md) covers all 12 templates, including both Resume recipients. |
| 4 | [State and ZIP prefill](state-zip-prefill-requirements.pdf) | GitHub | ZIP-01 through ZIP-05 cover lookup, validation and manual selection. |
| 5 | [Zeis API prefill and campaign copy](zeis-api-prefill-requirements.pdf) | New | Proposed contract for `a_origin=zg`. Confirm the API mapping and campaign wording. |
| 6 | [Landing page Learn More button](landing-page-learn-more-requirements.pdf) | New | Remove the standalone button. Verify the coverage heading and review link separately. |
| 7 | [Final portal copy](portal-content-requirements.pdf) | New | Compare each placement with the final approved copy and its Site variants. |
| 8 | [CIR minimum and note](optional-benefit-eligibility-requirements.pdf) | New | ASCE CIR requires $100,000 in supporting Term Life for the member and $50,000 for the spouse. |
| 9 | [Optional benefit visibility](optional-benefit-eligibility-requirements.pdf) | New | Use the same rule as item 8. Evaluate the configured minimum for each person. |
| 10 | [System alerts and error pages](system-alerts-and-errors-requirements.pdf) | New | Check offline feedback, error routing and recovery against the POC. |
| 11 | [About Coverage amounts](about-coverage-amounts-requirements.pdf) | New | Check the offering by applicant in the Home section and drawer. |
| 12 | [Design system and theme file](design-system-theme-requirements.pdf) | New | Compare the POC baseline with the approved theme values. |
| 13 | [Site images and icons](site-assets-requirements.pdf) | New | Confirm approved files and placements for each Site. |
| 14 | [Site icons and primary actions](site-configuration-requirements.pdf) | New | Check Quick Decision, category artwork and the primary CTA color independently. |
| 15 | [Cookie banner](cookie-banner-requirements.pdf) | New | Check the fixed bottom position, absence of the NYL logo and remembered dismissal. |
| 16 | [Virtual Application Assistant](virtual-application-assistant-requirements.pdf) | GitHub | HELP-01 through HELP-07 cover the client contacts, preset topics and controls. |
| 17 | [Application loading transitions](application-load-transition-requirements.pdf) | GitHub | LOAD-01 and LOAD-02 cover startup. LOAD-03 through LOAD-06 cover the submit button indicator, Back and recovery. |
| 18 | [Application data after browser refresh](browser-refresh-requirements.pdf) | New | Check same-tab draft restoration, application boundaries and session expiry. |

## Related coverage requirement

[Coverage category eligibility](coverage-category-eligibility-requirements.pdf) defines which products and people appear after category questions. Use CV-01 through CV-05 when checking the transition from the general offering in item 11 to eligible products and the optional benefits in items 8 and 9.

## Scope and approval inputs

The global template owns shared behavior, content definitions, components and defaults. The effective Site supplies its assignments and overrides. Apply shared requirements in Multi-page, Single-page and inherited Express flows wherever the relevant surface appears. Compare the applicable Library records, Admin Center previews and Storybook examples with the same authored source. See the [ownership guide](../docs/requirements-spec/README.md).

Items 5, 7, 12 and 13 identify the inputs needed to approve the exact integration, wording, theme values and artwork. The ASCE tracker supplies context. For item 17, the current UAT list specifies the submit button indicator for forward navigation and takes precedence over the tracker’s earlier skeleton loader wording.
