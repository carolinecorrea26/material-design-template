import { Link as RouterLink, useSearchParams } from "react-router-dom";
import { Stack, Tab, Tabs, Typography } from "@mui/material";
import BusinessRulesLibrary from "./BusinessRulesLibrary";
import FormulasLibrary from "./FormulasLibrary";
import LibraryLink, { libraryHref } from "../shared/LibraryLink";
import RuleCoverageLibrary from "./RuleCoverageLibrary";
import StartApplicationLibrary from "./StartApplicationLibrary";
import ResumeLibrary from "./ResumeLibrary";
import FormTransitionsLibrary from "./FormTransitionsLibrary";
import EntryEligibilityLibrary from "./EntryEligibilityLibrary";
import CoverageQuoteLibrary from "./CoverageQuoteLibrary";
import ApplicationDetailsLibrary from "./ApplicationDetailsLibrary";
import HealthUnderwritingLibrary from "./HealthUnderwritingLibrary";
import SubmissionLibrary from "./SubmissionLibrary";
import { orderedContentLinks } from './orderedContentLinks';
import { emailTemplateRows } from '../../../../components/docs/emailTemplateRows';

const views = [
  ["business", "Business rules"],
  ["start-new", "Start new application"],
  ["resume", "Resume"],
  ["form-transitions", "Form transitions and saving"],
  ["entry-eligibility", "Membership and Eligibility"],
  ["coverage-quote", "Coverage and Quote"],
  ["application-details", "Profile, Contact and Beneficiary"],
  ["health-underwriting", "Health and Underwriting"],
  ["submission", "Review, Payment, DocuSign and Receipt"],
  ["calculations", "Calculations"],
  ["review", "Rule coverage review"],
] as const;

export default function RulesLibrary({ siteKey }: { siteKey: string }) {
  const [search] = useSearchParams();
  const view = views.find(([id]) => id === search.get("view"))?.[0] ?? "business";
  const contentLinks = orderedContentLinks.get(view)?.links;
  return <Stack spacing={3}>
    <Tabs value={view} aria-label="Rules views" variant="scrollable" scrollButtons="auto">
      {views.map(([id, label]) => <Tab key={id} value={id} label={label} component={RouterLink} to={libraryHref("rules", search, { view: id })} />)}
    </Tabs>
    {contentLinks && <Stack component="nav" aria-label="Content for this ordered path" direction="row" gap={2} useFlexGap flexWrap="wrap" sx={{ typography: 'body2' }}>
      {contentLinks.map(({ label, filters }) => <LibraryLink key={label} domain="content" filters={{ ...filters, fromRule: view }}>{label}</LibraryLink>)}
    </Stack>}
    {emailTemplateRows.some(row => row.trigger.view === view) && <LibraryLink domain="emails" filters={{ emailPath: view }}>Email templates for this ordered path</LibraryLink>}
    {view === "calculations" ? <>
      <Typography variant="body2">
        Needs Calculator formulas are shared requirements. Premium estimates use mock pricing.{' '}
        {siteKey === 'all' ? <>Select a Site to see billing factors, credits and fees in <LibraryLink domain="coverage">Coverage</LibraryLink>.</>
          : <>See <LibraryLink domain="coverage" filters={{ q: "annual credit" }}>configured billing factors, credits and fees</LibraryLink> by product.</>}
      </Typography>
      <FormulasLibrary />
    </> : view === "review" ? <RuleCoverageLibrary siteKey={siteKey} />
      : view === "start-new" ? <StartApplicationLibrary siteKey={siteKey} />
      : view === "resume" ? <ResumeLibrary siteKey={siteKey} />
      : view === "form-transitions" ? <FormTransitionsLibrary siteKey={siteKey} />
      : view === "entry-eligibility" ? <EntryEligibilityLibrary siteKey={siteKey} />
      : view === "coverage-quote" ? <CoverageQuoteLibrary siteKey={siteKey} />
      : view === "application-details" ? <ApplicationDetailsLibrary siteKey={siteKey} />
      : view === "health-underwriting" ? <HealthUnderwritingLibrary siteKey={siteKey} />
      : view === "submission" ? <SubmissionLibrary siteKey={siteKey} />
      : <BusinessRulesLibrary siteKey={siteKey} />}
  </Stack>;
}
