import { emailExampleTimeline, type EmailExampleKind } from '../domain/emailExampleTimeline';
import { emailBodyCss, emailTypography } from './emailTypography';
import { getPagePath } from '../config/pages';
import { getSitePagePrototypeUrl } from '../config/sitePrototype';
import controlPresentation from '../../requirements/global/configurations/presentation-tokens.json';
const actionPresentation = controlPresentation.controls;
import insurer from '../../requirements/global/content/wording/insurer.json';
import { buildContent } from '../content';
import { requirementText } from '../domain/requirementContent';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ThemeProvider } from '@mui/material/styles';
import { emailAlertPresentation, emailAlertTitleStyle } from './emailAlertPresentation';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import { Alert, AlertTitle } from '@mui/material';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import SaveRounded from '@mui/icons-material/SaveRounded';
import { advisorRecipient } from '../domain/advisorFlow';
import SendRounded from '@mui/icons-material/SendRounded';
import EditNotificationsRounded from '@mui/icons-material/EditNotificationsRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { getResumePolicy } from '../config/resumePolicy';
import PendingActionsRounded from '@mui/icons-material/PendingActionsRounded';
import SiteSupport from '../components/layout/SiteSupport';
import ReceiptCoverageDecision from '../components/receipt/ReceiptCoverageDecision';
import { getClientCoverages } from '../config/client/getActiveClientCoverages';
import { getEffectiveSiteConfig } from '../repositories/sites';
import { getPrototypeLibrary, type PrototypeLibrary } from '../domain/prototypeLibrary';
import { receiptDecisionPresentation } from '../domain/receiptPresentation';
import { orderCoveragePresentation } from '../domain/coveragePresentation';
import { selectedApplicationApplicants } from '../domain/applicantParticipation';
import { applicationCoverageName } from '../domain/coverageRuntime';
import { getOrderedDecisionEntries } from './coverageDecisions';
import libraryLabels from '../../requirements/global/admin/library.json';
import advisorExample from '../../requirements/global/prototype-fixtures/advisor.json';
import { emailTemplates } from '../../requirements/global/emails/templates.json';
import emailExampleMetadata from '../../requirements/global/prototype-fixtures/email-metadata.json';
import receiptEmailExample from '../../requirements/global/prototype-fixtures/receipt-email.json';
import type { ApplicationFormValues } from "../app/ApplicationFormContext";
import { applicantRecovery, readSavedApplication } from '../services/applicantSaveService';
import { applicationSupportReference } from '../domain/applicationSupportReference';
import { resolveSiteSupportContact, resolveApplicationSupportReference } from '../data/siteSupport';
import theme from "../app/theme";
import {
  getActiveSite,
  getHostingAssociationForSite,
  getSiteIdForClientAlias,
  resolveActiveAssociationFromApplication,
  resolveEffectiveBranding,
  type SiteId,
} from "../data";
import type { ClientId } from "../types";
import type { FormTemplate } from "../config/template/resolveTemplate";
import { advisorRecoveryFlow } from '../domain/resumeLinkContext.mjs';
export type MockEmailType =
  | "autosave"
  | "receipt"
  | "resume-magic-link"
  | "pending-reminder"
  | "purge-reminder"
  | "advisor-sent-for-signature"
  | "advisor-sent-to-applicant"
  | "advisor-pending-reminder"
  | "advisor-edit-request"
  | "advisor-application-complete"
  | "advisor-purge-reminder"
  | "advisor-autosave";

export type MockEmailPreview = {
  id: string;
  type: MockEmailType;
  clientId: string;
  siteId: SiteId;
  fromName: string;
  fromEmail: string;
  toEmail: string;
  subject: string;
  createdAt: string;
  html: string;
};

const MOCK_EMAIL_PREVIEWS_KEY = "mockEmail:previews";
const MOCK_EMAIL_PREVIEWS_CHANGED_EVENT = "mockEmail:previewsChanged";
const MOCK_APPLICANT_FIRST_NAME = receiptEmailExample.application['first-name'];
const MOCK_APPLICANT_LAST_NAME = receiptEmailExample.application['last-name'];
const MOCK_APPLICANT_EMAIL = receiptEmailExample.application.email;
const MOCK_ADVISOR_EMAIL = advisorExample.email;
const MOCK_FROM_EMAIL = emailExampleMetadata.senderEmail;

