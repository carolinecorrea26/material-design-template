import { it } from 'vitest'; import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);
import { journeySite } from '../test/journeyFixtures';
import { resolveEffectiveEligibility } from './effectiveSite';
it('probe', () => {
  const site = journeySite('asce');
  const p = site.configuration.products.find(p => p.productKey === 'di-ltd')!;
  require('node:fs').appendFileSync('/tmp/probe/log.txt', '\n' + JSON.stringify(resolveEffectiveEligibility(site, 'di-ltd', 'member', { ageYears: 17, workHoursPerWeek: 30 })).slice(0, 300) as string);
  require('node:fs').appendFileSync('/tmp/probe/log.txt', '\n' + JSON.stringify(p.eligibilityFacts.map(f => [f.applicantKey, f.value])), JSON.stringify(site.configuration.coverageRequirements?.filter(r => r.product === 'di-ltd')).slice(0, 600));
}, 120000);
