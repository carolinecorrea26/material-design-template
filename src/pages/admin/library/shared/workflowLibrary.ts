import configurationBindings from '../../../../../requirements/global/configurations/bindings.json';
import session from '../../../../../requirements/global/configurations/settings/application-session.json';
import resume from '../../../../../requirements/global/configurations/settings/resume.json';

const paths = (configurations: ReadonlyArray<{ id: string }>) =>
  configurations.map(({ id }) => configurationBindings[id as keyof typeof configurationBindings]);

export const homeNoticePath = configurationBindings['home-landing-notice'];
export const sessionConfigurationPaths = paths(session.configurations);
export const resumeConfigurationPaths = paths(resume.configurations);

export const workflowValidationViews = {
  'advisor-login': { label: 'Advisor Login', view: 'start-new' },
  resume: { label: 'Resume email and identity', view: 'resume' },
  'resume-method': { label: 'Verification method', view: 'resume' },
  'resume-code': { label: 'Phone code', view: 'resume' },
  'resume-workflow': { label: 'Resume verification', view: 'resume' },
  'form-route-page': { label: 'Shared form submission', view: 'form-transitions' },
};

export const isWorkflowValidationPage = (page: string): page is keyof typeof workflowValidationViews =>
  Object.hasOwn(workflowValidationViews, page);
