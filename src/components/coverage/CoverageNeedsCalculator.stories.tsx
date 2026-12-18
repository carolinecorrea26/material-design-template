import type { Meta, StoryObj } from '@storybook/react-vite';
import { Box } from '@mui/material';
import CoverageNeedsCalculator from './CoverageNeedsCalculator';
import ComponentFixture from '../../../.storybook/fixtures/ComponentFixture';
import { getNeedsCalculatorTabs } from '../../config/fields/needsCalculatorFields';
import { requirementText } from '../../domain/requirementContent';

const meta = {
  id: 'coverage-commerce-coverageneedscalculator',
  title: 'Components/Coverage and pricing/Coverage-needs calculator',
  component: CoverageNeedsCalculator,
  parameters: {
    docs: { description: { component: 'Estimates Life and monthly Disability coverage needs using shared field definitions.' } },
    layout: 'padded',
  },
} satisfies Meta<typeof CoverageNeedsCalculator>;

export default meta;

export const Default: StoryObj = {
  render: () => (
    <Box sx={{ maxWidth: 420 }}>
      <ComponentFixture>{fixture => (
        <CoverageNeedsCalculator tabs={getNeedsCalculatorTabs(fixture)} copy={fixture.content.coverage.needsCalculator}
          title={requirementText('home.tools.needs-title')} />
      )}</ComponentFixture>
    </Box>
  ),
};
