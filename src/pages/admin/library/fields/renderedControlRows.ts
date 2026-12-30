import { layoutForTemplate, type FormTemplate } from '../../../../config/template/resolveTemplate';
import { componentInteractions, quoteInteractions, type ComponentInteraction } from "../../../../analytics/componentInteractions";
import { analyticsTagId, type AnalyticsElementKind } from "../../../../domain/analytics";
import type { PrototypeLibrary } from "../../../../domain/prototypeLibrary";
import { applicablePrototypePages } from "../../../../domain/buildReviewPages";
import { resolveRatePresentation, type RatePresentationPolicy } from "../../../../domain/ratePresentation";
import { getCoverageCategories } from "../../../../config/coverageCategories";
import { resolveHomePageSections, resolveHomePresentation, usesSplitHero } from "../../../../config/homepagePresentation";
import { requirementText } from "../../../../domain/requirementContent";
import { applicantSupportPhone } from "../../../../domain/configuration";
import { resolveSiteSupportContact } from "../../../../data/siteSupport";

const areas: Record<string, string> = {
  "src/components/layout/AppMenu.tsx": "Application menu",
  "src/components/layout/AppHeader.tsx": "Header · navigation buttons",
  "src/components/layout/AppFooter.tsx": "Footer · legal links",
  "src/components/layout/AppShell.tsx": "Top of page · skip link",
  "src/components/layout/CookieDialog.tsx": "Cookie notice",
  "src/components/layout/ClientHelpBanner.tsx": "Header · help banner",
  "src/components/coverage/CoverageOptionsPanel.tsx": "About Coverage drawer · category tabs",
  "src/components/coverage/CoverageCart.tsx": "Coverage summary · selected coverage",
  "src/components/verification/MemberVerification.tsx": "Member verification modal",
  "src/components/forms/DynamicList.tsx": "Repeatable list · item controls / editor",
};

const listActionLabels: Record<string, string> = {
  add: "Add list item",
  edit: "Edit list item",
  remove: "Remove list item",
  save: "Save list item",
  cancel: "Cancel list edit",
  "confirm-remove": "Confirm list item removal",
  "cancel-remove": "Cancel list item removal",
  editor: "List item editor",
  "remove-confirmation": "List item removal confirmation",
};

type LibraryInteraction = ComponentInteraction & { family?: string; detail?: string };
type RenderedControlRow = { id: string; fallbackId?: string; componentKey: string; kind: AnalyticsElementKind | "checkbox"; label: string; page?: string; area?: string; detail?: string };

