import { Alert, Box, Button, Paper, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";
import library from "../../../requirements/global/admin/library.json";
import { usePortalUser } from "../../admin/AccountContext";
import { useServiceData } from "../../hooks/useServiceData";
import { readLibraryIdentities } from "../../services/libraryCatalogService";
import SitePicker, { sitePickerOptions } from "./SitePicker";

type AdminSiteSelectorProps = {
  siteId: string | null;
  onChange: (siteId: string) => void;
} & (
  | { defaultSiteId?: never; actions?: never; children?: never; selectionPrompt?: never; emptyContent?: never }
  | { defaultSiteId: string | null; actions?: (siteId: string | null, visibleSiteIds: readonly string[]) => ReactNode; children: (siteId: string) => ReactNode; selectionPrompt?: string; emptyContent?: ReactNode }
);

export default function AdminSiteSelector({ siteId, onChange, defaultSiteId, actions, children, selectionPrompt, emptyContent }: AdminSiteSelectorProps) {
  const user = usePortalUser();
  const { data, error, refresh } = useServiceData(readLibraryIdentities);
  if (error) return <Alert severity="error">Site identities could not be loaded: {error.message}<Button onClick={refresh}>Retry</Button></Alert>;
  if (!data) return <Typography role="status">Loading Site identities…</Typography>;

  const visibleSites = user?.roleKey === "account-manager" ? data.sites.filter(site => user.siteKeys.includes(site.key)) : data.sites;
  const options = sitePickerOptions({ ...data, sites: visibleSites });
  const includeGlobal = defaultSiteId === undefined;
  const requested = siteId ?? defaultSiteId;
  const selected = includeGlobal && requested === "all" ? requested : options.find(option => option.key === requested)?.key ?? null;
  if (includeGlobal && !selected) return <Alert severity="error">The selected Site is unavailable in the stored catalog.<Button onClick={() => onChange("all")}>Show all Sites</Button></Alert>;

  return <>
    <Paper component="section" aria-label="Site scope selector" variant="outlined" sx={{ p: 2 }}>
      {includeGlobal && <>
        <Typography variant="subtitle2" component="p">Effective Site scope</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Browse shared definitions or choose a Site to see its effective configuration.</Typography>
      </>}
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems={{ sm: "center" }} justifyContent="space-between">
        <Box sx={{ width: "100%", maxWidth: 640, minWidth: 0 }}>
          <SitePicker sites={options} siteId={selected} onChange={onChange}
            allLabel={includeGlobal ? library.labels.globalTemplate : undefined} />
        </Box>
        {actions?.(selected, options.map(option => option.key))}
      </Stack>
    </Paper>
    {children && (selected ? children(selected) : <>
      {!options.length ? <Alert severity="info">No Sites are available.</Alert> : emptyContent === undefined && <Alert severity="info">{selectionPrompt ?? "Choose a Site to view its screenshots."}</Alert>}
      {emptyContent}
    </>)}
  </>;
}
