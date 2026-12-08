import { freshStartSource } from "../../../domain/freshStartCatalog";
import { compileLibraryCatalog, type LibraryCatalog } from '../../../services/libraryCatalogService';
import { resolveCompiledEffectiveSite, type EffectiveSite } from '../../../domain/effectiveSite';
import { configurationOwner, configurationPath, flagOwner, primaryConfigurationDefinitions, type LibraryOwner } from '../../../domain/libraryOwnership';
import { defaultDetail, humanize, isLibraryConfigurationValue, labelledDetail, readableValue } from './libraryRecordColumns';
import { libraryApplicantLabel } from './libraryApplicants';
import { isPageParticipationPath } from '../../../domain/pageParticipation';
import { coverageConfigurationDefinitions, coveragePolicyConfigurationDefinitions } from '../../../domain/requirementCoveragePolicy';
import { orderCoveragePresentation } from '../../../domain/coveragePresentation';
import type { ClientCoverages } from '../../../domain/configuration';
import { isRatePresentationPolicy } from '../../../domain/ratePresentation';
import { applicationTemplate, applicationTemplateLabel, applicationTemplateOptions } from '../../../domain/ruleTemplates.mjs';
import library from '../../../../requirements/global/admin/library.json';
import amountControls from '../../../../requirements/global/configurations/coverage-amount-controls.json';
import productPresentation from '../../../../requirements/global/configurations/product-presentation.json';

export type ConfigurationInspectionRow = { key: string; path?: string; name: string; description: string; group: string; values: string; options: string; scope: string; usedIn: string; source: string; owner: LibraryOwner; referenceKey: string };

const { labels, configurationViews, pageRequirements, configurationPresentation } = library;
const applicantLabel = (key: string) => libraryApplicantLabel(key) ?? humanize(key);
const peopleLabels = (value: unknown) => Array.isArray(value) ? value.map(key => typeof key === 'string' ? applicantLabel(key) : key) : value;
const presentationPaths: Record<string, string> = configurationPresentation.paths;
const ratePresentationValue = (value: unknown) => {
  if (!isRatePresentationPolicy(value)) return readableValue(value);
  const settings = Object.entries(value).filter(([key]) => key !== 'version' && key !== 'praseConfigured');
  return readableValue({ [labels.praseConfigured]: value.praseConfigured, ...Object.fromEntries(settings) });
};

