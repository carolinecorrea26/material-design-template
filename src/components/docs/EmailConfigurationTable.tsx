import libraryLabels from '../../../requirements/global/admin/library.json';
import { resolveCompiledEffectiveSite } from '../../domain/effectiveSite';
import { projectSiteConfiguration, resolveSiteAdministrator } from '../../domain/siteRequirements';
import { projectSiteSupportContact } from '../../domain/configuration';
import { compileLibraryCatalog, type LibraryCatalog } from '../../services/libraryCatalogService';
import { humanize, readableValue } from '../../pages/admin/library/libraryRecordColumns';
import BrowseTable, { type BrowseColumn } from './BrowseTable';

const { labels } = libraryLabels;
const display = (value: unknown): string => {
  if (typeof value === 'boolean') return value ? labels.hide : labels.show;
  if (value && typeof value === 'object' && !Object.values(value).some(Boolean)) return labels.inherited;
  return readableValue(value);
};

function EmailConfigurationTable({ catalog, siteId }: { catalog: LibraryCatalog; siteId?: string }) {
  const { data } = compileLibraryCatalog(catalog, siteId ?? 'all');
  const configuration = siteId ? projectSiteConfiguration(data, resolveCompiledEffectiveSite(data, siteId)) : null;
  const contact = configuration && projectSiteSupportContact(configuration.client, configuration.clientIdentity,
    resolveSiteAdministrator(data, configuration.clientIdentity.organizationId).tpa);
  const effectiveValues = contact && {
    hideContactBox: contact.hideInEmail,
    supportOverride: { phone: contact.phone, email: contact.email, website: contact.website },
    contactOverride: { name: contact.name, acronym: contact.acronym },
  };
  const rows = data.configurationDefinitions.filter(row => row.definition.path?.[0] === 'emailSupport').map(row => {
    const key = row.definition.path!.at(-1)! as keyof NonNullable<typeof effectiveValues>;
    const values = data.configurationValues.filter(value => value.configurationKey === row.key);
    const base = values.find(value => value.scope === 'global');
    const override = values.find(value => value.scope === 'site' && value.siteKey === siteId);
    return {
      key: row.key,
      name: 'label' in row.definition ? String(row.definition.label) : humanize(key),
      description: 'description' in row.definition ? String(row.definition.description) : '',
      defaultValue: display(base?.value),
      override: override ? display(override.value) : labels.inherited,
      effectiveValue: display(effectiveValues?.[key]),
    };
  });
  const columns: BrowseColumn<(typeof rows)[number]>[] = [
    { id: 'setting', label: labels.setting, width: 200, value: row => row.name },
    { id: 'default', label: labels.default, width: 160, value: row => row.defaultValue },
    { id: 'description', label: labels.description, width: 360, value: row => row.description },
  ];
  if (siteId) columns.splice(1, 0,
    { id: 'effectiveValue', label: labels.effectiveValue, width: 300, value: row => row.effectiveValue },
    { id: 'override', label: 'Site override', width: 260, value: row => row.override },
  );
  return <BrowseTable wideLayout label="Email contact settings" tableName="configurationDefinitions" hiddenColumns={['displayId']} rows={rows} rowKey={row => row.key} columns={columns} />;
}
export function GlobalEmailConfigurationTable({ catalog }: { catalog: LibraryCatalog }) { return <EmailConfigurationTable catalog={catalog} />; }
export function ClientEmailConfigurationTable({ siteId, catalog }: { siteId: string; catalog: LibraryCatalog }) { return <EmailConfigurationTable siteId={siteId} catalog={catalog} />; }
