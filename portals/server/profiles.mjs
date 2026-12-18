export const applicants = [
  { id: 'jordan', name: 'Jordan Rivera', email: 'jordan@example.test', phone: '2025550104' },
  { id: 'alex', name: 'Alex Morgan', email: 'alex@example.test', phone: '2025550116' },
];

export const advisors = [
  { id: 'taylor', name: 'Taylor Chen', email: 'taylor@example.test', phone: '2025550121' },
  { id: 'sam', name: 'Sam Patel', email: 'sam@example.test', phone: '2025550132' },
];

export const reviewers = [
  { id: 'morgan', name: 'Morgan Lee', email: 'tpa@example.test', phone: '2025550137' },
];

export const underwriters = [
  { id: 'riley', name: 'Riley Brooks', email: 'underwriter@example.test', phone: '2025550142' },
];

export function profileSummary({ id, name, email }) {
  return { id, name, email };
}