function getStringValue(values: ApplicationFormValues, fieldId: string) {
  const value = values[fieldId];
  return typeof value === "string" ? value.trim() : "";
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatMockDate(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatMockDateTime(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}


function getDisplayName(firstName: string, lastName: string) {
  return [firstName, lastName].filter(Boolean).join(" ").trim() || requirementText('email.applicant-fallback');
}

type EmailExample = { template?: FormTemplate };

function getResumeUrl(siteId: SiteId, path: string, preview?: EmailExample) {
  const saved = !preview && import.meta.env.VITE_MOCK_PLATFORM_ENABLED ? readSavedApplication(siteId) : null;
  const url = new URL(getSitePagePrototypeUrl(siteId, 'resume', path, preview?.template));
  if (saved) url.searchParams.set('applicationId', saved.applicationId);
  return url.toString();
}

function getPortalDisplayUrl(siteKey: SiteId) {
  // Production launch subdomains use the canonical Site key without hyphens.
  return `https://${siteKey.replaceAll('-', '')}.${emailExampleMetadata.portalDisplayDomain}`;
}

function resumeDestination(url: string, flow: string) {
  const destination = new URL(url);
  if (destination.hash.startsWith('#/')) {
    const [path, query] = destination.hash.slice(1).split('?');
    const routeSearch = new URLSearchParams(query);
    routeSearch.set('flow', flow);
    destination.hash = `${path}?${routeSearch}`;
  } else {
    destination.searchParams.set('flow', flow);
  }
  return destination.href;
}

function getClientEmailPayload(
  siteId: SiteId = getActiveSite().id,
  values: ApplicationFormValues = {},
  example?: EmailExampleKind,
  library: PrototypeLibrary | undefined = getPrototypeLibrary(siteId) ?? undefined,
  preview?: EmailExample,
) {
  const client = library?.clientIdentity ?? getHostingAssociationForSite(siteId)!;
  const association = resolveActiveAssociationFromApplication(
    siteId,
    values,
    library,
  ).association;
  const branding = library?.client.branding ?? resolveEffectiveBranding({
    siteId,
    associationId: association?.id,
  });
  const contact = resolveSiteSupportContact(siteId, library);
  const portalDisplayUrl = getPortalDisplayUrl(library?.sourceSiteKey ?? siteId);
  const resumePath = library?.pages.find(page => page.definition.id === 'resume')?.definition.path ?? getPagePath('resume');
  const resumeUrl = getResumeUrl(siteId, resumePath, preview);
  const content = library?.content ?? buildContent(siteId);
  const supportIds = { confirmationId: getStringValue(values, 'mock-submission-id') };

  return {
    clientId: client.id,
    siteId,
    applicationValues: values,
    expiresAt: example ? emailExampleTimeline(example, getResumePolicy().retentionDays).expiresAt : preview ? undefined : readSavedApplication(siteId)?.expiresAt,
    associationId: association?.id,
    associationName: association?.name ?? client.name,
    content,
    tpaName: contact.name,
    tpaAcronym: contact.acronym,
    tpaPhone: contact.phone,
    tpaEmail: contact.email,
    tpaWebsite: contact.website,
    supportReference: preview ? applicationSupportReference(supportIds) : resolveApplicationSupportReference(siteId, supportIds),
    clientLogo: branding.logo,
    clientLogoAlt: branding.logoAlt,
    startUrl: getSitePagePrototypeUrl(siteId, 'home', library?.pages.find(page => page.definition.id === 'home')?.definition.path, preview?.template),
    template: preview?.template,
    advisorLoginPath: library?.pages.find(page => page.definition.id === 'advisor-login')?.definition.path,
    portalDisplayUrl,
    resumeUrl,
    resumeDisplayUrl: `${portalDisplayUrl}${resumePath}`,
  };
}

function getApplicationEmailPayload(values: ApplicationFormValues, siteId?: SiteId) {
  return {
    ...getClientEmailPayload(siteId, values),
    toEmail: getStringValue(values, "email"),
    firstName: getStringValue(values, "first-name"),
    lastName: getStringValue(values, "last-name"),
  };
}

function hasRecipientEmail(values: ApplicationFormValues) {
  return Boolean(getStringValue(values, "email"));
}

function getStoredMockEmails(): MockEmailPreview[] {
  try {
    const rawValue = window.localStorage.getItem(MOCK_EMAIL_PREVIEWS_KEY);
    if (!rawValue) return [];

    const parsedValue = JSON.parse(rawValue) as unknown;
    if (!Array.isArray(parsedValue)) return [];
    return parsedValue.flatMap((value) => {
      if (!value || typeof value !== "object") return [];
      const preview = value as Partial<MockEmailPreview>;
      if (!preview.type || !emailTemplates.some(template => template.key === preview.type)) return [];
      if (typeof preview.siteId === "string") {
        return [preview as MockEmailPreview];
      }
      if (typeof preview.clientId !== "string") return [];
      return [
        {
          ...preview,
          siteId: getSiteIdForClientAlias(preview.clientId as ClientId),
        } as MockEmailPreview,
      ];
    });
  } catch {
    return [];
  }
}

function notifyMockEmailPreviewsChanged() {
  window.dispatchEvent(new Event(MOCK_EMAIL_PREVIEWS_CHANGED_EVENT));
}

function saveMockEmailPreview(emailPreview: MockEmailPreview) {
  const existingPreviews = getStoredMockEmails();

  const nextPreviews = [
    emailPreview,
    ...existingPreviews.filter((preview) => preview.id !== emailPreview.id),
  ];

  window.localStorage.setItem(
    MOCK_EMAIL_PREVIEWS_KEY,
    JSON.stringify(nextPreviews),
  );

  notifyMockEmailPreviewsChanged();
}

function getGeneratedMockEmailId(type: MockEmailType) {
  return `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getBaseEmailHtml(options: { title: string; bodyHtml: string }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(options.title)}</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
  </head>

  <body style="margin:0; padding:0; background-color:#eef2f7; ${emailBodyCss} color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="${emailBodyCss} background-color:#eef2f7; margin:0; padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="${emailBodyCss} max-width:600px; background-color:#ffffff; border-radius:28px; overflow:hidden;">
            <tr>
              <td style="${emailBodyCss} padding:32px 32px 0; color:#111827;">
                ${options.bodyHtml}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function getApplicantSalutationHtml(payload: ReturnType<typeof getClientEmailPayload>) {
  const applicant = getDisplayName(getStringValue(payload.applicationValues, 'first-name'), getStringValue(payload.applicationValues, 'last-name'));
  const copy = payload.content.shared;
  return `<p style="${emailBodyCss} margin:0 0 24px;">${escapeHtml(requirementText('salutation', { applicant }, { salutation: copy.emailSalutation }))}</p>`;
}

function advisorEmailText(payload: ReturnType<typeof getClientEmailPayload>, key: string) {
  const value = payload.content.shared.emailAdvisor[key.replaceAll('.', '-')];
  return requirementText('value', { associationName: payload.associationName }, { value });
}

function emailDeadline(payload: ReturnType<typeof getClientEmailPayload>) {
  const date = new Date(payload.expiresAt ?? NaN);
  return Number.isFinite(date.getTime()) ? date : null;
}

function emailMessageVariables(payload: ReturnType<typeof getClientEmailPayload>): Record<string, string> {
  const policy = getResumePolicy();
  const deadline = emailDeadline(payload);
  return { associationName: payload.associationName, retentionDays: String(policy.retentionDays), linkMinutes: String(policy.linkValiditySeconds / 60), purgeDate: deadline ? formatMockDate(deadline) : '' };
}

function emailMessageTemplate(payload: ReturnType<typeof getClientEmailPayload>, key: string) {
  const value = payload.content.shared.emailMessages[key.replaceAll('.', '-')];
  if (typeof value !== 'string') throw new Error(`Missing email message: ${key}`);
  return value;
}

function emailMessageText(payload: ReturnType<typeof getClientEmailPayload>, key: string) {
  return requirementText('value', emailMessageVariables(payload), { value: emailMessageTemplate(payload, key) });
}

/** Escaped text with optional emphasis on supplied variables; JSON never supplies HTML. */
function emailMessageHtml(payload: ReturnType<typeof getClientEmailPayload>, key: string, bold: string[] = []) {
  const variables = emailMessageVariables(payload);
  return emailMessageTemplate(payload, key).split(/(\{\{\w+\}\})/g).map(part => {
    const token = /^\{\{(\w+)\}\}$/.exec(part)?.[1];
    if (!token) return escapeHtml(part);
    if (!(token in variables)) throw new Error(`Missing email variable: ${token}`);
    const value = escapeHtml(variables[token]);
    return bold.includes(token) ? `<strong>${value}</strong>` : value;
  }).join('');
}

function getRetentionNoticeHtml(payload: ReturnType<typeof getClientEmailPayload>) {
  if (!emailDeadline(payload)) return '';
  return getNoticeHtml(emailMessageText(payload, 'common.retention-title'), emailMessageText(payload, 'common.retention-description'));
}

function getButtonHtml(label: string, href: string) {
  return `<table role="presentation" cellspacing="0" cellpadding="0" style="${emailBodyCss} margin:28px 0;">
    <tr>
      <td align="center" style="${emailBodyCss} border-radius:999px; background-color:#006fff;">
        <a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" data-prototype-link style="${emailBodyCss} display:inline-block; padding:17px 28px; color:#ffffff; line-height:1; font-weight:${actionPresentation.fontWeight}; text-decoration:none; border-radius:999px;">
          ${escapeHtml(label)}
        </a>
      </td>
    </tr>
  </table>`;
}

function getPortalLinkHtml(displayUrl: string, href: string) {
  return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" data-prototype-link style="overflow-wrap:anywhere; color:${theme.palette.primary.main}; font-weight:${actionPresentation.fontWeight}; text-decoration:none;">${escapeHtml(displayUrl)}</a>`;
}

function getAdvisorPortalHtml(payload: ReturnType<typeof getClientEmailPayload>) {
  const loginUrl = getSitePagePrototypeUrl(payload.siteId, 'advisor-login', payload.advisorLoginPath, payload.template);
  const link = getPortalLinkHtml(`${payload.portalDisplayUrl}?form=advisor`, loginUrl);
  return `<p style="${emailBodyCss} margin:24px 0;">${escapeHtml(advisorEmailText(payload, 'portal-intro'))} ${link}.</p>`;
}

function getVerifyIdentityNoticeHtml(payload: ReturnType<typeof getClientEmailPayload>) {
  return `<p style="${emailBodyCss} margin:0 0 16px; color:#374151;">${emailMessageHtml(payload, 'common.identity-notice')}</p>`;
}

function getSupportHtml(payload: ReturnType<typeof getClientEmailPayload>, reference = payload.supportReference, showReference = true) {
  return renderToStaticMarkup(createElement(ThemeProvider, { theme }, createElement(SiteSupport, {
    siteId: payload.siteId,
    presentation: 'email',
    copy: payload.content.shared.support,
    showReference,
    contact: { name: payload.tpaName, acronym: payload.tpaAcronym, phone: payload.tpaPhone, email: payload.tpaEmail, website: payload.tpaWebsite },
    ...(reference?.kind === 'application' ? { applicationId: reference.id } : { confirmationId: reference?.id }),
  })));
}

function getNoticeHtml(title: string, body: string) {
  const presentation = emailAlertPresentation(theme, 'warning');
  return renderToStaticMarkup(createElement(ThemeProvider, { theme },
    createElement(Alert, {
      severity: 'warning', ...presentation,
      style: { ...presentation.style, marginTop: 20 },
      icon: createElement(WarningAmberRounded, { style: { width: 22, height: 22, fill: 'currentColor' } }),
    },
      createElement(AlertTitle, { style: emailAlertTitleStyle(theme) }, title), body,
    ),
  ));
}

function getNylFooterHtml(footer: ReturnType<typeof buildContent>['footer']) {
  const logo = insurer['insurer.logo'];
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-family:${emailTypography.fontFamily}; margin:28px 0 0; border-top:1px solid #d1d5db; padding-top:18px;">
    <tr>
      <td style="font-family:${emailTypography.fontFamily}; padding-top:18px; vertical-align:top; width:50px;">
        <img src="${escapeHtml(logo.src)}" alt="${escapeHtml(logo.alt)}" width="50" height="50" style="font-family:${emailTypography.fontFamily}; display:block; width:50px; height:50px; border:0; outline:none; text-decoration:none; border-radius:2px;" />
      </td>
      <td style="font-family:${emailTypography.fontFamily}; padding-top:18px; padding-left:14px; vertical-align:top;">
        <p style="font-family:${emailTypography.fontFamily}; margin:0 0 4px; font-size:${emailTypography.footer.fontSize}px; line-height:1.4; font-weight:700; color:#111827;">${escapeHtml(footer.underwrittenBy.label)}</p>
        <p style="font-family:${emailTypography.fontFamily}; margin:0 0 4px; font-size:${emailTypography.footer.fontSize}px; line-height:1.4; color:#111827;">${escapeHtml(footer.underwrittenBy.name)}</p>
        <p style="font-family:${emailTypography.fontFamily}; margin:0 0 4px; font-size:${emailTypography.footer.fontSize}px; line-height:1.4; color:#111827;">${escapeHtml(footer.underwrittenBy.address).replaceAll("\n", "<br />")}</p>
        <p style="font-family:${emailTypography.fontFamily}; margin:0; font-size:${emailTypography.footer.legalFontSize}px; line-height:1.4; color:#6b7280;">${escapeHtml(footer.legal[1])}</p>
      </td>
    </tr>
  </table>`;
}

function getNoReplyHtml(payload: ReturnType<typeof getClientEmailPayload>, includeDisclosures = true) {
  return `<footer data-email-footer>${includeDisclosures ? getNylFooterHtml(payload.content.footer) : ''}
  <div style="font-family:${emailTypography.fontFamily}; margin:18px 0 24px; padding-top:14px;">
    <p style="font-family:${emailTypography.fontFamily}; margin:0; color:#6b7280; font-size:${emailTypography.footer.noReplyFontSize}px; line-height:1.45;">
      ${escapeHtml(payload.content.shared.emailMessages['footer-no-reply'])}
    </p>
  </div></footer>`;
}

type AdvisorEmailStatus = 'saved' | 'submitted' | 'sent-for-signature' | 'edit-requested' | 'pending-signature' | 'deleted';
function getAdvisorStatusIconHtml(status: AdvisorEmailStatus) {
  const isComplete = status === 'submitted';
  const Icon = { saved: SaveRounded, submitted: CheckCircleRounded, 'sent-for-signature': SendRounded, 'edit-requested': EditNotificationsRounded, 'pending-signature': PendingActionsRounded, deleted: DeleteOutlineRounded }[status];
  return renderToStaticMarkup(createElement(Icon, {
    'aria-hidden': true,
    style: { display: 'block', width: 22, height: 22, fill: 'currentColor', flex: '0 0 auto', color: isComplete ? theme.palette.success.main : theme.palette.primary.main },
  }));
}

function buildSavedApplicationEmailHtml(payload: ReturnType<typeof getApplicationEmailPayload>, kind: 'autosave' | 'invitation' | 'pending') {
  const destination = kind === 'invitation' ? resumeDestination(payload.resumeUrl, 'advisor') : payload.resumeUrl;
  return getBaseEmailHtml({
    title: emailMessageText(payload, `${kind}.subject`),
    bodyHtml: `
      ${getApplicantSalutationHtml(payload)}
      <p style="${emailBodyCss} margin:0 0 20px;">${emailMessageHtml(payload, `${kind}.intro`, ['associationName'])}</p>
      ${kind !== 'pending' && emailDeadline(payload) ? `<p style="${emailBodyCss} margin:0 0 28px;">${emailMessageHtml(payload, `${kind}.deadline`, ['purgeDate'])}</p>` : ''}
      ${getVerifyIdentityNoticeHtml(payload)}
      ${getButtonHtml(emailMessageText(payload, 'common.continue-label'), destination)}
      <p style="${emailBodyCss} margin:0 0 10px; color:#374151;">${emailMessageHtml(payload, 'common.copy-address')}</p>
      <p style="${emailBodyCss} margin:0 0 28px;">${getPortalLinkHtml(payload.resumeDisplayUrl, destination)}</p>
      <p style="${emailBodyCss} margin:0;">${emailMessageHtml(payload, 'common.closing')}</p>
      ${getSupportHtml(payload)}
      ${getRetentionNoticeHtml(payload)}
      ${getNoReplyHtml(payload)}
    `,
  });
}

function buildAutosaveEmailHtml(payload: ReturnType<typeof getApplicationEmailPayload>) {
  return buildSavedApplicationEmailHtml(payload, 'autosave');
}
function buildApplicationSentToApplicantEmailHtml(payload: ReturnType<typeof getApplicationEmailPayload>) {
  return buildSavedApplicationEmailHtml(payload, 'invitation');
}

function buildReceiptEmailHtml(payload: ReturnType<typeof getApplicationEmailPayload>, confirmationNumber: string, library: PrototypeLibrary | null = getPrototypeLibrary(payload.siteId)) {
  const { content } = payload;
  const copy = content.receipt.email;
  const text = (key: keyof typeof copy) => escapeHtml(requirementText(key, { associationName: payload.associationName, tpaAcronym: payload.tpaAcronym }, { ...copy }));
  const configuration = library?.client ?? getEffectiveSiteConfig(payload.siteId);
  const products = orderCoveragePresentation(library?.products ?? getClientCoverages(configuration), configuration.coverages).products;
  const entries = getOrderedDecisionEntries(payload.applicationValues, products, library);
  const reference = applicationSupportReference({ confirmationId: confirmationNumber });
  const summary = renderToStaticMarkup(createElement(ThemeProvider, { theme },
    createElement('section', { 'aria-label': content.receipt.coverageDecisions.title }, entries.length ? entries.map(entry => {
      return createElement(ReceiptCoverageDecision, {
        key: `${entry.coverageId}:${entry.applicant}`, presentation: 'email', productName: entry.coverage.name,
        ...receiptDecisionPresentation(entry, payload.applicationValues, content.receipt),
        applicant: entry.applicant, applicantLabel: content.shared.applicantLabels[entry.applicant],
        showApplicant: entries.some(item => item.applicant !== 'member'),
      });
    }) : createElement('p', null, content.receipt.coverageDecisions.noSelectionsMessage)),
  ));
  return getBaseEmailHtml({
    title: copy.title,
    bodyHtml: `
      ${getApplicantSalutationHtml(payload)}
      <p style="margin:0 0 20px;">${text('intro')}</p>
      ${reference ? `<p style="margin:0 0 16px;">${escapeHtml(content.receipt.confirmationNumberLabel)} <strong>${escapeHtml(reference.id)}</strong></p>` : ''}
      <p style="margin:0 0 16px;">${text('summary')}</p>
      ${summary}
      <p style="margin:24px 0 16px;">${text('closing')}</p>
      <p style="${emailBodyCss} margin:0 0 24px;">${text('signature')}</p>
      ${getSupportHtml(payload, reference ?? payload.supportReference, !reference)}
      ${getNoReplyHtml(payload)}
    `,
  });
}

function buildResumeMagicLinkEmailHtml(siteId?: SiteId, values: ApplicationFormValues = {}, recipient: 'Applicant' | 'Advisor' = 'Applicant', library?: PrototypeLibrary, preview?: EmailExample) {
  const payload = getClientEmailPayload(siteId, values, undefined, library, preview);
  // Sample links open the appropriate request path without a verification proof.
  const destination = recipient === 'Advisor' ? resumeDestination(payload.resumeUrl, advisorRecoveryFlow) : payload.resumeUrl;
  return getBaseEmailHtml({
    title: emailMessageText(payload, 'resume.subject'),
    bodyHtml: `
      ${recipient === 'Applicant' ? getApplicantSalutationHtml(payload) : ''}
      <p style="${emailBodyCss} margin:0 0 20px;">${emailMessageHtml(payload, 'resume.intro', ['associationName'])}</p>
      ${getButtonHtml(emailMessageText(payload, 'resume.verify-label'), destination)}
      <p style="${emailBodyCss} margin:0 0 20px;">${getPortalLinkHtml(payload.resumeDisplayUrl, destination)}</p>
      <p style="${emailBodyCss} margin:0 0 20px;">${emailMessageHtml(payload, 'resume.expiry', ['linkMinutes'])}</p>
      <p style="${emailBodyCss} margin:0 0 8px; font-weight:700;">${emailMessageHtml(payload, 'resume.not-requested-title')}</p>
      <p style="${emailBodyCss} margin:0 0 20px;">${emailMessageHtml(payload, 'resume.not-requested-description')}</p>
      ${getNoReplyHtml(payload, recipient === 'Applicant')}
      ${recipient === 'Advisor' ? getAdvisorPortalHtml(payload) : ''}
    `,
  });
}
function buildPurgeReminderEmailHtml(siteId: SiteId, library: PrototypeLibrary | undefined, preview: EmailExample) {
  const payload = getClientEmailPayload(siteId, receiptEmailExample.application, undefined, library, preview);
  const copy = payload.content.shared.emailPurge;
  const rawText = (key: string) => requirementText(key, { associationName: payload.associationName, retentionDays: String(getResumePolicy().retentionDays) }, copy);
  const text = (key: string) => escapeHtml(rawText(key));
  const nextSteps = `
    <p style="${emailBodyCss} margin:0 0 20px;">${text('start-new')}</p>
    ${getButtonHtml(rawText('apply-label'), payload.startUrl)}
    <p style="${emailBodyCss} margin:0 0 10px;">${text('copy-address')}</p>
    <p style="${emailBodyCss} margin:0 0 28px;">${getPortalLinkHtml(payload.portalDisplayUrl, payload.startUrl)}</p>
    <p style="${emailBodyCss} margin:0 0 20px;">${text('questions')}</p>
    <p style="${emailBodyCss} margin:0;">${text('closing')}</p>
    ${getSupportHtml(payload)}
  `;
  return getBaseEmailHtml({
    title: copy.subject,
    bodyHtml: `${getApplicantSalutationHtml(payload)}
      <p style="${emailBodyCss} margin:0 0 20px;">${text('intro')}</p>
      ${nextSteps}
      ${getNoReplyHtml(payload)}`,
  });
}

function buildAdvisorEmailHtml(options: {
  title: string;
  status: AdvisorEmailStatus;
  includeEditRequested?: boolean;
  includeSubmissionDate?: boolean;
  coverageRows?: [string, string][];
  payload: ReturnType<typeof getClientEmailPayload>;
}) {
  const today = new Date();
  const isSaved = options.status === 'saved';
  const isDeleted = options.status === 'deleted';
  const timeline = emailExampleTimeline(isDeleted ? 'deleted' : 'advisor', getResumePolicy().retentionDays, today.getTime());
  const sentDate = new Date(timeline.sentAt);
  const purgeDate = isSaved ? emailDeadline(options.payload) : new Date(timeline.deletedAt ?? timeline.expiresAt);
  const editRequestDate = new Date(timeline.editRequestedAt);
  const text = (key: string) => advisorEmailText(options.payload, key);
  const details = [
    [text('applicant-name'), getDisplayName(getStringValue(options.payload.applicationValues, 'first-name'), getStringValue(options.payload.applicationValues, 'last-name'))],
    [text('applicant-email'), getStringValue(options.payload.applicationValues, 'email')],
    isSaved ? [text('saved'), formatMockDateTime(today)] : [text('sent-for-signature'), formatMockDateTime(sentDate)],
    ...(options.includeSubmissionDate ? [[text('submitted'), formatMockDateTime(today)]]
      : purgeDate ? [[text(isDeleted ? 'deleted' : 'scheduled-for-deletion'), formatMockDateTime(purgeDate)]] : []),
    ...(options.includeEditRequested ? [[text('edit-requested'), formatMockDateTime(editRequestDate)]] : []),
    [text('association'), options.payload.associationName],
  ];
  const detailLine = ([label, value]: string[]) => `<p style="${emailBodyCss} margin:0 0 12px;"><strong>${escapeHtml(label)}</strong>: ${escapeHtml(value)}</p>`;
  const coverage = options.coverageRows?.length ? `
    <section aria-labelledby="advisor-coverage-heading" style="margin:24px 0 0; padding:16px 16px 4px; border:1px solid ${theme.palette.divider}; border-radius:${theme.shape.borderRadius}px; background-color:${theme.palette.grey[50]};">
      <h2 id="advisor-coverage-heading" style="${emailBodyCss} margin:0 0 12px;">${escapeHtml(text('coverage-heading'))}</h2>
      ${options.coverageRows.map(detailLine).join('')}
    </section>` : '';
  return getBaseEmailHtml({
    title: options.title,
    bodyHtml: `
      <p style="${emailBodyCss} display:flex; align-items:center; gap:8px; margin:0 0 24px; font-weight:700;">
        ${getAdvisorStatusIconHtml(options.status)} ${escapeHtml(text(`status.${options.status}`))}
      </p>
      ${options.status === 'edit-requested' ? `<p style="${emailBodyCss} margin:0 0 20px;">${escapeHtml(text('edit-request-intro'))}</p>` : ''}
      ${isDeleted ? `<p style="${emailBodyCss} margin:0 0 20px;">${escapeHtml(text('purged-message'))}</p>` : ''}
      <section aria-label="${escapeHtml(options.title)}">${details.map(detailLine).join('')}</section>
      ${coverage}
      ${getAdvisorPortalHtml(options.payload)}
      ${getNoReplyHtml(options.payload, false)}
    `,
  });
}

function advisorSavedEmail(payload: ReturnType<typeof getClientEmailPayload>, toEmail: string, id: string): MockEmailPreview {
  const subject = advisorEmailText(payload, 'status.saved');
  return {
    id, type: 'advisor-autosave', clientId: payload.clientId, siteId: payload.siteId,
    fromName: payload.content.shared.emailSenderName, fromEmail: MOCK_FROM_EMAIL, toEmail,
    subject, createdAt: new Date().toISOString(),
    html: buildAdvisorEmailHtml({ title: subject, status: 'saved', payload }),
  };
}

function getAdvisorCoverageRows(payload: ReturnType<typeof getClientEmailPayload>, library = getPrototypeLibrary(payload.siteId)): [string, string][] {
  const configuration = library?.client ?? getEffectiveSiteConfig(payload.siteId);
  const products = orderCoveragePresentation(library?.products ?? getClientCoverages(configuration), configuration.coverages).products;
  const example = advisorExample.emailCoverage;
  const firstMemberProduct = products.find(product => product.applicants.includes('member'));
  const values = {
    ...payload.applicationValues,
    ...example,
    // Keep the example relevant to the effective Site's available products.
    coverageSelections: products.some(product => example.coverageSelections.includes(product.id))
      ? example.coverageSelections
      : firstMemberProduct ? [firstMemberProduct.id] : [],
  };
  const selections = selectedApplicationApplicants(values, products);
  const roles = Object.keys(libraryLabels.applicants) as (keyof typeof libraryLabels.applicants)[];
  return roles.flatMap(role => {
    const names = products.filter(product => selections[product.id]?.includes(role))
      .map(product => applicationCoverageName(product, values, library));
    return names.length ? [[libraryLabels.applicants[role].label, names.join(', ')]] : [];
  });
}

function getAlwaysVisibleMockEmails(siteId: SiteId = getActiveSite().id, library?: PrototypeLibrary, preview: EmailExample = {}): MockEmailPreview[] {
  const payload = getClientEmailPayload(siteId, receiptEmailExample.application, 'autosave', library, preview);
  const now = new Date().toISOString();

  const sampleApplicantPayload = {
    ...payload,
    toEmail: MOCK_APPLICANT_EMAIL,
    firstName: MOCK_APPLICANT_FIRST_NAME,
    lastName: MOCK_APPLICANT_LAST_NAME,
  };

  const advisorApplicationPayload = { ...sampleApplicantPayload, ...getClientEmailPayload(siteId, receiptEmailExample.application, 'advisor', library, preview) };

  return [
    {
      id: "sample-autosave",
      type: "autosave",
      clientId: payload.clientId,
      siteId: payload.siteId,
      fromName: payload.content.shared.emailSenderName,
      fromEmail: MOCK_FROM_EMAIL,
      toEmail: MOCK_APPLICANT_EMAIL,
      subject: emailMessageText(payload, 'autosave.subject'),
      createdAt: now,
      html: buildAutosaveEmailHtml(sampleApplicantPayload),
    },
    {
      id: "sample-pending-reminder",
      type: "pending-reminder",
      clientId: payload.clientId,
      siteId: payload.siteId,
      fromName: payload.content.shared.emailSenderName,
      fromEmail: MOCK_FROM_EMAIL,
      toEmail: MOCK_APPLICANT_EMAIL,
      subject: emailMessageText(payload, 'pending.subject'),
      createdAt: now,
      html: buildSavedApplicationEmailHtml({
        ...sampleApplicantPayload,
        expiresAt: emailExampleTimeline('pending', getResumePolicy().retentionDays).expiresAt,
      }, 'pending'),
    },
    {
      id: "sample-purge-reminder",
      type: "purge-reminder",
      clientId: payload.clientId,
      siteId: payload.siteId,
      fromName: payload.content.shared.emailSenderName,
      fromEmail: MOCK_FROM_EMAIL,
      toEmail: MOCK_APPLICANT_EMAIL,
      subject: payload.content.shared.emailPurge.subject,
      createdAt: now,
      html: buildPurgeReminderEmailHtml(siteId, library, preview),
    },
    {
      id: "sample-receipt",
      type: "receipt",
      clientId: payload.clientId,
      siteId: payload.siteId,
      fromName: payload.content.shared.emailSenderName,
      fromEmail: MOCK_FROM_EMAIL,
      toEmail: MOCK_APPLICANT_EMAIL,
      subject: payload.content.receipt.email.subject,
      createdAt: now,
      html: buildReceiptEmailHtml(
        sampleApplicantPayload,
        emailExampleMetadata.receiptConfirmationNumber,
        library,
      ),
    },
    {
      id: "sample-resume-magic-link",
      type: "resume-magic-link",
      clientId: payload.clientId,
      siteId: payload.siteId,
      fromName: payload.content.shared.emailSenderName,
      fromEmail: MOCK_FROM_EMAIL,
      toEmail: MOCK_APPLICANT_EMAIL,
      subject: emailMessageText(payload, 'resume.subject'),
      createdAt: now,
      html: buildResumeMagicLinkEmailHtml(siteId, receiptEmailExample.application, 'Applicant', library, preview),
    },
    advisorSavedEmail(sampleApplicantPayload, MOCK_ADVISOR_EMAIL, 'advisor-autosave'),
    {
      id: "advisor-sent-for-signature",
      type: "advisor-sent-for-signature",
      clientId: payload.clientId,
      siteId: payload.siteId,
      fromName: payload.content.shared.emailSenderName,
      fromEmail: MOCK_FROM_EMAIL,
      toEmail: MOCK_ADVISOR_EMAIL,
      subject: advisorEmailText(payload, 'status.sent-for-signature'),
      createdAt: now,
      html: buildAdvisorEmailHtml({
        title: advisorEmailText(payload, 'status.sent-for-signature'),
        status: 'sent-for-signature',
        coverageRows: getAdvisorCoverageRows(advisorApplicationPayload, library),
        payload: advisorApplicationPayload,
      }),
    },
    {
      id: "advisor-sent-to-applicant",
      type: "advisor-sent-to-applicant",
      clientId: payload.clientId,
      siteId: payload.siteId,
      fromName: payload.content.shared.emailSenderName,
      fromEmail: MOCK_FROM_EMAIL,
      toEmail: MOCK_APPLICANT_EMAIL,
      subject: emailMessageText(payload, 'invitation.subject'),
      createdAt: now,
      html: buildApplicationSentToApplicantEmailHtml(advisorApplicationPayload),
    },
    {
      id: "advisor-pending-reminder",
      type: "advisor-pending-reminder",
      clientId: payload.clientId,
      siteId: payload.siteId,
      fromName: payload.content.shared.emailSenderName,
      fromEmail: MOCK_FROM_EMAIL,
      toEmail: MOCK_ADVISOR_EMAIL,
      subject: advisorEmailText(payload, 'status.pending-signature'),
      createdAt: now,
      html: buildAdvisorEmailHtml({
        title: advisorEmailText(payload, 'status.pending-signature'),
        status: 'pending-signature',
        payload: advisorApplicationPayload,
      }),
    },
    {
      id: "advisor-edit-request",
      type: "advisor-edit-request",
      clientId: payload.clientId,
      siteId: payload.siteId,
      fromName: payload.content.shared.emailSenderName,
      fromEmail: MOCK_FROM_EMAIL,
      toEmail: MOCK_ADVISOR_EMAIL,
      subject: advisorEmailText(payload, 'edit-request-subject'),
      createdAt: now,
      html: buildAdvisorEmailHtml({
        title: advisorEmailText(payload, 'edit-request-subject'),
        status: 'edit-requested',
        includeEditRequested: true,
        payload: advisorApplicationPayload,
      }),
    },
    {
      id: "advisor-application-complete",
      type: "advisor-application-complete",
      clientId: payload.clientId,
      siteId: payload.siteId,
      fromName: payload.content.shared.emailSenderName,
      fromEmail: MOCK_FROM_EMAIL,
      toEmail: MOCK_ADVISOR_EMAIL,
      subject: advisorEmailText(payload, 'status.submitted'),
      createdAt: now,
      html: buildAdvisorEmailHtml({
        title: advisorEmailText(payload, 'status.submitted'),
        status: 'submitted',
        includeSubmissionDate: true,
        payload: advisorApplicationPayload,
      }),
    },
    {
      id: 'advisor-purge-reminder', type: 'advisor-purge-reminder', clientId: payload.clientId, siteId: payload.siteId,
      fromName: payload.content.shared.emailSenderName, fromEmail: MOCK_FROM_EMAIL, toEmail: MOCK_ADVISOR_EMAIL,
      subject: advisorEmailText(payload, 'status.deleted'), createdAt: now,
      html: buildAdvisorEmailHtml({ title: advisorEmailText(payload, 'status.deleted'), status: 'deleted', payload: advisorApplicationPayload }),
    },
  ];
}

/** Canonical synthetic messages for read-only demonstrations; never reads sent mail. */
export function getMockEmailSamples(siteId: SiteId, options?: { resumeRecipient?: 'Applicant' | 'Advisor'; library?: PrototypeLibrary; template?: FormTemplate }) {
  const library = options?.library ?? getPrototypeLibrary(siteId) ?? undefined;
  const preview = { template: options?.template ?? library?.client.features?.defaultTemplate };
  return getAlwaysVisibleMockEmails(siteId, library, preview).map(message => message.type === 'resume-magic-link' && options?.resumeRecipient === 'Advisor'
    ? { ...message, toEmail: MOCK_ADVISOR_EMAIL, html: buildResumeMagicLinkEmailHtml(siteId, receiptEmailExample.application, 'Advisor', library, preview) }
    : message);
}

export function readMockEmailPreviews(siteId: SiteId = getActiveSite().id) {
  const storedPreviews = getStoredMockEmails().filter(
    (storedPreview) => storedPreview.siteId === siteId,
  );
  const alwaysVisiblePreviews = getAlwaysVisibleMockEmails(siteId);

  return [
    ...storedPreviews,
    ...alwaysVisiblePreviews.filter(
      (alwaysVisiblePreview) =>
        !storedPreviews.some(
          (storedPreview) => storedPreview.id === alwaysVisiblePreview.id,
        ),
    ),
  ];
}

export function subscribeToMockEmailPreviews(onStoreChange: () => void) {
  function handleStorage(event: StorageEvent) {
    if (event.key === MOCK_EMAIL_PREVIEWS_KEY) {
      onStoreChange();
    }
  }

  window.addEventListener(MOCK_EMAIL_PREVIEWS_CHANGED_EVENT, onStoreChange);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(
      MOCK_EMAIL_PREVIEWS_CHANGED_EVENT,
      onStoreChange,
    );
    window.removeEventListener("storage", handleStorage);
  };
}

export function clearMockEmailPreviews() {
  window.localStorage.removeItem(MOCK_EMAIL_PREVIEWS_KEY);
  notifyMockEmailPreviewsChanged();
}

export async function sendAutosaveMockEmail(values: ApplicationFormValues) {
  if (!hasRecipientEmail(values)) return;

  const payload = getApplicationEmailPayload(values);
  const recipient = advisorRecipient(values);
  // Saved applications may retain the advisor's contact details without the entry mode.
  if (values['advisor-flow-type'] || recipient || values['advisor-phone']) {
    if (recipient) saveMockEmailPreview(advisorSavedEmail(payload, recipient, getGeneratedMockEmailId('advisor-autosave')));
    return;
  }

  saveMockEmailPreview({
    id: getGeneratedMockEmailId("autosave"),
    type: "autosave",
    clientId: payload.clientId,
    siteId: payload.siteId,
    fromName: payload.content.shared.emailSenderName,
    fromEmail: MOCK_FROM_EMAIL,
    toEmail: payload.toEmail,
    subject: emailMessageText(payload, 'autosave.subject'),
    createdAt: new Date().toISOString(),
    html: buildAutosaveEmailHtml(payload),
  });
}

export async function sendReceiptMockEmail(
  values: ApplicationFormValues,
  confirmationNumber: string,
) {
  if (!hasRecipientEmail(values)) return;

  const payload = getApplicationEmailPayload(values);

  saveMockEmailPreview({
    id: getGeneratedMockEmailId("receipt"),
    type: "receipt",
    clientId: payload.clientId,
    siteId: payload.siteId,
    fromName: payload.content.shared.emailSenderName,
    fromEmail: MOCK_FROM_EMAIL,
    toEmail: payload.toEmail,
    subject: payload.content.receipt.email.subject,
    createdAt: new Date().toISOString(),
    html: buildReceiptEmailHtml(payload, confirmationNumber),
  });
}

export async function sendResumeMagicLinkMockEmail(emailAddress: string) {
  const trimmedEmailAddress = emailAddress.trim();
  if (!trimmedEmailAddress) return;

  const payload = getClientEmailPayload();
  if (import.meta.env.VITE_MOCK_PLATFORM_ENABLED) {
    const application = readSavedApplication(payload.siteId);
    if (!application) throw new Error('Select a saved application reference before requesting recovery.');
    await applicantRecovery.request(application.applicationId, payload.siteId, trimmedEmailAddress);
    return;
  }

  saveMockEmailPreview({
    id: getGeneratedMockEmailId("resume-magic-link"),
    type: "resume-magic-link",
    clientId: payload.clientId,
    siteId: payload.siteId,
    fromName: payload.content.shared.emailSenderName,
    fromEmail: MOCK_FROM_EMAIL,
    toEmail: trimmedEmailAddress,
    subject: emailMessageText(payload, 'resume.subject'),
    createdAt: new Date().toISOString(),
    html: buildResumeMagicLinkEmailHtml(),
  });
}
