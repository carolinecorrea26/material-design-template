import { useMemo } from 'react';
import { getActiveClientCoverages } from '../../config/client/getActiveClientCoverages';
import { getPrototypeLibrary } from '../../domain/prototypeLibrary';
import { associationRatesSuppressed } from '../../domain/ratePresentation';
import { combineRateDisplays, rateDisplayForAmount, scaleRateDisplay, type RateDisplayState } from '../../domain/rateDisplay';
import { getCoverageAmountRequested, getOrderedDecisionEntries } from '../../utils/coverageDecisions';
import { monthsPerPayment, productMonthlyPremium } from '../../domain/pricing';
import { usePrototypeRates } from '../usePrototypeRates';
import type { ApplicationFormValues } from '../ApplicationFormContext';
import { getContent } from '../../content';
import { getSurfaceField } from '../../config/fields/storedSurfaces';
import { paymentFrequencyFieldValue, readPaymentFrequency } from '../../domain/paymentPolicy';
import { requirementText } from '../../domain/requirementContent';

export function paymentPeriod(value: unknown) {
  const frequency = readPaymentFrequency(value) ?? 'monthly';
  return { label: paymentFrequencyFieldValue(frequency), months: monthsPerPayment(frequency) };
}
export function estimateCostTitle(value: unknown) {
  const frequency = readPaymentFrequency(value) ?? 'monthly';
  const option = getSurfaceField('paymentControls', 'payment-frequency')?.options?.find(option => option.value === paymentFrequencyFieldValue(frequency));
  const label = option?.label.toLowerCase().replace(/^(semi)?annually$/, '$1annual');
  return requirementText('payment.estimated-cost', { frequency: label ?? frequency });
}
export function paymentPeriodSuffix(value: unknown) {
  return ({ 1: '/mo', 3: '/quarter', 6: '/6 months', 12: '/yr' } as Record<number, string>)[paymentPeriod(value).months];
}
export function monthlyEquivalent(display: RateDisplayState, months: number): RateDisplayState {
  return scaleRateDisplay(display, 1 / months);
}
export function estimateSummary(items: Array<{ period: string; display: RateDisplayState; monthly: RateDisplayState }>) {
  const periods = [...new Set(items.map(item => item.period))];
  const common = periods.length === 1 ? periods[0] : undefined;
  const label = common ? estimateCostTitle(common) : requirementText('payment.estimated-monthly-equivalent');
  const suffix = paymentPeriodSuffix(common);
  return { display: combineRateDisplays(items.map(item => common ? item.display : item.monthly)), label, suffix };
}
export function useApplicationEstimates(values: ApplicationFormValues) {
  const coverages = getActiveClientCoverages();
  const entries = useMemo(() => getOrderedDecisionEntries(values, coverages), [values, coverages]);
  const requests = entries.map(entry => ({ productKey: entry.coverageId, applicant: entry.applicant, amount: getCoverageAmountRequested(values, entry.coverageId, entry.applicant) ?? 0 }));
  const rates = usePrototypeRates(requests, values, 'selected', 'coverage');
  const library = getPrototypeLibrary();
  const hidden = library && associationRatesSuppressed(library.site, values);
  const items = entries.map((entry, index) => {
    const period = paymentPeriod(values[`payment-frequency:${entry.coverageId}`]);
    const display: RateDisplayState = hidden ? { status: 'hidden' } : rates.enabled ? rates.display(`${entry.coverageId}:${entry.applicant}`) : requests[index].amount > 0 ? rateDisplayForAmount(productMonthlyPremium(entry.coverage, entry.applicant, requests[index].amount, values.coverageRiders as Record<string, boolean> | undefined, values.coverageRiderAmounts as Record<string, number> | undefined) * period.months) : { status: 'needs-information' };
    return { id: `${entry.coverageId}:${entry.applicant}`, name: `${entry.coverage.name} · ${getContent().shared.applicantLabels[entry.applicant]}`, period: period.label, display, monthly: monthlyEquivalent(display, period.months) };
  });
  return { items, ...estimateSummary(items) };
}
