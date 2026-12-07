import { Alert, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { siteKeyForLegacyClient } from "../domain/siteIdentity.mjs";
import { readLibraryIdentities } from "../services/libraryCatalogService";
import { getLibrarySelection } from "./admin/library/LibrarySiteSelector";

const libraryEmails = (site: string) => `/admin-center/library/communications?site=${encodeURIComponent(site)}`;

function LegacyClientEmailBookmark({ alias }: { alias: string }) {
  const [site, setSite] = useState<string>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    let active = true;
    readLibraryIdentities().then(({ sites }) => {
      if (active) setSite(siteKeyForLegacyClient(sites.filter(site => site.status === 'active' && !site.deletedAt), alias) ?? 'all');
    }).catch(value => { if (active) setError(value instanceof Error ? value.message : String(value)); });
    return () => { active = false; };
  }, [alias]);
  if (error) return <Alert severity="error">Site identities could not be loaded: {error}</Alert>;
  if (!site) return <Typography role="status">Loading Site identities…</Typography>;
  return <Navigate replace to={libraryEmails(site)} />;
}

/** Keep older bookmarks pointing to the Library's email requirements. */
export default function MockEmailPreview() {
  const [search] = useSearchParams();
  const site = getLibrarySelection(search);
  const alias = search.get('client');
  if (site === 'all' && alias && search.get('scope') !== 'global') {
    return <LegacyClientEmailBookmark key={alias} alias={alias} />;
  }
  return <Navigate replace to={libraryEmails(site)} />;
}
