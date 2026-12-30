import { Stack, Tab, Tabs, Typography } from "@mui/material";
import { useSearchParams } from "react-router-dom";
import SitePreview from "../../../../components/docs/SitePreview";
import { resolvePageCatalog } from "../../../../domain/pageCatalog";
import { useLibraryCatalog } from "../shared/LibraryCatalogContext";
import SiteInformationLibrary from "./SiteInformationLibrary";

function StoredSitePreview({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  if (siteKey === "all") return <Typography>Select a Site to open its interactive preview.</Typography>;
  const home = resolvePageCatalog(catalog.data, siteKey).find(page => page.enabled && page.definition.type === "home");
  return home ? <SitePreview siteId={siteKey} clientName={siteKey} homePath={home.definition.path} /> : <Typography>No Home page is enabled for this Site.</Typography>;
}

export default function LibraryOverview({ siteKey, domain }: { siteKey: string; domain?: string }) {
  const [search, setSearch] = useSearchParams();
  const view = search.get("view") === "site-preview" || domain === "site-preview" && !search.has("view") ? "site-preview" : "client-information";
  return <Stack spacing={3}>
    <Tabs value={view} aria-label="Overview views" onChange={(_, next: string) => setSearch({ ...Object.fromEntries(search), site: siteKey, view: next })}>
      <Tab value="client-information" label="Site information" /><Tab value="site-preview" label="Site preview" />
    </Tabs>
    {view === "site-preview" ? <StoredSitePreview siteKey={siteKey} /> : <SiteInformationLibrary siteKey={siteKey} />}
  </Stack>;
}
