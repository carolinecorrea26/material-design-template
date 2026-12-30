import definitions from '../../requirements/global/configurations/settings/resume.json';
import bindings from '../../requirements/global/configurations/bindings.json';
import { requirementConfigurationValue } from '../domain/requirementConfiguration';
import { resumePolicy } from '../domain/resumePolicy.mjs';
export function getResumePolicy() {
  return resumePolicy(definitions, definition => requirementConfigurationValue(definition.id as keyof typeof bindings));
}
