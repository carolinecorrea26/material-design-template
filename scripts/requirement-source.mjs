import fs from 'node:fs';
import path from 'node:path';
import { compileRequirementCatalog } from '../src/domain/requirementCatalog.mjs';
import { assembleInventory, assembleRequirementModules } from '../src/domain/requirementModules.mjs';
import { assembleGlobalInventories, assembleRequirementSource } from '../src/domain/requirementSource.mjs';

const root = path.resolve(import.meta.dirname, '../requirements');

function readDocuments(directory, folders = ['global', 'sites']) {
  const documents = {};
  for (const folder of folders) {
    const files = fs.readdirSync(path.join(directory, folder), { recursive: true }).sort();
    for (const name of files) {
      if (!name.endsWith('.json')) continue;
      const file = path.join(folder, name);
      documents[file.split(path.sep).join('/')] = JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
    }
  }
  return documents;
}

export function readAnalyticsTags(directory = root) {
  return assembleInventory(readDocuments(directory, ['global/analytics/events']), 'analyticsTags');
}

export function readGlobalInventories(directory = root) {
  return assembleGlobalInventories(readDocuments(directory, ['global']));
}

export function readRequirementModules(directory = root) {
  return assembleRequirementModules(readDocuments(directory));
}

export function readRequirementSource(directory = root) {
  return assembleRequirementSource(readDocuments(directory));
}

export const compileReviewedRequirements = data => compileRequirementCatalog(data, readRequirementSource());
