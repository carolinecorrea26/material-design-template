export function checkCoverageNeedsFormula({ entry: { roundToDollars, life, disability }, where, fail, fields, lists, componentFields }) {
  if (!Number.isSafeInteger(roundToDollars) || roundToDollars <= 0) fail(where, 'roundToDollars must be a positive whole number');
  if (!Number.isSafeInteger(life?.finalExpensePercent) || life.finalExpensePercent <= 0 || life.finalExpensePercent > 100
    || !Number.isSafeInteger(life?.finalExpenseMinimum) || life.finalExpenseMinimum <= 0) fail(where, 'invalid final expense calculation');
  for (const id of ['needs-years-to-replace', 'needs-years-before-college']) {
    const field = fields.get(id);
    const factors = life?.yearFactors?.[id];
    const options = lists[field?.options?.list];
    if (!factors || Object.entries(factors).some(([year, factor]) => !/^\d+$/.test(year) || !Number.isFinite(factor) || factor <= 0)
      || !options?.length || options.some(option => !Object.hasOwn(factors, option.value))) {
      fail(where, `missing or invalid factors for ${id}`);
    }
  }
  const { incomeFields, expenseFields } = disability ?? {};
  if (!Array.isArray(incomeFields) || !incomeFields.length || !Array.isArray(expenseFields) || !expenseFields.length) {
    fail(where, 'monthly income and expense fields are required');
    return;
  }
  const ids = [...incomeFields, ...expenseFields];
  const mapped = componentFields.get('needs-calculator') ?? [];
  if (new Set(ids).size !== ids.length || ids.some(id => fields.get(id)?.format !== 'currency' || !mapped.some(row => row.field === id))) {
    fail(where, 'monthly field groups must contain distinct calculator currency fields');
  }
}
