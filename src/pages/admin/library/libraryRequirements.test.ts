import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as requirementCompiler from '../../../domain/requirementCatalog.mjs';
import { readdirSync, readFileSync } from 'node:fs';
import { normalizedSnapshotTables } from '../../../persistence/snapshot';
import { configurationOwner, flagOwner, libraryOwners } from '../../../domain/libraryOwnership';
import { projectLibraryCatalog, type LibraryCatalog } from '../../../services/libraryCatalogService';
import { layoutForTemplate } from '../../../config/template/resolveTemplate';
import { resolveHomePresentation } from '../../../config/homepagePresentation';
import { isRatePresentationPolicy } from '../../../domain/ratePresentation';
import { resolveIntakeFormFlow } from '../../../config/formFlow';
import { resolveCompiledPrototypeLibrary } from '../../../domain/prototypeLibrary';
import library from '../../../../requirements/global/admin/library.json';
import navigation from '../../../../requirements/global/flows/workflows/navigation.json';
import formRules from '../../../../requirements/global/rules/forms.json';
import PageNav from '../../../components/navigation/PageNav';
import { Transitioning as PageNavTransitioningStory } from '../../../components/navigation/PageNav.stories';
import { formTransitionExamples } from './shared/workflowStoryExamples';
import { ruleAppliesToTemplate, supportedRuleTemplates } from '../../../domain/ruleTemplates.mjs';
import { libraryRequirementRows } from './rules/libraryRequirementRows';
import resumeSettings from '../../../../requirements/global/configurations/settings/resume.json';
import sessionSettings from '../../../../requirements/global/configurations/settings/application-session.json';
import { childLimitPath, eligibilityConfigurationPaths } from './shared/entryEligibilityRequirements';
import { contactConfigurationPaths, profileConfigurationPaths, profileDisabilityCapacityKey } from './shared/applicationDetailRequirements';
import { effectiveHealthPages, healthDetailLimitKey, isHealthPage } from './shared/healthRequirements';
import { contentProjectionKey, reviewPresentationKey, signingPreviewPath } from './shared/submissionRequirements';
import { resolveReviewLegalSections } from '../../../config/reviewExperience';
import { healthRoutingRows } from '../../../content/docs/flows/healthRouting';
import { homeNoticePath, resumeConfigurationPaths, sessionConfigurationPaths } from './shared/workflowLibrary';
import { readableValue } from './shared/libraryRecordColumns';
import { configurationRows } from './configurations/configurationRows';
import { urlParameterRows } from './configurations/UrlParametersLibrary';
import { coverageProductRows } from './coverage/coverageProductRows';
import { libraryTemplateNames, matchesLibraryProject, templateLabels } from '../../../domain/libraryProjectState';
import express from '../../../../requirements/global/express.json';
import { readSharedCatalogFile } from '../../../test/sharedCatalogFile';

const catalog: LibraryCatalog = { ...readSharedCatalogFile(), revision: 'test' };