/** Concrete controls in the effective portal composition. */
export function renderedControlRows(libraries: PrototypeLibrary[], template?: FormTemplate) {
  const rows = new Map<string, RenderedControlRow>();
  const record = (row: RenderedControlRow) => {
    rows.set(JSON.stringify([row.id, row.componentKey, row.label, row.page, row.area, row.detail]), row);
  };
  const drawerBackId = analyticsTagId("app-shell", "button", "drawer-back");
  const drawerBack = { id: drawerBackId, componentKey: drawerBackId, kind: "button", label: "Back (drawer)" } as const;

  for (const library of libraries) {
    const site = library.site.siteKey;
    const { client } = library;
    const { chat, chatUrl, scheduleUrl, virtualAssistantEnabled } = client.features ?? {};
    const assistantEnabled = virtualAssistantEnabled === true;
    const { phone, phoneDisplay } = applicantSupportPhone(client.support);
    const copy = library.content.shared.interfaceMessages;
    if (assistantEnabled) {
      const actions = [
        ['phone', 'link', phone && (phoneDisplay || phone)],
        ['email', 'link', client.support.email],
        ['representative', 'button', chat && chatUrl && copy['inactivity-help-representative']],
        ['schedule', 'button', scheduleUrl && copy['inactivity-help-specialist']],
      ] as const;
      for (const [channel, kind, label] of actions) {
        if (!label) continue;
        const id = analyticsTagId('app-shell', kind, `assistant-support-${channel}`);
        record({ id, componentKey: id, kind, label, area: 'Virtual Application Assistant · General support summary' });
      }
    }
    const pages = new Map(applicablePrototypePages(library).map(page => [page.key, page.definition.displayName ?? page.key]));
    // AppDrawer shows its Back button when the active view was opened inside the drawer.
    record({ ...drawerBack, area: "Application menu · nested drawer header" });
    const home = pages.get("home");
    const { defaultTemplate = "multi", homePageVariant = "default" } = library.client.features ?? {};
    const activeTemplate = template ?? defaultTemplate;
    const layout = layoutForTemplate(activeTemplate);
    const rates = library.site.configuration.ratePresentationPolicies[0]?.value as RatePresentationPolicy | undefined;
    const homeVariant = resolveHomePresentation(homePageVariant, rates, layout);
    const sections = home ? resolveHomePageSections(layout, homeVariant, library) : [];
    const heroIndex = sections.findIndex(section => section.components?.includes("HomeHero"));
    if (home && layout === "multi" && usesSplitHero(homeVariant) && heroIndex >= 0 && heroIndex < sections.length - 1) {
      const id = analyticsTagId("home", "button", "explore");
      record({ id, componentKey: id, kind: "button", label: requirementText("home.hero.explore"), page: home });
    }
    if (home && sections.some(section => section.components?.includes("HowApplyingWorksPanel"))) {
      const quickDecision = library.content.help.howApplyingWorks.subDrawerTitles.quickDecision;
      record({ ...drawerBack, page: home, area: `Application Review drawer · ${quickDecision} header` });
    }
    const quoteEnabled = !!home && (homeVariant === "default" || homeVariant === "quoteFirst");
    const referenceTables = library.products.flatMap(product => {
      const table = resolveRatePresentation(library.site, product.id).referenceTable;
      return table ? [{ product, table }] : [];
    });
    const definitions = [...componentInteractions, ...(quoteEnabled ? quoteInteractions("home") : [])].flatMap<LibraryInteraction>(definition => {
      if (["add-product", "remove-product"].includes(definition.key)) {
        const surface = definition.key === "add-product" ? "Product card" : "Coverage summary drawer · opens from Coverage page or header";
        return library.products.map(product => ({ ...definition, key: `${definition.key}:${product.id}`, surface, detail: product.name }));
      }
      if (definition.key === "category-selection") {
        const categories = getCoverageCategories(library.client.coverages.categoryNames).filter(category => library.products.some(product => product.categoryId === category.id));
        return categories.length > 1 ? categories.map(category => ({ ...definition, key: `${definition.key}:${category.id}`, surface: "Coverage categories", detail: category.label })) : [];
      }
      if (definition.key === "share-preset") return [25, 50, 75, 100].map(percent => ({ ...definition, key: `share-preset:${percent}`, detail: `${percent}%`, surface: "Add / Edit Beneficiary modal · percentage shortcuts" }));
      if (definition.key === "reference-rate-table") return referenceTables.map(({ product, table }) => ({
        ...definition, key: `${definition.key}:${product.id}`,
        surface: definition.kind === "drawer" ? "Rate table drawer" : "Product card · rate information",
        detail: definition.kind === "drawer" ? `${product.name} · ${table.title}` : product.name,
      }));
      if (definition.key === "rate-reference-source") return referenceTables.filter(({ table }) => ["pdf", "link", "xml"].includes(table.kind)).map(({ product, table }) => ({
        ...definition, key: `rate-reference-source:${product.id}`, surface: "Rate table drawer · reference link",
        detail: `${product.name} · ${table.title} · ${table.kind === "pdf" ? "Open PDF" : "Open reference source"}`,
      }));
      return [definition];
    });
    for (const product of library.products.filter(product => product.brochureUrl)) definitions.push({ page: "coverage", kind: "link", key: `product-brochure:${product.id}`, label: "Product brochure", events: ["activate"], sourceFile: "src/components/coverage/ProductCatalog.tsx", condition: "Product card displayed; brochure URL configured", surface: "Product card · title link", detail: product.name });
    const disclosures = { page: "app-shell", key: "disclosures", label: library.content.footer.links.disclosures, sourceFile: "src/components/layout/AppFooter.tsx" };
    definitions.push(
      { ...disclosures, kind: "link", events: ["activate"], condition: "Footer displayed" },
      { ...disclosures, kind: "modal", events: ["open", "close"], condition: "Disclosures link activated", surface: "Footer · Disclosures dialog" },
    );
    // These overlays use AppDrawer's titled header or AppModal's close icon.
    // The cart owns its close control because its enclosing AppDrawer has no title.
    for (const overlay of [...definitions]) {
      if (overlay.kind !== "drawer" && overlay.kind !== "modal") continue;
      if (overlay.key === "schedule-support") continue;
      const cart = ["cart", "coverage-summary"].includes(overlay.key);
      const menu = overlay.sourceFile === "src/components/layout/AppMenu.tsx";
      const assistant = overlay.sourceFile === "src/components/layout/InactivityHelpChat.tsx";
      const memberVerification = overlay.key === "member-verification";
      const owner = menu || assistant || memberVerification ? overlay.sourceFile
        : cart ? "src/components/coverage/CoverageCart.tsx"
        : overlay.kind === "drawer" ? "src/components/layout/AppDrawer.tsx" : "src/components/layout/AppModal.tsx";
      const label = cart ? requirementText("coverage.coverage-cart.close-coverage-requested")
        : menu ? "Close application navigation menu"
        : assistant ? "Close application assistant"
        : memberVerification ? "Close member verification"
        : overlay.kind === "drawer" ? "Close drawer" : "Close modal";
      definitions.push({
        page: overlay.page, kind: "button", key: `dismiss-${overlay.key}`, family: menu ? "close-menu" : "dismiss",
        label, detail: assistant ? overlay.label : overlay.detail, events: ["activate"], sourceFile: owner,
        condition: `${overlay.label} open`, surface: `${overlay.surface ?? `${overlay.label} ${overlay.kind}`} · close icon`,
      });
    }
    for (const definition of definitions) {
      const page = pages.get(definition.page);
      if (definition.page !== "app-shell" && page === undefined) continue;
      const control = { ...definition };
      if (control.kind === "drawer" && control.sourceFile === "src/components/layout/InactivityHelpChat.tsx") control.label += " (assistant)";
      if (control.page === "eligibility" && control.sourceFile === "src/components/verification/MemberVerification.tsx" &&
        client.tpaIntegration?.mode !== "coverage-verification") continue;
      if (control.key === "dependent-coverage") control.label = library.content.dialogs.confirmation.dependentCoverage.title;
      if (control.key === "dependent-cancel") control.label = "Cancel dependent-only coverage confirmation";
      if (control.key === "cancel-remove-coverage") control.label = "Cancel coverage removal";
      if (control.key === "cancel-beneficiary") control.label = "Cancel beneficiary changes";
      if (control.key === "apply-to-others") control.label = library.content.dialogs.beneficiary.applyToOthersTitle;
      if (control.key === "beneficiary-editor") control.label = `${library.content.dialogs.beneficiary.addTitle} / ${library.content.dialogs.beneficiary.editTitle}`;
      if (control.key === "remove-coverage") control.label = "Remove coverage";
      if (control.key === "portfolio") control.label = library.content.help.coveragePortfolio.title;
      if (["cart", "coverage-summary"].includes(control.key)) {
        control.label = "Your requested coverage";
        if (control.key === "coverage-summary") control.surface = "Header · coverage summary";
        control.sourceFile = "src/components/coverage/CoverageCart.tsx";
        control.family = "requested-coverage";
      }
      if (control.key === "header-home") {
        control.label = "Header logo link";
        control.detail = library.client.branding.logoAlt || library.client.branding.name;
      }
      if (control.page === "home" && ["start-application", "new-application", "resume-application"].includes(control.key) && layout === "single") continue;
      if (control.page === "beneficiary" && ["save-beneficiary", "cancel-beneficiary"].includes(control.key)) control.surface = "Add / Edit Beneficiary modal · actions";
      if (control.page === "beneficiary" && ["confirm-apply-to-others", "cancel-apply-to-others"].includes(control.key)) control.surface = "Apply to other coverages modal · actions";
      const listControl = control.key.match(/^(child|company)-(.+)$/);
      if (listControl) {
        const [, item, action] = listControl;
        const list = item === "child" ? "Child eligibility section" : "Existing disability insurance";
        const area = ["editor", "save", "cancel"].includes(action) ? `${item} editor`
          : ["remove-confirmation", "confirm-remove", "cancel-remove"].includes(action) ? `${item} removal confirmation`
          : "list actions";
        control.surface = `${list} · ${area}`;
        control.family = `list/${action}`;
        control.label = listActionLabels[action] ?? control.label;
      }
      const support = control.key.match(/^(menu|footer)-support-(website|email|phone)$/);
      if (support) {
        const channel = support[2] as "website" | "email" | "phone";
        const phone = support[1] === "menu" ? applicantSupportPhone(library.client.support) : library.client.support;
        const label = channel === "phone" ? phone.phoneDisplay ?? phone.phone : library.client.support[channel];
        if (!label) continue;
        const inMenu = support[1] === "menu";
        control.label = `${inMenu ? "Menu" : "Footer"} support ${channel}`;
        control.detail = label;
        control.surface = inMenu ? "Application menu · Contact Us" : "Footer · contact information";
      }
      if (control.key.startsWith("help-banner-")) {
        if (assistantEnabled || !phone) continue;
        const channel = control.key.slice("help-banner-".length);
        if (channel === "phone") control.detail = requirementText('help-call', { phone: phoneDisplay || phone }, copy);
        if (channel === "chat") { if (!client.features?.chat || !client.features.chatUrl) continue; control.label = requirementText('help-chat', {}, copy); }
        if (channel === "schedule") { if (!client.features?.scheduleUrl) continue; control.label = requirementText('help-schedule', {}, copy); }
        if (channel === "support-link") { if (!client.features?.linkUrl) continue; control.detail = client.features.linkLabel || requirementText('help-link', { acronym: client.branding.acronym }, copy); }
      }
      if (["schedule-support", "dismiss-schedule-support"].includes(control.key)) {
        if (!scheduleUrl || (!assistantEnabled && !phone)) continue;
        control.sourceFile = 'src/components/layout/SupportScheduleDialog.tsx';
        control.label = copy[control.key === 'schedule-support' ? 'help-schedule-title' : 'help-schedule-close'];
        control.surface = assistantEnabled ? 'Virtual Application Assistant · scheduling dialog' : 'Header · help banner scheduling dialog';
      }
      if (control.page === "receipt" && control.key.startsWith("support-")) {
        const contact = resolveSiteSupportContact(site, library);
        const label = control.key === "support-phone" ? contact.phone : contact.email;
        if (!label) continue;
        control.detail = label; control.surface = "Receipt · support panel";
      }
      if (control.key === "cookie-policy") control.label = library.content.shared.cookieBanner.learnMoreLabel;
      if (control.key === "terms-of-use" && control.kind === "link") control.label = library.content.footer.links.termsOfUse;
      if (control.key === "privacy-notice" && control.kind === "link") control.label = library.content.footer.links.privacyNotice;
      if (control.page === "receipt" && control.key === "download-application") control.label = library.content.receipt.documentDownloadLabels.application;
      if (control.page === "receipt" && control.key === "download-payment") {
        if (activeTemplate === "express" || !pages.has("payment")) continue;
        control.label = library.content.receipt.documentDownloadLabels.payment;
      }
      if (control.page === "home") {
        const welcomeBack = homeVariant === "welcome-back";
        if (control.key === "start-application") {
          control.label = welcomeBack ? `${library.content.home.hero.secondaryCtaLabel} (welcome-back Home)` : library.content.home.hero.ctaLabel;
          if (welcomeBack) control.family = "welcome-back-continue";
        }
        if (control.key === "new-application") {
          if (!welcomeBack) continue;
          control.label = library.content.home.hero.ctaLabel;
        }
        if (control.key === "resume-application") {
          if (welcomeBack) continue;
          control.label = library.content.home.hero.secondaryCtaLabel;
        }
      }
      const area = control.surface ?? areas[control.sourceFile];
      if (page === undefined && !area) continue;
      const id = analyticsTagId(control.page, control.kind, control.key);
      const [action] = control.key.split(":");
      const fallbackId = action !== control.key ? analyticsTagId(control.page, control.kind, action) : undefined;
      const componentKey = JSON.stringify([control.sourceFile, control.kind, control.family ?? action]);
      const locationPage = action === "remove-product" ? undefined : page;
      const kind = action === "add-product" ? "checkbox" : control.kind;
      record({ id, fallbackId, componentKey, kind, label: control.label, page: locationPage, area, detail: control.detail });
    }
  }
  return [...rows.values()];
}
