import { lazy, Suspense } from 'react';
import { Typography } from '@mui/material';
import { expressAdvisorTutorial } from '../../src/domain/tutorials';
import sandbox from '../local.json';

const SharedTutorial = lazy(() => import('../../src/pages/admin/TutorialsWorkspace').then(module => ({ default: module.SelectedTutorial })));

export default function AdvisorTutorial() {
  return <Suspense fallback={<Typography role="status">Loading Advisor tutorial…</Typography>}>
    <SharedTutorial tutorial={expressAdvisorTutorial} siteId={sandbox.advisorSite} embedded />
  </Suspense>;
}
