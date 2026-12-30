type ContentLink = { label: string; filters: Record<string, string> };
const page = (label: string, usedInPage: string): ContentLink => ({ label, filters: { usedInPage } });
const wording = (label: string, q: string): ContentLink => ({ label, filters: { q } });

export const orderedContentLinks = new Map<string, { name: string; links: ContentLink[] }>([
  ['start-new', { name: 'Start new application', links: [
    page('Home wording', 'home'), page('Advisor Login wording', 'advisor-login'),
    page('Advisor confirmation wording', 'advisor-send-confirmation'), wording('Recovery wording', 'recovery.'),
  ] }],
  ['resume', { name: 'Resume', links: [
    page('Resume request wording', 'resume'), page('Verification method wording', 'resume-method'),
    page('Verification code wording', 'resume-code'), wording('Expired link wording', 'recovery.link-expired.'),
    wording('Secure link email wording', 'email.resume.'),
  ] }],
  ['form-transitions', { name: 'form transition and save', links: [
    wording('Save confirmation wording', 'recovery.progress-saved'), wording('Shared validation wording', 'validation.field.'),
    wording('Recovery wording', 'recovery.'),
  ] }],
  ['entry-eligibility', { name: 'Membership and Eligibility', links: [
    page('Membership wording', 'membership'), page('Eligibility and TPA verification wording', 'eligibility'),
  ] }],
  ['coverage-quote', { name: 'Coverage and Quote', links: [
    page('Coverage wording', 'coverage'), wording('Home Quote wording', 'home.quote'),
  ] }],
  ['application-details', { name: 'Profile, Contact and Beneficiary', links: [
    page('Profile wording', 'profile'), page('Contact wording', 'contact'), page('Beneficiary wording', 'beneficiary'),
  ] }],
  ['health-underwriting', { name: 'Health and Underwriting', links: [
    page('SI wording', 'health-si'), page('TELE wording', 'health-tele'), page('DI SUPP wording', 'health-di-supp'),
    page('CIR wording', 'health-cir'), page('QuickDecision wording', 'health-qd'),
  ] }],
  ['submission', { name: 'Review, Payment, DocuSign and Receipt', links: [
    page('Review wording', 'review'), page('Payment wording', 'payment'), page('DocuSign wording', 'docusign'),
    page('Receipt wording', 'receipt'), wording('Express Receipt wording', 'receipt.express.'),
  ] }],
]);
