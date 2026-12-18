import type { EffectiveSite } from "./effectiveSite";
import { isRateClassPolicy, resolveRateClass, type RateClassPolicy } from "./rateClassPolicy";
import { isTobaccoLookbackPolicy, tobaccoRateAnswer, type TobaccoLookbackPolicy } from "./tobaccoLookback";
/** Pricing dimensions and field participation are independent. "provisional"
 * explicitly retains a working assumption where source evidence is incomplete. */
export type RateDimension = "rateClass" | "membership" | "age" | "gender" | "tobacco" | "jurisdiction" | "amount" | "applicant" | "waitingPeriod" | "benefitPeriod" | "association" | "riders";
type RateDimensions = Partial<Record<RateDimension, "required" | "ignored" | "provisional">>;
export type RateInputPolicy = { version: 1; applicantOverrides?: Partial<Record<"member" | "spouse" | "child", RateDimensions>>; tobaccoLookback?: TobaccoLookbackPolicy; rateClass?: RateClassPolicy; dimensions: Partial<Record<RateDimension, "required" | "ignored" | "provisional">>; sourceReferences: string[]; authority: "source" | "provisional"; overrides?: Array<{ jurisdictions: string[]; dimensions: Partial<Record<RateDimension, "required" | "ignored" | "provisional">>; rateClass?: RateClassPolicy; sourceReferences: string[] }> };
export type RateFacts = Partial<Record<RateDimension, unknown>> & { tobaccoLastUsed?: unknown };
export function productRateInputPolicy(site: EffectiveSite, productKey: string) {
  const policies = site.configuration.products.find(product => product.productKey === productKey)?.rateInputPolicies;
  return policies?.length === 1 && isRateInputPolicy(policies[0].value) ? policies[0].value : undefined;
}

export function rateInputDimensions(policy: RateInputPolicy, jurisdiction: unknown, applicant?: unknown) {
  const dimensions = { ...policy.dimensions };
  let rateClass = policy.rateClass;
  for (const override of policy.overrides ?? []) {
    if (typeof jurisdiction !== "string" || !override.jurisdictions.includes(jurisdiction.replace(/^US-/, ""))) continue;
    Object.assign(dimensions, override.dimensions);
    rateClass = override.rateClass ?? rateClass;
  }
  if (applicant === "member" || applicant === "spouse" || applicant === "child") Object.assign(dimensions, policy.applicantOverrides?.[applicant]);
  return { dimensions, rateClass };
}

export function collectRateInputs(policy: RateInputPolicy, facts: RateFacts, now = Date.now()) {
  const inputs: Partial<Record<RateDimension, unknown>> = {};
  const missing: RateDimension[] = [];
  const errors: RateDimension[] = [];
  const { dimensions, rateClass } = rateInputDimensions(policy, facts.jurisdiction, facts.applicant);
  const tobacco = tobaccoRateAnswer(policy.tobaccoLookback, facts.tobacco, facts.tobaccoLastUsed, facts.association, now);
  for (const [key, participation] of Object.entries(dimensions)) {
    const dimension = key as RateDimension;
    if (participation === "ignored") continue;
    const value = dimension === "rateClass" && rateClass ? resolveRateClass(rateClass, tobacco) : dimension === "tobacco" ? tobacco : facts[dimension];
    if (value === undefined || value === null || value === "") missing.push(dimension);
    else {
      const valid = dimension === "membership" ? typeof value === "boolean" : dimension === "age" ? typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 120 : dimension === "amount" ? typeof value === "number" && Number.isFinite(value) && value > 0 : dimension === "riders" ? Array.isArray(value) && value.every(key => typeof key === "string" && !!key) : dimension === "gender" ? ["male", "female"].includes(String(value)) : dimension === "tobacco" ? ["yes", "no"].includes(String(value)) : dimension === "applicant" ? ["member", "spouse", "child"].includes(String(value)) : typeof value === "string" && value.trim().length > 0;
      if (!valid) errors.push(dimension);
      else inputs[dimension] = value;
    }
  }
  return { inputs, missing, errors };
}
export function isRateInputPolicy(value: unknown): value is RateInputPolicy {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const policy = value as RateInputPolicy;
  const dimensions: RateDimension[] = ["rateClass", "membership", "age", "gender", "tobacco", "jurisdiction", "amount", "applicant", "waitingPeriod", "benefitPeriod", "association", "riders"];
  const validDimensions = (value: unknown) => !!value && typeof value === "object" && !Array.isArray(value)
    && Object.entries(value).length > 0
    && Object.entries(value).every(([key, participation]) => dimensions.includes(key as RateDimension) && ["required", "ignored", "provisional"].includes(participation));
  const applicants = policy.applicantOverrides;
  if (applicants !== undefined && (!applicants || typeof applicants !== "object" || Array.isArray(applicants) || !Object.entries(applicants).every(([applicant, value]) => ["member", "spouse", "child"].includes(applicant) && validDimensions(value)))) return false;
  return (policy.tobaccoLookback === undefined || isTobaccoLookbackPolicy(policy.tobaccoLookback)) && (policy.rateClass === undefined || isRateClassPolicy(policy.rateClass)) && (policy.overrides === undefined || Array.isArray(policy.overrides) && policy.overrides.every(override => override && Array.isArray(override.jurisdictions) && override.jurisdictions.length > 0 && override.jurisdictions.every(j => typeof j === "string" && /^[A-Z]{2}$/.test(j)) && isRateInputPolicy({ version: 1, rateClass: override.rateClass, dimensions: override.dimensions, sourceReferences: override.sourceReferences, authority: "source" }))) && policy.version === 1 && ["source", "provisional"].includes(policy.authority) && Array.isArray(policy.sourceReferences) && policy.sourceReferences.every(reference => typeof reference === "string" && reference.length > 0) && validDimensions(policy.dimensions);
}
