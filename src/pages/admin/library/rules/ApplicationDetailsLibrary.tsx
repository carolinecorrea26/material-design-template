import { Box, Stack, Typography } from '@mui/material';
import { useMemo, type ReactNode } from 'react';
import beneficiaryPage from '../../../../../requirements/global/pages/definitions/beneficiary.json';
import { formatUSD } from '../../../../utils/formatUSD';
import { isBeneficiaryNotePolicy } from '../../../../domain/beneficiaryNotes';
import { collectsBeneficiaries, isBeneficiaryParticipationPolicy } from '../../../../domain/beneficiaryParticipation';
import { contactEmployerCoverageCategories } from '../../../../domain/applicantExperience';
import { getCoverageCategories } from '../../../../config/coverageCategories';
import { requirementText } from '../../../../domain/requirementContent';
import { freshStartSource } from '../../../../domain/freshStartCatalog';
import { expressLibraryPage } from '../../../../domain/libraryProjectState';
import { resolvePageCatalog } from '../../../../domain/pageCatalog';
import { resolveCompiledPrototypeLibrary } from '../../../../domain/prototypeLibrary';
import { confirmedRequirementBehaviors } from '../../../../domain/requirementBehaviors';
import { collectionRequirements } from '../shared/collectionRequirements';
import CollectionStoryExamples from '../shared/CollectionStoryExamples';
import { compileLibraryCatalog } from '../../../../services/libraryCatalogService';
import { configurationRows } from '../configurations/configurationRows';
import EffectiveRequirementSettings, { type RequirementSetting } from '../configurations/EffectiveRequirementSettings';
import { libraryApplicantLabel } from '../shared/libraryApplicants';
import { humanize, libraryImplementation } from '../shared/libraryRecordColumns';
import { useLibraryCatalog } from '../shared/LibraryCatalogContext';
import LibraryLink from '../shared/LibraryLink';
import OrderedRequirementCards from '../shared/OrderedRequirementCards';
import StoryExampleLinks, { type StoryExampleLink } from '../shared/StoryExampleLinks';
import {
  financialCalculationsPath, isApplicationDetailPage, lifeReplacementNoticePath, profileCarrierParticipants, profileDisabilityCapacityKey, profileFinancialOffering,
} from '../shared/applicationDetailRequirements';

const pagePaths = new Map([
  ['beneficiary', 'beneficiary-intake-path'],
  ['contact', 'contact-details-path'],
  ['profile', 'profile-details-path'],
]);
const recordPath = 'beneficiary-records-path';
const submitPath = 'beneficiary-submit-checks';
const currentScope = { projectState: 'All', libraryTemplate: 'all' };
const expressScope = { projectState: 'All', libraryTemplate: 'express' };
const deferredBeneficiary = expressLibraryPage('beneficiary', { state: 'All', template: 'express' })!;
const { configurationBindings, pageDefaults } = freshStartSource();
const detailStories: Record<'profile' | 'contact', readonly StoryExampleLink[]> = {
  profile: [
    ['pages-profile-whole-page--empty', 'Profile field checks'],
    ['pages-profile-whole-page--restored-followups', 'Underwriting and Life follow-ups'],
    ['pages-profile-whole-page--spouse-only-disability', 'Spouse-only participation and SSN'],
    ['pages-profile-whole-page--without-physician-information', 'Physician information off'],
    ['pages-profile-whole-page--without-other-coverage-information', 'Other coverage off'],
    ['pages-profile-whole-page--disability-records', 'Validate an existing carrier record'],
    ['pages-profile-whole-page--financial-threshold', 'Financial threshold reached'],
    ['pages-profile-whole-page--below-financial-threshold', 'Below the financial threshold'],
    ['pages-profile-whole-page--advisor-handoff', 'Advisor send and return'],
  ],
  contact: [
    ['pages-contact-whole-page--empty', 'Residential address checks'],
    ['pages-contact-whole-page--restored-address', 'Business correspondence and restored address'],
    ['pages-contact-whole-page--business-same-as-home', 'Same as home and independent edits'],
    ['pages-contact-whole-page--dependent-only', 'Member address for dependent-only coverage'],
    ['pages-contact-whole-page--spouse-disability', 'Employer details for spouse-only Disability'],
    ['pages-contact-whole-page--product-scoped-business-information', 'Product exception with correspondence hidden'],
    ['pages-contact-whole-page--business-information-hidden', 'Business address and correspondence hidden'],
  ],
};

