import { Autocomplete, TextField } from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import { filterSiteChoices, siteChoiceListbox, type SiteChoice } from './siteChoices';

export default function SitePicker({ options, site, onChange, label = 'Site or Association', loading, disabled, required, size, sx }: {
  options: SiteChoice[];
  site: string;
  onChange: (site: string) => void;
  label?: string;
  loading?: boolean;
  disabled?: boolean;
  required?: boolean;
  size?: 'small' | 'medium';
  sx?: SxProps<Theme>;
}) {
  const selected = options.find(option => option.id === site) ?? null;
  return <Autocomplete options={options} value={selected}
    disableClearable={selected !== null} loading={loading} disabled={disabled} size={size} sx={sx} groupBy={option => option.group}
    filterOptions={filterSiteChoices} getOptionKey={option => option.id} slotProps={{ listbox: { sx: siteChoiceListbox } }}
    getOptionLabel={option => option.label} isOptionEqualToValue={(a, b) => a.id === b.id}
    onChange={(_, option) => { if (option) onChange(option.id); }} renderInput={params => <TextField {...params} label={label} required={required} />} />;
}
