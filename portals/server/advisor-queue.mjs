const views = ['action', 'applicant', 'review', 'decisions'];
const statusLabel = { draft: 'Draft', 'with-applicant': 'With applicant', submitted: 'Submitted' };
const getStatus = record => record.review?.status ?? statusLabel[record.status];
const sortValues = {
  applicant: record => record.applicant.name,
  status: getStatus,
  startedAt: record => record.startedAt,
  deletionAt: record => record.deletionAt,
  lastSentForSignatureAt: record => record.lastSentForSignatureAt,
  updatedAt: record => record.updatedAt,
};
const collator = new Intl.Collator('en-US', { numeric: true, sensitivity: 'base' });
const pageSize = 25;

function caseView(record) {
  if (record.status === 'draft') return 'action';
  if (record.status === 'with-applicant') return 'applicant';
  return record.review?.stage === 'final-decision' ? 'decisions' : 'review';
}

function compareCases(a, b, getValue, ascending) {
  const left = getValue(a);
  const right = getValue(b);
  if (!left || !right) {
    if (left !== right) return left ? -1 : 1;
  } else {
    const comparison = collator.compare(left, right);
    if (comparison) return ascending ? comparison : -comparison;
  }
  return b.updatedAt.localeCompare(a.updatedAt) || collator.compare(a.reference, b.reference);
}

export function advisorQueue(records, params) {
  const requestedView = params.get('view');
  const view = views.includes(requestedView) ? requestedView : 'all';
  const sort = params.get('sort');
  const getValue = Object.hasOwn(sortValues, sort) ? sortValues[sort] : sortValues.updatedAt;
  const ascending = params.get('order') === 'asc';
  const query = (params.get('q') ?? '').trim().toLocaleLowerCase('en-US');
  const status = params.get('status');
  const counts = { all: records.length, action: 0, applicant: 0, review: 0, decisions: 0 };
  for (const record of records) counts[caseView(record)] += 1;

  const matches = records.filter(record =>
    (view === 'all' || caseView(record) === view) &&
    (!status || getStatus(record) === status) &&
    (record.applicant.name.toLocaleLowerCase('en-US').includes(query) || record.reference.toLowerCase().includes(query))
  ).sort((a, b) => compareCases(a, b, getValue, ascending));

  const lastPage = Math.max(1, Math.ceil(matches.length / pageSize));
  const requestedPage = Number(params.get('page'));
  const page = Number.isSafeInteger(requestedPage) ? Math.min(lastPage, Math.max(1, requestedPage)) : 1;
  return {
    cases: matches.slice((page - 1) * pageSize, page * pageSize),
    counts,
    total: matches.length,
    statuses: [...new Set(records.map(getStatus))].sort(collator.compare),
    page,
    pageSize,
  };
}