export default function ApplicationDetailsLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const { data } = useMemo(() => compileLibraryCatalog(catalog, siteKey), [catalog, siteKey]);
  const library = useMemo(() => siteKey === 'all' ? undefined : resolveCompiledPrototypeLibrary(data, siteKey, catalog.revision), [catalog.revision, data, siteKey]);
  const effective = library?.site.configuration;
  const requirementNames = useMemo(() => new Map(confirmedRequirementBehaviors().map(rule => [rule.id, rule.name])), []);
  const settings = useMemo(() => configurationRows(catalog, siteKey), [catalog, siteKey]);
  const setting = (id: string, view: 'portal' | 'applicants', value?: ReactNode): RequirementSetting[] => {
    const path = configurationBindings[id] ?? id;
    const row = settings.find(item => item.owner === 'configurations' && (item.key === path || item.path === path));
    return row ? [{
      key: id, label: <LibraryLink domain="configurations" filters={{ view, q: path, ...currentScope }}>{row.name}</LibraryLink>,
      value: value ?? row.effectiveValue ?? row.values, source: row.valueSource ?? 'Global definition',
    }] : [];
  };
  const productName = (key: string) => library?.products.find(product => product.id === key)?.name
    ?? data.products.find(product => product.key === key)?.definition.name ?? key;
  const applicant = (key: string) => libraryApplicantLabel(key) ?? key;
  const paths = resolvePageCatalog(data, library?.site.siteKey).flatMap(page => pagePaths.get(page.key) ?? []);
  const beneficiaryModeSetting = settings.find(row => row.key === 'pages.requirements.beneficiary');
  const mode = effective?.pages.find(page => page.key === 'beneficiary')?.requirement ?? pageDefaults.pages.beneficiary.requirement;
  const financial = library ? profileFinancialOffering(library) : undefined;
  const personalFields = effective?.pages.find(page => page.key === 'profile')?.fields;
  const ssn = (['member', 'spouse'] as const).map(person => {
    const key = person === 'member' ? 'social-security-number' : 'spouse-social-security-number';
    const assigned = personalFields?.find(field => field.key === key && field.included);
    const hasProducts = library?.products.some(product => product.applicants.includes(person));
    const definition = library ? assigned?.definition : data.fields.find(field => field.key === key)?.definition;
    const except = definition?.optionalForProducts?.filter(id => !library || library.products.some(product => product.id === id && product.applicants.includes(person)));
    const value = !definition || hasProducts === false ? 'Not collected on this Site'
      : !definition.required ? 'Optional'
        : except?.length ? `Optional when all selected products are among ${except.map(productName).join(', ')}. Required for other elections.`
          : 'Required when this adult applies';
    return { person, value, siteAssigned: !!assigned?.definition.optionalForProducts?.length };
  });
  const replacement = library?.client.applicantExperience?.profile?.lifeReplacementNotice;
  const productExceptions = effective?.beneficiaryParticipationPolicies[0];
  const participation = isBeneficiaryParticipationPolicy(productExceptions?.value) ? productExceptions.value : undefined;
  const notePolicy = effective?.beneficiaryNotePolicies[0];
  const businessProducts = library?.client.applicantExperience?.contact?.businessAddressProducts;
  const automaticCategories = getCoverageCategories(library?.client.coverages.categoryNames ?? {})
    .filter(category => contactEmployerCoverageCategories.includes(category.id)).map(category => category.label);
  const settingsByPage: Record<string, RequirementSetting[]> = {
    profile: [
      ...setting('physician-information', 'applicants'),
      ...setting('other-coverage-information', 'applicants'),
      ...setting(lifeReplacementNoticePath, 'applicants', replacement?.jurisdictions.join(', ')),
      ...setting(financialCalculationsPath, 'applicants', library?.client.applicantExperience?.profile?.financialCalculations?.calculations
        .map(calculation => requirementText(calculation.label)).join(' · ')),
      ...setting(profileDisabilityCapacityKey, 'portal', library && !profileCarrierParticipants(library).length
        ? 'Inactive on this Site' : undefined),
      {
        key: 'financial', label: <LibraryLink domain="rules" filters={{ q: 'profile-financial-questionnaire-applicability', ...currentScope }}>Financial questionnaire</LibraryLink>,
        value: financial ? <Stack spacing={0.5}>
          {financial.feature && <LibraryLink domain="configurations" filters={{ view: 'features', table: 'features', q: financial.feature.key }}>Site feature {financial.feature.enabled ? 'enabled' : 'disabled'}</LibraryLink>}
          {financial.policy?.enabled === false && <Typography variant="body2">Site policy disabled</Typography>}
          {financial.policy
            ? financial.policy.rules.map(rule => <Typography key={`${rule.productKeys.join('/')}:${rule.minimumAmount}`} variant="body2">
              {financial.disabled && 'Inactive · '}{rule.productKeys.map(productName).join(', ')} · {rule.inclusive ? 'At least' : 'More than'} {formatUSD(rule.minimumAmount, 0)} combined
            </Typography>)
            : <Typography variant="body2">{financial.questionSets.length
              ? `${financial.disabled ? 'Inactive · ' : ''}${financial.questionSets.map(product => productName(product.productKey)).join(', ')}`
              : 'No member product financial question sets assigned'}</Typography>}
        </Stack> : 'Assigned by effective Site and product',
        source: libraryImplementation(financial?.assignment?.provenance.at(-1)?.sourceReference ?? undefined, 'Product question assignments and Site feature'),
      },
      {
        key: 'ssn', label: <LibraryLink domain="rules" filters={{ q: 'profile-ssn-requiredness', ...currentScope }}>SSN requiredness</LibraryLink>,
        value: ssn.map(({ person, value }) => <Typography key={person} variant="body2">{applicant(person)} · {value}</Typography>),
        source: ssn.some(row => row.siteAssigned) ? 'Global definitions and Site field assignments' : 'Global field definitions and effective applicant participation',
      },
    ],
    contact: [
      ...setting('contact-hide-business-address', 'portal'),
      ...setting('contact-hide-correspondence', 'portal'),
      ...setting('contact-business-address-products', 'portal', businessProducts?.length
        ? businessProducts.map(productName).join(', ') : `Inherited categories · ${automaticCategories.join(' and ')} when business address is available`),
      ...setting('eligible-states-only', 'applicants'),
      ...setting('eligible-states', 'applicants'),
    ],
    beneficiary: [
      {
        key: 'mode', label: <LibraryLink domain="configurations" filters={{ view: 'portal', q: 'pages.requirements.beneficiary', ...currentScope }}>Collection mode</LibraryLink>,
        value: beneficiaryModeSetting?.effectiveValue ?? humanize(mode), source: beneficiaryModeSetting?.valueSource ?? 'Global page default',
      },
      ...setting('beneficiary-categories', 'portal'),
      {
        key: 'presentation', label: 'Category and product display',
        value: <Stack spacing={0.5}>{settings.filter(row => row.group === 'Category and product presentation' &&
          collectionRequirements.beneficiary.mapping.configurations.includes(row.referenceKey)).map(row =>
          <LibraryLink key={row.key} domain="configurations" filters={{ view: 'coverage', q: row.key }}>{row.name}</LibraryLink>)}</Stack>,
        source: 'Shared coverage presentation',
      },
      {
        key: 'capacity', label: <LibraryLink domain="rules" filters={{ q: 'beneficiary-maximum-beneficiaries', ...currentScope }}>Capacity per product, adult and designation</LibraryLink>,
        value: `${library?.fieldSurfaces.beneficiaryIndividual.maxItems ?? beneficiaryPage.surfaces.beneficiaryIndividual.definition.maxItems} individuals or ${library?.fieldSurfaces.beneficiaryTrust.maxItems ?? beneficiaryPage.surfaces.beneficiaryTrust.definition.maxItems} trust`,
        source: 'Compiled form definition',
      },
      ...(library ? [{
        key: 'participation',
        label: <LibraryLink domain="rules" filters={{ q: 'beneficiary-applicable-applicants-products' }}>Participation by product and applicant</LibraryLink>,
        source: 'Effective product/applicant assignments and participation rules',
        value: mode === 'none' ? 'The Site disables Beneficiary for all products.' : <Box component="ul" sx={{ m: 0, pl: 2 }}>
          {library.products.map(product => {
            const eligible = library.site.products.find(row => row.productKey === product.id)?.applicants ?? [];
            return <li key={product.id}>{product.name} · {eligible.map(({ applicantKey }) => {
              const conditional = participation?.rules.some(rule => rule.productKey === product.id && rule.applicantKey === applicantKey && rule.associationKeys);
              const collects = collectsBeneficiaries(library.site, product.id, product.categoryId, applicantKey);
              return `${applicant(applicantKey)}: ${conditional ? 'By Association' : collects ? 'Collect when elected' : 'Skip'}`;
            }).join(' · ')}</li>;
          })}
        </Box>,
      }] : []),
      ...(isBeneficiaryParticipationPolicy(productExceptions?.value) ? [{
        key: 'exceptions', label: <LibraryLink domain="rules" filters={{ q: productExceptions.key, ...currentScope }}>Product and Association exceptions</LibraryLink>,
        source: libraryImplementation(productExceptions.provenance.at(-1)?.sourceReference ?? undefined, 'Site participation assignment'),
        value: <Stack spacing={1}>{productExceptions.value.rules.map(rule => <Box key={`${rule.productKey}:${rule.applicantKey}:${rule.associationKeys?.join('/') ?? ''}`}>
          <Typography variant="body2">{productName(rule.productKey)} · {applicant(rule.applicantKey)} · {rule.collect ? 'Collect' : 'Skip'}</Typography>
          {rule.associationKeys && <details>
            <summary>{rule.associationKeys.length} Associations</summary>
            <Typography variant="body2">{rule.associationKeys.map(key => library?.associationContext.associations.find(association => association.id === key)?.name ?? key).join(', ')}</Typography>
          </details>}
        </Box>)}</Stack>,
      }] : []),
      ...(isBeneficiaryNotePolicy(notePolicy?.value) ? [{
        key: 'notes', label: <LibraryLink domain="content" filters={{ usedInPage: 'beneficiary', ...currentScope }}>Designation notes</LibraryLink>,
        value: notePolicy.value.notes.map(note => `${note.productKeys.map(productName).join(', ')} · ${note.applicants.map(applicant).join(', ')}`).join('\n'),
        source: libraryImplementation(notePolicy.provenance.at(-1)?.sourceReference ?? undefined, 'Site note assignment'),
      }] : []),
    ],
  };

  return <Stack component="section" spacing={2} aria-labelledby="application-details-paths">
    <Typography component="h2" id="application-details-paths" variant="h6">Profile, Contact and Beneficiary paths</Typography>
    <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
      <LibraryLink domain="rules" filters={{ view: 'form-transitions' }}>Form transitions and saving</LibraryLink>
      <LibraryLink domain="rules" filters={{ view: 'coverage-quote' }}>Coverage elections</LibraryLink>
    </Stack>
    <Box component="section" aria-labelledby="express-beneficiary-path">
      <Typography component="h3" id="express-beneficiary-path" variant="subtitle1" fontWeight={700}>Express Beneficiary after approval</Typography>
      <Box component="ol" sx={{ pl: 3 }}>
        {deferredBeneficiary.steps?.map(step => <Typography key={typeof step === 'string' ? step : step.reference} component="li" variant="body2">
          {typeof step === 'string' ? step : <LibraryLink domain="rules" filters={{ ...expressScope, q: step.reference }}>{requirementNames.get(step.reference)}</LibraryLink>}
        </Typography>)}
      </Box>
      <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
        <LibraryLink domain="pages" filters={{ ...expressScope, table: 'express-records', q: deferredBeneficiary.id }}>{deferredBeneficiary.name}</LibraryLink>
        <LibraryLink domain="validation" filters={{ ...expressScope, view: 'pages', pages: 'beneficiary' }}>Post-approval validations</LibraryLink>
      </Stack>
      <CollectionStoryExamples page="beneficiary" stage="approval" />
    </Box>
    <OrderedRequirementCards ids={[...paths, recordPath, submitPath]} details={id => {
      if (id === recordPath) return <>
        <LibraryLink domain="validation" filters={{ view: 'fields', pages: 'beneficiary' }}>Beneficiary record field checks</LibraryLink>
        <CollectionStoryExamples page="beneficiary" stage="entry" />
      </>;
      if (id === submitPath) return <>
        <LibraryLink domain="validation" filters={{ view: 'pages', pages: 'beneficiary' }}>Beneficiary page and dialog checks</LibraryLink>
        <CollectionStoryExamples page="beneficiary" stage="checks" />
      </>;
      const pageId = [...pagePaths].find(([, path]) => path === id)?.[0] as 'profile' | 'contact' | 'beneficiary' | undefined;
      if (!pageId) return null;
      const label = humanize(pageId);
      return <>
        <EffectiveRequirementSettings page={label} selected={!!library} rows={settingsByPage[pageId]} />
        <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
          <LibraryLink domain="validation" filters={{ view: pageId === 'contact' ? 'fields' : 'pages', pages: pageId }}>
            {pageId === 'contact' ? 'Contact field checks on Next' : `${label} checks on Next`}
          </LibraryLink>
          {pageId === 'profile' && <>
            <LibraryLink domain="validation" filters={{ view: 'fields', pages: pageId }}>Profile field checks</LibraryLink>
            <LibraryLink domain="validation" filters={{ view: 'fields', pages: pageId, q: 'di-company-' }}>Carrier record checks on Save and Next</LibraryLink>
          </>}
          {library && isApplicationDetailPage(pageId) && <LibraryLink domain="pages" filters={{ table: 'pages', q: pageId, ...currentScope }}>Selected Site page and intake preview</LibraryLink>}
        </Stack>
        {pageId === 'beneficiary' && <>
          {library && <LibraryLink domain="pages" filters={{ table: 'pages', q: 'beneficiary', ...currentScope }}>Selected Site page and intake preview</LibraryLink>}
          <CollectionStoryExamples page="beneficiary" stage="intake" />
        </>}
        {isApplicationDetailPage(pageId) && <StoryExampleLinks stories={detailStories[pageId]} />}
      </>;
    }} />
  </Stack>;
}
