import { Box, Divider, Link, Stack, TextField, Typography } from '@mui/material';
import { useState } from 'react';
import { getCoverageCategories } from '../../config/coverageCategories';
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

export function AssistantCoverageGuide({ products, client }: { products: CoverageDefinition[]; client: ClientConfig }) {
  const text = useInterfaceText();
  const { home } = useComponentContent();
  const categories = getCoverageCategories(client.coverages.categoryNames);
  const groupIds = [...new Set(products.map(product => product.categoryId))];

  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        {products.length ? text('assistant-coverage-intro') : home.noCoverageCategoriesMessage}
      </Typography>
      {groupIds.map(id => (
        <Box key={id} component="section">
          <Typography component="h4" variant="subtitle2" color="primary.dark" sx={{ mb: 1 }}>
            {categories.find(category => category.id === id)?.label}
          </Typography>
          <Stack spacing={1.25} divider={<Divider />}>
            {products.filter(product => product.categoryId === id).map(product => (
              <Box key={product.id}>
                <Typography component="h5" variant="body2" fontWeight={700}>{product.name}</Typography>
                <Typography variant="body2" color="text.secondary">{product.description ?? product.definition}</Typography>
                <PlanBrochure product={product} />
              </Box>
            ))}
          </Stack>
        </Box>
      ))}
    </Stack>
  );
}

function EligibilityCriteria({ rule }: { rule: NonNullable<CoverageRequirements['eligibility']>[number] }) {
  const text = useInterfaceText();
  const { shared } = useComponentContent();
  const details = [
    [rule.minimumAgeDays, 'assistant-minimum-age-days'],
    [rule.minimumAgeYears, 'assistant-minimum-age-years'],
    [rule.maximumAgeYears, 'assistant-maximum-age-years'],
    [rule.fullTimeStudentMaximumAgeYears, 'assistant-student-maximum-age'],
    [rule.minimumWorkHoursPerWeek, 'assistant-minimum-work-hours'],
  ] as const;
  const criteria = details.flatMap(([value, key]) => value == null ? [] : [text(key, { value: String(value) })]);
  if (!criteria.length) return null;

  return (
    <Box component="section">
      <Typography component="h4" variant="subtitle2">{shared.applicantLabels[rule.applicantType]}</Typography>
      <Box component="ul" sx={{ my: 0.5, pl: 2.5 }}>
        {criteria.map(item => <Typography key={item} component="li" variant="body2">{item}</Typography>)}
      </Box>
    </Box>
  );
}

export function AssistantEligibilityGuide({ products }: { products: CoverageDefinition[] }) {
  const text = useInterfaceText();
  const { home } = useComponentContent();
  const [selected, setSelected] = useState('');
  const product = products.find(row => row.id === selected) ?? products[0];
  if (!product) return <Typography variant="body2" color="text.secondary">{home.noCoverageCategoriesMessage}</Typography>;

  const scoped = getPrototypeLibrary()?.site.configuration.products.find(row => row.productKey === product.id)?.associationEligibilityPolicies;
  // Association-specific bounds can replace the ordinary criteria.
  const postedCriteria = (scoped?.length ? [] : product.requirements?.eligibility ?? []).filter(rule =>
    product.applicants.includes(rule.applicantType) &&
    [rule.minimumAgeDays, rule.minimumAgeYears, rule.maximumAgeYears, rule.fullTimeStudentMaximumAgeYears, rule.minimumWorkHoursPerWeek].some(value => value != null),
  );
  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">{text('inactivity-help-eligibility-description')}</Typography>
      <TextField select size="small" label={text('assistant-select-plan')} value={product.id}
        slotProps={{ select: { native: true }, inputLabel: { shrink: true } }} onChange={event => setSelected(event.target.value)}>
        {products.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </TextField>
      {postedCriteria.length
        ? postedCriteria.map(rule => <EligibilityCriteria key={rule.applicantType} rule={rule} />)
        : <Typography variant="body2" color="text.secondary">{text('assistant-no-plan-criteria')}</Typography>}
      <PlanBrochure product={product} />
    </Stack>
  );
}
