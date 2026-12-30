import { useMemo } from 'react';
import { Stack, Tab, Tabs, Typography } from "@mui/material";
import { Navigate, useSearchParams } from "react-router-dom";
import BrowseTable from "../../../../components/docs/BrowseTable";
import ExpandableCell from "../../../../components/docs/ExpandableCell";
import { getSiteDetailsPageLabel } from "../../../../config/resolvers/resolveClientPages";
import { errorMessages } from "../../../../content/docs/errorMessages";
import { fieldValidationChecks } from "../../../../utils/fieldValidation";
import type { PageId } from "../../../../types";
import LibraryLink from "../shared/LibraryLink";
import { isSharedValidationPage } from '../libraryViewScope';
import { useLibraryCatalog } from "../shared/LibraryCatalogContext";
import { storedFieldRows, storedFieldVisibility, storedLibraryRows } from "../shared/storedLibraryModel";
import { fieldSurfaceRows, type FieldSurfaceRow } from "../fields/fieldSurfaceRows";
import RecoveryStatesLibrary from "./RecoveryStatesLibrary";
import { requirementFieldValidationTriggers, requirementPageValidations, requirementValidationMessage, requirementValidationPreview, requirementWorkflowValidations } from '../../../../domain/requirementValidations';
import { effectiveMembershipQuestion } from '../fields/membershipInspection';
import { buildPrototypeAssociationContext } from '../../../../domain/prototypeAssociationProjection';
import { requirementText } from '../../../../domain/requirementContent';
import { noAvailableCoverageMessage } from '../../../../domain/coverageRuntime';
import { buildPrototypeClient } from '../../../../domain/prototypeConfigurationProjection';
import { entryValidationSettings, isEntryEligibilityPage } from '../shared/entryEligibilityRequirements';
import memberVerification from '../../../../../requirements/global/rules/applicability/member-verification.json';
import verificationAddress from '../../../../../requirements/global/rules/applicability/verification-address.json';
import eligibilityMapping from '../../../../../requirements/global/rules/applicability/eligibility.json';
import { isCoverageQuoteValidationPage } from '../shared/coverageQuoteRequirements';
import { isApplicationDetailPage, profileCarrierParticipants, profileDisabilityCapacityKey } from '../shared/applicationDetailRequirements';
import { applicationDetailFieldContext, isProfileCarrierField, profileCarrierValidationRows } from './applicationDetailValidationRows';
import { coverageQuotePageValidationRows, sharedEligibilityCheckIds, sharedReviewCoverageCheckIds } from './coverageQuoteValidationRows';
import { isSubmissionValidationPage, reviewPolicyAssignment, reviewPresentationKey, signingPreviewPath, submissionPageLabels } from '../shared/submissionRequirements';
import { reviewFieldValidationRows } from './reviewValidationRows';
import { effectiveHealthPages, healthDetailLimitKey, healthPageLabel, healthValidationKey, isHealthPage, isHealthValidationPage } from '../shared/healthRequirements';
import { healthFieldValidationRows, healthPageValidationRows } from './healthValidationRows';
import { homeQuoteFieldIds, getQuoteQuestionFieldIds, quoteEntryFieldIds } from '../../../../config/fields/homeQuoteFields';
import { resolveCompiledPrototypeLibrary } from '../../../../domain/prototypeLibrary';
import { quoteEligibilityPresentation } from '../../../../app/sections/ConfiguredEligibilityFields';
import type { FormTemplate } from '../../../../config/template/resolveTemplate';
import { isWorkflowValidationPage, workflowValidationViews } from '../shared/workflowLibrary';
import { humanize } from '../shared/libraryRecordColumns';
import { expressLibraryPage } from '../../../../domain/libraryProjectState';
import { collectionRequirements, isCollectionPage, type CollectionPage } from '../shared/collectionRequirements';
import { compileLibraryCatalog, type LibraryCatalog } from '../../../../services/libraryCatalogService';
import { resolveCompiledEffectiveSite, type EffectiveSite } from '../../../../domain/effectiveSite';
import { resolveFieldDefinitionOwnership, resolveSharedFieldDefinition } from '../../../../domain/fieldDefinitionOwnership';
import { BENEFICIARY_INFO_OPT_IN_FIELD_ID } from '../../../../config/fields/beneficiaryFields';
import { PAYMENT_INFO_OPT_IN_FIELD_ID } from '../../../../config/fields/paymentFields';
import { freshStartSource } from '../../../../domain/freshStartCatalog';
import libraryLabels from '../../../../../requirements/global/admin/library.json';

