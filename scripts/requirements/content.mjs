import { validateRuleTemplates } from '../../src/domain/ruleTemplates.mjs';
import { canonicalContentKey, resolveContentReferences } from '../../src/domain/contentReferences.mjs';
import fs from 'node:fs';
import { isRequirementImage } from '../../src/domain/requirementPagePresentation.mjs';
import path from 'node:path';

import { checkAnalytics } from './analytics.mjs';

export function checkContent({ root, read, list, fail, kebab, application, pageIds, modules, editorBindings, contentInventory, validationMessages }) {
  const globalProductFile = `${root}/global/coverage/products.json`;
  const content = new Map();
  for (const file of list(`${root}/global/content/wording`)) for (const [key, text] of Object.entries(read(file))) {
    if (content.has(key)) fail(file, `content key ${key} is defined twice`);
    if (!/^[a-z]+(\.[a-z0-9-]+){1,3}$/.test(key)) fail(file, `content key ${key} breaks the naming rule`);
    content.set(key, text);
  }
  try {
    const references = read(`${root}/global/content/references.json`);
    for (const [key, value] of Object.entries(resolveContentReferences(Object.fromEntries(content), references))) content.set(key, value);
  } catch (error) { fail(`${root}/global/content/references.json`, error.message); }
  const usedContent = new Set();
  const contentReferences = read(`${root}/global/content/references.json`);
  const useContent = (where, key) => { if (key === undefined) return; if (!content.has(key)) fail(where, `content ${key} does not exist`); usedContent.add(key); usedContent.add(canonicalContentKey(key, contentReferences)); };
  for (const { key, definition } of application.records.emailTemplates ?? []) {
    if (typeof content.get(definition.subjectContentKey) !== 'string') fail(`global/emails/templates.json#emailTemplates/${key}`, 'Email subject must reference authored text');
    else useContent(`global/emails/templates.json#emailTemplates/${key}`, definition.subjectContentKey);
  }
  checkAnalytics({ root, fail });
  const editorFile = `${root}/global/admin/template-editor.json`;
  const { properties: editorProperties } = read(editorFile);
  const editorIds = new Set();
  for (const property of editorProperties) {
    if (!kebab.test(property.id) || editorIds.has(property.id) || !property.label || !property.usage
      || !property.pages?.length || property.pages.some(page => !pageIds.has(page))
      || property.siteOverride !== Boolean(property.sitePage) || property.sitePage && !property.pages.includes(property.sitePage)) {
      fail(editorFile, `invalid edit target ${property.id}`);
    }
    editorIds.add(property.id);
    if (property.productAmount) {
      const { product, group } = property.productAmount;
      const amount = modules.products.products.find(record => record.id === product)?.amounts?.[group];
      if (property.source !== globalProductFile || typeof amount?.maximum !== 'number' || property.siteOverride) fail(editorFile, `invalid editable amount ${property.id}`);
    } else if (!property.key || !property.projection
      || canonicalContentKey(property.projection, contentReferences) !== property.key && ![editorBindings[property.key]].flat().includes(property.projection)
      || !property.source?.startsWith(`${root}/global/content/`) || !fs.existsSync(property.source)
      || typeof read(property.source)[property.key] !== 'string') {
      fail(editorFile, `invalid editable content ${property.id}`);
    }
    if (property.siteOverride && pageIds.has(property.sitePage)) {
      const page = read(`${root}/global/pages/definitions/${property.sitePage}.json`);
      if (!Object.hasOwn(page.contentSlots ?? {}, property.key)) fail(editorFile, `no declared Site override slot for ${property.id}`);
    }
  }
  const contentInventoryFile = `${root}/global/content/inventory/`;
  const { placements, exclusions } = contentInventory;
  for (const placement of placements) {
    const where = `${contentInventoryFile}/${placement.id}`;
    try { validateRuleTemplates(placement.templates); } catch (error) { fail(where, error.message); }
    if (placement.projectState !== undefined && !['Current', 'Future'].includes(placement.projectState)) fail(where, 'Unknown content project state');
    if (placement.projectState === 'Future' && placement.templates?.some(template => template !== 'express')) fail(where, 'Future content applies to Express');
  }
  for (const group of [...placements, ...exclusions]) {
    for (const key of group.keys) useContent(contentInventoryFile, key);
  }
  const checkImage = (where, image, assetDirectory) => {
    if (!isRequirementImage(image, assetDirectory)) {
      fail(where, assetDirectory ? `image must use an asset from ${assetDirectory} and provide alternative text` : 'image must provide a source and alternative text');
      return;
    }
    if (image.src.startsWith('/') && fs.existsSync('public') && !fs.existsSync(path.join('public', image.src.split(/[?#]/)[0]))) fail(where, `image asset does not exist: ${image.src}`);
  };
  if (content.has('insurer.logo')) checkImage('insurer.logo', content.get('insurer.logo'));
  for (const [where, key] of validationMessages) useContent(where, key);

  return { content, useContent, usedContent, checkImage };
}
