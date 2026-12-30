import pricingDocument from "../../requirements/global/coverage/formulas/pricing.json";
import type { CoverageApplicantId, CoverageDefinition, RiderDefinition } from "./coverage";
import { categoryMonthly, monthlyPremium, premiumForFrequency, pricingFormulas, syntheticQuotePrice, type RiderCharge } from "./pricingFormulas.mjs";
import type { MockRatingService } from './mockRating';
import type { PaymentFrequency } from './paymentPolicy';

/** Mock pricing from requirements/global/coverage/formulas/pricing.json; PRASE is not connected. */
const formulas = pricingFormulas(pricingDocument);
type Priced = Pick<CoverageDefinition, "id" | "categoryId" | "riders">;

export function dummyProductEstimate(product: Priced, applicant: CoverageApplicantId, amount: number, frequency: PaymentFrequency, riders?: Record<string, boolean>, riderAmounts?: Record<string, number>) {
  const charges = selectedRiderCharges(product, applicant, amount, riders, riderAmounts);
  const { premiumCents, components } = syntheticQuotePrice(formulas, product.categoryId, amount, frequency, charges);
  return { amount: premiumCents / 100, breakdown: components };
}

export function syntheticRatingService(products: Pick<Priced, 'id' | 'categoryId'>[]): MockRatingService {
  return { async quote({ productKey, amount, frequency, riders }) {
    const product = products.find(item => item.id === productKey);
    if (!product) throw new Error('Unavailable prototype product.');
    const { premiumCents, components } = syntheticQuotePrice(formulas, product.categoryId, amount, frequency, riders);
    return { mode: 'mock', premiumCents, components, expiresAt: Date.now() + 15 * 60000, authority: 'Synthetic test rates; not an insurance quote' };
  } };
}

/** Riders a self-only quote can offer: member riders not attached to a dependent. */
export function quoteRiders(product: Pick<CoverageDefinition, "riders">): RiderDefinition[] {
  return (product.riders ?? []).filter(rider => (!rider.applicants || rider.applicants.includes("member")) && !rider.dependentApplicant);
}

/** Selected riders for one applicant, each with the amount the rider is priced on. */
export function selectedRiderCharges(
  product: Priced,
  applicant: CoverageApplicantId,
  baseAmount: number,
  riders: Record<string, boolean> | undefined,
  riderAmounts: Record<string, number> | undefined,
): Array<RiderCharge & { rider: RiderDefinition }> {
  if (!(baseAmount > 0)) return [];
  return (product.riders ?? []).flatMap(rider => {
    const key = `${product.id}:${rider.id}:${applicant}`;
    if (!riders?.[key] || (rider.applicants && !rider.applicants.includes(applicant))) return [];
    const amount = rider.hasAmount ? riderAmounts?.[key] ?? 0 : baseAmount;
    return amount > 0 ? [{ rider, amount, premiumFactor: rider.premiumFactor }] : [];
  });
}

/** Base premium with the minimum applied; zero when there is no amount. */
export function baseMonthlyPremium(categoryId: string, amount: number): number {
  return monthlyPremium(formulas, categoryId, amount);
}

export function riderMonthlyPremium(categoryId: string, charge: RiderCharge): number {
  return Math.round(categoryMonthly(formulas, categoryId, charge.amount) * charge.premiumFactor * 100) / 100;
}

/** Base plus selected riders for one applicant. */
export function productMonthlyPremium(
  product: Priced,
  applicant: CoverageApplicantId,
  amount: number,
  riders?: Record<string, boolean>,
  riderAmounts?: Record<string, number>,
): number {
  return monthlyPremium(formulas, product.categoryId, amount, selectedRiderCharges(product, applicant, amount, riders, riderAmounts));
}

export function monthlyToFrequency(monthly: number, frequency: "monthly" | "quarterly" | "semiannual" | "annual"): number {
  return premiumForFrequency(formulas, monthly, frequency);
}

const frequencyAliases: Record<string, "monthly" | "quarterly" | "semiannual" | "annual"> = { monthly: "monthly", quarterly: "quarterly", semiannual: "semiannual", semiannually: "semiannual", annual: "annual", annually: "annual" };

/** Months covered by one payment; accepts the payment field values ("annually") and policy values ("annual"). */
export function monthsPerPayment(frequency: string): number {
  const canonical = frequencyAliases[frequency];
  if (!canonical) throw new Error(`Unknown payment frequency ${frequency}`);
  return formulas.frequency.factors[canonical];
}
