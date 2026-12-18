import { expect, it } from 'vitest';
import { supportAvailability } from './supportHours';

it.each([
  ['M-F 8:00am-5:00pm CST', '2026-12-14T13:59:00Z', 'closed'],
  ['M-F 8:00am-5:00pm CST', '2026-12-14T14:00:00Z', 'open'],
  ['M-F 8:00am-5:00pm CST', '2026-12-14T23:00:00Z', 'closed'],
  ['M-F 8:00am-5:00pm CST', '2026-07-13T13:00:00Z', 'open'],
  ['M-F 8:00am-5:00pm CT', '2026-12-19T16:00:00Z', 'closed'],
  ['M-F 7:30am–4:00pm CT', '2026-12-14T13:30:00Z', 'open'],
  ['Mon–Fri, 8am–6pm ET', '2026-12-14T13:00:00Z', 'open'],
  ['M-Th 8:30am - 6:30pm, F 8:30am - 5:00pm, ET', '2026-12-17T22:30:00Z', 'open'],
  ['M-Th 8:30am - 6:30pm, F 8:30am - 5:00pm, ET', '2026-12-18T22:30:00Z', 'closed'],
  ['Hours vary', '2026-12-14T13:00:00Z', undefined],
] as const)('interprets %s at %s as %s', (hours, when, expected) => {
  expect(supportAvailability(hours, new Date(when))).toBe(expected);
});
