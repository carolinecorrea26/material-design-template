# Global email template requirements

The application uses 12 shared templates across Sites in Multi-page, Single-page
and Express wherever the corresponding workflow is available.

| Workflow | Available emails and purpose |
| --- | --- |
| Consumer | The save confirmation and pending reminder help applicants return to an unfinished application. The deletion notice offers a new application. The submission receipt confirms coverage decisions for both consumer and advisor-prepared applications. |
| Advisor | The advisor receives all six event notifications. The applicant receives a separate invitation to sign and a receipt on submission. |
| Resume | One secure-link template starts identity verification for applicant Resume or Advisor Continue. Each recipient has a distinct version. |

The [global requirements PDF](../../change%20request%20requirements/email-template-requirements.pdf)
pairs each template’s requirements and wording with an example screenshot.
Bracketed values identify variable content. The examples illustrate one Site’s
presentation of the shared requirements.

## Advisor notifications

Use the same event name across flows. The recipient determines the message
content and subject. Only sending for signature and successful submission
produce messages for both parties. A requested secure link is separate from
these automatic notifications.

| Application event | Saved advisor | Applicant |
| --- | --- | --- |
| Application saved | Save confirmation | None |
| Application sent for signature | Send confirmation with requested coverage | Invitation to complete and sign |
| Application edit requested | Request to contact the applicant | None |
| Application pending signature | Reminder | None |
| Application deleted | Deletion confirmation | None |
| Application submitted | Submission status | Shared applicant receipt with coverage decisions |

## Template inventory

Template IDs below match the [global application registry](../../requirements/global/emails/templates.json).
Subjects are the current global copy. The authored
[email copy](../../requirements/global/content/wording/emails.json) and
[Receipt copy](../../requirements/global/content/wording/receipt.json) govern the wording
and substitutions used when rendering.

| Flow and template ID | Subject | Recipient and trigger | Required content and action | Support box |
| --- | --- | --- | --- | --- |
| Consumer `autosave` | Your insurance application is being saved | Applicant, immediately after Membership is successfully validated, submitted, and saved | Confirm saved progress and show the original deletion date. Include identity-verification guidance, **Continue my application**, a copyable Resume URL, and the retention notice. | Eligible |
| Consumer `pending-reminder` | Your insurance application is ready to be completed | Applicant, on reminder days 3, 5, 7, and 9 while the saved consumer application is still incomplete. | Explain that progress is saved and show the retention notice. Include identity-verification guidance, **Continue my application**, and a copyable Resume URL. | Eligible |
| Consumer `purge-reminder` | Your insurance application progress | Applicant, when an incomplete consumer application expires and is deleted at its original 10-day deadline | Confirm the application was deleted. Offer **Start my application** and a copyable new-application URL for the effective Site. | Eligible |
| Consumer and Advisor `receipt` | Thank you! We’ve received your insurance request | Applicant, after all required signatures and successful submission in either flow. | Confirm receipt and summarize coverage decisions. Include the administrator signature and put the submission confirmation number in the email body text. When separate application types are submitted together, send one receipt and assign one confirmation number per application type. | Eligible |
| Resume `resume-magic-link` | Your requested link to continue your application | Eligible saved applicant or saved advisor, after an explicit request and identity match for that flow | Provide **Verify my email**, the 10-minute expiry and guidance for an unrequested link. Applicant Resume includes the salutation and insurer disclosures. Advisor Continue omits both and adds the Site’s **Advisor Portal** link after the automated-message notice. | — |
| Advisor `advisor-autosave` | Application saved | Saved advisor only, on the first successful Membership submission and save | Show the applicant name and email, association, save time and original deletion deadline. Link to the Site’s **Advisor Portal**. Omit the sent-for-signature time. | — |
| Advisor `advisor-sent-for-signature` | Application sent for signature | Saved advisor, when the advisor confirms **Send to applicant** | Show sent-for-signature status, sent time, and scheduled deletion date. Include the Coverage requested section by applicant role and link to the Site’s **Advisor Portal**. | — |
| Advisor `advisor-sent-to-applicant` | Your insurance application is ready to complete and sign | Applicant, on the same confirmed **Send to applicant** event | Explain that the application is ready to complete and sign. Include the original deadline, identity-verification guidance, **Continue my application**, a copyable Resume URL, and the retention notice. | Eligible |
| Advisor `advisor-pending-reminder` | Application still pending signature | Saved advisor only, on days 3, 5, 7, and 9 measured from when the advisor sends the application to the applicant to complete and sign, while the application remains incomplete and before its original deletion deadline | Show pending-signature status, sent time, and scheduled deletion date. Include the applicant email used for Continue and link to the Site’s **Advisor Portal**. | — |
| Advisor `advisor-edit-request` | Application edit request | Saved advisor, when the applicant confirms **Send** in the optional Request edit dialog and a saved advisor email is available | Show the sent, scheduled deletion and edit request times. Ask the advisor to contact the applicant. Omit revision details and link to the Site’s **Advisor Portal**. | — |
| Advisor `advisor-application-complete` | Application submitted | Saved advisor, after all required signatures and successful submission of the advisor-prepared application | Show submitted status, sent time, and submission time. Link to the Site’s **Advisor Portal**. | — |
| Advisor `advisor-purge-reminder` | Application deleted | Saved advisor, when an incomplete advisor-prepared application expires and is deleted at its original 10-day deadline | Show deleted status, the actual deletion time and the sent time if previously sent. Explain that recovery has ended and link to the Site’s **Advisor Portal**. | — |

