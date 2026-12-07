import workbook from '../../src/migration/sources/health-forms-questions.json';
import legacy from '../../src/migration/sources/legacy-health-catalog.json';

/** Retain the two captured sources in their original order for inspection. */
export const sourceHealthForms = legacy.forms.map((form, index) => {
  const section = String(index + 1);
  return {
    key: form.key,
    section,
    sheet: workbook.sheet,
    rows: workbook.questions.filter(row => row.section === section),
    sourceText: form.text,
    sourceReference: form.sourceReference,
  };
});

export function sourceHealthForm(key: string) {
  const form = sourceHealthForms.find(form => form.key === key);
  if (!form || !form.rows.length) throw new Error(`Missing source health form: ${key}`);
  return form;
}