const { pages: pageDefinitions, pageDefaults } = freshStartSource();
const { pageRequirements } = libraryLabels;
const approvalScope = { projectState: 'All', libraryTemplate: 'express' };
const currentDefinitionScope = { projectState: 'Current', libraryTemplate: 'all' };
const collectionFieldSurfaces = {
  payment: [
    { key: 'paymentControls', when: 'When the eligible product or shared election shows this control', fields: 'visible' },
    { key: 'paymentBank', when: 'When an active product uses Bank account', fields: 'visible' },
  ],
  beneficiary: [
    { key: 'beneficiaryControls', when: 'When collection is optional', fields: 'visible' },
    { key: 'beneficiaryIndividual', when: 'When an individual record participates', fields: 'record' },
    { key: 'beneficiaryTrust', when: 'When a trust record participates', fields: 'record' },
  ],
};

function validationSurfaceFields(data: LibraryCatalog['data'], site: EffectiveSite | undefined, page: PageId, key: string) {
  if (site?.fieldSurfaces?.[key]) return site.fieldSurfaces[key].mapping.fields;
  const ownership = resolveFieldDefinitionOwnership(data);
  return pageDefinitions[page].surfaces![key].definition!.fields.map(({ fieldKey }) =>
    resolveSharedFieldDefinition(data.fields.find(field => field.key === fieldKey)!, data.validationRules, ownership).definition);
}

const verificationSurfaces = [
  { key: 'verificationAddress', trigger: verificationAddress.validations[0].trigger, when: 'When the effective TPA mode requires a residential address before verification' },
  { key: 'verificationControls', trigger: memberVerification.validations[0].trigger, when: 'When an active member in the verification branch chooses a method' },
  { key: 'verificationQuestions', trigger: memberVerification.validations[1].trigger, when: 'When the member chooses security questions' },
];
const verificationFields = new Set(verificationSurfaces.flatMap(({ key }) =>
  pageDefinitions.eligibility.surfaces![key].definition!.fields.map(field => field.fieldKey)));
const isVerificationPlacement = (page: string, field: string) => page === 'eligibility' && verificationFields.has(field);
const coverageElectionControls = new Set(['coverageControls', 'coverageSpouseControls', 'coverageChildControls'].flatMap(key =>
  pageDefinitions.coverage.surfaces![key].definition!.fields.map(field => field.fieldKey)));
const isCoverageElectionControl = (page: string, field: string) => page === 'coverage' && coverageElectionControls.has(field);

function verificationFieldValidationRows(data: LibraryCatalog['data'], site: EffectiveSite | undefined): ValidationRow[] {
  return verificationSurfaces.flatMap(({ key, trigger, when }) =>
    validationSurfaceFields(data, site, 'eligibility', key).flatMap(field => fieldValidationChecks(field).map((check, index) => ({
      id: `field-validation:eligibility:${key}:${field.id}:${index}`, page: 'eligibility', field: field.id, label: field.label,
      level: 'Field', rule: check.rule, message: check.message, when, required: !!field.required, triggers: [trigger],
    }))));
}

function collectionFieldValidationRows(data: LibraryCatalog['data'], site: EffectiveSite | undefined, page: CollectionPage): ValidationRow[] {
  const bindings = collectionRequirements[page].mapping.validations.filter(binding => binding.validation === 'field-definition-checks');
  return collectionFieldSurfaces[page].flatMap(({ key, when, fields: fieldUse }) => {
    const triggers = bindings.filter(binding => fieldUse === 'record' || binding.trigger === 'next').map(binding => binding.trigger);
    const fields = validationSurfaceFields(data, site, page, key);
    return fields.filter(field => key !== 'beneficiaryControls' || field.id === BENEFICIARY_INFO_OPT_IN_FIELD_ID)
      .flatMap(field => fieldValidationChecks(field).map((check, index) => ({
        id: `field-validation:${page}:${key}:${field.id}:${index}`, page, field: field.id, label: field.label,
        level: 'Field', rule: check.rule, message: check.message, required: !!field.required, triggers,
        expressPostApproval: true,
        when: field.id === PAYMENT_INFO_OPT_IN_FIELD_ID ? 'When collection is optional' : when,
      })));
  });
}

export type ValidationRow = { id: string; page: string; pages?: string[]; pageLabel?: string; templates?: FormTemplate[]; field: string | null; fieldAliases?: string[]; label: string; level: string; rule: string; message: string; when: string; required: boolean | null; requiredLabel?: string; expressPostApproval?: boolean; triggers?: string[]; configurationPath?: string };

const workflowFieldConditions: Record<string, string> = {
  'advisor-email': 'When Advisor Login is in Start mode',
  'advisor-phone': 'When Advisor Login is in Start mode',
  'advisor-code': 'When Advisor Login is in Start mode',
  'applicant-email': 'When Advisor Login is in Continue mode',
  'resume-email': 'Applicant email for applicant recovery, or advisor email after advisor lookup',
  'resume-phone': 'When Resume collects the advisor’s own email and phone after applicant lookup',
  'resume-delivery-method': 'When choosing Text or Call during verification',
  'resume-security-code': 'When the current phone code can be submitted',
};

