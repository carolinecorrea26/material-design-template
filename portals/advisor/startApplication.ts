import sandbox from '../local.json';

export function advisorApplicationUrl(site = sandbox.advisorSite) {
  return `/?${new URLSearchParams({ site, form: 'advisor', template: 'express' })}`;
}

export const advisorStartApplicationUrl = advisorApplicationUrl();
