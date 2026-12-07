import { menuTools } from '../content/interactionLabels';
import type { AnalyticsTag } from '../domain/analytics';
import { applicableSitePages } from '../domain/buildReviewPages';
import { applicantSupportPhone, projectSiteSupportContact } from '../domain/configuration';
import { resolveRatePresentation } from '../domain/ratePresentation';
import { requirementText } from '../domain/requirementContent';
import type { SiteRequirements } from '../domain/siteRequirements';

/** Resolve authored control events against Site assignments. The event ID,
 * trigger and tracking status always come from the stored specification. */
export function effectiveAnalyticsControls(tags: readonly AnalyticsTag[], requirements: SiteRequirements): AnalyticsTag[] {
  const { site, client, clientIdentity, content, products } = requirements;
  const pages = new Map(applicableSitePages(requirements).map(page => [page.key, page.definition]));
  const features = client.features;
  const home = features?.homePageVariant;
  const support = client.support;
  const menuPhone = applicantSupportPhone(support);
  const receiptSupport = projectSiteSupportContact(client, clientIdentity);
  const rates = products.map(product => resolveRatePresentation(site, product.id));
  const quoteAvailable = features?.defaultTemplate !== 'single' && rates.some(rate => rate.quoteToolEnabled);
  const references = rates.flatMap(rate => rate.referenceTable ? [rate.referenceTable] : []);
  const helpText = (key: string, values: Record<string, string> = {}) => requirementText(key, values, content.shared.interfaceMessages);
  const cartTitle = requirementText('coverage.coverage-cart.your-requested-coverage');
  const portfolio = client.tpaIntegration?.mode === 'coverage-verification';
  const canVerify = features?.memberVerificationMatchFacts || portfolio;
  const multiPage = features?.defaultTemplate !== 'single';

  const labels: Record<string, string | undefined | false> = {
    'app-shell/header-home': client.branding.logoAlt || client.branding.name,
    'app-shell/cookie-policy': content.shared.cookieBanner.learnMoreLabel,
    'app-shell/menu-support-email': support.email,
    'app-shell/menu-support-website': support.website,
    'app-shell/menu-support-phone': menuPhone.phone && (menuPhone.phoneDisplay ?? menuPhone.phone),
    'app-shell/footer-support-email': support.email,
    'app-shell/footer-support-website': support.website,
    'app-shell/footer-support-phone': support.phoneDisplay ?? support.phone,
    'app-shell/help-banner-phone': !!menuPhone.phone && helpText('help-call', { phone: menuPhone.phoneDisplay || menuPhone.phone }),
    'app-shell/help-banner-chat': !!(menuPhone.phone && features?.chat && features.chatUrl) && helpText('help-chat'),
    'app-shell/help-banner-schedule': !!(menuPhone.phone && features?.scheduleUrl) && helpText('help-schedule'),
    'app-shell/help-banner-support-link': !!(menuPhone.phone && features?.linkUrl) && (features?.linkLabel || helpText('help-link', { acronym: client.branding.acronym })),
    'app-shell/schedule-support': !!(menuPhone.phone && features?.scheduleUrl) && helpText('help-schedule-title'),
    'app-shell/dismiss-schedule-support': !!(menuPhone.phone && features?.scheduleUrl) && helpText('help-schedule-close'),
    'app-shell/coverage-summary': cartTitle,
    'beneficiary/beneficiary-editor': `${content.dialogs.beneficiary.addTitle} / ${content.dialogs.beneficiary.editTitle}`,
    'beneficiary/apply-to-others': content.dialogs.beneficiary.applyToOthersTitle,
    'coverage/cart': cartTitle,
    'coverage/dependent-coverage': content.dialogs.confirmation.dependentCoverage.title,
    'coverage/portfolio': portfolio && content.help.coveragePortfolio.title,
    'home/start-application': multiPage && (home === 'welcome-back' ? requirementText('home.hero.continue-label') : content.home.hero.ctaLabel),
    'home/new-application': multiPage && home === 'welcome-back' && content.home.hero.ctaLabel,
    'home/resume-application': multiPage && home !== 'welcome-back' && content.home.hero.secondaryCtaLabel,
    'receipt/support-phone': receiptSupport.phone,
    'receipt/support-email': receiptSupport.email,
    'receipt/download-application': content.receipt.documentDownloadLabels.application,
    'receipt/download-payment': pages.has('payment') && content.receipt.documentDownloadLabels.payment,
  };

  return tags.flatMap(tag => {
    const { pageId, elementKey: key } = tag;
    if (tag.source !== 'component-definition' || pageId !== 'app-shell' && !pages.has(pageId)) return [];
    if (key.startsWith('quote-') && (!quoteAvailable || pageId !== 'home' || home !== 'default' && home !== 'quoteFirst')) return [];
    if (key === 'quote-continue' && home !== 'quoteFirst') return [];
    if ((key === 'quote-calculator' || key === 'quote-get-estimates') && home !== 'default') return [];
    if (key === 'reference-rate-table' && !references.length) return [];
    if (key === 'rate-reference-source' && !references.some(table => ['pdf', 'link', 'xml'].includes(table.kind) || table.sources?.length)) return [];
    if (key === 'product-brochure' && !products.some(product => product.brochureUrl)) return [];
    if (key === 'category-selection' && new Set(products.map(product => product.categoryId)).size < 2) return [];
    if (key === 'open-portfolio' && !portfolio) return [];
    if (['member-verification', 'verification-next'].includes(key) && !canVerify) return [];

    let label = tag.label;
    const location = `${pageId}/${key}`;
    if (Object.hasOwn(labels, location)) {
      const configured = labels[location];
      if (!configured) return [];
      label = configured;
    }
    if (pageId !== 'app-shell' && key.startsWith('help-')) {
      const topic = pages.get(pageId)?.help?.find(item => key === `help-${item.id}` || key === `help-drawer-${item.id}`);
      if (!features?.virtualAssistantEnabled || !topic) return [];
      label = topic.label;
    }
    if (pageId === 'app-shell') {
      for (const [tool, { label: button, title }] of Object.entries(menuTools)) {
        if (key === `open-${tool}`) label = button;
        if (key === tool) label = title;
      }
      if (tag.kind === 'link' && key === 'privacy-notice') label = content.footer.links.privacyNotice;
      if (tag.kind === 'link' && key === 'terms-of-use') label = content.footer.links.termsOfUse;
    }
    return [{ ...tag, label, sites: [site.siteKey] }];
  });
}