const workflowChecks = [
  { page: 'form-route-page', component: 'form-route-page' },
  { page: 'resume-workflow', component: 'resume' },
].flatMap(({ page, component }) => requirementWorkflowValidations(component).map(check => ({
  id: `requirements:workflow:${component}:${check.id}`, page, field: null, label: 'Shared workflow',
  level: 'Page', rule: check.name, message: check.message ? requirementValidationMessage(check.id) : '—',
  when: check.statement, required: null, triggers: check.triggers,
}))) satisfies ValidationRow[];

export function requirementsFieldValidationRows(usages: FieldSurfaceRow[]): ValidationRow[] {
  return usages.filter(usage => usage.source === "requirements-json").flatMap(usage =>
    usage.pages.filter(page => !isCollectionPage(page) && !isApplicationDetailPage(page) && !isHealthPage(page) && !isSubmissionValidationPage(page) && page !== 'home' && !isWorkflowValidationPage(page) &&
      !isVerificationPlacement(page, usage.field.id) && !isCoverageElectionControl(page, usage.field.id)).flatMap(page => fieldValidationChecks(usage.field).map((check, index) => ({
      id: `requirements:${usage.surface}:${page}:${usage.field.id}:${index}`,
      page, field: usage.definitionKey ?? usage.field.id, label: usage.field.label,
      level: "Field", rule: check.rule, message: check.message,
      when: `When ${usage.surface} displays this field`, required: !!usage.field.required,
    }))));
}
export default function ValidationLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const [search, setSearch] = useSearchParams();
  const requested = search.get('view');
  const pageTarget = search.get('pages');
  const detailTarget = pageTarget && isApplicationDetailPage(pageTarget) ? pageTarget : undefined;
  const healthTarget = pageTarget && isHealthValidationPage(pageTarget) ? pageTarget : undefined;
  const submissionTarget = pageTarget && isSubmissionValidationPage(pageTarget) ? pageTarget : undefined;
  const workflowOnly = submissionTarget === 'docusign' || submissionTarget === 'receipt';
  const view = detailTarget === 'contact' ? 'fields' : workflowOnly ? 'pages'
    : requested === 'states' && !detailTarget && !healthTarget && !submissionTarget || requested === 'fields' || requested === 'pages' ? requested : search.has('q') ? 'fields' : 'pages';
  const collectionTarget = pageTarget && isCollectionPage(pageTarget) ? pageTarget : undefined;
  const collection = collectionTarget ? collectionRequirements[collectionTarget] : undefined;
  const coverageTarget = pageTarget && isCoverageQuoteValidationPage(pageTarget) ? pageTarget : undefined;
  const entryTarget = pageTarget && isEntryEligibilityPage(pageTarget) ? pageTarget : undefined;
  const workflow = pageTarget && isWorkflowValidationPage(pageTarget) ? workflowValidationViews[pageTarget] : undefined;
  const compiled = useMemo(() => compileLibraryCatalog(catalog, siteKey), [catalog, siteKey]);
  const site = useMemo(() => siteKey === 'all' ? undefined : resolveCompiledEffectiveSite(compiled.data, siteKey), [compiled, siteKey]);
  const reviewOpening = site && reviewPolicyAssignment(compiled.data, site).policy?.consent?.otherOpening;
  const mode = collectionTarget ? site?.configuration.pages.find(page => page.key === collectionTarget)?.requirement
    ?? pageDefaults.pages[collectionTarget].requirement : undefined;
  const showQuoteFields = view === 'fields' && (!pageTarget || coverageTarget === 'quote' || coverageTarget === 'home' || coverageTarget === 'coverage-quote');
  const showDetailFields = view === 'fields' && (!pageTarget || !!detailTarget);
  const showHealth = view !== 'states' && (!pageTarget || !!healthTarget);
  const showFieldLibrary = showDetailFields || showQuoteFields || showHealth || view === 'pages' && (!pageTarget || pageTarget === 'profile' || pageTarget === 'eligibility');
  const fieldLibrary = useMemo(() => showFieldLibrary && site
    ? resolveCompiledPrototypeLibrary(compiled.data, siteKey, catalog.revision) : undefined, [catalog.revision, compiled, showFieldLibrary, site, siteKey]);
  const profileCarriers = profileCarrierParticipants(fieldLibrary);
  const profileCarrierActive = profileCarriers.length > 0;
  const profileCollectionLabels = fieldLibrary ? [...new Set(profileCarriers.map(({ key }) => fieldLibrary.fieldCollections[key].label))] : [];
  const healthPages = useMemo(() => showHealth ? effectiveHealthPages(fieldLibrary) : new Set<string>(), [showHealth, fieldLibrary]);
  const fields = storedFieldRows(catalog, siteKey);
  const referenced = new Set(fields.flatMap(field => field.placements.map(placement => `${placement.page}:${field.key}`)));
  const usageConditions = new Map<string, string>();
  const usages = fieldSurfaceRows(catalog, siteKey);
  // Questionnaire, collection and tool references reuse saved definitions even
  // when they have no flat page_fields relationship.
  for (const usage of usages) {
    if (usage.source === "requirements-json") continue;
    if (!usage.definitionKey) continue;
    const saved = catalog.data.fields.find(field => field.key === usage.definitionKey);
    if (!saved) continue;
    for (const page of usage.pages) {
      const identity = `${page}:${saved.key}`;
      if (referenced.has(identity)) continue;
      referenced.add(identity);
      fields.push({ ...saved, definition: { ...usage.field, id: saved.key }, placements: [{ page, section: usage.surface, order: 0, collection: "" }] });
      usageConditions.set(identity, `When ${usage.surface} displays this field`);
    }
  }
  const pages = storedLibraryRows(catalog, "pages", siteKey).map(row => String(row.key));
  for (const page of Object.keys(collectionRequirements)) if (!pages.includes(page)) pages.push(page);
  const membershipDefinition = fields.find(field => field.key === 'membership' && field.placements.some(placement => placement.page === 'membership'))?.definition;
  const membershipQuestion = membershipDefinition && site && (!pageTarget || pageTarget === 'membership')
    ? effectiveMembershipQuestion(membershipDefinition, site, buildPrototypeAssociationContext(compiled.data, site.siteKey))
    : membershipDefinition;
  const rows: ValidationRow[] = fields.flatMap(field => field.placements.filter(placement => !isCollectionPage(placement.page) && placement.page !== 'home' &&
    !isVerificationPlacement(placement.page, field.key) && !isCoverageElectionControl(placement.page, field.key) &&
    !isProfileCarrierField(placement.page, field.key) && !isHealthPage(placement.page) && !isSubmissionValidationPage(placement.page)).flatMap(placement => {
    const workflowField = isWorkflowValidationPage(placement.page);
    const detailPage = isApplicationDetailPage(placement.page) ? placement.page : undefined;
    if (detailPage && !showDetailFields) return [];
    const detail = detailPage && applicationDetailFieldContext(detailPage, field.definition, placement.section, fieldLibrary);
    if (detailPage && !detail) return [];
    const child = placement.page === 'eligibility' && field.key.startsWith('child-');
    const component = placement.page === 'advisor-login' ? 'advisor-login' : 'resume';
    const definition = placement.page === 'membership' && field.key === 'membership' && membershipQuestion
      ? membershipQuestion : detail ? detail.field : field.definition;
    const visibility = usageConditions.get(`${placement.page}:${field.key}`) ?? storedFieldVisibility(catalog, field, fields);
    return fieldValidationChecks(definition).map((check, index) => ({
      id: `${placement.page}:${field.key}:${index}`, page: placement.page, field: field.key, label: definition.label,
      pages: placement.page === 'coverage' ? ['coverage', 'coverage-quote'] : undefined,
      pageLabel: detail ? detail.label : undefined,
      level: 'Field', rule: check.rule, message: check.message, required: !!definition.required,
      requiredLabel: detailPage === 'profile' && definition.required && definition.optionalForProducts?.length ? 'By election' : undefined,
      triggers: workflowField ? requirementFieldValidationTriggers(component, field.key)
        : child ? [eligibilityMapping.validations.find(binding => binding.validation === 'field-definition-checks')!.trigger, 'next']
          : detailPage || isEntryEligibilityPage(placement.page) ? ['next']
            : placement.page === 'coverage' ? ['reveal-products', 'next'] : undefined,
      when: (workflowField ? workflowFieldConditions[field.key] : undefined) ??
        (detail ? [detail.when, visibility === 'When this page is shown' ? '' : visibility].filter(Boolean).join(' · ') : visibility),
    }));
  }));
  rows.push(...requirementsFieldValidationRows(usages));
  if (view === 'fields' && (!pageTarget || submissionTarget === 'review')) rows.push(...reviewFieldValidationRows(compiled.data, site));
  if (showHealth && healthTarget !== 'health-qd') {
    rows.push(...view === 'fields' ? healthFieldValidationRows(compiled.data, healthPages, fieldLibrary) : healthPageValidationRows(healthPages, fieldLibrary));
  }
  if (showQuoteFields) {
    const surface = validationSurfaceFields(compiled.data, site, 'home', 'quoteInputs');
    const drawerQuestionFields = new Set<string>(homeQuoteFieldIds.filter(id => !quoteEntryFieldIds.has(id)));
    const quoteQuestions = fieldLibrary
      ? new Set<string>(getQuoteQuestionFieldIds(fieldLibrary.client, [...new Set(fieldLibrary.products.map(product => product.categoryId))], fieldLibrary))
      : new Set<string>(homeQuoteFieldIds);
    const quoteEntry = fieldLibrary ? quoteEligibilityPresentation(fieldLibrary).fields : surface;
    for (const { area, uses, fields, triggers, when } of [
      { area: 'Quote entry', uses: ['home', 'quote'], fields: quoteEntry.filter(field => quoteEntryFieldIds.has(field.id)),
        triggers: ['Home · Get quote', 'Standalone drawer · Apply'], when: 'Home collects eligibility before opening Quote. The reusable standalone drawer example collects the same fields and checks them on Apply.' },
      { area: 'Quote drawer', uses: ['quote'], fields: surface.filter(field => drawerQuestionFields.has(field.id) && quoteQuestions.has(field.id)),
        triggers: ['see-quote', 'apply'], when: 'When a selected category asks the question and its field is applicable' },
    ]) {
      rows.push(...fields.flatMap(field => fieldValidationChecks(field).map((check, index): ValidationRow => ({
        id: `field-validation:${area}:${field.id}:${index}`, page: 'quote', pages: ['coverage-quote', ...uses], pageLabel: area,
        field: field.id, label: field.label, level: 'Field', required: !!field.required,
        when, triggers, rule: check.rule, message: check.message, templates: ['multi', 'express'],
      }))));
    }
  }
  if (showDetailFields && pageTarget !== 'contact') rows.push(...profileCarrierValidationRows(compiled.data, fieldLibrary));
  if (pages.includes('eligibility')) rows.push(...verificationFieldValidationRows(compiled.data, site));
  rows.push(...pages.filter(isCollectionPage).flatMap(page => collectionFieldValidationRows(compiled.data, site, page)));
  const missingBeneficiary = site?.configuration.content.find(row => row.key === 'beneficiary.missingBeneficiaryError')?.value;
  const availabilityMessage = useMemo(() => view === 'pages' && site && (!pageTarget || pageTarget === 'eligibility' || !!coverageTarget)
    ? noAvailableCoverageMessage(buildPrototypeClient(compiled.data, site).client)
    : requirementValidationMessage('eligibility-available-coverage', { contact: 'the effective Site’s support contacts' }),
  [compiled, coverageTarget, pageTarget, site, view]);
  const authoredPageRows: ValidationRow[] = pages.filter(page => page !== 'coverage' && !isHealthPage(page)).flatMap(page =>
    requirementPageValidations(page, isCollectionPage(page) || isEntryEligibilityPage(page) || isApplicationDetailPage(page) || isSubmissionValidationPage(page) ? 'binding' : 'definition')
    .filter(definition => (page !== 'eligibility' || !sharedEligibilityCheckIds.has(definition.id)) &&
      (page !== 'review' || !sharedReviewCoverageCheckIds.has(definition.id)) &&
      (definition.id !== 'review-applicant-type' || !site || !!reviewOpening) &&
      (page !== 'profile' || definition.id !== 'repeated-entry-values' && (profileCarrierActive || definition.id !== 'profile-disability-record-required'))).map(definition => ({
    id: `requirements:page:${page}:${definition.id}`, page, field: null, label: 'Page', level: 'Page',
    pages: definition.id === 'repeated-entry-values' && profileCarrierActive ? ['eligibility', 'profile'] : undefined,
    pageLabel: definition.id === 'repeated-entry-values' && profileCarrierActive ? 'Eligibility / Profile'
      : isSubmissionValidationPage(page) ? submissionPageLabels[page] : undefined,
    rule: definition.name,
    message: definition.id === 'beneficiary-required-records' && typeof missingBeneficiary === 'string'
      ? missingBeneficiary : definition.id === 'membership-configured-disqualification' ? 'From the effective Membership answer restrictions.'
        : definition.id === 'repeated-entry-values' && detailTarget === 'profile'
          ? (profileCollectionLabels.length ? profileCollectionLabels : [requirementText('profile.disability.company')])
            .map(label => requirementValidationMessage(definition.id, { label })).join('\n')
        : definition.id === 'membership-association-required'
            ? [requirementText('membership.association.link-missing'), requirementText('membership.association.link-invalid'),
              requirementValidationMessage(definition.id)].join('\n')
            : definition.message ? requirementValidationPreview(definition.id) : 'Determined by the effective product policy.',
    when: definition.id === 'review-applicant-type' && reviewOpening
      ? `${definition.statement} Effective field · ${humanize(reviewOpening.fieldId)}. Accepted answers · ${reviewOpening.acceptedAnswers.map(humanize).join(', ')}.`
      : definition.statement, required: null,
    triggers: definition.id === 'repeated-entry-values' && profileCarrierActive ? ['Eligibility · Next', 'Profile · Next'] : definition.triggers, expressPostApproval: isCollectionPage(page),
    configurationPath: isEntryEligibilityPage(page) ? entryValidationSettings[definition.id] : undefined,
  })));
  rows.push(...authoredPageRows, ...workflowChecks, ...coverageQuotePageValidationRows(availabilityMessage, site?.configuration.content));
  pages.unshift('form-route-page', 'resume-workflow', 'coverage-quote', 'quote', healthValidationKey);
  const authoredPages = new Set(authoredPageRows.map(row => row.page));
  for (const [index, entry] of errorMessages.entries()) {
    if (entry.level === "Page" && !authoredPages.has(entry.page) && (entry.page === "global" || pages.includes(entry.page))) rows.push({ id: `page-validation:${index}`, page: entry.page, field: null, label: "Page", level: "Page", rule: entry.trigger, message: entry.message, when: entry.trigger, required: null });
  }
  const orderedPage = view === 'pages' && (submissionTarget || pageTarget === 'eligibility' || pageTarget === 'profile') ? pageTarget : undefined;
  const pageOrder = orderedPage ? new Map(requirementPageValidations(orderedPage, 'binding').map((check, index) => [check.id, index])) : undefined;
  const position = (row: ValidationRow) => pageOrder?.get(row.id.split(':').at(-1)!) ?? (row.page === 'global' ? -1 : pages.indexOf(row.page));
  rows.sort((a, b) => position(a) - position(b));
  const pageLabel = (page: string) => page === "global" ? "All pages" : getSiteDetailsPageLabel(page as PageId);
  if (view === 'pages' && pageTarget && ['resume', 'resume-method', 'resume-code'].includes(pageTarget)) {
    const target = new URLSearchParams({ site: siteKey, view: 'pages', pages: 'resume-workflow', table: 'validation' });
    return <Navigate replace to={`?${target}`} />;
  }
  return <Stack spacing={2}>
    <Tabs value={view} aria-label="Validation types" variant="scrollable" scrollButtons="auto" onChange={(_, next: string) => {
      if (!collectionTarget && !workflow && !entryTarget && !coverageTarget && !detailTarget && !healthTarget && !submissionTarget) { setSearch({ ...Object.fromEntries(search), site: siteKey, view: next }); return; }
      const page = collectionTarget ?? entryTarget ?? detailTarget ?? healthTarget ?? submissionTarget ?? (coverageTarget === 'coverage-quote' && next === 'fields' ? 'coverage' : coverageTarget) ?? (pageTarget === 'resume-workflow' && next === 'fields' ? 'resume' :
        pageTarget === 'form-route-page' && next === 'fields' ? undefined :
        pageTarget === 'advisor-login' && next === 'pages' ? 'form-route-page' : pageTarget);
      setSearch({ site: siteKey, view: next, ...(next === 'states' || !page ? {} : { pages: page, table: 'validation' }) });
    }}>{detailTarget !== 'contact' && <Tab value="pages" label={workflowOnly ? 'Workflow checks' : 'Page errors'} />}
      {!workflowOnly && <Tab value="fields" label="Field errors" />}{!detailTarget && !healthTarget && !submissionTarget && <Tab value="states" label="States" />}</Tabs>
    {view === 'states' ? <RecoveryStatesLibrary /> : <>
    {collection && <Stack spacing={0.5}>
      <Typography component="h3" variant="subtitle1">{collection.name} validations</Typography>
      <Typography variant="body2">{site ? 'Effective Site' : 'Global'} collection mode · {pageRequirements[mode as keyof typeof pageRequirements]}</Typography>
      <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
        <LibraryLink domain="rules" filters={{ view: collection.view }}>Ordered {collection.name} rules</LibraryLink>
        <LibraryLink domain="configurations" filters={{ view: 'portal', q: `pages.requirements.${collectionTarget}` }}>Collection configuration</LibraryLink>
        <LibraryLink domain="validation" filters={{ view }}>Browse all validations</LibraryLink>
      </Stack>
    </Stack>}
    {coverageTarget && <Stack spacing={0.5}>
      <Typography component="h3" variant="subtitle1">Coverage and Quote checks</Typography>
      <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
        <LibraryLink domain="rules" filters={{ view: 'coverage-quote' }}>Ordered paths and effective Site values</LibraryLink>
        <LibraryLink domain="validation" filters={{ view: 'pages', pages: 'coverage-quote' }}>Shared and branch-specific checks</LibraryLink>
        <LibraryLink domain="validation" filters={{ view: 'fields', pages: 'coverage' }}>Coverage fields</LibraryLink>
        <LibraryLink domain="validation" filters={{ view: 'fields', pages: 'home' }}>Home Quote fields</LibraryLink>
        <LibraryLink domain="validation" filters={{ view: 'fields', pages: 'quote' }}>Quote drawer fields</LibraryLink>
      </Stack>
    </Stack>}
    {detailTarget && <Stack spacing={0.5}>
      <Typography component="h3" variant="subtitle1">{humanize(detailTarget)} validations</Typography>
      {detailTarget === 'profile' && fieldLibrary && !profileCarriers.length &&
        <Typography variant="body2">The carrier collection is inactive on this Site.</Typography>}
      <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
        <LibraryLink domain="rules" filters={{ view: 'application-details' }}>Ordered {humanize(detailTarget)} rules and Site values</LibraryLink>
        {detailTarget === 'profile' && <LibraryLink domain="configurations" filters={{ view: 'portal', q: profileDisabilityCapacityKey }}>Carrier collection settings</LibraryLink>}
        <LibraryLink domain="validation" filters={{ view }}>Browse all validations</LibraryLink>
      </Stack>
    </Stack>}
    {healthTarget && <Stack spacing={0.5}>
      <Typography component="h3" variant="subtitle1">{healthTarget === healthValidationKey ? 'Portal Health checks' : `${healthPageLabel(healthTarget)} checks`}</Typography>
      {healthTarget === 'health-qd' && <Typography variant="body2">The provider owns QuickDecision questionnaire validation. The prototype uses a local screen sequence and the shared save and transition.</Typography>}
      {healthTarget !== healthValidationKey && fieldLibrary && !healthPages.has(healthTarget) &&
        <Typography variant="body2">This Site has no active route to this Health page.</Typography>}
      {view === 'fields' && healthTarget !== 'health-qd' && <Typography variant="body2">
        Field messages appear on the visible controls and in the detail editor. Next rechecks saved values and identifies the source question for invalid default details.
      </Typography>}
      <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
        <LibraryLink domain="rules" filters={{ view: 'health-underwriting' }}>Ordered Health and Underwriting rules and Site values</LibraryLink>
        <LibraryLink domain="validation" filters={{ view, pages: healthValidationKey }}>Shared portal Health checks</LibraryLink>
        {view === 'fields' && <LibraryLink domain="validation" filters={{ view: 'pages', pages: healthTarget }}>Saved-answer checks on Next</LibraryLink>}
        <LibraryLink domain="configurations" filters={{ view: 'portal', q: healthDetailLimitKey }}>Default detail collection settings</LibraryLink>
        <LibraryLink domain="validation" filters={{ view }}>Browse all validations</LibraryLink>
      </Stack>
    </Stack>}
    {submissionTarget && <Stack spacing={0.5}>
      <Typography component="h3" variant="subtitle1">{submissionPageLabels[submissionTarget]} {workflowOnly ? 'workflow checks' : 'validations'}</Typography>
      <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
        <LibraryLink domain="rules" filters={{ view: 'submission' }}>Ordered Review through Receipt paths</LibraryLink>
        {submissionTarget === 'review' && <>
          <LibraryLink domain="validation" filters={{ view: 'pages', pages: 'review' }}>Coverage and legal checks on Review Next</LibraryLink>
          <LibraryLink domain="validation" filters={{ view: 'fields', pages: 'review' }}>Acknowledgement and legal fields</LibraryLink>
          <LibraryLink domain="configurations" filters={{ view: 'portal', q: reviewPresentationKey }}>Legal presentation settings</LibraryLink>
        </>}
        {submissionTarget === 'docusign' && <>
          <LibraryLink domain="rules" filters={{ q: 'signing-evidence-integrity' }}>Provider signing evidence requirement</LibraryLink>
          <LibraryLink domain="configurations" filters={{ view: 'portal', q: signingPreviewPath }}>Signing screen configuration</LibraryLink>
        </>}
        {submissionTarget === 'receipt' && <LibraryLink domain="content" filters={{ usedInPage: 'receipt' }}>Receipt content and Site values</LibraryLink>}
        <LibraryLink domain="validation" filters={{ view }}>Browse all validations</LibraryLink>
      </Stack>
    </Stack>}
    {entryTarget && <Stack spacing={0.5}>
      <Typography component="h3" variant="subtitle1">{getSiteDetailsPageLabel(entryTarget as PageId)} checks</Typography>
      <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
        <LibraryLink domain="rules" filters={{ view: 'entry-eligibility' }}>Ordered paths and effective Site values</LibraryLink>
        <LibraryLink domain="configurations" filters={{ view: 'applicants' }}>Applicant configuration</LibraryLink>
        <LibraryLink domain="validation" filters={{ view }}>Browse all validations</LibraryLink>
      </Stack>
    </Stack>}
    {workflow && <Stack spacing={0.5}>
      <Typography component="h3" variant="subtitle1">{workflow.label} checks</Typography>
      <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
        <LibraryLink domain="rules" filters={{ view: workflow.view }}>Ordered {workflow.view === 'resume' ? 'Resume' : workflow.view === 'start-new' ? 'Start new application' : 'form transition'} rules</LibraryLink>
        <LibraryLink domain="validation" filters={{ view }}>Browse all validations</LibraryLink>
      </Stack>
    </Stack>}
    <Typography variant="body2" color="text.secondary">{workflowOnly
      ? 'These checks show the trigger and feedback used by the application workflow.'
      : 'Field checks use the same validation definitions as the form. Page rules include their trigger and displayed error message.'}</Typography>
    <BrowseTable label="Validation" tableName="validation" hiddenColumns={["displayId"]} rows={rows.filter(row => row.level === (view === 'fields' ? 'Field' : 'Page'))} rowKey={row => row.id} columns={[
      { id: "pages", label: "Page", width: 180, value: row => row.pageLabel ?? row.page, filter: true, filterValues: row => row.pages ?? [row.page], render: row => {
        if (row.page === "global") return "All pages";
        if (row.page === 'coverage-quote' || row.page === 'quote' || row.page === healthValidationKey) {
          return <LibraryLink domain="rules" filters={{ view: row.page === healthValidationKey ? healthValidationKey : 'coverage-quote' }}>{row.pageLabel ?? 'Quote drawer'}</LibraryLink>;
        }
        if (row.page === 'form-route-page' || row.page === 'resume-workflow') {
          const path = workflowValidationViews[row.page];
          return <LibraryLink domain="rules" filters={{ view: path.view }}>{path.label}</LibraryLink>;
        }
        const deferred = row.expressPostApproval && expressLibraryPage(row.page, { state: 'All', template: 'express' });
        return deferred
          ? <Stack spacing={0.5}>
            <LibraryLink domain="pages" filters={{ q: row.page, projectState: 'All', libraryTemplate: 'all' }}>{pageLabel(row.page)} intake</LibraryLink>
            <LibraryLink domain="pages" filters={{ ...approvalScope, q: deferred.id, table: 'express-records' }}>{deferred.name}</LibraryLink>
          </Stack>
          : <LibraryLink domain="pages" filters={{
            q: detailTarget ?? row.page,
            ...(isSharedValidationPage(row.page) ? currentDefinitionScope : {}),
          }}>{row.pageLabel ?? pageLabel(row.page)}</LibraryLink>;
      } },
      { id: "field", label: "Field", width: 240, value: row => [row.label, row.field, ...(row.fieldAliases ?? [])].filter(Boolean).join(' '), render: row => row.field ? <><LibraryLink domain="fields" filters={{
        pages: row.page === 'quote' ? 'home' : row.page === healthValidationKey ? (healthTarget && isHealthPage(healthTarget) ? healthTarget : row.pages?.find(isHealthPage) ?? row.page) : row.page,
        q: row.fieldAliases?.find(alias => search.get('q') === alias) ?? row.field,
        ...(isSharedValidationPage(row.page) ? currentDefinitionScope : {}),
      }}>{row.label}</LibraryLink><Typography variant="caption" display="block" color="text.secondary">{row.field}</Typography></> : row.label },
      { id: "level", label: "Applies to", width: 120, value: row => row.level, filter: true, tag: true },
      { id: "required", label: "Required", width: 110, value: row => row.requiredLabel ?? (row.required === null ? "—" : row.required ? "Yes" : "No"), filter: true, tag: true },
      { id: "rule", label: "Validation rule", width: 300, value: row => row.rule,
        render: row => row.configurationPath ? <Stack spacing={0.5}>
          <Typography variant="body2">{row.rule}</Typography>
          {detailTarget === 'profile' && row.id.endsWith(':repeated-entry-values')
            ? <LibraryLink domain="configurations" filters={{ view: 'portal', q: profileDisabilityCapacityKey }}>Profile carrier collection values</LibraryLink>
            : <LibraryLink domain="configurations" filters={{ view: 'applicants', q: row.configurationPath }}>Configuration values</LibraryLink>}
        </Stack> : row.rule },
      { id: "message", label: healthTarget && view === 'fields' ? 'Field or dialog message' : 'Error message', width: 340, value: row => row.message, render: row => <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>{row.message}</Typography> },
      { id: 'trigger', label: 'Trigger', width: 130, filter: true,
        value: (row: ValidationRow) => row.triggers?.map(humanize).join(', ') || '—',
        filterValues: (row: ValidationRow) => row.triggers?.map(humanize) ?? [] },
      { id: "when", label: "When it applies", width: 320, value: row => row.when, render: row => {
        const [first, ...remaining] = row.when.split('\n');
        if ((row.page === healthValidationKey || row.page === 'review') && remaining.length) return <ExpandableCell label={`Show ${remaining.length} more uses`}
          details={<Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>{remaining.join('\n')}</Typography>}>
          <Typography variant="body2">{first}</Typography>
        </ExpandableCell>;
        return <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>{row.when}</Typography>;
      } },
    ]} />
    </>}
  </Stack>;
}
