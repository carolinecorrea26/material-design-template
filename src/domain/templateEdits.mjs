export const templateProperties = [
  { id: 'continue', label: 'Continue label', source: 'requirements/global/content/common.json', key: 'action.continue', projection: 'home.landing-notice.continue', siteOverride: false, pages: ['home', 'eligibility', 'coverage'], usage: 'Home entry notice, Eligibility verification and Coverage dependent dialog' },
  { id: 'contact-title', label: 'Contact page title', source: 'requirements/global/content/contact.json', key: 'contact.title', projection: 'pages.contact.title', siteOverride: true, pages: ['contact'], usage: 'Contact page header' },
  { id: 'beneficiary-dialog', label: 'Add Beneficiary dialog title', source: 'requirements/global/content/beneficiary.json', key: 'beneficiary.dialog.add-title', projection: 'dialogs.beneficiary.addTitle', siteOverride: false, pages: ['beneficiary'], usage: 'Beneficiary add dialog' },
  { id: 'term-life-adult-maximum', label: 'Maximum for members and spouses', source: 'requirements/global/products.json',
    productAmount: { product: 'li-term', group: 'adult' }, siteOverride: false, pages: ['coverage'], usage: 'Term Life coverage options for members and spouses' },
];

export const templateAssignmentPath = site => `requirements/parked/sites/${site}/pages/contact.json`;
export const templateTarget = ({ property, site }) => `${property}/${site ?? 'global'}`;

export function templateProperty(id) {
  return templateProperties.find(property => property.id === id);
}

export function validateTemplateChanges(input, sites) {
  if (!Array.isArray(input) || !input.length || input.length > 30) throw new Error('Choose at least one supported edit.');
  const seen = new Set();
  return input.map(change => {
    const definition = templateProperty(change?.property);
    if (!definition || (change.site !== null && (!definition.siteOverride || !sites.includes(change.site)))) throw new Error('This property or scope is unavailable.');
    let value = change.value;
    if (typeof value === 'string') value = value.trim();
    if (definition.productAmount) {
      if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error('Enter a positive maximum in whole dollars.');
    } else if (value === null ? change.site === null : typeof value !== 'string' || !value || value.length > 200 || /[\p{Cc}{}]/u.test(value)) throw new Error('Enter plain text of 1–200 characters or restore the Site default.');
    const edit = { property: definition.id, site: change.site, value };
    const target = templateTarget(edit);
    if (seen.has(target)) throw new Error('Each property and scope can appear once in a draft.');
    seen.add(target);
    return edit;
  });
}

export function usesTemplateAmount(pattern, property) {
  const { product, group } = property.productAmount;
  return pattern.sourceReference === property.source && pattern.key.startsWith('requirements.') && pattern.key.endsWith(`.${product}.amount.${group}`);
}

function projectedAmounts(data, property) {
  return (data.coverageAmountPatterns ?? []).filter(pattern => usesTemplateAmount(pattern, property));
}

function validateAmount(value, { minimum, increment }) {
  const amount = Number(value);
  const steps = (amount - minimum) / increment;
  if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isInteger(steps) || steps < 0 || steps > 10000) {
    throw new Error('Enter a maximum within the supported range and in the product’s coverage increments.');
  }
  return amount;
}

export function validateTemplateValue(data, edit) {
  const property = templateProperty(edit.property);
  if (!property.productAmount) return;
  const amount = projectedAmounts(data, property)[0];
  if (!amount) throw new Error('The published coverage limit is unavailable.');
  validateAmount(edit.value, amount);
}

export function templateValue(data, edit) {
  const definition = templateProperty(edit.property);
  if (definition.productAmount) {
    const patterns = projectedAmounts(data, definition);
    const { product, group } = definition.productAmount;
    const pattern = edit.site === null ? patterns[0] : patterns.find(row => row.key === `requirements.${edit.site}.${product}.amount.${group}`);
    return pattern ? { assigned: edit.site === null ? String(pattern.maximum) : null, effective: String(pattern.maximum) } : null;
  }
  const values = data.contentValues.filter(row => row.contentKey === definition.projection);
  const fallback = values.find(row => row.scope === 'global');
  if (typeof fallback?.value !== 'string') throw new Error('Published template value is unavailable.');
  if (edit.site === null) return { assigned: fallback.value, effective: fallback.value };
  const override = values.find(row => row.siteKey === edit.site && row.sourceReference === templateAssignmentPath(edit.site));
  return { assigned: override?.value ?? null, effective: override?.value ?? fallback.value };
}

export function templateImpact(data, changes, sites) {
  return templateProperties.filter(definition => changes.some(change => change.property === definition.id)).flatMap(definition => {
    const property = definition.id;
    const global = changes.find(edit => edit.property === property && edit.site === null);
    const fallback = global?.value ?? templateValue(data, { property, site: null })?.effective;
    return sites.flatMap(site => {
      const edit = changes.find(change => change.property === property && change.site === site);
      if (!edit && !global) return [];
      const before = templateValue(data, { property, site });
      if (!before) return [];
      const assigned = edit ? edit.value : before.assigned;
      return [{ property, site, before: before.effective, after: assigned ?? fallback, inherited: assigned === null }];
    });
  });
}

export function templateSourceValue(document, edit) {
  const property = templateProperty(edit.property);
  if (property.productAmount) {
    const { product, group } = property.productAmount;
    const maximum = document.products?.find(entry => entry.id === product)?.amounts?.[group]?.maximum;
    return typeof maximum === 'number' ? String(maximum) : null;
  }
  return (edit.site === null ? document : document.content)?.[property.key] ?? null;
}

export function withTemplateSourceValue(document, edit) {
  const property = templateProperty(edit.property);
  if (property.productAmount) {
    const { product, group } = property.productAmount;
    return { ...document, products: document.products.map(entry => {
      if (entry.id !== product) return entry;
      const amount = entry.amounts[group];
      return { ...entry, amounts: { ...entry.amounts, [group]: { ...amount, maximum: validateAmount(edit.value, amount) } } };
    }) };
  }
  if (edit.site === null) return { ...document, [property.key]: edit.value };
  const { content, ...page } = document;
  const values = { ...content };
  if (edit.value === null) delete values[property.key];
  else values[property.key] = edit.value;
  return Object.keys(values).length ? { ...page, content: values } : page;
}

export function applyTemplateEdits(source, changes) {
  let { content, products } = source;
  const sitePages = { ...source.fields.sitePages };
  for (const edit of changes) {
    if (edit.site === null) {
      if (templateProperty(edit.property).productAmount) products = withTemplateSourceValue(products, edit);
      else content = withTemplateSourceValue(content, edit);
      continue;
    }
    const pages = { ...sitePages[edit.site] };
    const page = { page: 'contact', ...pages.contact };
    sitePages[edit.site] = { ...pages, contact: withTemplateSourceValue(page, edit) };
  }
  return { ...source, content, products, fields: { ...source.fields, sitePages } };
}
