import { Box, Divider, Link, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { getCoverageCategories } from '../../config/coverageCategories';
import { isAssociationEligibilityPolicy } from '../../domain/associationEligibilityPolicy';
import { resolveCoverageJourneyPolicy } from '../../domain/coverageJourneyPolicy';
import { getPrototypeLibrary } from '../../domain/prototypeLibrary';
import type { CoverageDefinition, CoverageRequirements } from '../../domain/coverage';
import type { ClientConfig } from '../../config/clients/types';
import { useComponentContent } from '../content/ComponentContentContext';
import { useInterfaceText } from '../content/useInterfaceText';

function PlanBrochure({ product }: { product: CoverageDefinition }) {
  const text = useInterfaceText();
  return product.brochureUrl
    ? <Link href={product.brochureUrl} target="_blank" rel="noopener noreferrer" variant="body2">{text('assistant-plan-brochure')}</Link>
    : null;
}

type CoverageGuideProps = { products: CoverageDefinition[]; client: ClientConfig };

function CoverageGroups({ products, client, renderProduct }: CoverageGuideProps & { renderProduct: (product: CoverageDefinition) => ReactNode }) {
  const categories = getCoverageCategories(client.coverages.categoryNames);
  const groups = [...new Set(products.map(product => product.categoryId))];
  return groups.map(id => {
    const { icon: Icon, label } = categories.find(category => category.id === id)!;
    return (
      <Box key={id} component="section">
        <Typography component="h4" variant="subtitle2" color="primary.dark" sx={{ mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
          <Icon />
          {label}
        </Typography>
        <Stack spacing={1} divider={<Divider />}>
          {products.filter(product => product.categoryId === id).map(product => (
            <Box key={product.id}>{renderProduct(product)}</Box>
          ))}
        </Stack>
      </Box>
    );
  });
}

export function AssistantCoverageGuide({ products, client }: CoverageGuideProps) {
  const text = useInterfaceText();
  const { home } = useComponentContent();
  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        {products.length ? text('assistant-coverage-intro') : home.noCoverageCategoriesMessage}
      </Typography>
      <CoverageGroups products={products} client={client} renderProduct={product => <>
        <Typography component="h5" variant="body2" fontWeight={700}>{product.name}</Typography>
        <Typography variant="body2" color="text.secondary">{product.description ?? product.definition}</Typography>
        <PlanBrochure product={product} />
      </>} />
    </Stack>
  );
}

type ApplicantCriteria = NonNullable<CoverageRequirements['eligibility']>[number];

function EligibilityCriteria({ rule, grouped, unavailable, replacementAge }: {
  rule: ApplicantCriteria;
  grouped?: boolean;
  unavailable?: boolean;
  replacementAge?: boolean;
}) {
  const text = useInterfaceText();
  const { shared } = useComponentContent();
  const details = [
    [rule.minimumAgeDays, 'assistant-minimum-age-days'],
    [rule.minimumAgeYears, 'assistant-minimum-age-years'],
    [rule.maximumAgeYears, 'assistant-maximum-age-years'],
    [rule.fullTimeStudentMaximumAgeYears, 'assistant-student-maximum-age'],
    [rule.minimumWorkHoursPerWeek, 'assistant-minimum-work-hours'],
  ] as const;
  const criteria = unavailable ? [text('assistant-association-unavailable')]
    : details.flatMap(([value, key]) => value == null ? [] : [text(key, { value: String(value) })]);
  if (!criteria.length) return null;
  const applicant = shared.applicantLabels[rule.applicantType];

  return (
    <Box component="section">
      <Typography component={grouped ? 'h6' : 'h5'} variant="subtitle2">
        {replacementAge ? text('assistant-association-age-replacement', { applicant }) : applicant}
      </Typography>
      <Box component="ul" sx={{ my: 0.5, pl: 2.5 }}>
        {criteria.map(item => <Typography key={item} component="li" variant="body2">{item}</Typography>)}
      </Box>
    </Box>
  );
}

function hasDisplayedCriteria(rule: ApplicantCriteria) {
  return [rule.minimumAgeDays, rule.minimumAgeYears, rule.maximumAgeYears, rule.fullTimeStudentMaximumAgeYears, rule.minimumWorkHoursPerWeek]
    .some(value => value != null);
}

function PlanEligibility({ product }: { product: CoverageDefinition }) {
  const text = useInterfaceText();
  const { shared } = useComponentContent();
  const site = getPrototypeLibrary()?.site;
  const scoped = site?.configuration.products.find(row => row.productKey === product.id)?.associationEligibilityPolicies ?? [];
  const associations = site && scoped.length ? resolveCoverageJourneyPolicy(site, product.id)?.associationChoices
    .filter(association => site.enabledAssociationKeys.includes(association.key)) ?? [] : [];
  const policy = scoped.length === 1 && isAssociationEligibilityPolicy(scoped[0].value) ? scoped[0].value : undefined;
  const applicantTypes = product.applicants.filter(applicant => !associations.length ||
    !associations.every(association => policy?.rules.some(rule => rule.associationKey === association.key && rule.applicantKey === applicant && !rule.eligible)),
  );
  const applicants = new Intl.ListFormat('en', { type: 'conjunction' }).format(applicantTypes.map(applicant => shared.applicantLabels[applicant]));
  const groups = associations.flatMap(association => {
    const rules = (policy?.rules ?? []).filter(rule => rule.associationKey === association.key && product.applicants.includes(rule.applicantKey));
    const criteria = rules.map(({ applicantKey, studentMaximumAgeYears, eligible, ageBounds, ...ages }) => ({
      rule: { ...ages, applicantType: applicantKey, fullTimeStudentMaximumAgeYears: studentMaximumAgeYears },
      unavailable: !eligible, replacementAge: ageBounds === 'replace',
    })).filter(item => item.unavailable || hasDisplayedCriteria(item.rule));
    return criteria.length ? [{ ...association, criteria }] : [];
  });
  const postedCriteria = (product.requirements?.eligibility ?? [])
    .filter(rule => applicantTypes.includes(rule.applicantType) && hasDisplayedCriteria(rule));
  return (
    <Box component="details">
      <Typography component="summary" variant="body2" sx={{ display: 'list-item', color: 'primary.main', cursor: 'pointer', fontWeight: 700, py: 0.5 }}>
        {product.name}
        {applicants && <Typography component="span" variant="body2" color="text.secondary" sx={{ display: 'block' }}>
          {text('assistant-eligible-applicants', { applicants })}
        </Typography>}
      </Typography>
      <Stack spacing={1} sx={{ pl: 1.5, pb: 0.5 }}>
        {scoped.length > 0 && postedCriteria.length > 0 && (
          <Typography component="h5" variant="subtitle2">{text('assistant-standard-criteria')}</Typography>
        )}
        {postedCriteria.map(rule => <EligibilityCriteria key={rule.applicantType} rule={rule} grouped={scoped.length > 0} />)}
        {groups.length > 0 && <>
          <Typography variant="body2" color="text.secondary">{text('assistant-association-criteria')}</Typography>
          {groups.map(({ key, label, criteria }) => (
            <Box component="section" key={key}>
              <Typography component="h5" variant="subtitle2" sx={{ mb: 0.5 }}>{label}</Typography>
              {criteria.map(({ rule, unavailable, replacementAge }) => (
                <EligibilityCriteria key={rule.applicantType} rule={rule} grouped unavailable={unavailable} replacementAge={replacementAge} />
              ))}
            </Box>
          ))}
        </>}
        {!groups.length && !postedCriteria.length && <Typography variant="body2" color="text.secondary">{text('assistant-no-plan-criteria')}</Typography>}
        <PlanBrochure product={product} />
      </Stack>
    </Box>
  );
}

export function AssistantEligibilityGuide({ products, client }: CoverageGuideProps) {
  const text = useInterfaceText();
  const { home } = useComponentContent();
  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">{text('inactivity-help-eligibility-description')}</Typography>
      <Typography variant="body2" color="text.secondary">{products.length ? text('assistant-select-plan') : home.noCoverageCategoriesMessage}</Typography>
      <CoverageGroups products={products} client={client} renderProduct={product => <PlanEligibility product={product} />} />
    </Stack>
  );
}
