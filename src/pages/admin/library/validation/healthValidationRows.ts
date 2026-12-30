import { defaultHealthQuestionIds, effectiveHealthFollowUps } from '../../../../config/fields/healthPageFields';
import { isHealthQuestionnairePolicy } from '../../../../domain/configuredHealthQuestionnaire';
import { resolveFieldDefinitionOwnership, resolveSharedFieldDefinition } from '../../../../domain/fieldDefinitionOwnership';
import type { FieldDefinition } from '../../../../domain/fields';
import type { PrototypeLibrary } from '../../../../domain/prototypeLibrary';
import { requirementPageValidations, requirementValidationPreview } from '../../../../domain/requirementValidations';
import type { LibraryCatalog } from '../../../../services/libraryCatalogService';
import { fieldValidationChecks } from '../../../../utils/fieldValidation';
import {
  authoredHealthDetailSurfaces, defaultHealthPages, healthPageLabel, healthValidationKey, portalHealthPages,
  productHealthRoutes, siteHealthQuestionnaires, type PortalHealthPage,
} from '../shared/healthRequirements';
import { humanize } from '../shared/libraryRecordColumns';
import type { ValidationRow } from './ValidationLibrary';
import teleMapping from '../../../../../requirements/global/rules/applicability/health-tele.json';

const checksByPage = new Map(portalHealthPages.map(page => [page, requirementPageValidations(page, 'binding')]));
const orderedChecks = new Set([
  ...checksByPage.get('health-cir')!.filter(check => check.triggers.includes('open-page')),
  ...checksByPage.get('health-tele')!, ...checksByPage.get('health-cir')!,
].map(check => check.id));
const healthFieldTriggers = teleMapping.validations.filter(binding => binding.validation === 'field-definition-checks');
const saveDetails = healthFieldTriggers.find(binding => binding.scope === 'registered-fields')!.trigger;
const next = healthFieldTriggers.find(binding => binding.scope === 'visible-fields')!.trigger;

const pagePlacement = (pages: string[]) => ({
  page: healthValidationKey, pages: [healthValidationKey, ...pages], pageLabel: pages.map(healthPageLabel).join(' / '),
});

export function healthPageValidationRows(available: ReadonlySet<string>, library?: PrototypeLibrary): ValidationRow[] {
  return [...orderedChecks].flatMap(id => {
    const definition = [...checksByPage.values()].flat().find(check => check.id === id)!;
    const pages = portalHealthPages.filter(page => available.has(page) && checksByPage.get(page)!.some(check => check.id === id)
      && (!library || id !== 'health-questionnaire-resolution' || siteHealthQuestionnaires(library, page).some(row => row.active))
      && (!library || id !== 'health-ci-questionnaire-assignment' || library.products.some(product =>
        product.categoryId === 'SH' && productHealthRoutes(library, product).some(route => route.destinations.includes(page)))));
    if (!pages.length) return [];
    return [{
      id: `requirements:health:${id}`, ...pagePlacement(pages), field: null, label: 'Page', level: 'Page',
      rule: definition.name, required: null, triggers: definition.triggers, when: definition.statement,
      message: requirementValidationPreview(id, { label: 'the active question', message: 'The detail field error', maximum: 'the effective limit' }),
    }];
  });
}

type FieldUse = { page: PortalHealthPage; field: FieldDefinition; sharedKey?: string; role: 'question' | 'direct' | 'record'; when: string };

