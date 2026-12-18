import CoverageNeedsCalculator from '../../components/coverage/CoverageNeedsCalculator';
import { getNeedsCalculatorTabs } from '../../config/fields/needsCalculatorFields';
import { getContent } from '../../content';
import { requirementText } from '../../domain/requirementContent';

export default function ConfiguredCoverageNeedsCalculator() {
  return <CoverageNeedsCalculator tabs={getNeedsCalculatorTabs()} copy={getContent().coverage.needsCalculator}
    title={requirementText('home.tools.needs-title')} />;
}