export function configurationRows(catalog: LibraryCatalog, siteKey: string): ConfigurationInspectionRow[] {
  catalog = compileLibraryCatalog(catalog, siteKey);
  const { data } = catalog;
  const site = data.sites.find(row => row.key === siteKey);
  if (siteKey !== 'all' && !site) return [];
  const sites = site ? [site] : data.sites;
  const effectiveSites = new Map(sites.map(current => [current.key, resolveCompiledEffectiveSite(data, current.key)]));
  const resolved = effectiveSites.get(siteKey);
  const effective = new Map(resolved?.configuration.configurations.map(value => [value.key, value.value]));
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
  const valuesAt = (key: string, fallback?: unknown, format = readableValue, displayDefault = (value: unknown) => defaultDetail(format(value))) => {
    const values = assigned.get(key) ?? [];
    const global = values.find(value => value.scope === 'global');
    const defaultValue = global ? global.value : fallback;
    const defaultText = defaultValue === undefined ? '' : displayDefault(defaultValue);
    if (site) {
      if (!effective.has(key)) return defaultText || labels.notConfigured;
      const value = effective.get(key);
      if (defaultText && format(value) === format(defaultValue)) return defaultText;
      return [format(value), defaultText].filter(Boolean).join('\n\n');
    }
    const overrides = values.filter(value => value.scope !== 'global' && (defaultValue === undefined || format(value.value) !== format(defaultValue)));
    return [defaultText, ...overrides.map(value => labelledDetail(scopeName(value.siteKey ?? value.hostingAssociationKey), format(value.value)))].filter(Boolean).join('\n\n') || labels.notConfigured;
  };
  const configurationAt = (current: EffectiveSite, path: string) => current.configuration.configurations.find(value => value.key === definitionsByPath.get(path))?.value;
  const source = freshStartSource();
  const dedicatedPaths = new Set([...Object.values(presentationPaths), 'coverageRequirements', 'coverages.categorySectionLabels', ...amountControls.configurations.map(definition => source.configurationBindings[definition.id])]);
  const rows: ConfigurationInspectionRow[] = primaryConfigurationDefinitions(data.configurationDefinitions)
    .filter(row => {
      const path = configurationPath(row);
      const values = site ? [effective.get(row.key)] : (assigned.get(row.key)?.map(record => record.value) ?? [undefined]);
      return values.some(value => isLibraryConfigurationValue(row, value)) &&
        (row.definition.path || row.definition.target || assigned.has(row.key)) && !dedicatedPaths.has(path) && !path.startsWith('coverages.categorySectionLabels.') &&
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
    const format = isRatePresentation ? ratePresentationValue : path === 'applicantExperience.coveredPeople' ? (value: unknown) => readableValue(peopleLabels(value)) : readableValue;
    const setting = isRatePresentation ? labels.ratePresentation : applicant ? `${applicantLabel(applicant)} label` : humanize(path || row.key);
    const inspected = owner === 'configurations' || owner === 'themes';
    return { key: row.key, path, name: String(metadata.label ?? metadata.name ?? setting), description: String(metadata.description ?? `Controls ${humanize(target?.kind ?? (path || row.key)).toLowerCase()}.`), group: String(metadata.group ?? (owner === 'rules' ? 'Business policy references' : isRatePresentation || path.startsWith('coverages.') ? configurationViews.coverage : configurationViews.portal)),
      values: inspected ? valuesAt(row.key, metadata.defaultValue, format) : 'See owning requirements',
      options: format(metadata.options ?? metadata.values), scope: String(metadata.scope ?? (site ? scopeName(siteKey) : 'Site configuration')), usedIn: String(metadata.usedIn ?? 'Applicant portal'), source: String(metadata.sourcePath ?? row.sourceReference ?? 'Source not recorded'), owner,
      referenceKey: owner === 'products' ? product : owner === 'pages' ? path.split('.')[2] ?? '' : owner === 'fields' ? /^fields\.[^.]+\.overrides\.([^.]+)/.exec(path)?.[1] ?? '' : ['themes', 'client-information', 'flows'].includes(owner) ? '' : row.key,
    };
  }).filter(row => row !== null);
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
    const values = site ? [mode === defaultMode ? '' : mode, defaults].filter(Boolean).join('\n')
      : [defaults, ...sites.filter(current => modeLabel(current.key) !== defaultMode).map(current => labelledDetail(current.name, modeLabel(current.key)))].join('\n');
    rows.unshift({ key: `pages.requirements.${pageKey}`, name: `${label} collection`, description: `Set whether ${label.toLowerCase()} information is required, optional or not collected.`, group: 'Page settings', values,
      options: definition.siteRequirementOptions.map(pageModeLabel).join('\n'), scope: site ? site.name : 'Site', usedIn: `${label} page`, source: 'site_pages.requirement', owner: 'configurations', referenceKey: pageKey });
  }
  rows.unshift({ key: 'site.templateType', name: applicationTemplate.name, description: 'Select the application layout.', group: 'Application layout',
    values: [site && site.templateType !== applicationTemplate.default ? applicationTemplateLabel(site.templateType) : '', defaultDetail(applicationTemplateLabel(applicationTemplate.default)), ...(!site ? sites.filter(current => current.templateType !== applicationTemplate.default).map(current => labelledDetail(current.name, applicationTemplateLabel(current.templateType))) : [])].filter(Boolean).join('\n'),
    options: applicationTemplateOptions.map(option => option.label).join('\n'), scope: labels.globalTemplate, usedIn: 'Application layout and page previews', source: 'requirements/global/configurations/presentation.json#form-template; effective-Site Home configuration', owner: 'configurations', referenceKey: 'site.templateType' });
  // Rate presentation owns the effective PRASE setting.
  for (const flag of data.flagDefinitions.filter(row => flagOwner(row.persistence) === 'configurations' && row.key !== 'site.product-rates-in-prase')) {
    const assignments = data.flagAssignments.filter(row => row.flagKey === flag.key && (!site || (!row.siteKey || row.siteKey === siteKey) && (!row.hostingAssociationKey || row.hostingAssociationKey === resolved?.hostingAssociationKey)));
    rows.push({ key: flag.key, name: flag.name, description: flag.description, group: 'Site switches', values: assignments.map(row => labelledDetail(scopeName(row.siteKey ?? row.hostingAssociationKey), readableValue(row.value))).join('\n\n') || labels.notConfigured, options: readableValue(flag.allowedValues ?? (flag.valueType === 'boolean' ? [true, false] : null)), scope: flag.level, usedIn: 'Applicant portal', source: flag.sourceReference ?? 'Source not recorded', owner: 'configurations', referenceKey: flag.key });
  }
  const productsByKey = new Map(data.products.map(product => [product.key, product]));
  const productName = (key: string, current?: EffectiveSite) => current?.configuration.products.find(product => product.productKey === key)?.presentation.find(value => value.key === 'name')?.value ?? productsByKey.get(key)?.definition.name ?? key;
  for (const current of sites) {
    const effectiveSite = effectiveSites.get(current.key)!;
    for (const assignment of effectiveSite.configuration.coverageRequirements) {
    const offered = effectiveSite.products.some(product => product.productKey === assignment.product);
    if (!offered) continue;
    const definition = coverageConfigurationDefinitions.find(row => row.id === assignment.configuration)!;
    const band = assignment.minimumAgeYears === undefined ? '' : ` · ages ${assignment.minimumAgeYears}–${assignment.maximumAgeYears}`;
    rows.push({ key: `requirements:${current.key}:${assignment.configuration}:${assignment.product}:${assignment.applicants.join('-')}${band}`,
      name: definition.name, description: `${productName(assignment.product, effectiveSite)}${band}`,
      group: 'Coverage requirements', values: assignment.applicants.map(applicant => `${applicantLabel(applicant)}:\n${readableValue(assignment.value)}`).join('\n\n'), options: 'options' in definition ? readableValue(definition.options) : definition.type,
      scope: current.key, usedIn: 'Coverage', source: `requirements/parked/sites/${current.key}/coverage.json\n${assignment.source}`,
      owner: 'configurations', referenceKey: assignment.configuration });
  }
  }
  // These are global template definitions. Their availability must not depend
  // on whether the selected effective Site has reviewed policy assignments.
  for (const definition of amountControls.configurations) rows.push({
      key: `requirements:${definition.id}`, referenceKey: definition.id, name: definition.name,
      description: 'Global template configuration; runtime supported. Effective Sites inherit the definition and may supply values or product/applicant overrides.',
      group: 'Coverage amount controls',
      values: valuesAt(definitionsByPath.get(source.configurationBindings[definition.id]) ?? '', definition.default, readableValue,
        value => definition.id === 'coverage-amount-default-value' && value === 0 ? 'No specific amount assigned' : defaultDetail(readableValue(value))),
      options: 'options' in definition ? readableValue(definition.options) : definition.type === 'boolean' ? readableValue([true, false]) : humanize(definition.type),
      scope: labels.globalTemplate,
      usedIn: 'Coverage', owner: 'configurations',
      source: `requirements/global/configurations/coverage-amount-controls.json\n${definition.source}`,
  });
  for (const definition of coveragePolicyConfigurationDefinitions) rows.push({
    key: `requirements:global:${definition.id}`, referenceKey: definition.id, name: definition.name,
    description: `${definition.name}. Omitted overrides preserve the product policy; these are not page-only eligibility values.`,
    group: 'Coverage product/applicant policy', values: `${defaultDetail(readableValue(definition.default))}\nNo override means retain the assigned product policy`,
    options: 'options' in definition ? readableValue(definition.options) : definition.type,
    scope: 'Global template', usedIn: 'Coverage · assigned product/applicant pairs', owner: 'rules',
    source: 'requirements/global/configurations/coverage-policy.json',
  });
  for (const [pageKey, page] of Object.entries(source.pages)) for (const [key, slot] of Object.entries(page.contentSlots ?? {})) {
    const target = [source.contentBindings[key] ?? key].flat()[0];
    const value = resolved?.configuration.content.find(row => row.key === target)?.value ?? source.content[key];
    rows.push({ key: `content:${key}`, referenceKey: target, name: slot.name,
      description: `${slot.kind === 'notes' ? 'Optional shared or product-scoped notes; an empty list hides them. ' : slot.kind === 'notice' ? 'Optional entry notice; enablement is configured separately. ' : slot.optional ? 'Optional content; blank content hides it. ' : ''}Global content default; effective Sites may override this slot.${slot.requiredWhen ? ` Required when ${slot.requiredWhen.configuration} equals ${readableValue(slot.requiredWhen.equals ?? true)}.` : ''}`,
      group: `${page.definition.displayName ?? pageKey} content`, values: readableValue(value), options: slot.kind === 'notes' ? 'List of { id, text, productKeys }; empty productKeys displays once for all products, otherwise only inside assigned selected products. Informational copy does not change prices.' : slot.kind === 'image' ? 'Image source and alternative text' : slot.kind === 'notice' ? 'Notice title and text; enabled separately' : slot.optional ? 'Configured content or omitted section' : 'Text',
      scope: site ? siteKey : 'Global template', usedIn: String(page.definition.displayName ?? pageKey), owner: 'content',
      source: `requirements/parked/${pageKey}.json#contentSlots
requirements/global/content-bindings.json` });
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
    const contentFor = (current?: EffectiveSite) => {
      if (categories) {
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
        return value === defaults ? '' : value;
      }
      const entries = contentFor(current);
      if (!onlyDifferences) return contentText(entries, current);
      const base = new Map(defaultEntries);
      return contentText(entries.filter(([key, value]) => readableValue(base.get(key)) !== readableValue(value)), current);
    };
    const values = resolved ? [siteValue(resolved, false), isOrder ? defaultText : ''].filter(Boolean).join('\n\n')
      : [defaultText, ...sites.map(current => {
        const value = siteValue(effectiveSites.get(current.key)!, true);
        return value ? labelledDetail(current.name, value) : '';
      })].filter(Boolean).join('\n\n');
    rows.push({ key: `requirements:${definition.id}`, referenceKey: definition.id, name: definition.name,
      description: isOrder ? 'Global template presentation configuration. Effective Sites supply ordering values; featured_prod takes precedence across category/product displays.' : 'Global template content configuration. Effective Sites may override the canonical category/product content once for every display.',
      group: 'Category and product presentation', values: values || labels.notConfigured,
      options: 'format' in definition ? `Ordered ${definition.format} list` : 'Content overrides keyed by category/product ID', scope: labels.globalTemplate,
      usedIn: configurationPresentation.applicationOnly.includes(definition.id) ? configurationViews.coverage : configurationPresentation.sharedCoverageDisplays,
      source: `requirements/global/configurations/product-presentation.json
${definition.source}`, owner: 'configurations' });
  }
  return rows;
}
