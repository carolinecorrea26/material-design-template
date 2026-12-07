import { applyAbeBenefitQuestionCleanup } from "./abeBenefitQuestionCleanup";
import { applyAbeHealthQuestionnairesAdoption } from "./abeHealthQuestionnairesAdoption";
import { applyAbeCirQuestionnaireAdoption } from "./abeCirQuestionnaireAdoption";
import { applyAbeFinancialQuestionnaireAdoption } from "./abeFinancialQuestionnaireAdoption";
import { applyAbeApprovedReviewAdoption } from "./abeApprovedReviewAdoption";
import { applyAmaProductOrderAdoption } from "./amaProductOrderAdoption";
import { recordWorkHoursCollectionDecision } from "./workHoursCollectionDecision";
import { applyTobaccoLookbackAdoption } from "./tobaccoLookbackAdoption";
import { recordCseaDependentCollectionDecision } from "./cseaDependentCollectionDecision";
import { applyAmaDependentCollectionAdoption } from "./amaDependentCollectionAdoption";
import { applyWaepaMembershipCollectionReview } from "./waepaMembershipCollectionReview";
import { applyNsoAccidentAgeAdoption, applyNsoAccidentChildAgeAdoption } from "./nsoAccidentAgeAdoption";
import { recordExternalQdQuestionnaireDecision } from "./externalQdQuestionnaireDecision";
import { recordSharedTobaccoOptionsDecision } from "./sharedTobaccoOptionsDecision";
import { applyAbeEligibilityAdoption } from "./abeEligibilityAdoption";
import { applyAbeFirmSizeAdoption } from "./abeFirmSizeAdoption";
import { recordWaepaCirQuestionnaireDeferral } from "./waepaCirQuestionnaireDeferral";
import { applyIsitrustSpouseNoticeAdoption } from "./isitrustSpouseNoticeAdoption";
import { recordCseaDependentBenefitInterpretation } from "./cseaDependentBenefitInterpretation";
import { applyWaepaMembershipInterpretation } from "./waepaMembershipInterpretation";
import { applyWaepaMemberReferenceAdoption } from "./waepaMemberReferenceAdoption";
import { recordCoverageNoticeDeferral } from "./coverageNoticeDeferral";
import { applyNsoCombinedLifeQuestionnaireAdoption } from "./nsoCombinedLifeQuestionnaireAdoption";
import { applyIsitrustSportAssociationCapAdoption } from "./isitrustSportAssociationCapAdoption";
import { applyGiAndPayrollReviewAdoption } from "./giAndPayrollReviewAdoption";
import { applyCombinedDisabilityQuestionnaireAdoption } from "./combinedDisabilityQuestionnaireAdoption";
import { applyQdDisabilityAuthorizationAdoption } from "./qdDisabilityAuthorizationAdoption";
import { applyWaepaLifeUnderwritingAdoption } from "./waepaLifeUnderwritingAdoption";
import { applySharedLifeQuestionnaireAdoption } from "./sharedLifeQuestionnaireAdoption";
import { applyMembershipLookupAndLandingAdoption } from "./membershipLookupAndLandingAdoption";
import { applyAmaPremiumStyleAdoption } from "./amaPremiumStyleAdoption";
import { applyProfileReplacementNoticeAdoption } from "./profileReplacementNoticeAdoption";
import { applyAbeProcessingAdoption } from "./abeProcessingAdoption";
import { applyPremiumContributionStatementAdoption } from "./premiumContributionStatementAdoption";
import { recordEntryUrlReviewDecisions } from "./entryUrlReviewDecisions";
import { recordImportantNoticeDeferral } from "./importantNoticeDeferral";
import { applyCseaPayrollAuthorizationAdoption } from "./cseaPayrollAuthorizationAdoption";
import { recordPaymentReviewDecisions } from "./paymentReviewDecisions";
import { applyBeneficiaryParticipationAdoption } from "./beneficiaryParticipationAdoption";
import { consolidateRuleDocumentationOwnership } from "./ruleDocumentationOwnership";
import { applyAmaActiveWorkAdoption } from "./amaActiveWorkAdoption";
import { addRuleOwnerReferences } from "./ruleOwnerReferences";
import { applyWorkEligibilityAdoption } from "./workEligibilityAdoption";
import { addRulesCoverageReview } from "./rulesCoverageReview";
import { addMcrReviewDecisions } from "./mcrReviewDecisions";
import { applyIsitrustResidencyAdoption } from "./isitrustResidencyAdoption";
import { applyAtpeAssociationAdoption } from "./atpeAssociationAdoption";
import { applyAmaConsentAdoption } from "./amaConsentAdoption";
import { applyAtpeQuestionnaireAdoption } from "./atpeQuestionnaireAdoption";
import { applyWaepaContactAdoption } from "./waepaContactAdoption";
import { applyReviewAuthorizationAdoption } from "./reviewAuthorizationAdoption";
import { applyAvmaCollegeDecision } from "./avmaCollegeDecision";
import { applyNsoNurseTypeAdoption } from "./nsoNurseTypeAdoption";
import { applySupplementalHealthReviewAdoption } from "./supplementalHealthReviewAdoption";
import { applySharedConsentAdoption } from "./sharedConsentAdoption";
import { applyBeneficiaryNoteAdoption } from "./beneficiaryNoteAdoption";
import { recordIsitrustStdHealthDecision } from "./isitrustStdHealthDecision";
import { recordAvmaStdHealthDecision } from "./avmaStdHealthDecision";
import { applyWaepaStdUnderwritingAdoption } from "./waepaStdUnderwritingAdoption";
import { applyWaepaReferralAdoption } from "./waepaReferralAdoption";
import { applyJurisdictionReviewNoticeAdoption } from "./jurisdictionReviewNoticeAdoption";
import { recordStandardizedPlacementDecision } from "./standardizedPlacementDecision";
import { recordQdStateVariationDeferral } from "./qdStateVariationDeferral";
import { applyIsitrustQuestionnaireAdoption } from "./isitrustQuestionnaireAdoption";
import { applyIsitrustTermUnderwritingAdoption } from "./isitrustTermUnderwritingAdoption";
import { applyWaepaSpouseMembershipAdoption } from "./waepaSpouseMembershipAdoption";
import { recordIsitrustPaymentDecision } from "./isitrustPaymentDecision";
import { applyAmaCategoryEligibilityAdoption } from "./amaCategoryEligibilityAdoption";
import { consolidateSiteStructureOwnership } from "./siteStructureOwnership";
import { consolidateProductAvailabilityOwnership } from "./productAvailabilityOwnership";
import { consolidateRequiredFieldOwnership } from "./requiredFieldOwnership";
import { consolidateFieldDefinitionOwnership } from "./fieldDefinitionOwnership";
import { consolidatePageParticipationOwnership } from "./pageParticipationOwnership";
import { consolidateRoutingRuleOwnership } from "./routingRuleOwnership";
import { reviewStoredRules } from "../domain/ruleCatalogReview";
import { organizeRule } from "../domain/ruleOrganization";
import { consolidateAmountOwnership } from "./amountOwnership";
import { consolidateRiderAmountOwnership } from "./riderAmountOwnership";
import { consolidateRiderOwnership } from "./riderOwnership";
import { applyWaepaLifeAmountAdoption } from "./waepaLifeAmountAdoption";
import { componentCatalog } from "../content/docs/components";
import { addPrototypeCutoverFields } from "./prototypeCutoverFields";
import { applyReviewAndRateAdoption } from "./reviewAndRateAdoption";
import { createQuestionFields as lifeHealthFields } from "../config/fields/healthLiFields";
import { createAnswerFields as disabilityHealthFields } from "../config/fields/healthDiFields";
import { createAnswerFields as simplifiedHealthFields } from "../config/fields/healthSiFields";
import { applyCoverageJourneyAdoption } from "./coverageJourneyAdoption";
import { applyCseaBenefitAdoption } from "./cseaBenefitAdoption";
import { applySelectionPolicyAdoption } from "./selectionPolicyAdoption";
import { applyRatePresentationAdoption } from "./ratePresentationAdoption";
import { applyResidencyAdoption } from "./residencyAdoption";
import { applyProvisionalSourceDecisions } from "./provisionalSourceDecisions";
import { applyDisabilityBenefitAdoption } from "./disabilityBenefitAdoption";
import { applyDependentCoverageAdoption } from "./dependentCoverageAdoption";
import { applyScalarSiteIdentifiers } from "./activeSiteIdentifierAdoption";
import { applyActiveSiteAgeAdoption } from "./activeSiteEligibilityAdoption";
import { applyActiveSiteNumericAdoption } from "./activeSiteNumericAdoption";
import { applyNsoLifeAndPaymentAdoption } from "./nsoAdoption";
import { applyWaepaGiAmountAdoption, applyWaepaGiPortfolioAndPayment, applyWaepaGiEligibilityAdoption } from "./waepaGiAdoption";
import { mcrSource } from "./mcr";
import { riderEntityKey } from "../domain/riderIdentity";
import { coverageFactFieldIds, eligibilityFactFieldIds } from "../config/fields/coverageFactFields";
import { homeQuotePlacements } from "../config/fields/homeQuoteFields";
import { seedCanonicalCatalog, seedMcr } from "./mcr";
import { normalizePrototypeCoverage } from "./normalizeCoverage";
import { applyAsceBusinessDecisions } from "./asceBusinessDecisions";
import { addLibraryMetadata } from "./canonical";
import { urlParameters } from "../content/docs/urlParameters";
import { activeMigrationSiteKeys } from "./activeSiteScope";
import { libraryMetadata } from "../domain/provenance";
/** The only migration module allowed to import static authoring sources.
 * Only the isolated Canonical Review page imports this compiler; runtime providers do not.
 */
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createSeedDatabase } from "../persistence/seed";
import { applyStep1BusinessDecisions } from "./step1BusinessDecisions";
import { deriveAssociationContexts } from '../persistence/associationStructure';
import type { DatabaseSchema, Scope } from "../persistence/types";
import { detachedSiteRepository } from "../repositories/staticSiteAdapter";
import { canonicalSiteKey } from "../domain/siteIdentity.mjs";
import { associationEntities, siteAssociationEntities } from "../data/associations";
import { pages } from "../config/pages";
import { pageSections } from "../config/pageSections/pageSections";
import { legacyFieldCatalog as fieldCatalog } from "../config/fields";
import { pageFieldOrder } from "../config/fields/pageFieldOrder";
import { siteFieldOverrides } from "../config/fields/fieldOverrides";
import { categoryMaxAggregate, categoryMaxAggregateNotes, siteMaxAggregateNoteOverrides } from "../config/coverageConstants";
import { coverageQuestionRequirements } from "../config/coverageQuestionRequirements";
import { coverageCategories } from "../config/coverageCategories";
import { coverages } from "../config/coverages";
import { conditionDefinitions } from "../config/conditions/conditions";
import { siteRules } from "../content/docs/siteRules";
import { allFlows } from "../content/docs/flows";
import type { FlowDefinition } from "../domain/flows";
import { featuresData } from "../content/docs/features";
import { configurationsData, getConfigurationDefaultDisplay, getConfigurationAvailableOptions } from "../content/docs/configurations";
import * as defaults from "../content/defaults";
import { siteContentOverrides } from "../content/clients";
import { HEALTH_PAGE_IDS } from "../config/progressSteps";
import { flowGateDefinitions } from "../config/flowGates";
import { identity, leaves, jsonValue, globalScope, clientScope, siteScope, scopeKey, pathKey, merge } from "./values";
import type { ClientConfigurationDefaults } from "../domain/organizations";

