import fs from 'node:fs';

const pagesOf = field => field.pages ?? [];

export function printReports({ root, read, fields, mappings, sectionMappings, possiblePageFields, siteDirs, reachableComponents, pageComponents, requirementPageBindings, requirementRecords, requirementMappings, behaviorRecords }) {
  const pageArg = process.argv.indexOf('--page');
  if (pageArg > -1) {
    const id = process.argv[pageArg + 1];
    const onPage = [...fields.values()].filter(f => pagesOf(f).includes(id));
    console.log(`\n${id}:`);
    if (sectionMappings.has(id)) {
      console.log('\n  sections');
      for (const section of sectionMappings.get(id)) console.log(`    ${section}`);
    } else console.log('\n  sections not yet mapped');
    console.log(`\n  ${onPage.length} possible field(s)`);
    for (const row of mappings.get(id) ?? []) {
      const f = fields.get(row.field);
      if (!f) continue;
      const type = f.type ?? Object.values(f.configurations ?? {}).find(c => c.default)?.type ?? '?';
      for (const person of Array.isArray(row.people) ? row.people : []) {
        console.log(`    ${f.id.padEnd(32)} ${type.padEnd(17)} ${f.required ? 'required' : 'optional'}  ${person}`);
      }
    }
    const componentRows = possiblePageFields.get(id) ?? [];
    if (componentRows.length) console.log('\n  component fields (possible; visibility not evaluated)');
    for (const row of componentRows) {
      const f = fields.get(row.field);
      if (!f) continue;
      const type = f.type ?? Object.values(f.configurations ?? {}).find(c => c.default)?.type ?? '?';
      for (const person of Array.isArray(row.people) ? row.people : []) {
        console.log(`    ${f.id.padEnd(32)} ${type.padEnd(17)} ${f.required ? 'required' : 'optional'}  ${person}  [${row.component}]${row.default === 'off' ? '  default off' : ''}`);
      }
    }
    for (const site of siteDirs) {
      const file = `${root}/sites/${site}/pages/${id}.json`;
      if (!fs.existsSync(file)) continue;
      const { include = [], hide = [] } = read(file);
      if (include.length || hide.length) console.log(`\n  ${site}: ${[include.length ? `includes ${include.join(', ')}` : '', hide.length ? `hides ${hide.join(', ')}` : ''].filter(Boolean).join('; ')}`);
    }
    const pageRequirementComponents = reachableComponents(pageComponents.get(id) ?? []);
    for (const component of requirementPageBindings.get(id) ?? []) pageRequirementComponents.add(component);
    for (const kind of requirementRecords.keys()) {
      console.log(`\n  ${kind}`);
      let count = 0;
      for (const component of pageRequirementComponents) {
        for (const { record: entry, fields: boundFields, trigger, scope } of requirementMappings.get(component)?.get(kind) ?? []) {
          if (Array.isArray(entry.pages) && !entry.pages.includes(id)) continue;
          count++;
          console.log(`    ${entry.id} [${entry.status}]: ${entry.name} [${component}]`);
          if (boundFields.length) console.log(`      fields: ${boundFields.join(', ')}`);
          if (trigger) console.log(`      trigger: ${trigger}`);
          if (scope) console.log(`      scope: ${scope}`);
          if (kind === 'configurations') console.log(`      default: ${entry.default}${entry.type === 'enum' ? `; options: ${(Array.isArray(entry.options) ? entry.options : []).join(', ')}` : ''}`);
          else {
            console.log(`      ${entry.statement}`);
            if (Array.isArray(entry.steps)) entry.steps.forEach((step, index) => {
              const label = typeof step === 'string' ? step : behaviorRecords.find(record => record.id === step?.reference)?.name ?? step?.reference;
              if (label) console.log(`      ${index + 1}. ${label}`);
            });
          }
          console.log(`      source: ${entry.source}`);
        }
      }
      if (!count) console.log('    not yet mapped');
    }
  }
  if (process.argv.includes('--map')) {
    console.log('\nPages where each field may be available (visibility not evaluated):');
    for (const field of fields.values()) console.log(`  ${field.id.padEnd(34)} ${pagesOf(field).join(', ')}`);
  }
}
