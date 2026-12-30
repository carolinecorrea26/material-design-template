export function checkConfiguration({ entry, where, fail, kebab, fields }) {
  if (entry.contentProperty !== undefined && (entry.type !== 'content-map' || !['name', 'description', 'descriptionNotice', 'applicantNotes'].includes(entry.contentProperty))) fail(where, 'contentProperty must name a supported product content-map property');
  if (entry.productApplicantOverrides !== undefined && typeof entry.productApplicantOverrides !== 'boolean') fail(where, 'productApplicantOverrides must be a boolean');
  if (entry.globalOnly !== undefined && typeof entry.globalOnly !== 'boolean') fail(where, 'globalOnly must be a boolean');
  if (entry.globalOnly && entry.productApplicantOverrides) fail(where, 'global-only configurations cannot allow product/applicant overrides');
  if (entry.policyKey !== undefined && (entry.type !== 'number' || !/^[a-z][a-zA-Z0-9]*$/.test(entry.policyKey))) fail(where, 'policyKey must be a numeric configuration projection key');
  for (const bound of ['minimum', 'maximum']) if (entry[bound] !== undefined && (entry.type !== 'number' || !Number.isSafeInteger(entry[bound]) || entry[bound] < 0)) fail(where, `${bound} must be a non-negative whole number on a numeric configuration`);
  if (entry.minimum !== undefined && entry.maximum !== undefined && entry.minimum > entry.maximum) fail(where, 'minimum must not exceed maximum');
  if (entry.type === 'number' && (entry.default < entry.minimum || entry.default > entry.maximum)) fail(where, 'number default must be within its bounds');
  if (entry.runtimeValues !== undefined && (entry.type !== 'enum' || !entry.runtimeValues || typeof entry.runtimeValues !== 'object' || Array.isArray(entry.runtimeValues) || Object.keys(entry.runtimeValues).some(key => !entry.options?.includes(key)) || entry.options?.some(key => typeof entry.runtimeValues[key] !== 'string' || !entry.runtimeValues[key].trim()))) fail(where, 'runtimeValues must map every authored enum option once');
  if (entry.type !== 'string-list' && Object.hasOwn(entry, 'format')) fail(where, 'format is only supported on string-list configurations');
  if (entry.type === 'boolean') {
    if (typeof entry.default !== 'boolean') fail(where, 'boolean default must be true or false');
    if (Object.hasOwn(entry, 'options')) fail(where, 'boolean configuration must not declare options');
  } else if (entry.type === 'number') {
    if (typeof entry.default !== 'number' || !Number.isInteger(entry.default) || entry.default < 0) fail(where, 'number default must be a whole number of zero or more');
    if (Object.hasOwn(entry, 'options')) fail(where, 'number configuration must not declare options');
  } else if (entry.type === 'string-list' && Object.hasOwn(entry, 'options') && !Object.hasOwn(entry, 'format')) {
    if (!Array.isArray(entry.options) || !entry.options.length || entry.options.some(option => typeof option !== 'string' || !kebab.test(option))) fail(where, 'options must be a non-empty array of lowercase hyphenated values');
    else if (!Array.isArray(entry.default) || entry.default.some(value => !entry.options.includes(value)) || new Set(entry.default).size !== entry.default.length) fail(where, 'default must list authored options once each');
  } else if (entry.type === 'string-list') {
    const validItem = {
      'state-code': value => typeof value === 'string' && /^[A-Z]{2}$/.test(value),
      'category-code': value => ['LI', 'AD', 'DI', 'OO', 'SH'].includes(value),
      'product-id': value => typeof value === 'string' && kebab.test(value),
      'field-id': value => fields.has(value),
    }[entry.format];
    if (!validItem) fail(where, 'string-list format must be state-code, category-code, product-id or field-id');
    if (Object.hasOwn(entry, 'options')) fail(where, 'string-list configuration must not declare options');
    const checkItem = validItem ?? (value => typeof value === 'string' && /^[A-Z]{2}$/.test(value));
    if (!Array.isArray(entry.default) || entry.default.some(value => !checkItem(value))) fail(where, entry.format === 'state-code' || !validItem ? 'state-code default must be an array of two-letter uppercase codes' : `invalid ${entry.format} default`);
    else if (new Set(entry.default).size !== entry.default.length) fail(where, entry.format === 'state-code' ? 'duplicate state code' : `duplicate ${entry.format}`);
  } else if (entry.type === 'content-map') {
    if (!entry.default || Array.isArray(entry.default) || typeof entry.default !== 'object' || Object.keys(entry.default).length || Object.hasOwn(entry, 'options')) fail(where, 'content-map default must be empty: inherit canonical content');
  } else if (entry.type !== 'enum') fail(where, 'configuration type must be enum, boolean, number or string-list');
  else if (!Array.isArray(entry.options) || !entry.options.length || entry.options.some(option => typeof option !== 'string' || !option.trim())) {
    fail(where, 'options must be a non-empty array of strings');
  } else {
    if (new Set(entry.options).size !== entry.options.length) fail(where, 'duplicate configuration option');
    if (!entry.options.includes(entry.default)) fail(where, 'default must be an authored option');
  }
}
