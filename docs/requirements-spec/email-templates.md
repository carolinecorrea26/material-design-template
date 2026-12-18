# Email template requirements

This specification covers the 12 transactional email templates registered for the
Consumer, Advisor, and Resume flows. It defines who receives each message, when
it is sent, what it contains, and which values come from the effective Site.

## Template inventory

Template IDs below match the [global application registry](../../requirements/global/application.json).
Subjects are the current global copy. The authored
[email copy](../../requirements/global/content/emails.json) and
[Receipt copy](../../requirements/global/content/receipt.json) govern the wording
and substitutions used when rendering.

| Flow and template ID | Subject | Recipient and trigger | Required content and action | Support box |
| --- | --- | --- | --- | --- |
| Consumer `autosave` | Your insurance application is being saved | Applicant, immediately after Membership is successfully validated, submitted, and saved | Confirm saved progress and show the original deletion date. Include identity-verification guidance, **Continue my application**, a copyable Resume URL, and the retention notice. | Eligible |
| Consumer `pending-reminder` | Your insurance application is ready to be completed | Applicant, on reminder days 3, 5, 7, and 9 while the saved consumer application is still incomplete. | Explain that progress is saved and show the retention notice. Include identity-verification guidance, **Continue my application**, and a copyable Resume URL. | Eligible |
| Consumer `purge-reminder` | Your insurance application progress | Applicant, when an incomplete consumer application expires and is deleted at its original 10-day deadline | Confirm the application was deleted. Offer **Start my application** and a copyable new-application URL for the effective Site. | Eligible |
| Consumer `receipt` | Thank you! We’ve received your insurance request | Applicant, after all required signatures and successful submission. Also used for advisor-prepared applications. | Confirm receipt and summarize coverage decisions. Include the administrator signature and put the submission confirmation number in the email body text. When separate application types are submitted together, send one receipt and assign one confirmation number per application type. | Eligible |
| Resume `resume-magic-link` | Your requested link to continue your application | Eligible saved applicant or saved advisor, after an explicit Resume link request and identity matching for that flow | Provide **Verify my email**, the 10-minute link expiry, and guidance for someone who did not request the link. Use the applicant salutation for the applicant variant. | — |
| Advisor `advisor-sent-for-signature` | Application sent for signature | Saved advisor, when the advisor confirms **Send to applicant** | Show sent-for-signature status, sent time, and scheduled deletion date. Include the Coverage requested section by applicant role and link to the Site’s **Advisor Portal**. | Eligible |
| Advisor `advisor-sent-to-applicant` | Your insurance application is ready to complete and sign | Applicant, on the same confirmed **Send to applicant** event | Explain that the application is ready to complete and sign. Include the original deadline, identity-verification guidance, **Continue my application**, a copyable Resume URL, and the retention notice. | Eligible |
| Advisor `advisor-pending-reminder` | Application still pending signature | Saved advisor only, on days 3, 5, 7, and 9 measured from when the advisor sends the application to the applicant to complete and sign, while the application remains incomplete and before its original deletion deadline | Show pending-signature status, sent time, and scheduled deletion date. Include the applicant email used for Continue and link to the Site’s **Advisor Portal**. | Eligible |
| Advisor `advisor-edit-request` | Application edit request | Saved advisor, when the applicant confirms **Send** in the optional Request edit dialog | Show edit-request status and timestamps. Ask the advisor to contact the applicant and protect their personal information. Link to the Site’s **Advisor Portal**. | Eligible |
| Advisor `advisor-application-complete` | Application submitted | Saved advisor, after all required signatures and successful submission of the advisor-prepared application | Show submitted status, sent time, and submission time. Link to the Site’s **Advisor Portal**. | Eligible |
| Advisor `advisor-purge-reminder` | Application deleted | Saved advisor, when an incomplete advisor-prepared application expires and is deleted at its original 10-day deadline | Show deleted status, sent time, and actual deletion time. Explain that recovery has ended and link to the Site’s **Advisor Portal**. | Eligible |
| Advisor `advisor-applicant-purge-reminder` | Your insurance application progress | Applicant, on the same advisor-prepared deletion event | Confirm deletion and direct the applicant to their saved advisor. Show **Contact your advisor** when a saved advisor email is available. Omit Apply, Start, and Resume actions. | — |

The autosave trigger is defined in the
[Membership rules](../../requirements/global/rules/membership.json).
The [Advisor and Resume rules](../../requirements/global/rules/advisor-resume.json)
define the handoff, recovery eligibility, and deletion behavior. The
[tutorial notification catalogue](../../requirements/global/tutorials/email-notifications.json)
references the same template IDs for advisor lifecycle events.

## Shared content and configuration

- **Sender and footer.** Use the effective wording for the sender display name,
  which defaults to **Insurance Administrator**. Use the shared New York Life
  underwriting footer where the template calls for it. Advisor status
  notifications use the shared automated-message notice and their configured
  support box. They omit insurer disclosures.
