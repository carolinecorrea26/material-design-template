import fs from 'node:fs';

export function checkChanges({ root, read, fail }) {
  // Change log: one entry per agreed change, numbered in order.
  const changelogFile = `${root}/changelog.json`;
  const changelog = fs.existsSync(changelogFile) ? read(changelogFile) : null;
  if (!changelog || Object.keys(changelog).join() !== 'changes' || !Array.isArray(changelog.changes)) fail(changelogFile, 'must contain only a changes array');
  else changelog.changes.forEach((change, index) => {
    const expectedId = `CHG-${String(index + 1).padStart(3, '0')}`;
    if (!change || typeof change !== 'object' || Array.isArray(change)) return fail(changelogFile, `entry ${index + 1} must be an object`);
    if (change.id !== expectedId) fail(changelogFile, `entry ${index + 1} must have id ${expectedId}`);
    for (const key of Object.keys(change)) if (!['id', 'description', 'reason'].includes(key)) fail(changelogFile, `${change.id} has unexpected property ${key}`);
    for (const key of ['description', 'reason']) if (typeof change[key] !== 'string' || !change[key].trim()) fail(changelogFile, `${change.id} needs a ${key}`);
  });
}