The autosave trigger is defined in the
[Membership rules](../../requirements/global/rules/membership.json).
The [Review rules](../../requirements/global/rules/review.json) cover edit requests.
The [Receipt rules](../../requirements/global/rules/receipt.json) cover submission emails.
The [Advisor and Resume rules](../../requirements/global/rules/advisor-resume.json)
define the handoff, recovery eligibility, and deletion behavior. The
[tutorial notification catalogue](../../requirements/global/tutorials/email-notifications.json)
uses the Library ID (`definition.library.id`) to identify each message
sent during the advisor workflow.

## Configuration

The global template owns message definitions, wording, triggers and defaults.
Each Site supplies its template assignments, selected products and permitted
overrides. In the Library, distinguish enabled, disabled and unrecorded
assignments. Selecting a Site resolves its wording, contacts and links while
keeping the global inventory visible.

Both [contact settings](../../requirements/global/configurations/definitions/email-support.json)
[default to empty overrides](../../requirements/global/configurations/defaults/email-support.json).
They change contact values without changing which emails include the box.

| Setting | Resolution |
| --- | --- |
| `emailSupport.supportOverride` | Resolve phone, email and website independently. Inherit missing fields from Site support. Prefer the applicant help number, falling back to the main support number. Omit unavailable links. |
| `emailSupport.contactOverride` | Resolve administrator name and acronym independently. Fall back to the administrator identity, then the client identity. Use the effective acronym in the receipt signature. |

The global recovery policy fixes retention at 10 days from initial save and
secure-link validity at 10 minutes. Later saves, advisor sends, edits and
recovery activity leave the original deletion deadline in effect.

## Shared requirements

- **Sender and footer.** Use the effective wording for the sender display name,
  which defaults to **Insurance Administrator**. Include the automated-message
  notice on every email. Include the New York Life underwriting footer only
  in emails addressed to applicants, including applicant Resume.
- **Applicant and association.** Use the available first and last names in
  `Dear {{applicant}},`, with **Applicant** as the fallback. Resolve association
  wording from the application’s association, falling back to the client name.
  Use the effective Site in portal destinations and the client acronym where
  the shared copy calls for it.
- **Advisor status details.** Use the shared status layout with association,
  applicant name, applicant email, and the event timestamps specified in the
  inventory. Derive each timestamp from the applicable lifecycle event.
- **Saved application content.** Consumer save and pending emails and the applicant
  invitation share the saved-application layout. Their Continue action opens
  Resume to request a secure link. Use the saved application’s original expiry
  for deadline and retention copy. Omit dated copy when the expiry is unavailable.
- **Questions box.** Only applicant emails marked Eligible display the shared administrator contact box.
  This includes the invitation sent to the applicant after an advisor sends the application for signature.
  All emails sent to advisors omit the box, including the Advisor Continue link.
  For eligible emails other than the
  receipt, include a valid application or confirmation reference when supplied.
  Technical portal support belongs on portal pages.
