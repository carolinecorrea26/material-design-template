import { Button, Link, Stack } from '@mui/material';
import { Link as RouterLink, useLocation, useSearchParams } from 'react-router-dom';
import { getPagePath } from '../../config/pages';
import { resolveSiteId } from '../../data/activeSite';
import { requirementText } from '../../domain/requirementContent';
import { recoveryActions, type RecoveryAction } from '../../content/applicationRecovery';
import { resumeEntryQuery, resumeFlowContext } from '../../services/applicantSaveService';

/** Shared recovery actions for unavailable, expired and failed application pages. */
export default function ApplicationRecoveryActions({ onStartNew, actions = ['resume', 'start-new'], appearance = 'buttons' }: { onStartNew?: () => void; actions?: readonly RecoveryAction[]; appearance?: 'buttons' | 'links' }) {
  const siteKey = resolveSiteId();
  const [search] = useSearchParams();
  const { state } = useLocation();
  const resumeState = typeof state?.resumeAdvisorSessionId === 'string' ? { resumeAdvisorSessionId: state.resumeAdvisorSessionId } : undefined;
  const visibleActions = actions;
  if (visibleActions.length === 0) return null;
  const label = (action: RecoveryAction) => requirementText(recoveryActions[action].label);
  const destination = (action: RecoveryAction) => `${getPagePath(recoveryActions[action].page as Parameters<typeof getPagePath>[0])}?${action === 'resume' ? resumeEntryQuery(siteKey, resumeFlowContext(search)) : new URLSearchParams({ site: siteKey })}`;
  return <Stack useFlexGap spacing={appearance === 'links' ? 3 : 1.5} sx={appearance === 'links' ? { flexDirection: 'row', flexWrap: 'wrap' } : { width: '100%', flexDirection: 'column', '@media (min-width:600px)': { width: 'auto', flexDirection: 'row' } }}>
    {visibleActions.map((action, index) => appearance === 'links'
      ? <Link key={action} component={RouterLink} to={destination(action)} state={action === 'resume' ? resumeState : undefined} onClick={action === 'start-new' ? onStartNew : undefined}>{label(action)}</Link>
      : <Button key={action} component={RouterLink} to={destination(action)} state={action === 'resume' ? resumeState : undefined} variant={index === 0 ? 'contained' : 'outlined'} size="small" onClick={action === 'start-new' ? onStartNew : undefined}>{label(action)}</Button>)}
  </Stack>;
}
