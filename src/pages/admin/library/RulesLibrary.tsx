import { Link as RouterLink, useSearchParams } from "react-router-dom";
import { Stack, Tab, Tabs, Typography } from "@mui/material";
import BusinessRulesLibrary from "./BusinessRulesLibrary";
import FormulasLibrary from "./FormulasLibrary";
import LibraryLink, { libraryHref } from "./LibraryLink";
import RuleCoverageLibrary from "./RuleCoverageLibrary";

const views = [
  ["business", "Business rules"],
  ["calculations", "Calculations"],
  ["review", "Rule coverage review"],
] as const;

export default function RulesLibrary({ siteKey }: { siteKey: string }) {
  const [search] = useSearchParams();
  const view = views.find(([id]) => id === search.get("view"))?.[0] ?? "business";
  return <Stack spacing={3}>
    <Tabs value={view} aria-label="Rules views" variant="scrollable" scrollButtons="auto">
      {views.map(([id, label]) => <Tab key={id} value={id} label={label} component={RouterLink} to={libraryHref("rules", search, { view: id })} />)}
    </Tabs>
    {view === "calculations" ? <>
      <Typography variant="body2">These shared calculations power fictional prototype estimates. See <LibraryLink domain="coverage" filters={{ section: "amounts", q: "annual credit" }}>configured billing factors, credits and fees</LibraryLink> by product.</Typography>
      <FormulasLibrary />
    </> : view === "review" ? <RuleCoverageLibrary siteKey={siteKey} />
      : <BusinessRulesLibrary siteKey={siteKey} />}
  </Stack>;
}
