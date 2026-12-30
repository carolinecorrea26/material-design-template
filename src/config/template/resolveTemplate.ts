import { getPrototypeLibrary } from "../../domain/prototypeLibrary";
import { getEffectiveSiteConfig } from "../../repositories/sites";
import { resolveSiteId } from "../../data/activeSite";
import presentation from '../../../requirements/global/configurations/settings/presentation.json';
import { requirementUrlValues } from '../../domain/requirementUrlParameters';

import { expressTemplate } from "./express";

export type FormLayout = 'single' | 'multi';
export type FormTemplate = FormLayout | typeof expressTemplate;

export function layoutForTemplate(template: FormTemplate): FormLayout {
  return template === expressTemplate ? 'multi' : template;
}

const TEMPLATE_QUERY_PARAM = "template";
const TEMPLATE_STORAGE_KEY = "activeFormTemplate";
const templateValues = requirementUrlValues(TEMPLATE_QUERY_PARAM);
export const DEFAULT_TEMPLATE = presentation.configurations.find(configuration => configuration.id === 'form-template')!.default as FormLayout;

function isTemplate(v: string | null): v is FormTemplate {
  return v !== null && templateValues.includes(v);
}

export function resolveFormTemplate(): FormTemplate {
  const library = getPrototypeLibrary();
  if (library?.revision.startsWith('draft:') && library.client.features?.defaultTemplate) return library.client.features.defaultTemplate;
  if (typeof window === 'undefined') return library?.client.features?.defaultTemplate ?? DEFAULT_TEMPLATE;
  const params = new URLSearchParams(window.location.search);
  const urlVal = params.get(TEMPLATE_QUERY_PARAM);
  if (isTemplate(urlVal)) {
    window.sessionStorage.setItem(TEMPLATE_STORAGE_KEY, urlVal);
    return urlVal;
  }
  const stored = window.sessionStorage.getItem(TEMPLATE_STORAGE_KEY);
  if (stored === expressTemplate && params.get('projectState') === 'current') {
    window.sessionStorage.removeItem(TEMPLATE_STORAGE_KEY);
  } else if (isTemplate(stored)) return stored;
  const clientDefault = library?.client.features?.defaultTemplate ?? getEffectiveSiteConfig(resolveSiteId())?.features?.defaultTemplate;
  if (clientDefault) return clientDefault;
  return DEFAULT_TEMPLATE;
}

export function isExpressTemplate() {
  return getFormTemplate() === expressTemplate;
}

export function getFormTemplate(): FormTemplate {
  return resolveFormTemplate();
}
