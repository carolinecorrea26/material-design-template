import { requirementText } from '../domain/requirementContent';
import { formatUSD } from './formatUSD';

// Keep whole-dollar ranges exact even when the amounts are shown in millions.
const compactUSD = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 6,
});

/** Shared wording for single amounts, ranges and open-ended coverage bounds. */
export function formatCoverageRange(
  { minAmount, maxAmount }: { minAmount?: number; maxAmount?: number },
  { compact = false } = {},
) {
  const formatAmount = (amount: number) => {
    if (!compact || !Number.isFinite(amount)) return formatUSD(amount, 0);
    return compactUSD.formatToParts(Math.round(amount))
      .map(part => part.type === 'compact' && part.value === 'K' ? 'k' : part.value)
      .join('');
  };
  if (minAmount == null && maxAmount == null) return requirementText('coverage.summary.variable-amount');
  if (minAmount != null && maxAmount != null) return minAmount === maxAmount ? formatAmount(minAmount) : requirementText('coverage.summary.amount-range', { minimum: formatAmount(minAmount), maximum: formatAmount(maxAmount) });
  if (minAmount != null) return requirementText('coverage.summary.starting-at', { minimum: formatAmount(minAmount) });
  return requirementText('coverage.summary.up-to', { maximum: formatAmount(maxAmount!) });
}
