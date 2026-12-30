import fs from 'node:fs';
import { validateApplicationCatalog } from '../../src/domain/requirementApplicationCatalog.mjs';
import path from 'node:path';

export function checkComponents({ root, read, list, fail, kebab, application, pageList }) {
  // Shared component IDs and the top-level page components are separate inventories.
  const componentIds = new Set();
  const pageComponents = new Map();
  const componentFile = `${root}/global/components/shared.json`;
  for (const component of read(componentFile).components) {
    if (!kebab.test(component.id)) fail(componentFile, `invalid component id ${component.id}`);
    if (componentIds.has(component.id)) fail(componentFile, `duplicate component ${component.id}`);
    componentIds.add(component.id);
  }
  const sharedComponentIds = new Set(componentIds);
  try { validateApplicationCatalog(application, 'global'); } catch (error) { fail('global/application.json', error.message); }
  for (const template of application.records.emailTemplates ?? []) {
    if (template.definition.supportComponent && !sharedComponentIds.has(template.definition.supportComponent)) fail('global/emails/templates.json', `unknown email support component ${template.definition.supportComponent}`);
  }
  for (const page of pageList) {
    const file = `${root}/global/pages/definitions/${page.id}.json`;
    if (!fs.existsSync(file)) { fail(file, "Missing page definition"); continue; }
    // Field-mapping components on the page: a tree node's `mapping`, or an older draft's lowercase `type`.
    const mapped = [];
    const collect = list => { for (const component of list ?? []) { const id = component.mapping ?? (/^[a-z]/.test(component.type ?? '') ? component.type : undefined); if (id) mapped.push(id); collect(component.components); } };
    collect(read(file).components);
    pageComponents.set(page.id, mapped);
    for (const id of mapped) {
      if (sharedComponentIds.has(id)) continue;
      if (componentIds.has(id)) fail(file, `duplicate component ${id}`);
      componentIds.add(id);
    }
  }
  const componentMappings = new Map();
  const componentFields = new Map();
  const componentFiles = new Set();
  const relationshipRoles = ['calculators', 'drawers', 'menus'];
  for (const file of list(`${root}/global/fields/placements/components`)) {
    const mapping = read(file);
    if (!componentIds.has(mapping.component)) fail(file, `unknown component ${mapping.component}`);
    if (path.basename(file, '.json') !== mapping.component) fail(file, 'file name does not match the component id');
    if (componentFiles.has(mapping.component)) fail(file, `duplicate mapping for ${mapping.component}`);
    componentFiles.add(mapping.component);
    for (const key of Object.keys(mapping)) if (!['component', 'fields', 'constraints', ...relationshipRoles].includes(key)) fail(file, `unexpected property ${key}`);
    if (!['fields', ...relationshipRoles].some(key => Object.hasOwn(mapping, key))) fail(file, 'mapping must contain fields or role-based relationships');
    const children = [];
    const seen = new Set();
    for (const role of relationshipRoles) {
      if (!Object.hasOwn(mapping, role)) continue;
      if (!Array.isArray(mapping[role])) {
        fail(file, `${role} must be an array`);
        continue;
      }
      for (const child of mapping[role]) {
        if (!componentIds.has(child)) fail(file, `unknown component ${child}`);
        if (seen.has(child)) fail(file, `duplicate component ${child}`);
        seen.add(child);
        children.push(child);
      }
    }
    componentMappings.set(mapping.component, children);
    if (Object.hasOwn(mapping, 'fields')) {
      if (!Array.isArray(mapping.fields)) fail(file, 'fields must be an array');
      else componentFields.set(mapping.component, mapping.fields);
    }
  }
  const visitedComponents = new Set();
  const activeComponents = new Set();
  function checkComponentCycles(component) {
    if (activeComponents.has(component)) {
      fail(`${root}/global/fields/placements/components`, `component relationship cycle involving ${component}`);
      return;
    }
    if (visitedComponents.has(component)) return;
    activeComponents.add(component);
    for (const child of componentMappings.get(component) ?? []) checkComponentCycles(child);
    activeComponents.delete(component);
    visitedComponents.add(component);
  }
  for (const component of componentMappings.keys()) checkComponentCycles(component);

  function reachableComponents(roots) {
    const reached = new Set();
    function visit(component) {
      if (reached.has(component)) return;
      reached.add(component);
      for (const child of componentMappings.get(component) ?? []) visit(child);
    }
    for (const root of roots) visit(root);
    return reached;
  }

  return { componentIds, pageComponents, componentFields, reachableComponents };
}
