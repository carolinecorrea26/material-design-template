import type { ReactNode } from "react";
import { Link } from "@mui/material";
import { getLibrarySelection } from "./LibrarySiteSelector";
import { usesSharedLibraryScope } from '../libraryViewScope';
import { Link as RouterLink, useLocation, useSearchParams } from "react-router-dom";

/** Browse the rule definition across layouts unless the destination requests a specific scope. */
export function libraryHref(domain: string, search: URLSearchParams, filters: Record<string, string> = {}, sourceDomain?: string) {
  if (domain === 'communications') domain = 'emails';
  if (domain === 'products') domain = 'coverage';
  if (domain === 'patterns' || domain === 'flags') domain = 'rules';
  const next = new URLSearchParams();
  next.set("site", getLibrarySelection(search));
  const sharedLibrary = ['rules', 'configurations', 'validation'].includes(domain) || usesSharedLibraryScope(sourceDomain, search);
  for (const key of sharedLibrary ? [] : ['projectState', 'libraryTemplate']) {
    const value = search.get(key);
    if (value) next.set(key, value);
  }
  for (const [key, value] of Object.entries(filters)) next.set(key, value);
  if (!next.has("table") && Object.entries(filters).some(([key, value]) => key !== "view" && value)) {
    const table = domain === "rules" && filters.view === "review" ? "semanticRequirements" :
      ({ configurations: 'configurationDefinitions', 'url-parameters': 'urlParameters', coverage: 'products' } as Record<string, string>)[domain] ?? domain;
    next.set("table", table);
  }
  return `/admin-center/library/${domain}?${next}`;
}
export default function LibraryLink({ domain, filters, children }: { domain: string; filters?: Record<string, string>; children: ReactNode }) {
  const [search] = useSearchParams();
  const { pathname } = useLocation();
  const sourceDomain = pathname.split('/').filter(Boolean).at(-1);
  return <Link color="primary" component={RouterLink} to={libraryHref(domain, search, filters, sourceDomain)}>{children}</Link>;
}
