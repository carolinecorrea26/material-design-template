const accounts = [
  { id: 'jordan', name: 'Jordan Rivera', email: 'jordan@example.test', phone: '2025550104' },
  { id: 'alex', name: 'Alex Morgan', email: 'alex@example.test', phone: '2025550116' },
];

function application(ownerId, reference, product, submittedAt, stage, status, amount) {
  const { name, email } = accounts.find(account => account.id === ownerId);
  return {
    ownerId,
    reference,
    product,
    submittedAt,
    stage,
    status,
    snapshot: [
      { title: 'Applicant', rows: [['Full name', name], ['Email', email]] },
      { title: 'Coverage requested', rows: [['Product', product], ['Coverage amount', amount]] },
      { title: 'Submission', rows: [['Application reference', reference], ['Submitted on', submittedAt]] },
    ],
  };
}

const applications = [
  application('jordan', 'APP-1048', 'Term Life Insurance', '2026-12-01', 'member-review', 'In member review', '$250,000'),
  application('jordan', 'APP-0972', 'Disability Income Insurance', '2026-11-18', 'final-decision', 'Approved', '$4,000 per month'),
  application('alex', 'APP-1006', 'Term Life Insurance', '2026-11-24', 'underwriting', 'In underwriting', '$100,000'),
];

function summary({ reference, product, submittedAt, stage, status }) {
  return { reference, product, submittedAt, stage, status };
}

export function sampleAccounts() {
  return accounts.map(({ name, email, phone }) => ({ name, email, phone }));
}

export function findAccount(email, phone) {
  return accounts.find(account => account.email === email.trim().toLowerCase() && account.phone === phone.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''));
}

export function listApplications(ownerId) {
  return applications.filter(record => record.ownerId === ownerId)
    .map(summary)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export function findApplication(ownerId, reference) {
  const record = applications.find(item => item.ownerId === ownerId && item.reference === reference);
  return record ? { ...summary(record), snapshot: record.snapshot } : undefined;
}
