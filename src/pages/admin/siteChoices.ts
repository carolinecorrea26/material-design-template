import { createFilterOptions } from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import { canonicalSiteKey } from '../../domain/siteIdentity.mjs';
import type { AssociationEntity, Organization, Site } from '../../persistence/types';
import library from '../../../requirements/global/admin/library.json';

export type SiteChoice = { id: string; label: string; group: string; searchText: string };
export const globalTemplateChoice: SiteChoice = {
  id: 'all', label: library.labels.globalTemplate, group: '', searchText: library.labels.globalTemplate,
};

function siteGroupLabel(association: AssociationEntity) {
  const acronym = association.acronym.toLowerCase();
  const canonical = canonicalSiteKey(acronym);
  // Renamed Sites and their siblings still share the original Association record.
  return association.key === acronym && canonical !== acronym ? canonical : association.acronym || association.name;
}

export function siteChoices(sites: readonly Site[], associations: readonly AssociationEntity[], organizations: readonly Organization[] = []): SiteChoice[] {
  const byId = new Map(associations.map(association => [association.id, association]));
  const organizationsById = new Map(organizations.map(organization => [organization.id, organization]));
  const labels = new Map<string, string>();
  const labelCounts = new Map<string, number>();
  for (const id of new Set(sites.map(site => site.hostingAssociationId))) {
    const association = byId.get(id);
    const label = association ? siteGroupLabel(association) : id;
    labels.set(id, label);
    labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);
  }
  return sites.map(site => {
    const association = byId.get(site.hostingAssociationId);
    const label = labels.get(site.hostingAssociationId)!;
    const group = labelCounts.get(label) === 1 ? label : `${label} (${association?.name ?? site.hostingAssociationId}, ${association?.key ?? site.hostingAssociationId})`;
    const organization = association && organizationsById.get(association.organizationId);
    return { id: site.key, label: site.name, group, searchText: [site.name, site.key, group, association?.name, organization?.name].join(' ') };
  }).sort((a, b) => a.group.localeCompare(b.group) || a.label.localeCompare(b.label));
}

export const filterSiteChoices = createFilterOptions<SiteChoice>({ stringify: option => option.searchText });

export const siteChoiceListbox: SxProps<Theme> = {
  '& .MuiAutocomplete-groupLabel': { fontWeight: 700, lineHeight: '32px', zIndex: 1, borderBlockEnd: 1, borderColor: 'divider' },
  '& .MuiAutocomplete-groupLabel:empty': { display: 'none' },
  '& .MuiAutocomplete-groupLabel:empty + ul .MuiAutocomplete-option': { pl: 2 },
};
