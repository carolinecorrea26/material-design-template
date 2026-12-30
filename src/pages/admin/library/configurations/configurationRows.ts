import { freshStartSource } from "../../../../domain/freshStartCatalog";
import { compileLibraryCatalog, type LibraryCatalog } from '../../../../services/libraryCatalogService';
import { resolveCompiledEffectiveSite, type EffectiveSite } from '../../../../domain/effectiveSite';
import { configurationOwner, configurationPath, flagOwner, primaryConfigurationDefinitions, type LibraryOwner } from '../../../../domain/libraryOwnership';
import { defaultDetail, humanize, labelledDetail, libraryImplementation, readableValue } from '../shared/libraryRecordColumns';
import { libraryApplicantLabel } from '../shared/libraryApplicants';
import { isPageParticipationPath } from '../../../../domain/pageParticipation';
import { coveragePolicyConfigurationDefinitions } from '../../../../domain/requirementCoveragePolicy';
import { orderCoveragePresentation } from '../../../../domain/coveragePresentation';
import type { ClientCoverages } from '../../../../domain/configuration';
import { isRatePresentationPolicy } from '../../../../domain/ratePresentation';
import library from '../../../../../requirements/global/admin/library.json';
import amountControls from '../../../../../requirements/global/configurations/settings/coverage-amount-controls.json';
import people from '../../../../../requirements/global/configurations/settings/people.json';
import productPresentation from '../../../../../requirements/global/configurations/settings/product-presentation.json';
import { templateLabels } from '../../../../domain/libraryProjectState';
import { homeNoticePath } from '../shared/workflowLibrary';
import { childLimitPath, eligibilityConfigurationPaths, membershipConfigurationPaths } from '../shared/entryEligibilityRequirements';
import { collectionRequirements, isCollectionPage } from '../shared/collectionRequirements';
import {
  contactConfigurationPaths, disabilityCollectionPath, disabilityCompanyDefinition, lifeReplacementNoticePath,
  profileConfigurationPaths, profileDisabilityCapacityKey, profileDisabilityCollections,
} from '../shared/applicationDetailRequirements';
import type { FieldCollectionDefinition } from '../../../../domain/fieldCollections';
import { contactEmployerCoverageCategories } from '../../../../domain/applicantExperience';
import { getCoverageCategories } from '../../../../config/coverageCategories';
import { authoredHealthDetailSurfaces, healthDetailLimitKey, healthPageLabel } from '../shared/healthRequirements';
import { reviewLegalPresentation, reviewPresentationKey } from '../shared/submissionRequirements';
import { requirementText } from '../../../../domain/requirementContent';
import type { FieldSurfaceDefinition } from '../../../../domain/fieldSurfaces';
import eligibilityRequirements from '../../../../../requirements/global/rules/applicability/eligibility.json';
import coverageRequirements from '../../../../../requirements/global/rules/applicability/coverage.json';

export type ProductConfigurationAssignment = {
  siteKey: string; site: string; productKey: string; product: string;
  applicants: string; ages?: string; value: string; source: string;
};
export type SettingAssignment = { key: string; scope: string; value: string; source: string };
export type ConfigurationInspectionRow = { key: string; path?: string; name: string; description: string; group: string; values: string; options: string; scope: string; usedIn: string; source: string; owner: LibraryOwner; referenceKey: string; effectiveValue?: string; valueSource?: string; assignments?: SettingAssignment[]; productAssignments?: ProductConfigurationAssignment[]; contentQuery?: string };

