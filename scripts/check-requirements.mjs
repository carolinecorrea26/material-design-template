// Checks that the requirements files map to each other correctly.
// Usage: node scripts/check-requirements.mjs [--page <id>] [--map]
//   --page <id>  prints one page's mapped sections, fields and people
//   --map        prints which pages each field is on
import fs from 'node:fs';
import path from 'node:path';
import { readRequirementSource } from './requirement-source.mjs';
import { checkCoverage } from './requirements/coverage.mjs';
import { checkComponents } from './requirements/components.mjs';
import { checkFields } from './requirements/fields.mjs';
import { checkRules } from './requirements/rules.mjs';
import { checkContent } from './requirements/content.mjs';
import { checkPages } from './requirements/pages.mjs';
import { checkSites } from './requirements/sites.mjs';
import { printReports } from './requirements/reports.mjs';
import { checkChanges } from './requirements/changes.mjs';

const root = 'requirements';
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const list = dir => (fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => path.join(dir, f)) : []);
const problems = [];
const fail = (where, message) => problems.push(`${where}: ${message}`);
const kebab = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const PEOPLE = ['self', 'spouse', 'child', 'beneficiary'];
// Fresh-start product definitions/defaults and Site assignments are authored
// here; the public catalog parts are no longer their source.
const modules = readRequirementSource(root);
const siteDirs = Object.keys(modules.siteApplication);
const { components: componentDefinitions, contentInventory, contentBindings: editorBindings, contentBindingSources } = modules;
const { fieldDetails, fieldSources, optionLists: lists } = modules.fields;
const { application, siteApplication, siteProducts, siteDecisions } = modules;

const context = { root, read, list, fail, kebab, PEOPLE, modules, siteDirs, application, siteApplication, siteProducts, siteDecisions,
  componentDefinitions, contentInventory, editorBindings, contentBindingSources, fieldDetails, fieldSources, lists };
checkCoverage(context);
// Pages: the list of ids
const pageList = read(`${root}/global/pages/index.json`).pages;
const pageIds = new Set(pageList.map(page => page.id));
for (const page of pageList) if (!kebab.test(page.id)) fail('pages.json', `page id ${page.id} is not lowercase with hyphens`);

const components = checkComponents({ ...context, pageList });
const placements = { ...context, pageIds, pageList, ...components };
const fieldReview = checkFields(placements);
const rules = checkRules({ ...placements, ...fieldReview });
const contentReview = checkContent({ ...context, pageIds, validationMessages: rules.validationMessages });
const review = { ...placements, ...fieldReview, ...rules, ...contentReview };
const pages = checkPages(review);
checkSites({ ...review, ...pages });
for (const key of contentReview.content.keys()) if (!contentReview.usedContent.has(key)) fail('content', `${key} is not used by any page or form`);

printReports(review);
checkChanges(context);

console.log(`${pageList.length} pages, ${fieldReview.fields.size} fields, ${contentReview.content.size} content keys, ${siteDirs.length} site(s).`);
if (problems.length) { console.log(`\n${problems.length} problem(s):`); for (const p of problems) console.log(' -', p); process.exit(1); }
console.log('Requirements map correctly.');
