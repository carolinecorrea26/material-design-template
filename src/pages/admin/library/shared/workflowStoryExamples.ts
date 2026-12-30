import type { StoryExampleLink } from './StoryExampleLinks';

export const startApplicationExamples: Record<string, readonly StoryExampleLink[]> = {
  'home-start-and-resume': [
    ['pages-home-whole-page--default', 'Start from Home'],
    ['pages-home-whole-page--entry-notice', 'Continue or cancel the entry notice'],
  ],
  'quote-apply-carry-forward': [['coverage-commerce-quotecalculator--eligibility-already-known', 'Quote choices before Apply now']],
  'home-single-page-entry': [['layout-single-page-application--embedded', 'Embedded Single-page form']],
  'advisor-new-application': [['pages-advisor-whole-page--sent-to-applicant', 'Restart from the advisor confirmation']],
  'advisor-login-start': [['pages-advisor-whole-page--start', 'Advisor Start fields']],
  'advisor-login-continue': [['pages-advisor-whole-page--continue-saved', 'Advisor Continue lookup']],
  'recovery-start-new': [
    ['pages-error-pages--technical-error', 'Restart from a technical error'],
    ['pages-receipt-whole-page--missing-result', 'Restart from the Receipt error'],
  ],
};

export const resumeExamples: Record<string, readonly StoryExampleLink[]> = {
  'resume-advisor-entry': [['pages-advisor-whole-page--continue-saved', 'Advisor Continue lookup']],
  'resume-request': [
    ['pages-resume-whole-page--email-request', 'Applicant email request'],
    ['pages-resume-whole-page--advisor-identity', 'Advisor email and phone'],
    ['pages-resume-whole-page--link-request-limit', 'Email-link request limit'],
  ],
  'resume-request-confirmation': [
    ['pages-resume-whole-page--link-request-confirmation', 'Shared request confirmation'],
    ['pages-resume-whole-page--link-confirmation-expired', 'Resend from expired confirmation'],
  ],
  'resume-link': [
    ['pages-resume-whole-page--expired-magic-link', 'Expired applicant link'],
    ['pages-resume-whole-page--expired-advisor-link', 'Expired advisor link'],
  ],
  'resume-method': [['pages-resume-whole-page--delivery-method', 'Text and Call delivery']],
  'resume-code': [
    ['pages-resume-whole-page--phone-code', 'Phone code entry'],
    ['pages-resume-whole-page--expired-code', 'Expired phone code and resend'],
    ['pages-resume-whole-page--code-request-limit', 'Phone-code request limit'],
  ],
  'resume-result-decision': [['pages-resume-whole-page--phone-attempt-lock', 'Verification lock feedback']],
  'resume-restored': [['feedback-pagealert--success', 'Restored application feedback']],
  'resume-session-expired': [
    ['pages-resume-whole-page--mfa-session-warning', 'Verification deadline warning'],
    ['pages-error-pages--session-expired', 'Session expired recovery page'],
  ],
};

export const formTransitionExamples: Record<string, readonly StoryExampleLink[]> = {
  'form-next-transition': [['application-patterns-application-page-template--standard-form-page', 'Submit the shared application form']],
  'form-back-transition': [['layout-single-page-application--embedded', 'Back and Edit in the embedded form']],
  'form-next-save': [
    ['application-patterns-application-page-template--initial-transition', 'Save, fail, and retry the shared form'],
    ['feedback-appsnackbar--progress-saved-preset', 'Progress saved notice'],
  ],
  'form-transition-loading': [
    ['navigation-pagenav--transitioning', 'Next while the page is saving or loading'],
    ['application-patterns-application-page-template--initial-transition', 'Keep the form until the next page is ready'],
  ],
};
