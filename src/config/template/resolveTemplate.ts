import { getPrototypeLibrary } from "../../domain/prototypeLibrary";
import { getEffectiveSiteConfig } from "../../repositories/sites";
import { resolveSiteId } from "../../data/activeSite";
import { applicationTemplate } from '../../domain/ruleTemplates.mjs';
import { requirementUrlValues } from '../../domain/requirementUrlParameters';

export type FormTemplate = "single" | "multi";

const TEMPLATE_QUERY_PARAM = "template";
const TEMPLATE_STORAGE_KEY = "activeFormTemplate";
const templateValues = requirementUrlValues(TEMPLATE_QUERY_PARAM);
export const DEFAULT_TEMPLATE = applicationTemplate.default;

function isTemplate(v: string | null): v is FormTemplate {
  return v !== null && templateValues.includes(v);
}

export function resolveFormTemplate(): FormTemplate {
  const library = getPrototypeLibrary();
  if (library?.revision.startsWith('draft:') && library.client.features?.defaultTemplate) return library.client.features.defaultTemplate;
  const params = new URLSearchParams(window.location.search);
  const urlVal = params.get(TEMPLATE_QUERY_PARAM);
  if (isTemplate(urlVal)) {
    window.sessionStorage.setItem(TEMPLATE_STORAGE_KEY, urlVal);
    return urlVal;
  }
  // An explicit Site Builder launch opens the captured draft or release layout.
  if (params.has('buildSite') && library?.revision.startsWith('prototype:') && library.client.features?.defaultTemplate) {
    const previewTemplate = library.client.features.defaultTemplate;
    window.sessionStorage.setItem(TEMPLATE_STORAGE_KEY, previewTemplate);
    return previewTemplate;
  }
  const stored = window.sessionStorage.getItem(TEMPLATE_STORAGE_KEY);
  if (isTemplate(stored)) return stored;
  const clientDefault = library?.client.features?.defaultTemplate ?? getEffectiveSiteConfig(resolveSiteId())?.features?.defaultTemplate;
  if (clientDefault) return clientDefault;
  return DEFAULT_TEMPLATE;
}

export function getFormTemplate(): FormTemplate {
  return resolveFormTemplate();
}