const { labels, configurationViews, pageRequirements, configurationPresentation } = library;
const applicantLabel = (key: string) => libraryApplicantLabel(key) ?? humanize(key);
const peopleLabels = (value: unknown) => Array.isArray(value) ? value.map(key => typeof key === 'string' ? applicantLabel(key) : key) : value;
const presentationPaths: Record<string, string> = configurationPresentation.paths;
const settingFiles = import.meta.glob<{ configurations: Array<{ id: string }> }>('../../../../../requirements/global/configurations/settings/*.json', { eager: true, import: 'default' });
const settingSources = new Map(Object.entries(settingFiles).flatMap(([path, file]) =>
  file.configurations.map(setting => [setting.id, path.replace(/^.*\/requirements\//, 'requirements/')] as const)));
const settingTopics: Record<string, string> = {
  'address.json': 'Contact', 'application-session.json': 'Application session', 'beneficiary.json': 'Beneficiary',
  'people.json': 'Eligibility', 'presentation.json': 'Home and layout', 'profile.json': 'Profile',
  'quoting.json': 'Pricing and estimates', 'resume.json': 'Resume and verification',
};
const ratePresentationValue = (value: unknown) => {
  if (!isRatePresentationPolicy(value)) return readableValue(value);
  const settings = Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'version' && key !== 'praseConfigured'));
  return readableValue({ [labels.praseConfigured]: value.praseConfigured, ...settings });
};

export function configurationRows(catalog: LibraryCatalog, siteKey: string): ConfigurationInspectionRow[] {
  catalog = compileLibraryCatalog(catalog, siteKey);
  const { data } = catalog;
  const site = data.sites.find(row => row.key === siteKey);
  if (siteKey !== 'all' && !site) return [];
  const sites = site ? [site] : data.sites;
  const effectiveSites = new Map(sites.map(current => [current.key, resolveCompiledEffectiveSite(data, current.key)]));
  const resolved = effectiveSites.get(siteKey);
  const productsByKey = new Map(data.products.map(product => [product.key, product]));
  const productName = (key: string, current?: EffectiveSite) => current?.configuration.products.find(product => product.productKey === key)?.presentation.find(value => value.key === 'name')?.value ?? productsByKey.get(key)?.definition.name ?? key;
  const defaultEmployerCategories = getCoverageCategories({}).filter(category => contactEmployerCoverageCategories.includes(category.id)).map(category => category.label);
  const contactProductScope = (value: unknown) => Array.isArray(value) && value.length
    ? value.map(key => productName(String(key), resolved)).join('\n')
    : `By category · ${defaultEmployerCategories.join(' and ')}`;
  const effective = new Map(resolved?.configuration.configurations.map(value => [value.key, value]));
  const definitionsByPath = new Map(data.configurationDefinitions.filter(row => row.definition.path).map(row => [configurationPath(row), row.key]));
  const assigned = new Map<string, typeof data.configurationValues>();
  for (const row of data.configurationValues) {
    const values = assigned.get(row.configurationKey) ?? [];
    values.push(row);
    assigned.set(row.configurationKey, values);
  }
  const configuredPaths = new Set(data.configurationDefinitions.filter(row => row.definition.path && assigned.has(row.key)).map(configurationPath));
  const scopeNames = new Map([...data.associationEntities, ...data.sites].map(row => [row.key, row.name]));
  const scopeName = (key: string | null) => key ? scopeNames.get(key) ?? key : labels.globalTemplate;
  const settingsAssignments = (key: string, format = readableValue) => site ? undefined : (assigned.get(key) ?? []).filter(row => row.scope !== 'global').map(row => {
    const scope = scopeName(row.siteKey ?? row.hostingAssociationKey);
    return { key: row.key, scope, value: format(row.value), source: libraryImplementation(row.sourceReference ?? undefined, row.scope === 'site' ? 'Site assignment' : 'Association assignment') };
  });
  const valueSource = (key: string, hasDefault: boolean) => {
    if (!site) return;
    const winningKey = effective.get(key)?.provenance.at(-1)?.key;
    const assignment = assigned.get(key)?.find(value => value.key === winningKey);
    if (assignment?.scope === 'site') return labelledDetail('Site assignment', libraryImplementation(assignment.sourceReference ?? undefined, site.name));
    if (assignment?.scope === 'association') return labelledDetail('Association assignment', libraryImplementation(assignment.sourceReference ?? undefined, scopeName(assignment.hostingAssociationKey)));
    return assignment || hasDefault ? 'Inherited global default' : labels.notConfigured;
  };
  const effectiveValueAt = (key: string, fallback: unknown, format = readableValue) => {
    if (!site) return;
    const resolvedValue = effective.get(key);
    if (resolvedValue) return format(resolvedValue.value);
    return fallback === undefined ? labels.notConfigured : format(fallback);
  };
  const valuesAt = (key: string, fallback?: unknown, format = readableValue, displayDefault = (value: unknown) => defaultDetail(format(value)), summarizeAssignments = true) => {
    const values = assigned.get(key) ?? [];
    const global = values.find(value => value.scope === 'global');
    const defaultValue = global ? global.value : fallback;
    const defaultText = defaultValue === undefined ? '' : displayDefault(defaultValue);
    if (site) {
      const resolvedValue = effective.get(key);
      if (!resolvedValue) return defaultText || labels.notConfigured;
      const { value } = resolvedValue;
      if (defaultText && format(value) === format(defaultValue)) return defaultText;
      return [format(value), defaultText].filter(Boolean).join('\n\n');
    }
    if (summarizeAssignments) return defaultText || (values.length ? 'Assigned by Site or Association' : labels.notConfigured);
    const overrides = values.filter(value => value.scope !== 'global' && (defaultValue === undefined || format(value.value) !== format(defaultValue)));
    return [defaultText, ...overrides.map(value => labelledDetail(scopeName(value.siteKey ?? value.hostingAssociationKey), format(value.value)))].filter(Boolean).join('\n\n') || labels.notConfigured;
  };
  const configurationAt = (current: EffectiveSite, path: string) => current.configuration.configurations.find(value => value.key === definitionsByPath.get(path))?.value;
  const source = freshStartSource();
  const formTemplate = source.configurations.find(configuration => configuration.id === 'form-template')!;
  const settingPathSources = new Map(Object.entries(source.configurationBindings).map(([id, path]) => [path, settingSources.get(id)]));
  const familyMappings = [
    [coverageRequirements.configurations, 'Coverage'], [eligibilityRequirements.configurations, 'Eligibility'],
    ...Object.values(collectionRequirements).map(({ name, mapping }) => [mapping.configurations, name] as const),
  ] as const;
  const groupsByPath = new Map(familyMappings.flatMap(([ids, group]) =>
    ids.flatMap(id => source.configurationBindings[id] ? [[source.configurationBindings[id], group] as const] : [])));
  const detailGroups = new Map([...profileConfigurationPaths.map(path => [path, 'Profile'] as const),
    ...contactConfigurationPaths.map(path => [path, 'Contact'] as const)]);
  const dedicatedPaths = new Set([...Object.values(presentationPaths), 'coverageRequirements', 'coverages.categorySectionLabels', ...amountControls.configurations.map(definition => source.configurationBindings[definition.id])]);
  const rows: ConfigurationInspectionRow[] = primaryConfigurationDefinitions(data.configurationDefinitions)
    .filter(row => {
      const path = configurationPath(row);
      return (row.definition.path || row.definition.target || assigned.has(row.key)) && !dedicatedPaths.has(path) && !path.startsWith('coverages.categorySectionLabels.') &&
        (!configuredPaths.has(path) || assigned.has(row.key)) &&
        row.definition.target?.kind !== 'site-page-participation' && !isPageParticipationPath(path.split('.'));
    }).map(row => {
    const path = configurationPath(row);
    const alias = data.configurationDefinitions.find(item => !item.definition.path && configurationPath(item) === configurationPath(row));
    const raw = row.definition.metadata ?? alias?.definition.metadata;
    const metadata = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const owner = configurationOwner(row);
    const target = row.definition.target;
    const product = target && 'productKey' in target ? target.productKey : '';
    if (resolved && product && !resolved.products.some(item => item.productKey === product)) return null;
    const applicant = /^applicantLabels\.([^.]+)$/.exec(path)?.[1];
    const isRatePresentation = target?.kind === 'site-rate-presentation';
    const format = isRatePresentation ? ratePresentationValue : path === 'applicantExperience.coveredPeople' ? (value: unknown) => readableValue(peopleLabels(value))
      : path === source.configurationBindings['contact-business-address-products'] ? contactProductScope : readableValue;
    const setting = isRatePresentation ? labels.ratePresentation : applicant ? `${applicantLabel(applicant)} label`
      : path === lifeReplacementNoticePath ? 'Life replacement notice' : humanize(path || row.key);
    const inspected = owner === 'configurations' || owner === 'themes';
    const definitionSource = settingPathSources.get(path);
    const topic = membershipConfigurationPaths.includes(path) ? 'Membership'
      : eligibilityConfigurationPaths.includes(path) ? 'Eligibility'
        : path === homeNoticePath ? 'Start new application' : detailGroups.get(path) ?? groupsByPath.get(path) ?? (definitionSource && settingTopics[definitionSource.split('/').at(-1)!]);
    const group = topic || metadata.group || (owner === 'rules' ? 'Business policy references' : isRatePresentation || path.startsWith('coverages.') ? 'Rates and presentation' : 'Application settings');
    return { key: row.key, path, name: String(metadata.label ?? metadata.name ?? setting), description: String(metadata.description ?? `Controls ${humanize(target?.kind ?? (path || row.key)).toLowerCase()}.`), group: String(group),
      values: inspected ? valuesAt(row.key, metadata.defaultValue, format, undefined, owner !== 'themes') : 'See owning requirements',
      assignments: owner === 'configurations' ? settingsAssignments(row.key, format) : undefined,
      effectiveValue: inspected ? effectiveValueAt(row.key, metadata.defaultValue, format) : undefined,
      valueSource: inspected ? valueSource(row.key, metadata.defaultValue !== undefined) : undefined,
      options: format(metadata.options ?? metadata.values), scope: String(metadata.scope ?? labels.globalTemplate), usedIn: String(metadata.usedIn ?? 'Applicant portal'), source: definitionSource ?? String(metadata.sourcePath ?? row.sourceReference ?? 'Source not recorded'), owner,
      referenceKey: owner === 'products' ? product : owner === 'pages' ? path.split('.')[2] ?? '' : owner === 'fields' ? /^fields\.[^.]+\.overrides\.([^.]+)/.exec(path)?.[1] ?? '' : ['themes', 'client-information', 'flows'].includes(owner) ? '' : row.key,
    };
  }).filter(row => row !== null);
  const childLimit = people.configurations.find(configuration => configuration.id === 'child-list-maximum')!;
  const childCollectionKey = definitionsByPath.get(disabilityCollectionPath)!;
  const childLimitFrom = (value: unknown) =>
    (value as { children?: { maxItems: number } } | undefined)?.children?.maxItems ?? childLimit.default;
  const childLimitValue = childLimitFrom(effective.get(childCollectionKey)?.value);
  rows.push({
    key: 'child-list-maximum', path: childLimitPath, name: childLimit.name, group: 'Eligibility',
    description: 'Limits the number of records when the Site collects child details.',
    values: valuesAt(childCollectionKey, undefined, value => readableValue(childLimitFrom(value))),
    effectiveValue: readableValue(childLimitValue),
    valueSource: valueSource(childCollectionKey, true),
    assignments: settingsAssignments(childCollectionKey, value => readableValue(childLimitFrom(value))),
    options: 'Maximum child records', scope: labels.globalTemplate, usedIn: 'Eligibility · child collection',
    source: settingSources.get(childLimit.id)!, owner: 'configurations', referenceKey: childLimit.id,
  });
  const carrierLimits = (value: unknown) => profileDisabilityCollections.map(key => {
    const collection = (value as Record<string, FieldCollectionDefinition> | undefined)?.[key] ?? disabilityCompanyDefinition;
    const person = applicantLabel(key === 'selfDisabilityCompanies' ? 'member' : 'spouse');
    return `${person} · ${collection.minItems ?? 0}–${collection.maxItems} companies`;
  }).join('\n');
  const globalCarrierLimits = carrierLimits(assigned.get(childCollectionKey)?.find(row => row.scope === 'global')?.value);
  const effectiveCarrierLimits = carrierLimits(effective.get(childCollectionKey)?.value);
  rows.push({
    key: profileDisabilityCapacityKey, referenceKey: profileDisabilityCapacityKey, path: disabilityCollectionPath,
    name: 'Disability carrier record capacity', group: 'Profile', owner: 'configurations',
    description: 'The effective Company collection sets the minimum and maximum for each adult declaring existing Disability coverage.',
    values: valuesAt(childCollectionKey, undefined, carrierLimits),
    effectiveValue: site ? effectiveCarrierLimits : undefined,
    valueSource: site && effectiveCarrierLimits === globalCarrierLimits ? 'Inherited global default' : valueSource(childCollectionKey, true),
    assignments: settingsAssignments(childCollectionKey, carrierLimits)?.filter(assignment => assignment.value !== globalCarrierLimits),
    options: 'Minimum and maximum records', scope: labels.globalTemplate, usedIn: 'Profile · carrier records',
    source: 'requirements/global/pages/definitions/profile.json#surfaces/disabilityCompany',
  });
  const fieldSurfacesKey = definitionsByPath.get('fieldSurfaces')!;
  const detailLimits = (value: unknown) => {
    const surfaces = value as Record<string, FieldSurfaceDefinition> | undefined;
    const limits = new Map<string, Set<string>>();
    for (const { key, page, definition } of authoredHealthDetailSurfaces) {
      const count = (surfaces?.[key] ?? definition).maxItems;
      const label = count === undefined ? 'No authored cap' : `Up to ${count} records per question and adult`;
      const groups = limits.get(label) ?? new Set<string>();
      groups.add(healthPageLabel(page));
      limits.set(label, groups);
    }
    return [...limits].map(([limit, groups]) => `${[...groups].join(', ')} · ${limit}`).join('\n');
  };
  const globalHealthLimits = detailLimits(assigned.get(fieldSurfacesKey)?.find(row => row.scope === 'global')?.value);
  const effectiveHealthLimits = detailLimits(effective.get(fieldSurfacesKey)?.value);
  rows.push({
    key: healthDetailLimitKey, referenceKey: healthDetailLimitKey, name: 'Default Health detail record limits',
    description: 'The shared default questionnaires use their authored detail surfaces. Assigned questionnaire variants define their own detail fields and triggers.',
    group: 'Health and Underwriting', owner: 'configurations',
    values: valuesAt(fieldSurfacesKey, undefined, detailLimits),
    effectiveValue: site ? effectiveHealthLimits : undefined,
    valueSource: site && effectiveHealthLimits === globalHealthLimits ? 'Inherited global definitions' : valueSource(fieldSurfacesKey, true),
    assignments: settingsAssignments(fieldSurfacesKey, detailLimits)?.filter(assignment => assignment.value !== globalHealthLimits),
    options: 'Maximum records per participating detail list', scope: labels.globalTemplate, usedIn: 'Health · default questionnaire detail records',
    source: [...new Set(authoredHealthDetailSurfaces.map(({ page, definition }) =>
      `requirements/global/pages/definitions/${page}.json · ${requirementText(definition.label)}`))].join('\n'),
  });
  const legal = reviewLegalPresentation(data);
  const reviewDisplay = [
    legal['read-and-sign'].maxHeight === null ? 'Read and Sign · Inline text' : `Read and Sign · ${legal['read-and-sign'].maxHeight} px viewport`,
    `Electronic Consent · ${legal['electronic-consent'].maxHeight} px scrollable viewport`,
  ].join('\n');
  rows.push({
    key: reviewPresentationKey, referenceKey: reviewPresentationKey, name: 'Review legal section presentation',
    description: 'The global Review page defines how Read and Sign and Electronic Consent are displayed.',
    group: 'Review and submission', owner: 'configurations',
    values: defaultDetail(reviewDisplay), effectiveValue: site ? reviewDisplay : undefined,
    valueSource: site ? 'Inherited global definition' : undefined,
    options: 'Legal section display and viewport height', scope: labels.globalTemplate, usedIn: 'Review · Read and Sign and Electronic Consent',
    source: 'requirements/global/pages/definitions/review.json#definition/legalSections',
  });
  const pageModeLabel = (mode: string) => pageRequirements[mode as keyof typeof pageRequirements] ?? labels.notConfigured;
  for (const [pageKey, definition] of Object.entries(source.pageDefaults.pages)) {
    if (!definition.siteRequirementOptions) continue;
    const displayName = source.pages[pageKey]?.definition.displayName;
    const label = typeof displayName === 'string' ? displayName : humanize(pageKey);
    const modeLabel = (key: string) => {
      const mode = data.sitePages.find(row => row.siteKey === key && row.pageKey === pageKey)?.requirement;
      return mode ? pageModeLabel(mode) : labels.notConfigured;
    };
    const defaultMode = pageModeLabel(definition.requirement);
    const mode = site ? modeLabel(siteKey) : null;
    const defaults = defaultDetail(defaultMode);
    const authoredPage = site && source.fields.sitePages?.[site.key]?.[pageKey];
    const explicit = typeof authoredPage === 'object' && authoredPage !== null && 'requirement' in authoredPage;
    const values = site ? [mode === defaultMode ? '' : mode, defaults].filter(Boolean).join('\n')
      : [defaults, ...sites.filter(current => modeLabel(current.key) !== defaultMode).map(current => labelledDetail(current.name, modeLabel(current.key)))].join('\n');
    rows.unshift({ key: `pages.requirements.${pageKey}`, name: `${label} collection`, description: `Set whether ${label.toLowerCase()} information is required, optional or not collected.`, group: isCollectionPage(pageKey) ? collectionRequirements[pageKey].name : 'Page settings', values,
      effectiveValue: mode ?? defaultMode,
      valueSource: site ? explicit ? `Site assignment: requirements/sites/${site.key}/pages/${pageKey}.json` : 'Inherited global default' : undefined,
      options: definition.siteRequirementOptions.map(pageModeLabel).join('\n'), scope: labels.globalTemplate, usedIn: `${label} page`, source: `requirements/global/pages/defaults.json#pages/${pageKey}`, owner: 'configurations', referenceKey: pageKey });
  }
  const templateAssignment = site && Object.entries(source.fields.sitePages?.[site.key] ?? {})
    .find(([, page]) => page && typeof page === 'object' && 'configurations' in page &&
      page.configurations && typeof page.configurations === 'object' && Object.hasOwn(page.configurations, 'form-template'));
  rows.unshift({ key: 'site.templateType', name: labels.applicationTemplate, description: 'Select the application layout.', group: 'Application layout',
    effectiveValue: templateLabels[site?.templateType ?? formTemplate.default as keyof typeof templateLabels],
    values: [site && site.templateType !== formTemplate.default ? templateLabels[site.templateType] : '', defaultDetail(templateLabels[formTemplate.default as keyof typeof templateLabels]), ...(!site ? sites.filter(current => current.templateType !== formTemplate.default).map(current => labelledDetail(current.name, templateLabels[current.templateType])) : [])].filter(Boolean).join('\n'),
    valueSource: site ? templateAssignment ? `Site assignment: requirements/sites/${site.key}/pages/${templateAssignment[0]}.json` : 'Inherited global default' : undefined,
    options: formTemplate.options!.map(option => templateLabels[option as keyof typeof templateLabels]).join('\n'), scope: labels.globalTemplate, usedIn: 'Application layout and page previews', source: 'requirements/global/configurations/settings/presentation.json#form-template', owner: 'configurations', referenceKey: 'site.templateType' });
  for (const flag of data.flagDefinitions.filter(row => flagOwner(row.persistence) === 'configurations')) {
    const assignments = data.flagAssignments.filter(row => row.flagKey === flag.key && (!site || (!row.siteKey || row.siteKey === siteKey) && (!row.hostingAssociationKey || row.hostingAssociationKey === resolved?.hostingAssociationKey)));
    rows.push({ key: flag.key, name: flag.name, description: flag.description, group: 'Site switches', values: assignments.map(row => labelledDetail(scopeName(row.siteKey ?? row.hostingAssociationKey), readableValue(row.value))).join('\n\n') || labels.notConfigured, options: readableValue(flag.allowedValues ?? (flag.valueType === 'boolean' ? [true, false] : null)), scope: flag.level, usedIn: 'Applicant portal', source: flag.sourceReference ?? 'Source not recorded', owner: 'configurations', referenceKey: flag.key });
  }
  const coverageAssignments = new Map<string, ProductConfigurationAssignment[]>();
  for (const current of sites) {
    const effectiveSite = effectiveSites.get(current.key)!;
    for (const assignment of effectiveSite.configuration.coverageRequirements) {
      if (!effectiveSite.products.some(product => product.productKey === assignment.product)) continue;
      const entries = coverageAssignments.get(assignment.configuration) ?? [];
      entries.push({
        siteKey: current.key, site: current.name,
        productKey: assignment.product, product: String(productName(assignment.product, effectiveSite)),
        applicants: assignment.applicants.map(applicantLabel).join(', '),
        ages: assignment.minimumAgeYears === undefined ? undefined : `${assignment.minimumAgeYears}–${assignment.maximumAgeYears}`,
        value: readableValue(assignment.value), source: `requirements/sites/${current.key}/coverage/assignments.json`,
      });
      coverageAssignments.set(assignment.configuration, entries);
    }
  }
  const coverageValueSource = (key: string) => site && coverageAssignments.has(key)
    ? `Product/applicant assignments: requirements/sites/${site.key}/coverage/assignments.json` : undefined;
  // These are global template definitions. Their availability must not depend
  // on whether the selected effective Site has reviewed policy assignments.
  for (const definition of amountControls.configurations) {
    const key = definitionsByPath.get(source.configurationBindings[definition.id]) ?? '';
    const noSpecificAmount = (value: unknown) => definition.id === 'coverage-amount-default-value' && value === 0;
    const format = (value: unknown) => noSpecificAmount(value) ? 'No specific amount assigned' : readableValue(value);
    rows.push({
      key: `requirements:${definition.id}`, referenceKey: definition.id, name: definition.name,
      description: 'Global template configuration; runtime supported. Effective Sites inherit the definition and may supply values or product/applicant overrides.',
      group: 'Coverage amount controls',
      values: valuesAt(key, definition.default, format, value => noSpecificAmount(value) ? format(value) : defaultDetail(format(value))),
      effectiveValue: effectiveValueAt(key, definition.default, format),
      productAssignments: coverageAssignments.get(definition.id),
      assignments: settingsAssignments(key, format),
      valueSource: coverageValueSource(definition.id) ?? valueSource(key, true),
      options: 'options' in definition ? readableValue(definition.options) : definition.type === 'boolean' ? readableValue([true, false]) : humanize(definition.type),
      scope: labels.globalTemplate,
      usedIn: 'Coverage', owner: 'configurations',
      source: `requirements/global/configurations/settings/coverage-amount-controls.json\n${definition.source}`,
    });
  }
  for (const definition of coveragePolicyConfigurationDefinitions) rows.push({
    key: `requirements:global:${definition.id}`, referenceKey: definition.id, name: definition.name,
    description: `${definition.name}. Omitted overrides preserve the product policy; these are not page-only eligibility values.`,
    group: /-(?:age-(?:days|years)|work-hours|annual-income|excluded-states)$/.test(definition.id) ? 'Eligibility by product' : 'Coverage product/applicant policy',
    values: definition.id === 'coverage-deduct-inforce-amount'
      ? `Default · ${readableValue(definition.default)}`
      : 'Uses the assigned product policy where no override is assigned',
    productAssignments: coverageAssignments.get(definition.id),
    valueSource: coverageValueSource(definition.id),
    options: 'options' in definition ? readableValue(definition.options) : definition.type,
    scope: 'Global template', usedIn: 'Coverage · assigned product/applicant pairs', owner: 'configurations',
    source: 'requirements/global/configurations/settings/coverage-policy.json',
  });
  for (const [pageKey, page] of Object.entries(source.pages)) for (const [key, slot] of Object.entries(page.contentSlots ?? {})) {
    const target = [source.contentBindings[key] ?? key].flat()[0];
    const value = resolved?.configuration.content.find(row => row.key === target)?.value ?? source.content[key];
    rows.push({ key: `content:${key}`, referenceKey: target, name: slot.name,
      description: `${slot.kind === 'notes' ? 'Optional shared or product-scoped notes; an empty list hides them. ' : slot.kind === 'notice' ? 'Optional entry notice; enablement is configured separately. ' : slot.optional ? 'Optional content; blank content hides it. ' : ''}Global content default; effective Sites may override this slot.${slot.requiredWhen ? ` Required when ${slot.requiredWhen.configuration} equals ${readableValue(slot.requiredWhen.equals ?? true)}.` : ''}`,
      group: `${page.definition.displayName ?? pageKey} content`, values: readableValue(value), options: slot.kind === 'notes' ? 'List of { id, text, productKeys }; empty productKeys displays once for all products, otherwise only inside assigned selected products. Informational copy does not change prices.' : slot.kind === 'image' ? 'Image source and alternative text' : slot.kind === 'notice' ? 'Notice title and text; enabled separately' : slot.optional ? 'Configured content or omitted section' : 'Text',
      scope: site ? siteKey : 'Global template', usedIn: String(page.definition.displayName ?? pageKey), owner: 'content',
      source: `requirements/global/pages/definitions/${pageKey}.json#contentSlots
${source.contentBindingSources[key] ?? source.contentSources[key]}` });
  }
  const categoryOptions = (source.fields.optionLists as Record<string, Array<{value: string; label: string}>>)['coverage-categories'];
  for (const definition of productPresentation.configurations) {
    const isOrder = definition.type === 'string-list';
    const categories = definition.id.startsWith('category-');
    const path = presentationPaths[definition.id];
    const orderFor = (current: EffectiveSite) => definition.id === 'category-order'
      ? orderCoveragePresentation([], {
        categoryOrder: configurationAt(current, path) as ClientCoverages['categoryOrder'],
        categories: configurationAt(current, 'coverages.categories') as ClientCoverages['categories'],
      }).categories
      : configurationAt(current, path) ?? definition.default;
    const property = definition.contentProperty ?? (definition.id.endsWith('-names') ? 'name' : 'description');
    const contentQuery = ['category-descriptions', 'product-names', 'product-descriptions'].includes(definition.id)
      ? categories ? 'coverage.category.' : 'coverage.product.' : undefined;
    const contentFor = (current?: EffectiveSite) => {
      if (categories) {
        if (contentQuery) return [];
        const names = current && configurationAt(current, path) as ClientCoverages['categoryNames'];
        return categoryOptions.map(({ value, label }) => {
          const contentKey = `coverage.category.${value.toLowerCase()}.description`;
          const contentTarget = source.contentBindings[contentKey];
          const text = current?.configuration.content.find(row => row.key === contentTarget)?.value ?? source.content[contentKey];
          return [value, property === 'name' ? names?.[value as keyof NonNullable<typeof names>] ?? label : text] as const;
        });
      }
      const products = current ? current.configuration.products.map(product => product.productKey) : source.products.products.map(product => product.id);
      return products.flatMap(key => {
        if (contentQuery && Object.hasOwn(source.products.products.find(product => product.id === key)?.content ?? {}, property)) return [];
        const value = current
          ? current.configuration.products.find(product => product.productKey === key)?.presentation.find(setting => setting.key === property)?.value
          : productsByKey.get(key)?.definition[property as keyof NonNullable<ReturnType<typeof productsByKey.get>>['definition']];
        return value === undefined || value === null ? [] : [[key, value] as const];
      });
    };
    const contentText = (entries: ReturnType<typeof contentFor>, current?: EffectiveSite) => entries.map(([key, value]) => {
      const heading = categories ? key : String(productName(key, current));
      if (property === 'name') return labelledDetail(key, readableValue(value));
      if (property === 'applicantNotes' && value && typeof value === 'object' && !Array.isArray(value)) {
        return `${heading}\n${Object.entries(value).map(([applicant, note]) => `${applicantLabel(applicant)}:\n${readableValue(note)}`).join('\n\n')}`;
      }
      return labelledDetail(heading, readableValue(value));
    }).join('\n\n');
    const defaultEntries = isOrder ? [] : contentFor();
    const defaults = isOrder ? readableValue(definition.default) : contentText(defaultEntries);
    const defaultText = defaultDetail(defaults);
    const siteValue = (current: EffectiveSite, onlyDifferences: boolean) => {
      if (isOrder) {
        const value = readableValue(orderFor(current));
        return onlyDifferences && value === defaults ? '' : value;
      }
      const entries = contentFor(current);
      if (!onlyDifferences) return contentText(entries, current);
      const base = new Map(defaultEntries);
      return contentText(entries.filter(([key, value]) => readableValue(base.get(key)) !== readableValue(value)), current);
    };
    const effectiveValue = resolved ? siteValue(resolved, false) : undefined;
    const values = resolved ? [isOrder && effectiveValue === defaults ? '' : effectiveValue, isOrder ? defaultText : ''].filter(Boolean).join('\n\n')
      : [defaultText, ...sites.map(current => {
        const value = siteValue(effectiveSites.get(current.key)!, true);
        return value ? labelledDetail(current.name, value) : '';
      })].filter(Boolean).join('\n\n');
    rows.push({ key: `requirements:${definition.id}`, referenceKey: definition.id, name: definition.name,
      description: isOrder ? 'Global template presentation configuration. Effective Sites supply ordering values; featured_prod takes precedence across category/product displays.' : 'Global template content configuration. Effective Sites may override the canonical category/product content once for every display.',
      group: 'Category and product presentation', values: values || (contentQuery ? 'See Content for shared wording' : labels.notConfigured),
      effectiveValue: resolved ? effectiveValue || (contentQuery ? 'See Content for shared wording' : labels.notConfigured) : undefined, contentQuery,
      options: 'format' in definition ? `Ordered ${definition.format} list` : 'Content overrides keyed by category/product ID', scope: labels.globalTemplate,
      usedIn: [
        configurationPresentation.applicationOnly.includes(definition.id) ? configurationViews.coverage : configurationPresentation.sharedCoverageDisplays,
        ...(collectionRequirements.beneficiary.mapping.configurations.includes(definition.id) ? ['Beneficiary'] : []),
      ].join(' · '),
      source: `requirements/global/configurations/settings/product-presentation.json
${definition.source}`, owner: 'configurations' });
  }
  return rows;
}