describe('Library requirements ownership and relationships', () => {
  it('publishes every confirmed authored rule and workflow once and resolves ordered references', () => {
    const { data } = projectLibraryCatalog(catalog);
    const rows = libraryRequirementRows({ ...catalog, data }, 'all');
    const globals = rows.filter(row => row.requirementsJson && row.dataset === 'rules' && row.status === 'Confirmed requirement; declarative');
    const folders = { rules: 'rules', workflows: 'flows/workflows' };
    const authored = Object.entries(folders).flatMap(([kind, path]) => {
      const folder = `requirements/global/${path}`;
      return readdirSync(folder).filter(file => file.endsWith('.json')).flatMap(file => {
        const records = JSON.parse(readFileSync(`${folder}/${file}`, 'utf8'))[kind] as Array<{ id: string; status: string }>;
        return records.filter(record => record.status === 'confirmed').map(record => record.id);
      });
    });
    expect(globals.map(row => row.key).sort()).toEqual(authored.sort());
    expect(globals.every(row => row.site === 'Global template')).toBe(true);
    expect(rows.filter(row => row.requirementsJson && row.dataset === 'rules' && row.status === 'Planned').every(row => row.site !== 'Global template')).toBe(true);
    const definitions = new Set([...globals.map(row => row.key), ...data.rules.map(row => row.key)]);
    for (const row of globals) for (const key of row.dependsOn) expect(definitions.has(key), `${row.key} → ${key}`).toBe(true);
    for (const { definition: step } of data.flowSteps) {
      for (const key of [...(step.ruleKeys ?? []), ...(step.workflowKeys ?? [])]) expect(definitions.has(key), `${step.id} → ${key}`).toBe(true);
    }
    for (const record of express.records) for (const step of record.steps ?? []) {
      if (typeof step === 'string') continue;
      const rule = globals.find(row => row.key === step.reference);
      if (rule) expect(matchesLibraryProject(rule, { state: 'Future', template: 'express' }), step.reference).toBe(true);
      else expect(express.records.some(row => row.id === step.reference), step.reference).toBe(true);
    }
    const names = (id: string) => libraryTemplateNames(globals.find(row => row.key === id));
    for (const id of ['beneficiary-intake-path', 'payment-intake-path']) expect(names(id)).toEqual(['Multi-page', 'Single-page']);
    for (const id of ['beneficiary-records-path', 'payment-entry-and-validation']) expect(names(id)).toEqual(['Multi-page', 'Single-page', 'Express after approval']);
    expect(names('form-single-page-layout')).toEqual(['Single-page']);
    expect(names('review-and-consent-path')).toEqual(['Multi-page', 'Single-page', 'Express']);
  });

  it('shows the authored policy situs through the Library product projection across layouts', () => {
    const { data } = projectLibraryCatalog(catalog);
    for (const [site, product, situs] of [
      ['aafpins', 'li-10yr', 'IL'], ['ama-gi', 'di-short-term', 'IL'], ['nso', 'li-50plus', 'AL'], ['waepa', 'di-short-term', 'VA'],
    ]) {
      expect(coverageProductRows(data, site).find(row => row.id === product)?.situs).toBe(situs);
    }
  }, 60000);

  it('builds all Rules tables from one fresh-start projection', () => {
    const compile = vi.spyOn(requirementCompiler, 'compileRequirementCatalog');
    try {
      const rows = libraryRequirementRows(catalog, 'asce');
      expect(rows.some(row => row.dataset === 'productAmountRules')).toBe(true);
      expect(rows.some(row => row.key === 'recovery-offline-feedback')).toBe(true);
      expect(rows.find(row => row.key === 'coverage-selection-policy')).toMatchObject({
        site: 'Global template', behavior: expect.stringContaining('Quote validates these elections for an estimate'),
      });
      expect(rows.find(row => row.key === 'payment-defaults-and-sharing')).toMatchObject({
        site: 'Global template', behavior: expect.stringContaining('Leave Payment Method unanswered unless'),
      });
      expect(compile).toHaveBeenCalledTimes(1);
    } finally { compile.mockRestore(); }
  });
  it('shows the confirmed form transition in the Library and Storybook from the same workflow', () => {
    const transition = navigation.workflows.find(workflow => workflow.id === 'form-next-transition')!;
    const global = libraryRequirementRows(catalog, 'all').filter(row => row.key === transition.id);
    expect(global).toEqual([expect.objectContaining({
      name: transition.name,
      behavior: expect.stringContaining(transition.statement),
      site: 'Global template',
      status: 'Confirmed requirement; declarative',
      hierarchy: ['application', 'Navigation and layout', 'Workflows'],
      implementation: 'requirements/global/flows/workflows/navigation.json',
      pages: expect.arrayContaining(['membership', 'eligibility']),
    })]);
    expect(global[0].pages).not.toContain('receipt');
    expect(global[0].dependsOn).toEqual(expect.arrayContaining(['form-submit-validation', 'form-next-save', 'form-navigation-destination']));
    expect(global[0].previousKeys).toContain('form-next-intermediate-step');
    expect(libraryRequirementRows(catalog, 'all').some(row => row.key === 'rule-persistence-progress-saved-feedback')).toBe(false);
    expect(libraryRequirementRows(catalog, 'asce').filter(row => row.key === transition.id)).toEqual(global);
    expect(supportedRuleTemplates.every(template => ruleAppliesToTemplate(global[0], template))).toBe(true);

    const story = document.createElement('div');
    story.innerHTML = renderToStaticMarkup(createElement(PageNav, PageNavTransitioningStory.args));
    const button = story.querySelector('button[type="submit"]');
    expect(button?.hasAttribute('disabled')).toBe(true);
    expect(button?.querySelector('[role="progressbar"]')).not.toBeNull();
    expect(story.querySelector('.MuiSkeleton-root')).toBeNull();
    expect(formTransitionExamples['form-transition-loading'].map(([id]) => id)).toEqual([
      'navigation-pagenav--transitioning',
      'application-patterns-application-page-template--initial-transition',
    ]);
    expect(formRules.rules.find(rule => rule.id === 'form-transition-loading')!.statement).not.toMatch(/skeleton/i);
  });
  it('inherits message show/hide conditions from one global rule under Site filters', () => {
    const recovery = JSON.parse(readFileSync('requirements/global/rules/recovery.json', 'utf8')).rules as Array<{ id: string; statement: string }>;
    const ids = ['recovery-offline-feedback', 'recovery-inline-feedback', 'recovery-transient-notifications', 'recovery-operation-status-boundary', 'application-session-warning'];
    const global = libraryRequirementRows(catalog, 'all').filter(row => ids.includes(row.key));
    expect(global).toHaveLength(ids.length);
    for (const rule of global) {
      expect(rule).toMatchObject({ site: 'Global template', requirementsJson: true, implementation: 'requirements/global/rules/recovery.json', status: 'Confirmed requirement; declarative' });
      expect(rule.behavior).toBe(recovery.find(record => record.id === rule.key)!.statement);
    }
    expect(global.find(row => row.key === 'recovery-offline-feedback')?.behavior).toContain('next browser online event');
    expect(global.find(row => row.key === 'recovery-operation-status-boundary')?.behavior).toContain('must not imply a confirmed external operation outcome');
    // Shared rules stay global and visible for differing effective-Site families;
    // applicant/product cases and message behavior already have their own tests.
    for (const site of ['asce', 'waepa-gi']) {
      const rows = libraryRequirementRows(catalog, site);
      expect(rows.filter(row => ids.includes(row.key))).toEqual(global);
      const mfa = rows.find(row => row.key === 'resume-mfa-lifecycle');
      expect(mfa).toMatchObject({ site: 'Global template', implementation: 'requirements/global/rules/advisor-resume.json' });
      expect(mfa?.behavior).toContain('during the configured final interval');
      expect(rows.find(row => row.key === 'resume-request-cooldowns')?.behavior).toContain('Hide that timed issue when the deadline elapses');
    }
  }, 60000);
  it.skipIf(!catalog.data.sites.some(site => site.key === 'ama'))('exposes AMA scoped behavior and shared service/policy owners in the actual Rules view', () => {
    const ama = libraryRequirementRows(catalog, 'ama');
    expect(ama.find(row => row.key === 'rule-coverage-ama-active-work')).toMatchObject({ site: 'ama', implementation: expect.stringContaining('src/domain/effectiveSite.ts') });
    expect(ama.some(row => row.key === 'template.product-eligibility-facts.di-step-rated.member' && row.dataset === 'configurationValues')).toBe(true);
    expect(ama.find(row => row.key === 'resume-verification-and-return')).toMatchObject({ site: 'Global template', implementation: 'requirements/global/rules/advisor-resume.json' });
    expect(ama.find(row => row.key === 'resume-verification-and-return')?.hierarchy).toEqual(['application', 'Advisor and Resume', 'Handoff, verification and recovery']);
    expect(libraryRequirementRows(catalog, 'asce').some(row => row.key === 'rule-coverage-ama-active-work')).toBe(false);
  });
  it('accounts for every snapshot table exactly once', () => {
    const tables = Object.values(libraryOwners).flat();
    expect(new Set(tables).size).toBe(tables.length);
    expect([...tables].sort()).toEqual([...new Set(normalizedSnapshotTables)].sort());
  });
  it('separates settings, derived decisions and stored application state', () => {
    expect(flagOwner('configuration')).toBe('configurations');
    expect(flagOwner('derived-runtime')).toBe('rules');
    expect(flagOwner('application-record')).toBe('flows');
    const rules = libraryRequirementRows(catalog, 'asce');
    expect(rules.some(row => row.key === 'application.has-underwritten-coverage')).toBe(true);
    expect(rules.some(row => row.key === 'qd.decision' || row.key === 'site.has-product-rates')).toBe(false);
    expect(configurationRows(catalog, 'asce').find(row => row.key === 'site.has-product-rates')?.values).toBe('Not configured');
  });
  it('keeps business policy values in rules and configuration references free of duplicate values', () => {
    const definition = catalog.data.configurationDefinitions.find(row => row.definition.target?.kind === 'product-benefit-policy' && catalog.data.configurationValues.some(value => value.configurationKey === row.key && value.siteKey === 'asce'))!;
    expect(configurationOwner(definition)).toBe('rules');
    const configurations = configurationRows(catalog, 'all');
    expect(configurations.find(row => row.key === definition.key)).toMatchObject({ owner: 'rules', values: 'See owning requirements' });
    expect(libraryRequirementRows(catalog, 'all').some(row => row.key === definition.key && row.dataset === 'configurationValues')).toBe(true);
  }, 60000);
  it('distinguishes an inherited policy from a Site assignment under the same global definition', () => {
    const asce = libraryRequirementRows(catalog, 'asce');
    expect(asce.find(row => row.key === 'routing.gates' && row.businessAssignment)?.assignmentScope).toBe('Inherited global default');
    expect(asce.find(row => row.key === 'shared.review-policy' && row.status === 'Stored policy')?.assignmentScope).toBe('Inherited global default');
    const ama = libraryRequirementRows(catalog, 'ama');
    expect(ama.find(row => row.key === 'shared.review-policy' && row.status === 'Stored policy')?.assignmentScope).toBe('Site assignment');
  });
  it('derives collection settings from canonical Site page assignments despite stale saved values', () => {
    const rows = configurationRows(catalog, 'asce');
    expect(rows.find(row => row.key === 'pages.requirements.beneficiary')).toMatchObject({ owner: 'configurations', scope: 'Global template', values: 'Default: Optional', source: 'requirements/global/pages/defaults.json#pages/beneficiary' });
    expect(rows.find(row => row.key === 'pages.requirements.payment')).toMatchObject({ owner: 'configurations', values: 'Optional\nDefault: Required' });
    const changed = structuredClone(catalog);
    changed.data.sitePages.find(row => row.siteKey === 'asce' && row.pageKey === 'payment')!.requirement = 'none';
    expect(configurationRows(changed, 'asce').find(row => row.key === 'pages.requirements.payment')?.values).toBe('Optional\nDefault: Required');
    expect(rows.some(row => row.key === 'ownership.asce.page-participation')).toBe(false);
    expect(rows.some(row => row.key === 'config-pages-requirements-beneficiary-payment')).toBe(false);
  });
  it('shows one definition with effective collection and workflow values for every enrolled Site and intake layout', () => {
    const projected = projectLibraryCatalog(catalog);
    expect(projected.data.sites).toHaveLength(13);
    const targets = ['payment', 'beneficiary'] as const;
    const globalRows = configurationRows(projected, 'all');
    const definitionKeys = (rows: ReturnType<typeof configurationRows>) =>
      rows.filter(row => row.owner === 'configurations' || row.owner === 'themes').map(row => row.key);
    const globalDefinitions = definitionKeys(globalRows);
    expect(new Set(globalDefinitions).size).toBe(globalDefinitions.length);
    const workflowPaths = [homeNoticePath, ...resumeConfigurationPaths, ...sessionConfigurationPaths];
    for (const path of workflowPaths) expect(globalRows.filter(row => row.path === path)).toHaveLength(1);
    for (const page of targets) {
      expect(globalRows.filter(row => row.key === `pages.requirements.${page}`)).toHaveLength(1);
    }
    for (const path of eligibilityConfigurationPaths) expect(globalRows.filter(row => row.path === path), path).toHaveLength(1);
    for (const path of [...profileConfigurationPaths, ...contactConfigurationPaths]) {
      expect(globalRows.filter(row => row.path === path && row.owner === 'configurations'), path).toHaveLength(1);
    }
    expect(globalRows.filter(row => row.referenceKey === 'coverage-deduct-inforce-amount')).toHaveLength(1);
    expect(globalRows.filter(row => row.key === healthDetailLimitKey)).toHaveLength(1);
    expect(globalRows.filter(row => row.key === reviewPresentationKey)).toHaveLength(1);
    expect(globalRows.filter(row => row.path === signingPreviewPath)).toHaveLength(1);
    expect(contentProjectionKey('receipt.underwriting-note')).toBe('receipt.underwritingNote');
    expect(contentProjectionKey('receipt.payment-notice')).toBe('receipt.paymentNotice');
    const fixedValues = [...resumeSettings.configurations, ...sessionSettings.configurations].map(definition => readableValue(definition.default));
    for (const { key, templateType } of projected.data.sites) {
      const site = resolveCompiledPrototypeLibrary(projected.data, key, projected.revision);
      const settings = configurationRows(projected, key);
      const siteDefinitions = definitionKeys(settings);
      expect(new Set(siteDefinitions).size, key).toBe(siteDefinitions.length);
      expect(settings.find(row => row.key === 'site.templateType')?.effectiveValue).toBe(templateLabels[templateType]);
      const legal = resolveReviewLegalSections(site);
      expect(settings.find(row => row.key === reviewPresentationKey)?.effectiveValue)
        .toContain(`Electronic Consent · ${legal['electronic-consent'].maxHeight} px scrollable viewport`);
      const health = effectiveHealthPages(site);
      expect(settings.find(row => row.key === healthDetailLimitKey)?.effectiveValue)
        .toContain('Up to 10 records per question and adult');
      const experience = site.client.applicantExperience;
      const value = (path: string) => settings.find(row => row.path === path)?.effectiveValue;
      expect(value('applicantExperience.physicianInformation')).toBe(readableValue(experience?.physicianInformation ?? true));
      expect(value('applicantExperience.otherCoverageInformation')).toBe(readableValue(experience?.otherCoverageInformation ?? true));
      expect(value('applicantExperience.contact.hideBusinessAddress')).toBe(readableValue(experience?.contact?.hideBusinessAddress ?? false));
      expect(value('applicantExperience.contact.hideCorrespondence')).toBe(readableValue(experience?.contact?.hideCorrespondence ?? false));
      const capacity = settings.find(row => row.key === profileDisabilityCapacityKey)?.effectiveValue;
      expect(capacity).toContain(`${site.fieldCollections.selfDisabilityCompanies.minItems ?? 0}–${site.fieldCollections.selfDisabilityCompanies.maxItems} companies`);
      expect(settings.find(row => row.path === 'coverages.estimatedRateDisplay.defaultFrequency')?.effectiveValue)
        .toBe(site.client.coverages.estimatedRateDisplay?.defaultFrequency ?? 'monthly');
      expect(settings.find(row => row.path === 'coverages.estimatedRateDisplay.showFrequencyToggle')?.effectiveValue)
        .toBe(readableValue(site.client.coverages.estimatedRateDisplay?.showFrequencyToggle ?? false));
      const childLimit = settings.find(row => row.path === childLimitPath);
      expect(childLimit?.effectiveValue).toBe(String(site.fieldCollections.children.maxItems));
      if (key === 'abe') expect(childLimit?.valueSource).toBe('Inherited global default');
      expect(settings.find(row => row.path === 'tpaIntegration.mode')?.effectiveValue).toBe(site.client.tpaIntegration?.mode ?? 'none');
      for (const template of ['multi', 'single', 'express'] as const) {
        const order = resolveIntakeFormFlow(template, site.pages);
        expect(order.filter(page => ['review', 'docusign', 'receipt'].includes(page)), `${key}/${template}/Submission`)
          .toEqual(['review', 'docusign', 'receipt']);
        expect(order.filter(page => isHealthPage(page) && health.has(page)), `${key}/${template}/Health`)
          .toEqual(healthRoutingRows.map(row => row.pageId).filter(page => health.has(page)));
        const rate = site.site.configuration.ratePresentationPolicies[0]?.value;
        const home = site.client.features?.homePageVariant ?? 'default';
        const actual = resolveHomePresentation(home, isRatePresentationPolicy(rate) ? rate : undefined, layoutForTemplate(template));
        expect(['default', 'quoteFirst'].includes(actual), `${key}/${template}/Home Quote`)
          .toBe(template !== 'single' && ['default', 'quoteFirst'].includes(home) && isRatePresentationPolicy(rate) && rate.quoteToolEnabled);
        expect(order).toContain('coverage');
        expect(order.filter(page => page === 'contact' || page === 'profile'), `${key}/${template}/Application details`).toEqual(['contact', 'profile']);
        expect(order.slice(order.indexOf('membership'), order.indexOf('membership') + 2), `${key}/${template}`).toEqual(['membership', 'eligibility']);
      }
      expect(settings.find(row => row.path === homeNoticePath)?.effectiveValue).toBe(readableValue(site.client.features?.homeLandingNotice ?? false));
      for (const [index, path] of workflowPaths.slice(1).entries()) {
        expect(settings.find(row => row.path === path)).toMatchObject({ effectiveValue: fixedValues[index], valueSource: 'Inherited global default' });
      }
      for (const page of targets) {
        const mode = site.site.configuration.pages.find(row => row.key === page)!.requirement;
        expect(settings.filter(row => row.key === `pages.requirements.${page}`)).toEqual([
          expect.objectContaining({ effectiveValue: library.pageRequirements[mode], valueSource: expect.any(String) }),
        ]);
        for (const template of ['multi', 'single', 'express'] as const) {
          expect(resolveIntakeFormFlow(template, site.pages).includes(page), `${key}/${template}/${page}`).toBe(template !== 'express' && mode !== 'none');
        }
      }
    }
  }, 60000);

  it('shows each Coverage setting once with the effective product and applicant assignments', () => {
    const configurations = configurationRows(catalog, 'asce');
    const settings = configurations.filter(row => row.referenceKey === 'coverage-minimum-work-hours');
    expect(settings).toEqual([expect.objectContaining({
      scope: 'Global template',
      group: 'Eligibility by product',
      productAssignments: expect.arrayContaining([expect.objectContaining({ siteKey: 'asce', applicants: 'Member, Spouse', value: '30' })]),
      valueSource: expect.stringContaining('/asce/coverage/assignments.json'),
    })]);
    expect(configurations.find(row => row.referenceKey === 'coverage-verified-existing-minimum-amount')?.group).toBe('Coverage product/applicant policy');
  });
  it('uses one shared rule per family and separates the Express collection rules from intake routing', () => {
    const global = libraryRequirementRows(catalog, 'all');
    const site = libraryRequirementRows(catalog, 'asce');
    const families = {
      'payment-effective-product-elections': 'Payment',
      'coverage-page-stages': 'Coverage',
      'applicant-product-eligibility': 'Eligibility',
    };
    for (const [id, family] of Object.entries(families)) {
      const definitions = global.filter(row => row.key === id);
      expect(definitions).toEqual([expect.objectContaining({ site: 'Global template', categories: [family] })]);
      expect(site.filter(row => row.key === id)).toEqual(definitions);
    }
    const expressScope = { state: 'All', template: 'express' } as const;
    expect(matchesLibraryProject(site.find(row => row.key === 'payment-effective-product-elections')!, expressScope)).toBe(true);
    expect(matchesLibraryProject(site.find(row => row.key === 'payment-product-participation')!, expressScope)).toBe(false);
    expect(global.some(row => row.key === 'rule-coverage-category-selection-and-two-step-product-reveal')).toBe(false);
    expect(global.some(row => row.key === 'rule-coverage-per-applicant-product-selection')).toBe(false);
  });
  it.skipIf(!catalog.data.sites.some(site => site.key === 'ama'))('shows the assigned product order once and keeps applicant scope explicit', () => {
    const compiled = projectLibraryCatalog(catalog);
    const ama = resolveCompiledPrototypeLibrary(compiled.data, 'ama', compiled.revision);
    const settings = configurationRows(compiled, 'ama');
    const order = settings.filter(row => row.key === 'requirements:product-order' || row.path === 'coverages.productOrder');
    expect(order).toHaveLength(1);
    expect(order[0].values.split('\n\n')[0].split('\n')).toEqual(ama.client.coverages.productOrder);
    expect(order[0].values.split('\n\n')[1]).toMatch(/^Default:\n/);
    expect(settings.filter(row => row.name === 'Coverage amount dropdown order')).toHaveLength(1);
    expect(configurationRows(compiled, 'all').find(row => row.key === order[0].key)?.values).toContain(`${ama.site.name.value}:\n${ama.client.coverages.productOrder?.join('\n')}`);

    const asce = configurationRows(compiled, 'asce');
    const notes = asce.find(row => row.key === 'requirements:product-applicant-notes')!;
    const spouseLabel = library.applicants.spouse.label;
    expect(notes.values).toContain(`${spouseLabel}:\nSpouse benefit amount may not exceed`);
    expect(asce.find(row => row.path === 'applicantExperience.coveredPeople')?.options).toBe(Object.values(library.applicants).map(role => role.label).join('\n'));
  }, 60000);
  it('shows shared routing execution under Rules while configuration contains references', () => {
    const rows = libraryRequirementRows(catalog, 'asce');
    const routing = rows.find(row => row.key === 'rule-application-flow-beneficiary-routing');
    expect(routing).toMatchObject({ status: 'Executable routing rule' });
    expect(routing?.behavior).toContain('Routing definition:');
    const definition = catalog.data.configurationDefinitions.find(row => row.key === 'routing.gates')!;
    expect(configurationOwner(definition)).toBe('rules');
    expect(configurationRows(catalog, 'asce').find(row => row.key === definition.key)).toMatchObject({ owner: 'rules', values: 'See owning requirements' });
  });
  it('shows canonical amount assignments and ignores stale saved product availability', () => {
    const rows = libraryRequirementRows(catalog, 'asce');
    expect(new Set(rows.map(row => row.id)).size).toBe(rows.length);
    const amounts = rows.filter(row => row.dataset === 'productAmountRules');
    expect(amounts.length).toBeGreaterThan(0);
    expect(amounts.every(row => row.site === 'asce')).toBe(true);
    expect(amounts.some(row => row.behavior.includes('Increment:') && row.behavior.includes('Minimum:'))).toBe(true);
    const changed = structuredClone(catalog);
    const product = amounts[0].product;
    changed.data.siteProducts.find(row => row.productKey === product && row.siteId === 'asce')!.enabled = false;
    expect(libraryRequirementRows(changed, 'asce').some(row => row.product === product && row.dataset !== 'siteProducts')).toBe(true);
    expect(libraryRequirementRows(changed, 'asce').find(row => row.product === product && row.dataset === 'siteProducts')?.status).toBe('Enabled assignment');
  }, 60000);
  it('shows WAEPA age-band criteria without exposing the limit relationship or copying caps to WAEPA GI', () => {
    const caps = (site: string) => libraryRequirementRows(catalog, site).filter(row => row.dataset === 'aggregateLimits' && row.product === 'li-group-term');
    const standard = caps('waepa');
    const member = standard.find(row => row.applicant === 'member')!;
    const spouse = standard.find(row => row.applicant === 'spouse')!;
    expect(member.behavior).toContain('Minimum Age Years: 60\nMaximum Age Years: 64\nMaximum: 1200000');
    expect(spouse.behavior).toContain('Minimum Age Years: 60\nMaximum Age Years: 64\nMaximum: 500000');
    expect(standard.every(row => !row.behavior.includes('Aggregate Limit Key:'))).toBe(true);
    expect(caps('waepa-gi').some(row => standard.some(cap => cap.key === row.key))).toBe(false);
  }, 60000);
  it('keeps planned requirements visible and their status explicit', () => {
    const rows = libraryRequirementRows(catalog, 'all');
    expect(rows.some(row => row.status === 'Planned')).toBe(true);
    const plan = rows.find(row => row.key === 'basic-protection-package');
    expect(plan).toMatchObject({ site: 'avmalifetrustgrad', status: 'Planned' });
    expect(libraryRequirementRows(catalog, 'avmalifetrustgrad')).toContainEqual(plan);
    const avma = libraryRequirementRows(catalog, 'avmalifetrust');
    expect(avma).not.toContainEqual(plan);
    for (const [key, product] of [
      ['avma-45plus-portal-health-questions', 'li-50plus'],
      ['avma-short-term-disability-portal-health-questions', 'di-short-term'],
    ]) {
      const question = avma.find(row => row.key === key);
      expect(question).toMatchObject({ site: 'avmalifetrust', product, status: 'Planned' });
      expect(rows).toContainEqual(question);
    }
    const library = resolveCompiledPrototypeLibrary(projectLibraryCatalog(catalog).data, 'avmalifetrustgrad', catalog.revision);
    expect(library.products.find(product => product.id === 'di-basic-protection')).toMatchObject({
      name: 'Basic Protection Package', benefitAmountElection: false,
    });
    expect(rows.find(row => row.key === 'graduate-future-purchase-option')).toBeUndefined();
    expect(rows.find(row => row.key === 'avmalifetrustgrad.di-ltd.member.fuw.17-49')).toMatchObject({
      site: 'avmalifetrustgrad', dataset: 'underwritingBands', behavior: expect.stringContaining('Maximum Amount: 12500'),
    });
    expect(library.products.find(product => product.id === 'di-ltd')?.riders).toEqual([expect.objectContaining({ id: 'fpo', hasAmount: true, applicants: ['member'] })]);
  }, 60000);
  it('joins canonical URL definitions and ignores superseded saved Site assignments', () => {
    const rows = urlParameterRows(catalog, 'asce');
    expect(rows.find(row => row.parameter === 'category')?.values).toEqual(['li', 'di', 'oo', 'sh', 'ad', 'all']);
    expect(rows.find(row => row.parameter === 'app')?.status).toBe('Unresolved');
    expect(rows.filter(row => ['campaign', 'URLClickedFrom'].includes(row.parameter)).every(row => row.status === 'Planned')).toBe(true);
    expect(rows.every(row => row.siteSettings === 'No site assignment recorded')).toBe(true);
    const changed = structuredClone(catalog);
    const key = rows[0].key;
    changed.data.siteUrlParameters.push({ id: 'test', key: 'test', displayId: 1, providedBy: null, sourceReference: 'test', siteKey: 'asce', urlParameterKey: key, enabled: false, defaultValue: 'test-default' });
    expect(urlParameterRows(changed, 'asce').find(row => row.key === key)?.siteSettings).toBe('No site assignment recorded');
    expect(urlParameterRows(changed, 'waepa').map(row => row.key)).toEqual(rows.map(row => row.key));
  }, 60000);
});