const { hostingAssociations, tpaEntities } = detachedSiteRepository;

const html = (node: ReactNode) => renderToStaticMarkup(createElement(MemoryRouter, {}, node));
const row = <T,>(key: string, definition: T, position = 0) => ({ ...identity(key), definition, position });
export const migrationSiteKeys = activeMigrationSiteKeys;
const archivedSiteKeys = new Map(migrationSiteKeys.map(key => [canonicalSiteKey(key), key] as const));
const archivedSiteKey = (key: string) => archivedSiteKeys.get(key) ?? key;
const archivedSiteScope = (key: string) => siteScope(archivedSiteKey(key));
const siteEntities = detachedSiteRepository.siteEntities.map(site => ({ ...site, id: archivedSiteKey(site.id) }));

function archivedSiteAssignment<T extends { id: string; siteId: string | null }>(row: T): T {
  if (row.siteId === null) return row;
  const siteId = archivedSiteKey(row.siteId);
  const prefix = `${row.siteId}--`;
  return { ...row, siteId, id: row.id.startsWith(prefix) ? `${siteId}--${row.id.slice(prefix.length)}` : row.id };
}

export function createMigrationDatabase(): DatabaseSchema {
  const db = createSeedDatabase();
  // Replay with the Site identities from the archived scope. The local seed
  // and enrolled Sites retain their current keys.
  db.sites = db.sites.map(site => ({ ...site, id: archivedSiteKey(site.id), key: archivedSiteKey(site.key) }));
  db.siteConfigurations = db.siteConfigurations.map(archivedSiteAssignment);
  db.applications = db.applications.map(archivedSiteAssignment);
  db.changeItems = db.changeItems.map(archivedSiteAssignment);
  db.organizationProfiles = tpaEntities.map(({ id, ...definition }, position) => ({ ...row(id, definition, position), organizationKey: id }));
  db.associations = associationEntities.map(({ id, hostingAssociationId, ...definition }, position) => ({ ...row(id, definition, position), hostingAssociationKey: hostingAssociationId }));
  db.siteAssociations = siteAssociationEntities.map(archivedSiteAssignment).map(({ id, siteId, associationId, enabled }, position) => ({ ...identity(id), siteKey: siteId, associationKey: associationId, enabled, position }));
  db.sitePolicies = siteEntities.map(({ id, associationSelection, associationBranding }) => ({ ...row(id, { associationSelection, associationBranding }), siteKey: id }));
  db.components = componentCatalog.map(({ id, ...definition }, position) => ({ ...row(id, { ...definition, storybookPath: `?path=/story/${definition.storyId}` }, position), providedBy: null, sourceReference: definition.source }));
  db.pages = pages.map((page, position) => row(page.id, { ...page, healthGate: HEALTH_PAGE_IDS.includes(page.id) }, position));
  db.pageSections = Object.values(pageSections).flatMap((sections) => (sections ?? []).map((section, position) => ({ ...row(`${section.pageId}.${section.id}`, section, position), pageKey: section.pageId })));
  db.fields = Object.values(fieldCatalog).map((field, position) => row(field.id, field, position));
  db.pageFields = Object.entries(pageFieldOrder).flatMap(([pageKey, fields]) => fields.map((fieldKey, position) => ({ ...identity(`${pageKey}.${fieldKey}`), pageKey, fieldKey, position })));
  db.validationRules = db.fields.map(({ key, definition }) => ({ ...row(`${key}.validation`, { required: definition.required, format: definition.format, inputType: definition.inputType }), fieldKey: key }));
  db.siteFieldConfigurations = siteFieldOverrides.flatMap((override, position) => {
    const scopes = override.scope === "global" ? [globalScope] : override.scope === "client" ? (override.clientIds ?? []).map(clientScope) : (override.siteIds ?? []).map(archivedSiteScope);
    return scopes.map((scope) => ({ ...identity(`${scopeKey(scope)}.${override.pageId}.${override.fieldId}.override`), ...scope, pageKey: override.pageId, fieldKey: override.fieldId, position, include: override.include ?? null, hidden: override.hidden ?? null, values: override.values ?? {} }));
  });
  db.coverageCategories = coverageCategories.map(({ id, label, ...rest }, position) => row(id, { label, ...("shortLabel" in rest ? { shortLabel: rest.shortLabel } : {}), iconKey: id }, position));
  db.products = coverages.map(({ riders, gNumber, planCode, ...definition }, position) => {
    for (const [kind, value] of Object.entries({ gNumber, planCode })) if (value !== undefined) db.productIdentifiers.push({ ...row(`${definition.id}.${kind}`, jsonValue(value)), ...globalScope, productKey: definition.id, kind: kind as "gNumber" | "planCode" });
    (riders ?? []).forEach((rider, index) => {
      const key = `${definition.id}.${rider.id}`;
      const riderKey = riderEntityKey(definition.id, rider);
      if (!db.riders.some(r => r.key === riderKey)) db.riders.push(row(riderKey, rider, index));
      db.productRiders.push({ ...identity(key), ...globalScope, productKey: definition.id, riderKey, position: index });
    });
    return { ...row(definition.id, definition, position), categoryKey: definition.categoryId };
  });
  db.applicantTypes = (["member", "spouse", "child"] as const).map((applicantType, position) => row(applicantType, { label: applicantType, applicantType }, position));
  db.conditions = conditionDefinitions.map((definition, position) => row(definition.id, definition, position));
  db.rules = siteRules.map(({ scope, siteIds, clientIds, conditionIds, ...definition }, position) => {
    (conditionIds ?? []).forEach((conditionKey, index) => db.ruleConditions.push({ ...identity(`${definition.id}.${conditionKey}`), ruleKey: definition.id, conditionKey, position: index }));
    db.ruleActions.push({ ...row(`${definition.id}.behavior`, { kind: "documented-behavior" as const, description: definition.behavior, source: definition.ref }), ruleKey: definition.id });
    const scopes = scope === "site" ? (siteIds ?? []).map(archivedSiteScope) : scope === "client" ? (clientIds ?? []).map(clientScope) : [globalScope];
    scopes.forEach((assignment) => db.ruleAssignments.push({ ...identity(`${definition.id}.${scopeKey(assignment)}`), ...assignment, ruleKey: definition.id, position }));
    return row(definition.id, definition, position);
  });
  function addFlow(flow: FlowDefinition, scope: Scope, position: number) {
    const key = `${scopeKey(scope)}.${flow.id}`;
    const { nodes, edges, ...definition } = flow;
    db.flows.push(row(key, definition, position));
    db.flowSteps.push(...nodes.map((node, i) => ({ ...row(`${key}.${node.id}`, node, i), flowKey: key })));
    db.flowTransitions.push(...edges.map((edge, i) => ({ ...row(`${key}.${edge.id}`, edge, i), flowKey: key, sourceStepKey: `${key}.${edge.source}`, targetStepKey: `${key}.${edge.target}` })));
    db.siteFlows.push({ ...identity(key), ...scope, flowKey: key, flowId: flow.id, position });
  }
  allFlows.forEach((flow, position) => addFlow(flow, globalScope, position));
  db.features = featuresData.map((feature, position) => row(feature.id, { name: feature.name, descriptionHtml: html(feature.description), impactedAreasHtml: html(feature.impactedAreas) }, position));
  db.configurationDefinitions = configurationsData.map((definition, position) => row(definition.id, { path: null, metadata: jsonValue({ ...definition, defaultValue: getConfigurationDefaultDisplay(definition), options: getConfigurationAvailableOptions(definition) }) }, position));
  // Legacy paths are interpreted only at the migration boundary, then persisted as semantic targets.
  function configurationTarget(path: string[]): import("../persistence/types/content").ConfigurationTarget | null {
    if (path[0] !== "coverages") return null;
    if (path[1] === "descriptions" && path.length === 3) return { kind: "product-presentation", productKey: path[2], property: "description" };
    if (path[1] !== "overrides" || path.length !== 4) return null;
    return path[3] === "riders" ? { kind: "product-rider-set", productKey: path[2] } : { kind: "product-presentation", productKey: path[2], property: path[3] };
  }
  function addSettings(settings: Partial<ClientConfigurationDefaults>, scope: Scope) {
    const { flows, ...rest } = settings;
    for (const [productKey, override] of Object.entries(settings.coverages?.overrides ?? {})) {
      (override?.riders ?? []).forEach((rider, position) => {
        const key = `${scopeKey(scope)}.${productKey}.${rider.id}`;
        const riderKey = riderEntityKey(productKey, rider);
        if (!db.riders.some(r => r.key === riderKey)) db.riders.push(row(riderKey, rider, position));
        db.productRiders.push({ ...identity(key), ...scope, productKey, riderKey, position });
      });

      for (const kind of ["gNumber", "planCode"] as const) {
        const value = override?.[kind];
        if (value !== undefined) db.productIdentifiers.push({ ...row(`${scopeKey(scope)}.${productKey}.${kind}`, jsonValue(value)), ...scope, productKey, kind });
      }
    }

    Object.values(flows?.overrides ?? {}).forEach((flow, i) => { if (flow) addFlow(flow, scope, i); });
    leaves(rest).forEach(({ path, value }, position) => {
      const key = pathKey(path);
      if (!db.configurationDefinitions.some((r) => r.key === key)) db.configurationDefinitions.push(row(key, { path, metadata: null, target: configurationTarget(path) }));
      db.configurationValues.push({ ...identity(`${scopeKey(scope)}.${key}`), ...scope, configurationKey: key, value, position });
    });
  }
  hostingAssociations.forEach((client) => {
    const scope = clientScope(client.id);
    db.brandingProfiles.push({ ...row(scopeKey(scope), client.branding), ...scope });
    db.supportProfiles.push({ ...row(scopeKey(scope), client.support), ...scope });
    addSettings(client.configurationDefaults, scope);
  });
  siteEntities.forEach((site) => {
    const scope = siteScope(site.id);
    if (site.brandingOverride) db.brandingProfiles.push({ ...row(scopeKey(scope), site.brandingOverride), ...scope });
    if (site.supportOverride) db.supportProfiles.push({ ...row(scopeKey(scope), site.supportOverride), ...scope });
    if (site.configurationOverrides) addSettings(site.configurationOverrides, scope);
    db.siteFeatures.push(...db.features.map((feature, position) => ({ ...identity(`${site.id}.${feature.key}`), siteKey: site.id, featureKey: feature.key, enabled: true, position })));
  });
  // Routing is executable configuration. Its declarative gates are preserved separately from rule prose.
  db.configurationDefinitions.push(row("routing.gates", { path: ["routingGates"], metadata: null }));
  db.configurationValues.push({ ...identity("global.routing.gates"), ...globalScope, configurationKey: "routing.gates", value: jsonValue(flowGateDefinitions), position: 0 });
  function policyValue(path: string[], value: unknown, scope: Scope) {
    const key = pathKey(path);
    if (!db.configurationDefinitions.some((r) => r.key === key)) db.configurationDefinitions.push(row(key, { path, metadata: null, target: configurationTarget(path) }));
    db.configurationValues.push({ ...identity(`${scopeKey(scope)}.${key}`), ...scope, configurationKey: key, value: jsonValue(value), position: 0 });
  }
  policyValue(["coveragePolicy", "categoryMaxAggregate"], categoryMaxAggregate, globalScope);
  policyValue(["coveragePolicy", "questionRequirements"], coverageQuestionRequirements, globalScope);
  for (const category of coverageCategories) policyValue(["coveragePolicy", "aggregateNotes", category.id], categoryMaxAggregateNotes[category.id] ?? null, globalScope);
  for (const [siteKey, overrides] of Object.entries(siteMaxAggregateNoteOverrides)) {
    for (const [category, note] of Object.entries(overrides ?? {})) policyValue(["coveragePolicy", "aggregateNotes", category], note, archivedSiteScope(siteKey));
  }
  function addContent(content: unknown, scope: Scope) {
    leaves(content).forEach(({ path, value }, position) => {
      const key = pathKey(path);
      if (!db.contentEntries.some((entry) => entry.key === key)) db.contentEntries.push(row(key, { path }));
      db.contentValues.push({ ...identity(`${scopeKey(scope)}.${key}`), ...scope, contentKey: key, value, position });
    });
  }
  addContent(Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key.replace(/Defaults$/, ""), value])), globalScope);
  for (const [site, content] of Object.entries(siteContentOverrides)) addContent(content, archivedSiteScope(site));
  const emailTypes = ["autosave", "receipt", "resume-magic-link", "pending-reminder", "purge-reminder", "advisor-sent-for-signature", "advisor-sent-to-applicant", "advisor-pending-reminder", "advisor-edit-request", "advisor-application-complete"];
  db.emailTemplates = emailTypes.map((key, position) => row(key, { rendererKey: key, source: "src/utils/mockEmail.ts" }, position));
  for (const key of ["footer.termsOfUseContent", "footer.privacyNoticeContent"]) {
    // A document is a structured content subtree, including all its text and sections.
    db.documentDefinitions.push(row(key, { contentKey: null, productKey: null, source: key }));
  }
  for (const product of db.products) if (product.definition.brochureUrl || db.configurationDefinitions.some((r) => r.definition.path?.join(".") === `coverages.overrides.${product.key}.brochureUrl`)) {
    db.documentDefinitions.push(row(`product.${product.key}.brochure`, { contentKey: null, productKey: product.key, source: "brochureUrl" }));
  }
  for (const site of db.sites) {
    db.siteEmailTemplates.push(...db.emailTemplates.map((template, position) => ({ ...identity(`${site.key}.${template.key}`), siteKey: site.key, emailTemplateKey: template.key, enabled: true, position })));
    db.siteDocuments.push(...db.documentDefinitions.map((document, position) => ({ ...identity(`${site.key}.${document.key}`), siteKey: site.key, documentKey: document.key, position })));
  }
  db.siteProducts = [];
  db.siteCoverages = [];
  db.siteRiders = [];
  // Compile authored defaults + overrides into explicit placement/assignment rows.
  // This deliberately does not call getEffectiveSiteConfig or any old resolver.
  for (const site of siteEntities) {
    const client = hostingAssociations.find((r) => r.id === site.hostingAssociationId)!;
    const settings = merge(client.configurationDefaults, site.configurationOverrides);
    db.sitePages.push(...pages.map((page, position) => {
      const explicit = page.id === "health-tele" ? "none" : page.id === "beneficiary" || page.id === "payment" ? settings.pages.requirements?.[page.id] : undefined;
      const requirement = explicit ?? (settings.pages.excluded?.includes(page.id) ? "none" : settings.pages.optional?.includes(page.id) ? "optional" : "required");
      return { ...identity(`${site.id}.${page.id}`), siteKey: site.id, pageKey: page.id, requirement, position };
    }));
    const enabledRiders = new Set<string>();
    for (const product of coverages) {
      const enabled = settings.coverages.enabled?.includes(product.id) ?? false;
      const timestamp = { createdAt: "2026-09-01T12:00:00.000Z", updatedAt: "2026-09-01T12:00:00.000Z" };
      db.siteProducts.push({ id: `${site.id}--${product.id}--product`, siteId: site.id, productKey: product.id, enabled, ...timestamp });
      db.siteCoverages.push({ id: `${site.id}--${product.id}`, siteId: site.id, coverageKey: product.id, enabled, ...timestamp });
      if (enabled) for (const rider of settings.coverages.overrides?.[product.id]?.riders ?? product.riders ?? []) enabledRiders.add(riderEntityKey(product.id, rider));
      const applicants = settings.coverages.overrides?.[product.id]?.applicants ?? product.applicants;
      db.siteProductApplicants.push(...applicants.map((applicantKey, position) => ({ ...identity(`${site.id}.${product.id}.${applicantKey}`), siteKey: site.id, productKey: product.id, applicantKey, position })));
    }
    db.siteRiders.push(...[...enabledRiders].map((riderKey) => ({ id: `${site.id}--${riderKey}`, siteId: site.id, riderKey, enabled: true, createdAt: "2026-09-01T12:00:00.000Z", updatedAt: "2026-09-01T12:00:00.000Z" })));
    const requirementProducts = coverages.filter(product => settings.coverages.enabled?.includes(product.id)).map(product => ({ ...product, ...settings.coverages.overrides?.[product.id] }));
    for (const [pageKey, fieldIds] of [["coverage", coverageFactFieldIds(requirementProducts)], ["eligibility", eligibilityFactFieldIds(requirementProducts)]] as const) {
      db.siteFieldConfigurations.push(...fieldIds.map((fieldKey, position) => ({ ...identity(`${site.id}.${pageKey}.${fieldKey}.requirement`), ...siteScope(site.id), pageKey, fieldKey, position: 11000 + position, include: true, hidden: null, values: {} })));
    }
    db.siteFieldConfigurations.push(...homeQuotePlacements(settings).map((placement, position) => ({ ...identity(`${site.id}.home.${placement.fieldId}.placement`), ...siteScope(site.id), pageKey: "home", fieldKey: placement.fieldId, position: 10000 + position, include: null, hidden: placement.hidden ?? null, values: {} })));
    for (const [pageKey, config] of Object.entries(settings.fields)) {
      if (!config) continue;
      const assignments = [
        ...(config.extra ?? []).map((fieldKey) => ({ fieldKey, operation: "include", include: true, hidden: null, values: {} })),
        ...Object.entries(config.overrides ?? {}).flatMap(([fieldKey, values]) => values ? [{ fieldKey, operation: "override", include: null, hidden: null, values: Object.fromEntries(Object.entries(values).filter(([key]) => key !== "id")) }] : []),
        ...(config.required ?? []).map((fieldKey) => ({ fieldKey, operation: "required", include: null, hidden: null, values: { required: true } })),
        ...(config.hidden ?? []).map((fieldKey) => ({ fieldKey, operation: "hidden", include: null, hidden: true, values: {} })),
      ];
      db.siteFieldConfigurations.push(...assignments.map(({ operation, ...r }, position) => ({ ...identity(`${site.id}.${pageKey}.${r.fieldKey}.authored.${operation}`), ...siteScope(site.id), pageKey, ...r, position: position - 10000 })));
    }
  }
  seedCanonicalCatalog(db);
  normalizePrototypeCoverage(db);
  db.urlParameters = urlParameters.map(parameter => ({ ...identity(parameter.parameter), ...libraryMetadata("urlParameters", parameter.parameter, "src/content/docs/urlParameters.ts"), parameter: parameter.parameter, behavior: parameter.newBehavior.join("\n"), status: parameter.status }));
  // Metadata assigned below; identities are preserved independently from row order.
  db.urlParameters.forEach(parameter => { const metadata = urlParameters.find(p => p.parameter === parameter.key)!; db.urlParameterValues.push(...metadata.newValues.map(value => ({ ...identity(`${parameter.key}.${value}`), ...libraryMetadata("urlParameterValues", `${parameter.key}.${value}`, "src/content/docs/urlParameters.ts"), urlParameterKey: parameter.key, value }))); });
  seedMcr(db);
  applyStep1BusinessDecisions(db);
  applyAsceBusinessDecisions(db);
  reviewStoredRules(db);
  addLibraryMetadata(db);
  // Strict JSON boundary: prototypes and undefined object members never reach storage.
  return deriveAssociationContexts(jsonValue(db) as unknown as DatabaseSchema);
}

