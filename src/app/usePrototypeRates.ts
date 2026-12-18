import { getPrototypeLibrary, type PrototypeLibrary } from '../domain/prototypeLibrary';
import { dummyProductEstimate } from '../domain/pricing';
import { ratingAssociationKey, resolveRatePresentation } from '../domain/ratePresentation';
import { resolveCoverageJourneyPolicy } from '../domain/coverageJourneyPolicy';
import type { RateDisplayState } from '../domain/rateDisplay';
import type { CoverageApplicantId } from '../domain/coverage';
import type { PaymentFrequency } from '../domain/paymentPolicy';

type RateRequest = { productKey: string; applicant: CoverageApplicantId; amount: number };
type RateSurface = 'coverage' | 'quote-tool';

export function prototypeRateFrequency(library: PrototypeLibrary, productKey: string, values: Record<string, unknown>, frequency: PaymentFrequency) {
  if (resolveCoverageJourneyPolicy(library.site, productKey)?.payment.collection === 'none') return frequency;
  switch (values[`payment-frequency:${productKey}`]) {
    case 'annually': case 'annual': return 'annual';
    case 'semiannually': case 'semiannual': return 'semiannual';
    case 'quarterly': return 'quarterly';
    case 'monthly': return 'monthly';
    default: return frequency;
  }
}

/** Library rating rules describe production requirements. Prototype cost previews
 * use the display configuration, the benefit amount and the shared dummy formula. */
export function prototypeRateDisplay(library: PrototypeLibrary, request: RateRequest, values: Record<string, unknown>, frequency: PaymentFrequency, purpose: RateSurface): RateDisplayState {
  const { productKey, applicant, amount } = request;
  const presentation = resolveRatePresentation(library.site, productKey, ratingAssociationKey(values));
  const enabled = purpose === 'quote-tool' ? presentation.quoteToolEnabled : presentation.coverageQuoteEnabled;
  if (!enabled) return presentation.referenceTable ? { status: 'reference-table', table: presentation.referenceTable } : { status: 'hidden' };
  const product = library.products.find(row => row.id === productKey);
  if (!product || !Number.isFinite(amount) || amount <= 0) return { status: 'needs-information' };
  return {
    status: 'available',
    ...dummyProductEstimate(product, applicant, amount, frequency, values.coverageRiders as Record<string, boolean> | undefined, values.coverageRiderAmounts as Record<string, number> | undefined),
  };
}

export function usePrototypeRates(requests: RateRequest[], values: Record<string, unknown>, frequency: PaymentFrequency, purpose: RateSurface, usePaymentElection = false) {
  const library = getPrototypeLibrary();
  const displays = new Map(requests.map(request => [
    `${request.productKey}:${request.applicant}`,
    library ? prototypeRateDisplay(library, request, values, usePaymentElection ? prototypeRateFrequency(library, request.productKey, values, frequency) : frequency, purpose) : undefined,
  ]));
  const display = (key: string): RateDisplayState => displays.get(key) ?? { status: 'needs-information' };
  return { enabled: !!library, display, premium: (key: string) => {
    const state = display(key);
    return state.status === 'available' ? state.amount : NaN;
  } };
}
