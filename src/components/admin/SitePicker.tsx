import { Autocomplete, Box, ListSubheader, TextField, createFilterOptions } from "@mui/material";
import { Fragment } from "react";
import library from "../../../requirements/global/admin/library.json";
import type { DatabaseSchema } from "../../persistence/types";

type SiteIdentities = Pick<DatabaseSchema, "sites" | "associationEntities" | "organizations" | "organizationProfiles">;
type SiteOption = { key: string; name: string; tpaId: string; tpaLabel: string; searchText?: string };
const tpaLabels: Readonly<Record<string, string>> = library.siteSelector.tpaLabels;
const filterSites = createFilterOptions<SiteOption>({ stringify: option => option.searchText ?? option.name });
const compareSites = (a: SiteOption, b: SiteOption) => a.tpaLabel.localeCompare(b.tpaLabel)
  || a.tpaId.localeCompare(b.tpaId) || a.key.localeCompare(b.key);

export function sitePickerOptions({ sites, associationEntities, organizations, organizationProfiles }: SiteIdentities): SiteOption[] {
  const associations = new Map(associationEntities.map(association => [association.id, association]));
  const organizationsById = new Map(organizations.map(organization => [organization.id, organization]));
  const profilesByKey = new Map(organizationProfiles.map(profile => [profile.organizationKey, profile.definition]));
  return sites.map(site => {
    const association = associations.get(site.hostingAssociationId);
    const tpa = association && organizationsById.get(association.organizationId);
    const tpaId = association?.organizationId ?? "Unassigned TPA";
    const tpaLabel = tpa ? tpaLabels[tpa.key] ?? profilesByKey.get(tpa.key)?.acronym ?? tpa.name : "Unassigned TPA";
    const searchText = [site.key, site.displayName, site.name, association?.acronym, tpaLabel, tpa?.name].join(" ");
    return { key: site.key, name: site.key, tpaId, tpaLabel, searchText };
  }).sort(compareSites);
}

type SitePickerProps = {
  sites: readonly SiteOption[];
  siteId: string | null;
  onChange: (siteId: string) => void;
  allLabel?: string;
  label?: string;
  disabled?: boolean;
  required?: boolean;
  error?: boolean;
  helperText?: string;
};

export default function SitePicker({ sites, siteId, onChange, allLabel, label = "Site", disabled, required, error, helperText }: SitePickerProps) {
  const options = [...sites].sort(compareSites);
  if (allLabel) options.unshift({ key: "all", name: allLabel, tpaId: "", tpaLabel: "" });
  const groups = new Map(options.map(option => [option.tpaId, option.tpaLabel]));
  const selected = options.find(option => option.key === siteId) ?? null;

  return <Autocomplete size="small" fullWidth disabled={disabled} options={options} value={selected}
    disableClearable={selected !== null} groupBy={option => option.tpaId} filterOptions={filterSites}
    renderGroup={({ key, group, children }) => group ? <li key={key} role="presentation">
      <ListSubheader component="div" sx={{ lineHeight: "32px" }}>{groups.get(group)}</ListSubheader>
      <Box component="ul" role="group" aria-label={groups.get(group)} sx={{ p: 0, "& .MuiAutocomplete-option": { pl: 3 } }}>{children}</Box>
    </li> : <Fragment key={key}>{children}</Fragment>}
    getOptionKey={option => option.key} getOptionLabel={option => option.name} isOptionEqualToValue={(a, b) => a.key === b.key}
    onChange={(_, option) => { if (option) onChange(option.key); }}
    renderInput={params => <TextField {...params} label={label} required={required} error={error} helperText={helperText} />} />;
}