- **Receipt summary.** Use the same coverage decision wording as the Receipt
  page, in configured product order, with separate decisions for each covered
  applicant as applicable. Include the product, decision, and explanation.
  Omit coverage amounts, medical answers, payment details, and application or
  payment documents. Use the effective administrator acronym in the signature.
  Display the labeled confirmation number once in the email body text.
  Keep it in the support email link’s subject without repeating it in the box.

See [source ownership](README.md),
[global recovery configuration](../../requirements/global/configurations/settings/resume.json),
[contact resolution](../../src/data/siteSupport.ts), and the
[shared email renderer](../../src/utils/mockEmail.ts).

## Acceptance criteria

1. **Initial autosave.** The first successful Membership save triggers one email
   to the consumer applicant or, for an advisor-prepared application, only to
   the saved advisor. Later saves do not repeat it. Viewing the page, entering an email address, failing
   validation, and failing to save produce no autosave email.
2. **Advisor events.** Confirming Send produces the two handoff emails for the
   correct recipients. Send an edit request only when the saved advisor’s
   email is available. Cancelling either dialog produces no corresponding email.
3. **Reminder and deletion lifecycle.** Verify the consumer applicant reminder
   cadence on days 3, 5, 7 and 9 from the initial save. For advisor-prepared applications, the confirmed Send to applicant
   event starts the day 3, 5, 7, and 9 schedule, and only the saved advisor
   receives pending reminders. Verify that the initial save alone produces no
   advisor-prepared pending reminders and that successful submission or
   deletion stops reminders. Skip reminders due at or after the original
   deadline. After deletion, the consumer applicant receives a link to start a
   new application. For advisor-prepared applications, only the saved advisor
   receives a deletion notice, whether or not the application was sent for signature.
4. **Resume eligibility and privacy.** Send an applicant link to the matching
   saved applicant email. For Advisor Continue, the applicant email identifies
   the application, and both the advisor’s own email and phone must match
   before issuing a link to the saved advisor email. Missing, ineligible,
   submitted, expired, deleted, or locked applications receive the same public
   confirmation for a normal request without a link being issued. Request
   limits apply uniformly, including unmatched requests. Allow five requests
   per Site and normalized email in a rolling 15-minute window. The sixth
   starts a fixed 10-minute cooldown. Only the latest unconsumed link works.
   It expires after 10 minutes. Opening it shows the delivery methods.
   Selecting **Next** to start phone verification consumes it once.
   Expired or invalid links return to Resume with inline feedback.
5. **Receipt.** Successful submission produces the applicable applicant and
   advisor emails. Opening, refreshing or revisiting Receipt sends no additional
   email. A submission containing separate application types produces
   the required distinct applicant receipts and confirmation numbers. Verify
   that each receipt shows its confirmation number once in the body text
   and displays the administrator support box. Check configured product order,
   applicant-specific decision copy, and the exclusions for private data and
   documents.
6. **Recipient checks.** Verify all six advisor status messages and Advisor
   Continue omit the Questions box, applicant salutation and insurer disclosures.
   Verify the box appears only on the consumer’s initial save, consumer
   reminder, consumer deletion, receipt and invitation to sign. Applicant Resume
   retains the underwriting footer and omits the box.
7. **Site settings and rendering.** Verify global defaults and effective-Site
   overrides with at least two Sites. Check recipient and Site-specific link
   routing, support-box applicability and contact overrides, safe rendering of substituted
   values, and consistency of shared copy in Library, prototype, tutorials,
   and related Storybook examples.

## Prototype and production coverage

Library and tutorial previews render sample messages with fictional recipients,
sender address, and event dates. The Emails Library links each template to its
shared production trigger and ordered rule path. Select a Site for its wording,
support settings, and preview links. An eligible local Resume request queues a
simulated email link in the mock outbox. Production mail delivery, reminder
scheduling, and deletion-triggered notifications are service behavior.

See the [support checks](../../src/data/siteSupport.test.tsx),
[recipient and link checks](../../src/utils/emailPresentation.test.ts),
[email copy tests](../../src/utils/emailMessages.test.ts),
[deletion email tests](../../src/utils/purgeEmail.test.ts), and
[receipt email tests](../../src/utils/receiptEmail.test.ts).
