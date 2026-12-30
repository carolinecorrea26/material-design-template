import { Link, Stack, Typography } from '@mui/material';
import { getSitePagePrototypeUrl } from '../../../../config/sitePrototype';
import { useMemo } from 'react';
import { configurationRows } from '../configurations/configurationRows';
import { useLibraryCatalog } from '../shared/LibraryCatalogContext';
import LibraryLink from '../shared/LibraryLink';
import OrderedRequirementCards from '../shared/OrderedRequirementCards';
import { homeNoticePath } from '../shared/workflowLibrary';
import EffectiveRequirementSettings, { linkedRequirementSettings } from '../configurations/EffectiveRequirementSettings';
import StoryExampleLinks from '../shared/StoryExampleLinks';
import { startApplicationExamples } from '../shared/workflowStoryExamples';

const resetId = 'reset-application-draft';
const paths = [
  'home-start-and-resume',
  'quote-apply-carry-forward',
  'home-single-page-entry',
  'advisor-new-application',
  'advisor-login-start',
  'advisor-login-continue',
  'recovery-start-new',
];

export default function StartApplicationLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const settings = useMemo(() => configurationRows(catalog, siteKey), [catalog, siteKey]);
  return <Stack spacing={2} component="section" aria-labelledby="start-application-paths">
    <Typography id="start-application-paths" component="h2" variant="h6">Start new application paths</Typography>
    <Stack direction="row" gap={2} useFlexGap flexWrap="wrap" sx={{ typography: 'body2' }}>
      <LibraryLink domain="flows" filters={{ flow: 'consumer', view: 'diagram' }}>Applicant application diagram</LibraryLink>
      <LibraryLink domain="flows" filters={{ flow: 'advisor', view: 'diagram' }}>Advisor application diagram</LibraryLink>
      <LibraryLink domain="rules" filters={{ view: 'resume' }}>Resume paths</LibraryLink>
    </Stack>
    <OrderedRequirementCards ids={[resetId, ...paths]} sharedRule={resetId} details={id => <>
      {id === 'home-start-and-resume' && <>
        <EffectiveRequirementSettings page="Home entry" selected={siteKey !== 'all'}
          rows={linkedRequirementSettings(settings, [homeNoticePath, 'site.templateType'])} />
        <Stack direction="row" gap={2} useFlexGap flexWrap="wrap" sx={{ typography: 'body2' }}>
          <LibraryLink domain="content" filters={{ q: 'home.landingNotice' }}>Entry notice wording</LibraryLink>
          {siteKey !== 'all' && <Link href={getSitePagePrototypeUrl(siteKey, 'home')} target="_blank" rel="noopener noreferrer">Preview the selected Site’s Home page</Link>}
        </Stack>
      </>}
      {id === 'quote-apply-carry-forward' && <LibraryLink domain="validation" filters={{ view: 'fields', pages: 'home' }}>Home quote field checks</LibraryLink>}
      {id === 'advisor-login-start' && <LibraryLink domain="validation" filters={{ view: 'fields', pages: 'advisor-login' }}>Advisor Start and Continue field checks</LibraryLink>}
      {id === 'advisor-login-continue' && <LibraryLink domain="rules" filters={{ view: 'resume' }}>Shared Resume verification</LibraryLink>}
      <StoryExampleLinks stories={startApplicationExamples[id]} />
    </>} />
  </Stack>;
}
