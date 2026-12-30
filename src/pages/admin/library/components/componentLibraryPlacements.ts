import type { ComponentRow } from '../../../../persistence/types/library';
import type { PrototypeLibrary } from '../../../../domain/prototypeLibrary';
import type { LibraryCatalog } from '../../../../services/libraryCatalogService';
import { resolvePageCatalog } from '../../../../domain/pageCatalog';
import { componentUsages } from '../../../../domain/componentCatalog';
import { declaredPageComponents } from '../../../../domain/requirementBehaviors';
import { effectiveHealthPages } from '../shared/healthRequirements';
import { approvalPage, pageApplications, routedHomeQuote } from '../pages/pageLibraryPaths';
import type { FormTemplate } from '../../../../config/template/resolveTemplate';

type Page = ReturnType<typeof resolvePageCatalog>[number];

export function componentPlacementContext(catalog: LibraryCatalog, library?: PrototypeLibrary) {
  const pages = library?.pages ?? resolvePageCatalog(catalog.data);
  return {
    pages, health: effectiveHealthPages(library), quote: routedHomeQuote(catalog, library?.site),
    tpa: library?.client.tpaIntegration, global: !library,
    declared: new Map(pages.filter(page => page.definition.flow !== 'internal').map(page => [page.key, declaredPageComponents(page.key)])),
  };
}

type Context = ReturnType<typeof componentPlacementContext>;

function embeddedPage(page: Page) {
  return page.definition.flow === 'application';
}

function approvedFormComponent(component: ComponentRow['definition'], page: Page, declared?: Set<string>) {
  return component.name !== 'ProgressStep' && (declared?.has(component.name) ||
    componentUsages(component).some(usage => usage.pageKey === page.key && usage.surface === 'page'));
}

export function componentsForPage(components: readonly ComponentRow[], page: Page, context: Context, template?: FormTemplate) {
  const declared = context.declared.get(page.key);
  return components.filter(({ definition }) => {
    if (definition.templates && template && !definition.templates.includes(template)) return false;
    if (template === 'express' && approvalPage(page.key)) return approvedFormComponent(definition, page, declared);
    if (definition.name === 'SinglePageSections') return embeddedPage(page);
    return declared?.has(definition.name)
      || componentUsages(definition).some(usage => usage.pageKey === page.key && usage.source.startsWith('src/pages/'))
      || definition.examples?.some(example => example.pageKey === page.key);
  });
}

/** Site settings annotate actual page placements while the definitions stay global. */
export function componentPagePlacements(component: ComponentRow, context: Context) {
  const usages = componentUsages(component.definition);
  const recorded = new Set(usages.map(usage => usage.pageKey));
  const { name, templates } = component.definition;
  return context.pages.flatMap(page => {
    if (page.definition.flow === 'internal' || !(recorded.has(page.key) || context.declared.get(page.key)?.has(name)
      || name === 'SinglePageSections' && embeddedPage(page))) return [];
    const projectApplications = pageApplications(page.key).flatMap(application => {
      // Applicant Admin embeds the shared form without the application's surrounding chrome.
      if (application.postApproval && !approvedFormComponent(component.definition, page, context.declared.get(page.key))) return [];
      const layouts = application.templates.filter(layout => !templates || templates.includes(layout));
      return layouts.length ? [{ ...application, templates: layouts }] : [];
    });
    if (!projectApplications.length) return [];
    const reason = !page.enabled ? 'Page is not used on this Site'
      : page.definition.groupId === 'health' && !context.health.has(page.key) ? 'Configured page · No current product route'
      : name === 'QuoteCalculator' && !context.quote ? 'Home Quote is not used on this Site'
      : !context.global && ['MemberVerification', 'VerificationAddress'].includes(name) &&
        (context.tpa?.mode !== 'coverage-verification' || name === 'VerificationAddress' && !context.tpa.requireAddressBeforeVerification)
        ? 'This verification step is not used on this Site'
        : undefined;
    return [{ page, projectApplications, reason }];
  });
}
