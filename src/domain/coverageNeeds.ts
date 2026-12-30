import document from '../../requirements/global/coverage/formulas/coverage-needs.json';
import { numericFact } from '../utils/applicantFacts';

const [{ life, disability, roundToDollars }] = document.formulas;
export const coverageNeedsYearFactors: Readonly<Record<string, Readonly<Record<string, number>>>> = life.yearFactors;

export function roundCoverageNeed(amount: number): number {
  return Math.round(amount / roundToDollars) * roundToDollars;
}

export function calculateCoverageNeed(tab: 'life' | 'disability', values: Record<string, unknown>): number {
  const amount = (field: string) => numericFact(values[field]) ?? 0;
  if (tab === 'disability') {
    const total = (fields: string[]) => fields.reduce((sum, field) => sum + amount(field), 0);
    return total(disability.expenseFields) - total(disability.incomeFields);
  }

  const incomeToReplace = amount('needs-annual-income') - amount('needs-other-annual-income');
  const collegeAmount = amount('needs-college-capital');
  const finalExpenses = amount('needs-final-expenses');
  const assets = amount('needs-savings-investments') + amount('needs-retirement-savings')
    + amount('needs-existing-coverage');

  // Work in cents so a result of exactly zero stays zero before display rounding.
  const capitalInCents = (dollars: number, yearField: string) => dollars === 0
    ? 0
    : dollars * Math.round(coverageNeedsYearFactors[yearField][String(values[yearField])] * 100);
  const incomeCapital = capitalInCents(incomeToReplace, 'needs-years-to-replace');
  const collegeCapital = capitalInCents(collegeAmount, 'needs-years-before-college');
  const adjustedFinalExpenses = finalExpenses * life.finalExpensePercent;
  const finalExpenseCapital = adjustedFinalExpenses >= life.finalExpenseMinimum * 100
    ? adjustedFinalExpenses
    : finalExpenses * 100;
  return (incomeCapital + collegeCapital + finalExpenseCapital
    + (amount('needs-outstanding-debts') - assets) * 100) / 100;
}