export function healthFieldValidationRows(data: LibraryCatalog['data'], available: ReadonlySet<string>, library?: PrototypeLibrary): ValidationRow[] {
  const definitions = new Map(data.fields.map(row => [row.key, row]));
  const ownership = resolveFieldDefinitionOwnership(data);
  const fieldFor = (key: string) => {
    const row = definitions.get(key);
    return row && resolveSharedFieldDefinition(row, data.validationRules, ownership).definition;
  };
  const defaultUses: FieldUse[] = defaultHealthPages.filter(page => available.has(page)).flatMap(page => {
    const adultRoutes = library?.products.flatMap(product => productHealthRoutes(library, product)).filter(route => route.destinations.includes(page));
    const applicants = (['self', 'spouse'] as const).filter(person => !adultRoutes ||
      adultRoutes.some(route => route.applicant === (person === 'self' ? 'member' : 'spouse')));
    const followUps = library ? applicants.flatMap(person => effectiveHealthFollowUps(library.site, page, person)) : [];
    const questionFields = library ? followUps.flatMap(({ answer }) => {
      const field = fieldFor(answer.id);
      return field ? [{ ...field, ...answer }] : [];
    }) : applicants.flatMap(person => [...defaultHealthQuestionIds(page, person)].flatMap(key => fieldFor(key) ?? []));
    const questions = questionFields.map(field => ({
      page, field, sharedKey: field.id.replace(/-spouse$/, ''), role: 'question' as const, when: 'When the adult uses the default questionnaire',
    }));
    const detailFields = library
      ? followUps.flatMap(question => question.fields)
      : authoredHealthDetailSurfaces.filter(surface => surface.page === page).flatMap(({ definition }) =>
        definition.fields.flatMap(binding => fieldFor(binding.fieldKey) ?? []));
    return [...questions, ...detailFields.map(field => ({
      page, field, role: 'record' as const, when: 'When a default Yes answer opens repeated details',
    }))];
  });
  const assignedUses: FieldUse[] = portalHealthPages.filter(page => available.has(page)).flatMap(page => {
    const policies = library ? siteHealthQuestionnaires(library, page).filter(row => row.active)
      : data.configurationValues.flatMap(({ value }) => isHealthQuestionnairePolicy(value) && value.pageId === page
        ? [{ policy: value, fields: undefined }] : []);
    return policies.flatMap(({ policy, fields }) => {
      const effectiveFields = fields && new Map(fields.map(field => [field.key, field.definition]));
      const definition = (key: string) => effectiveFields ? effectiveFields.get(key) : fieldFor(key);
      return policy.variants.flatMap(variant => variant.items.flatMap(item => {
        const question = item.questionFieldKey ? definition(item.questionFieldKey) : undefined;
        const conditions = [
          item.when?.answerKey && `${definition(item.when.answerKey)?.label ?? humanize(item.when.answerKey)} is ${humanize(item.when.answer!)}`,
          item.when?.gender && `gender is ${humanize(item.when.gender)}`,
          item.when?.jurisdictions?.length && `residence in ${item.when.jurisdictions.join(', ')}`,
          item.when?.exceptJurisdictions?.length && `residence outside ${item.when.exceptJurisdictions.join(', ')}`,
        ].filter(Boolean).join(' · ');
        const visibility = library && conditions ? ` · ${conditions}` : '';
        const uses: FieldUse[] = question ? [{ page, field: question, role: 'question', when: `Next · When the assigned variant displays the question${visibility}` }] : [];
        const revealingAnswer = item.detailsAnswer ?? 'yes';
        const detail = question
          ? `${question.label} · ${question.options?.find(option => option.value === revealingAnswer)?.label ?? humanize(revealingAnswer)}`
          : 'When the assigned item is visible';
        for (const key of item.fieldKeys) {
          const field = definition(key);
          if (!field) continue;
          const action = item.repeated ? 'Save details and Next' : 'Next';
          uses.push({ page, field, role: item.repeated ? 'record' : 'direct', when: `${action} · ${detail}${visibility}` });
        }
        return uses;
      }));
    });
  });

  const grouped = new Map<string, { row: ValidationRow; pages: Set<string>; conditions: Set<string>; triggers: Set<string>; fields: Set<string> }>();
  for (const { page, field, sharedKey, role, when } of [...defaultUses, ...assignedUses]) {
    for (const check of fieldValidationChecks(field)) {
      const id = JSON.stringify([sharedKey ?? field.id, check.rule, check.message, !!field.required]);
      const entry = grouped.get(id) ?? {
        row: {
          id: `requirements:health-field:${id}`, ...pagePlacement([]), field: field.id, label: field.label,
          level: 'Field', rule: check.rule, message: check.message, when: '', required: !!field.required,
        }, pages: new Set<string>(), conditions: new Set<string>(), triggers: new Set<string>(), fields: new Set<string>(),
      };
      entry.pages.add(page);
      entry.fields.add(field.id);
      entry.conditions.add(`${healthPageLabel(page)} · ${when}`);
      if (role === 'record') entry.triggers.add(saveDetails);
      entry.triggers.add(next);
      grouped.set(id, entry);
    }
  }
  return [...grouped.values()].map(({ row, pages, conditions, triggers, fields }) =>
    ({ ...row, ...pagePlacement([...pages]), when: [...conditions].join('\n'),
      fieldAliases: [...fields], triggers: [saveDetails, next].filter(trigger => triggers.has(trigger)) }));
}
