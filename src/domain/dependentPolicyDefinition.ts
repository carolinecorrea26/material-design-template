export type DependentRule = {
  applicantKey: "spouse" | "child";
  requires?: { applicantKeys: string[]; mode: "selected" | "covered"; existingCoverageQuestion?: string };
  /** Use the highest same-product benefit among the permitted primary applicants. */
  capByCoveredApplicants?: ("member" | "spouse")[];
  memberCapMultiplier?: number;
  /** Gate this cap on verified matching member coverage; compare total coverage. */
  memberCapRequiresVerifiedCoverage?: boolean;
  memberCapBasis?: "total";
  capBehavior?: "block" | "notice";
  noticeContentKey?: string;
  applicationRole?: "included-benefit";
  maximumPlans?: { productKeys: string[]; count: number };
  derived?: { baseApplicantKey: string; multiplier: number; siblingApplicantKey?: string; withSiblingMultiplier?: number };
};
export type DependentPolicy = { version: 1; rules: DependentRule[]; associationRules?: Record<string, DependentRule[]>; provisional: boolean; revisit: string[] };
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
export const isNonnegativeNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
export const isDistinctStringList = (value: unknown): value is string[] => Array.isArray(value) && value.every(v => typeof v === "string" && v.length > 0) && new Set(value).size === value.length;
export function isDependentPolicy(value: unknown): value is DependentPolicy {
  if (!object(value) || value.version !== 1 || !Array.isArray(value.rules) || !value.rules.length || typeof value.provisional !== "boolean" || !isDistinctStringList(value.revisit)) return false;
  if (value.associationRules !== undefined && (!object(value.associationRules) || !Object.keys(value.associationRules).length || Object.entries(value.associationRules).some(([key, rules]) => !key.trim() || !isDependentPolicy({ version: 1, rules, provisional: value.provisional, revisit: value.revisit })))) return false;
  const seen = new Set<string>();
  for (const rule of value.rules) {
    if (!object(rule) || (rule.applicantKey !== 'spouse' && rule.applicantKey !== 'child') || seen.has(rule.applicantKey)) return false;
    seen.add(rule.applicantKey);
    if (rule.requires !== undefined && (!object(rule.requires) || !isDistinctStringList(rule.requires.applicantKeys) || !rule.requires.applicantKeys.length || (rule.requires.mode !== 'selected' && rule.requires.mode !== 'covered'))) return false;
    if (rule.capByCoveredApplicants !== undefined && (rule.applicantKey !== 'child' || rule.memberCapMultiplier !== undefined
      || !isDistinctStringList(rule.capByCoveredApplicants) || !rule.capByCoveredApplicants.length
      || !object(rule.requires) || rule.requires.mode !== 'covered'
      || rule.capByCoveredApplicants.some(applicant => applicant !== 'member' && applicant !== 'spouse'))) return false;
    if (rule.memberCapMultiplier !== undefined && (!isNonnegativeNumber(rule.memberCapMultiplier) || rule.memberCapMultiplier <= 0)) return false;
    if (rule.memberCapRequiresVerifiedCoverage !== undefined && (typeof rule.memberCapRequiresVerifiedCoverage !== 'boolean' || rule.memberCapMultiplier === undefined || rule.applicantKey !== 'spouse')) return false;
    if (rule.memberCapBasis !== undefined && (rule.memberCapBasis !== 'total' || rule.memberCapMultiplier === undefined || rule.applicantKey !== 'spouse')) return false;
    if (rule.capBehavior !== undefined && rule.capBehavior !== 'block' && rule.capBehavior !== 'notice' || rule.applicationRole !== undefined && rule.applicationRole !== "included-benefit") return false;
    if (rule.noticeContentKey !== undefined && (typeof rule.noticeContentKey !== "string" || !rule.noticeContentKey.trim() || rule.capBehavior !== "notice")) return false;
    if (object(rule.requires) && rule.requires.existingCoverageQuestion !== undefined &&
        (rule.requires.mode !== 'covered' || !Array.isArray(rule.requires.applicantKeys) || rule.requires.applicantKeys.length !== 1 ||
         typeof rule.requires.existingCoverageQuestion !== 'string' || !rule.requires.existingCoverageQuestion.trim())) return false;
    if (rule.maximumPlans !== undefined && (!object(rule.maximumPlans) || !isDistinctStringList(rule.maximumPlans.productKeys) || !rule.maximumPlans.productKeys.length || !isNonnegativeNumber(rule.maximumPlans.count) || !Number.isInteger(rule.maximumPlans.count))) return false;
    if (rule.derived !== undefined) {
      const derived = rule.derived;
      if (!object(derived) || typeof derived.baseApplicantKey !== "string" || !derived.baseApplicantKey || !isNonnegativeNumber(derived.multiplier) || derived.multiplier <= 0 || derived.siblingApplicantKey !== undefined && (typeof derived.siblingApplicantKey !== "string" || !derived.siblingApplicantKey || !isNonnegativeNumber(derived.withSiblingMultiplier) || derived.withSiblingMultiplier <= 0) || derived.siblingApplicantKey === undefined && derived.withSiblingMultiplier !== undefined) return false;
    }
  }
  return true;
}