- **Applicant and association.** Use the available first and last names in
  `Dear {{applicant}},`, with **Applicant** as the fallback. Resolve association
  wording from the application’s association, falling back to the client name.
  Use the effective Site in portal destinations and the client acronym where
  the shared copy calls for it.
- **Advisor status details.** Use the shared status layout with association,
  applicant name, applicant email, and the event timestamps specified in the
  inventory. Derive each timestamp from the applicable lifecycle event.
- **Saved application content.** Autosave, pending reminders, and the applicant
  invitation share the saved-application layout. Their Continue action opens
  Resume to request a secure link. Use the saved application’s original expiry
  for deadline and retention copy. Omit dated copy when the expiry is unavailable.
- **Support box.** Eligible templates show the shared administrator contact box
  by default. The effective Site can hide it with
  `emailSupport.hideContactBox`, override phone, email, or website with
  `emailSupport.supportOverride`, and override administrator name or acronym
  with `emailSupport.contactOverride`. Fall back field by field to effective
  Site support and administrator details, using the client name or acronym if
  administrator identity is unavailable. For eligible emails other than the
  receipt, include a valid application or confirmation reference when supplied.
  Technical portal support belongs on portal pages.
- **Receipt summary.** Use the same coverage decision wording as the Receipt
  page, in configured product order, with separate decisions for each covered
  applicant as applicable. Include the product, decision, and explanation.
  Omit coverage amounts, medical answers, payment details, and application or
  payment documents. Use the effective administrator acronym in the signature.
  Display the labeled confirmation number once in the email body text,
  regardless of the Site’s support-box setting.

Template definitions, shared wording, and configuration defaults belong to the
global template. Effective-Site application records supply Site assignments and
permitted overrides. The global recovery policy fixes retention at 10 days from
initial save and secure-link validity at 10 minutes. Later saves, advisor sends,
edits, and recovery activity leave the original deletion deadline in effect.

See [source ownership](README.md),
[global recovery configuration](../../requirements/global/configurations/resume.json),
[contact resolution](../../src/data/siteSupport.ts), and the
[shared email renderer](../../src/utils/mockEmail.ts).

## Acceptance criteria

1. **Initial autosave.** A successful initial Membership save triggers the
   applicant email. Viewing the page, entering an email address, failing
   validation, and failing to save produce no autosave email.
2. **Advisor events.** Confirming Send produces the two handoff emails for the
   correct recipients. Confirming an edit request produces the saved advisor’s
   email. Cancelling either dialog produces no corresponding email.
3. **Reminder and deletion lifecycle.** Verify the consumer applicant reminder
   cadence. For advisor-prepared applications, the confirmed Send to applicant
   event starts the day 3, 5, 7, and 9 schedule, and only the saved advisor
   receives pending reminders. Verify that the initial save alone produces no
   advisor-prepared pending reminders and that successful submission or
   deletion stops reminders. At the original deadline, notify the required
   recipients after deletion. The consumer deletion CTA opens a new application.
   The advisor-prepared applicant version offers saved advisor contact when
   available and omits the action when the saved advisor email is missing.
4. **Resume eligibility and privacy.** Send an applicant link to the matching
   saved applicant email. For Advisor Continue, the applicant email identifies
   the application, and both the advisor’s own email and phone must match
   before issuing a link to the saved advisor email. Missing, ineligible,
   submitted, expired, deleted, or locked applications receive the same public
   confirmation for a normal request without a link being issued. Request
   limits and cooldowns apply uniformly. The latest eligible link expires
   after 10 minutes and is consumed once when phone verification starts.
   Expired or invalid links return to Resume with inline feedback.
5. **Receipt.** Successful submission produces the applicable applicant and
   advisor emails. A submission containing separate application types produces
   the required distinct applicant receipts and confirmation numbers. Verify
   that each receipt shows its confirmation number once in the body text with
   the support box enabled and with it hidden. Check configured product order,
   applicant-specific decision copy, and the exclusions for private data and
   documents.
6. **Site settings and rendering.** Verify global defaults and effective-Site
   overrides with at least two Sites. Check recipient and Site-specific link
   routing, conditional support-box visibility, safe rendering of substituted
   values, and consistency of shared copy in Library, prototype, tutorials,
   and related Storybook examples.

## Prototype and production coverage

Library and tutorial previews render sample messages with fictional recipients,
sender address, and event dates. The Emails Library links each template to its
shared production trigger and ordered rule path. Select a Site for its wording,
support settings, and preview links. An eligible local Resume request queues a
simulated email link in the mock outbox. Production mail delivery, reminder
scheduling, and deletion-triggered notifications are service behavior.

See the [email copy tests](../../src/utils/emailMessages.test.ts),
[deletion email tests](../../src/utils/purgeEmail.test.ts), and
[receipt email tests](../../src/utils/receiptEmail.test.ts).
