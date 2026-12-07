import { Link as RouterLink, useSearchParams } from "react-router-dom";
import { Stack, Tab, Tabs } from "@mui/material";
import BusinessRulesLibrary from "./BusinessRulesLibrary";
import { libraryHref } from "./LibraryLink";
import RuleCoverageLibrary from "./RuleCoverageLibrary";

const views = [
  ["business", "Business rules"],
  ["review", "Rule coverage review"],
] as const;

export default function RulesLibrary({ siteKey }: { siteKey: string }) {
  const [search] = useSearchParams();
  const view = views.find(([id]) => id === search.get("view"))?.[0] ?? "business";
  return <Stack spacing={3}>
    <Tabs value={view} aria-label="Rules views" variant="scrollable" scrollButtons="auto">
      {views.map(([id, label]) => <Tab key={id} value={id} label={label} component={RouterLink} to={libraryHref("rules", search, { view: id })} />)}
    </Tabs>
    {view === "review" ? <RuleCoverageLibrary siteKey={siteKey} />
      : <BusinessRulesLibrary siteKey={siteKey} />}
  </Stack>;
}