/** Explicit Step 3 review compiler. Compatibility fixtures and live consumers stay unchanged. */
export function createReviewedMigrationDatabase(): DatabaseSchema {
  const db = createMigrationDatabase();
  applyWaepaGiAmountAdoption(db, mcrSource.cells);
  applyWaepaGiPortfolioAndPayment(db);
  applyNsoLifeAndPaymentAdoption(db, mcrSource.cells);
  applyActiveSiteNumericAdoption(db, mcrSource.cells);
  applyActiveSiteAgeAdoption(db, mcrSource.cells);
  applyScalarSiteIdentifiers(db, mcrSource.cells);
  applyWaepaGiEligibilityAdoption(db, mcrSource.cells);
  applyDisabilityBenefitAdoption(db, mcrSource.cells);
  applyDependentCoverageAdoption(db, mcrSource.cells);
  applyCseaBenefitAdoption(db);
  applyProvisionalSourceDecisions(db, mcrSource.cells);
  applyWaepaLifeAmountAdoption(db, mcrSource.cells);
  applyResidencyAdoption(db, mcrSource.cells);
  applySelectionPolicyAdoption(db);
  applyRatePresentationAdoption(db);
  // Persist the existing page-owned health questions for candidate execution.
  // The compatibility/live fixture is untouched.
  for (const [pageKey, createFields] of [["health-tele", lifeHealthFields], ["health-di-supp", disabilityHealthFields], ["health-si", simplifiedHealthFields]] as const) {
    for (const applicant of ["self", "spouse"] as const) for (const [position, definition] of createFields(applicant).entries()) {
      const fieldKey = definition.id;
      if (!db.fields.some(f => f.key === fieldKey)) db.fields.push({ ...row(fieldKey, definition, position), ...libraryMetadata("fields", fieldKey, `prototype:${pageKey}`) });
      const key = `${pageKey}.${fieldKey}`;
      if (!db.pageFields.some(f => f.key === key)) db.pageFields.push({ ...identity(key), ...libraryMetadata("pageFields", key, `prototype:${pageKey}`), pageKey, fieldKey, position: 20000 + (applicant === "spouse" ? 1000 : 0) + position });
    }
  }
  applyCoverageJourneyAdoption(db);
  applyReviewAndRateAdoption(db);
  addPrototypeCutoverFields(db);
  consolidateAmountOwnership(db);
  consolidateRiderOwnership(db);
  consolidateRiderAmountOwnership(db);
  consolidateRoutingRuleOwnership(db);
  consolidatePageParticipationOwnership(db);
  consolidateFieldDefinitionOwnership(db);
  consolidateRequiredFieldOwnership(db);
  consolidateProductAvailabilityOwnership(db);
  consolidateSiteStructureOwnership(db);
  consolidateRuleDocumentationOwnership(db);
  applyAmaActiveWorkAdoption(db);
  addRuleOwnerReferences(db);
  applyWorkEligibilityAdoption(db, mcrSource.cells);
  applyAmaCategoryEligibilityAdoption(db);
  addRulesCoverageReview(db);
  addMcrReviewDecisions(db);
  applyIsitrustResidencyAdoption(db);
  applyAtpeAssociationAdoption(db);
  applyIsitrustSportAssociationCapAdoption(db);
  applyAmaConsentAdoption(db);
  recordIsitrustPaymentDecision(db);
  applyAtpeQuestionnaireAdoption(db);
  applyWaepaContactAdoption(db);
  applyReviewAuthorizationAdoption(db);
  applyAvmaCollegeDecision(db);
  applyNsoNurseTypeAdoption(db);
  applyWaepaMemberReferenceAdoption(db);
  applyIsitrustSpouseNoticeAdoption(db);
  applyWaepaMembershipInterpretation(db);
  applySupplementalHealthReviewAdoption(db);
  applySharedConsentAdoption(db);
  applyBeneficiaryNoteAdoption(db);
  recordIsitrustStdHealthDecision(db);
  recordAvmaStdHealthDecision(db);
  applyWaepaStdUnderwritingAdoption(db);
  applyWaepaReferralAdoption(db);
  applyJurisdictionReviewNoticeAdoption(db);
  recordStandardizedPlacementDecision(db);
  recordQdStateVariationDeferral(db);
  applyIsitrustQuestionnaireAdoption(db);
  applyIsitrustTermUnderwritingAdoption(db);
  applyBeneficiaryParticipationAdoption(db);
  recordPaymentReviewDecisions(db);
  recordImportantNoticeDeferral(db);
  applyCseaPayrollAuthorizationAdoption(db);
  recordEntryUrlReviewDecisions(db);
  applyPremiumContributionStatementAdoption(db);
  applyAmaPremiumStyleAdoption(db);
  applyProfileReplacementNoticeAdoption(db);
  applyMembershipLookupAndLandingAdoption(db);
  applySharedLifeQuestionnaireAdoption(db);
  applyWaepaLifeUnderwritingAdoption(db);
  applyCombinedDisabilityQuestionnaireAdoption(db);
  applyNsoCombinedLifeQuestionnaireAdoption(db);
  recordCoverageNoticeDeferral(db);
  recordWaepaCirQuestionnaireDeferral(db);
  applyQdDisabilityAuthorizationAdoption(db);
  applyGiAndPayrollReviewAdoption(db);
  applyWaepaSpouseMembershipAdoption(db);
  recordCseaDependentBenefitInterpretation(db);
  applyAbeBenefitQuestionCleanup(db);
  applyAbeFirmSizeAdoption(db);
  applyAbeEligibilityAdoption(db);
  applyAmaProductOrderAdoption(db);
  recordWorkHoursCollectionDecision(db);
  applyTobaccoLookbackAdoption(db);
  recordCseaDependentCollectionDecision(db);
  applyAmaDependentCollectionAdoption(db);
  applyWaepaMembershipCollectionReview(db);
  applyNsoAccidentAgeAdoption(db);
  applyNsoAccidentChildAgeAdoption(db);
  recordExternalQdQuestionnaireDecision(db);
  recordSharedTobaccoOptionsDecision(db);
  applyAbeProcessingAdoption(db);
  applyAbeApprovedReviewAdoption(db);
  applyAbeFinancialQuestionnaireAdoption(db);
  applyAbeHealthQuestionnairesAdoption(db);
  applyAbeCirQuestionnaireAdoption(db);
  // Later adoption passes add catalog records after the initial review pass.
  db.rules.forEach(rule => { rule.definition.organization = organizeRule(rule.definition); });
  const reviewed = deriveAssociationContexts(jsonValue(db) as unknown as DatabaseSchema);
  for (const association of reviewed.associationEntities) {
    if (association.displayId === undefined) Object.assign(association, libraryMetadata('associationEntities', association.key, `prototype:associationEntities/${association.key}`));
  }
  return reviewed;
}
