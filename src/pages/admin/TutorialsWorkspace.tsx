import { useEffect, useRef, useState } from 'react';
import { Alert, Avatar, Box, Button, Card, CardContent, Chip, List, ListItemButton, ListItemText, Stack, Tab, Tabs, Typography, useMediaQuery } from '@mui/material';
import LockRoundedIcon from '@mui/icons-material/LockRounded';
import LockOpenRoundedIcon from '@mui/icons-material/LockOpenRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import SupportAgentRoundedIcon from '@mui/icons-material/SupportAgentRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import { Link as RouterLink, useParams, useSearchParams } from 'react-router-dom';
import { Workspace, WorkspaceHeader } from '../../components/admin/AdminPrimitives';
import AdminSiteSelector from '../../components/admin/AdminSiteSelector';
import { tutorials, expressAdvisorTutorial, tutorialSectionSteps, tutorialApplicationAccess, tutorialSiteDetails, type TutorialDefinition, type TutorialStep, type TutorialPreview } from '../../domain/tutorials';
import { resolveSiteId } from '../../data/activeSite';
import { canonicalSiteKey } from '../../domain/siteIdentity.mjs';
import { resolveCompiledPrototypeLibrary, type PrototypeLibrary } from '../../domain/prototypeLibrary';
import { readSharedCatalog } from '../../persistence/sharedCatalog';
import { createDocumentPdf } from '../../utils/documentPdf';
import { tutorialNotifications } from '../../domain/tutorialNotifications';
import { useServiceData } from '../../hooks/useServiceData';
import TutorialLivePage from './tutorials/TutorialLivePage';
import TutorialEmailPreview from './tutorials/TutorialEmailPreview';
import TutorialNotifications from './tutorials/TutorialNotifications';
import TutorialTroubleshooting from './tutorials/TutorialTroubleshooting';
import TutorialReferenceScreens from './tutorials/TutorialReferenceScreens';
import TutorialScreenPlaceholder from './tutorials/TutorialScreenPlaceholder';

const tutorialPdfs = import.meta.glob<string>('./tutorials/pdf/*/*.pdf', { eager: true, import: 'default', query: '?url' });

export default function TutorialsWorkspace() {
  const { tutorialId } = useParams();
  const [search, setSearch] = useSearchParams();
  const tutorial = tutorials.find(item => item.id === tutorialId);
  const requestedSite = search.get('site');
  function chooseSite(siteId: string) {
    setSearch(previous => {
      const next = new URLSearchParams(previous);
      next.set('site', siteId);
      return next;
    });
  }
  return <Workspace>
    {!tutorial && <WorkspaceHeader title={tutorialId ? 'Tutorial not found' : 'Tutorials'} description={tutorialId ? 'Choose an available guide.' : 'Explore portal actions, notifications and troubleshooting.'} />}
    <AdminSiteSelector siteId={requestedSite ? canonicalSiteKey(requestedSite) : null} defaultSiteId={resolveSiteId()}
      onChange={chooseSite} selectionPrompt="Choose a Site to view its tutorials.">
      {siteId => tutorial ? <SelectedTutorial key={`${tutorial.id}:${siteId}`} tutorial={tutorial} siteId={siteId} /> :
        <Stack spacing={2}>{tutorials.map(item => <Card key={item.id} variant="outlined"><CardContent><Stack spacing={2} alignItems="flex-start">
          <Typography variant="h5" component="h2">{item.title}</Typography>
          <Typography>{item.summary}</Typography>
          <Button component={RouterLink} to={`/admin-center/tutorials/${item.id}?site=${encodeURIComponent(siteId)}`} variant="contained">Open tutorial</Button>
        </Stack></CardContent></Card>)}</Stack>}
    </AdminSiteSelector>
  </Workspace>;
}

export function SelectedTutorial({ tutorial, siteId, embedded = false }: { tutorial: TutorialDefinition; siteId: string; embedded?: boolean }) {
  const { data, error, refresh } = useServiceData(async () => {
    const catalog = await readSharedCatalog();
    const site = catalog.data.sites.find(item => item.key === siteId && item.status === 'active' && !item.deletedAt);
    if (!site) throw new Error('This Site is unavailable in the tutorial catalog.');
    const library = resolveCompiledPrototypeLibrary(catalog.data, siteId, catalog.revision);
    return { library, site: tutorialSiteDetails(site, library) };
  }, [siteId]);
  if (error) return <Alert severity="error" action={<Button onClick={refresh}>Retry</Button>}>{error.message}</Alert>;
  if (!data) return <Typography role="status">Loading Site tutorial…</Typography>;
  return <TutorialActions tutorial={tutorial} {...data} embedded={embedded} />;
}

function TutorialActions({ tutorial, site, library, embedded }: {
  tutorial: TutorialDefinition;
  site: ReturnType<typeof tutorialSiteDetails>;
  library: PrototypeLibrary;
  embedded: boolean;
}) {
  const [search, setSearch] = useSearchParams();
  const siteId = site.key;
  const expressGuide = tutorial.id === expressAdvisorTutorial.id;
  const sectionParam = embedded ? 'tutorialSection' : 'section';
  const pdfHref = tutorialPdfs[`./tutorials/pdf/${siteId}/${tutorial.id}.pdf`];
  const desktop = useMediaQuery(theme => theme.breakpoints.up('lg'));
  const section = tutorial.sections.find(item => item.id === search.get(sectionParam)) ?? tutorial.sections[0];
  const steps = tutorialSectionSteps(tutorial, section, library);
  const index = Math.max(0, steps.findIndex(item => item.id === search.get('step')));
  const step: TutorialStep & { id: string } = steps[index] ?? { id: 'notifications', title: 'Email notifications', actor: section.actor, activeUser: 'Neither', accessStage: 'Unavailable', paragraphs: [] };
  const actor = step.actor === 'Current person' ? section.actor : step.actor;
  const access = tutorialApplicationAccess(step, actor);
  const [override, setOverride] = useState<TutorialPreview | null>(null);
  const [showRecoveryEmail, setShowRecoveryEmail] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const key = `${section.id}/${step.id}`;
  useEffect(() => { setOverride(null); setShowRecoveryEmail(false); }, [key]);
  function go(sectionId: string, stepId?: string) {
    setSearch(previous => { const next = new URLSearchParams(previous); next.set(sectionParam, sectionId); next.delete('phase'); if (stepId) next.set('step', stepId); else next.delete('step'); return next; });
    heading.current?.focus();
  }
  function openEmailLink() {
    setShowRecoveryEmail(false);
    if (step.id === 'applicant-invitation') go(section.id, 'request-link');
    else if (section.id === 'revise' && step.id === 'advisor-edit-email') go(section.id, 'continue');
    else setOverride({ pageId: actor === 'Advisor' ? 'advisor-login' : 'resume', mode: actor === 'Advisor' ? 'continue' : 'request-link' });
  }
  const preview = showRecoveryEmail ? undefined : override ?? step.preview;
  function downloadExpressTutorial() {
    const lines = [
      { text: tutorial.title, heading: true }, { text: site.name },
      ...(site.products.length ? [{ text: 'Products offered — ' + site.products.join(', ') }] : []),
      ...tutorial.sections.flatMap(section => {
        const applicable = tutorialSectionSteps(tutorial, section, library);
        return applicable.length || section.id === 'notifications' || section.id === 'troubleshooting'
          ? [{ text: section.title, heading: true }, { text: section.description },
            ...(section.id === 'notifications' ? tutorialNotifications.types.flatMap(group => [
              { text: group.label, heading: true },
              ...group.emails.map(({ recipient, template }) => ({ text: `${recipient} email. ${template.description}` })),
              ...[...new Set(group.emails.map(({ template }) => template.whenSent))].map(text => ({ text })),
            ]) : []),
            ...applicable.flatMap(step => [{ text: step.title, heading: true }, ...step.paragraphs.map(text => ({ text }))])]
          : [];
      }),
    ];
    const url = URL.createObjectURL(createDocumentPdf(lines, 'Advisor tutorial'));
    const link = document.createElement('a');
    link.href = url;
    link.download = `advisor-express-tutorial-${siteId}.pdf`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const Icon = actor === 'Advisor' ? SupportAgentRoundedIcon : PersonRoundedIcon;
  return <>
    <WorkspaceHeader title={tutorial.title} description={tutorial.summary} actions={!embedded &&
      <Stack direction="row" gap={1} useFlexGap flexWrap="wrap">
        {tutorial.flowId && <Button component={RouterLink} to={`/admin-center/library/flows?site=${encodeURIComponent(siteId)}&flow=${tutorial.flowId}${expressGuide ? "&projectState=All&libraryTemplate=express" : ""}`}>View defined flow</Button>}
        <Button component={RouterLink} to={`/admin-center/tutorials?site=${encodeURIComponent(siteId)}`}>All tutorials</Button>
      </Stack>
    } />
    <Box sx={{ display: 'flex', flexDirection: { xs: 'column', lg: 'row' }, gap: 3, minWidth: 0 }}>
      <Box component="nav" aria-label="Tutorial contents" sx={{ width: { lg: 225 }, flexShrink: 0 }}>
        <Tabs orientation={desktop ? 'vertical' : 'horizontal'} value={section.id} variant="scrollable" scrollButtons="auto" aria-label="Tutorial actions" onChange={(_, value: string) => go(value)} sx={{ borderRight: { lg: 1 }, borderBottom: { xs: 1, lg: 0 }, borderColor: 'divider', '& .MuiTab-root': { textTransform: 'none', alignItems: { lg: 'flex-start' }, textAlign: 'left', minHeight: 44 } }}>{tutorial.sections.map(item => <Tab key={item.id} value={item.id} label={item.title} />)}</Tabs>
        {!['notifications', 'troubleshooting'].includes(section.id) && <List aria-label="Topics in this action" sx={{ display: { xs: 'none', lg: 'block' }, mt: 2 }}>{steps.map(item => <ListItemButton key={item.id} selected={item.id === step.id} aria-current={item.id === step.id ? 'step' : undefined} onClick={() => go(section.id, item.id)}><ListItemText primary={item.title} slotProps={{ primary: { variant: 'body2', fontWeight: item.id === step.id ? 700 : 400 } }} /></ListItemButton>)}</List>}
      </Box>
      <Stack spacing={2} sx={{ minWidth: 0, flex: 1 }}>
        <Stack component="header" direction={{ xs: 'column', sm: 'row' }} gap={1} alignItems={{ sm: 'flex-start' }} justifyContent="space-between">
          <Box><Typography component="h2" variant="h5" fontWeight={800}>{section.title}</Typography><Typography color="text.secondary">{section.description}</Typography></Box>
          {expressGuide && <Button onClick={downloadExpressTutorial} startIcon={<DownloadRoundedIcon />} sx={{ flexShrink: 0 }}>Download PDF</Button>}
          {pdfHref && <Button href={pdfHref} download={`${tutorial.id}-tutorial-${siteId}.pdf`} startIcon={<DownloadRoundedIcon />} sx={{ alignSelf: 'flex-start', flexShrink: 0 }}>Download PDF</Button>}
        </Stack>
        <Typography variant="body2" color="text.secondary">Site: {site.name}</Typography>
        {tutorial.variant === 'new' && (section.id === 'start' || section.id === 'complete') && site.products.length > 0 &&
          <Typography variant="body2" color="text.secondary">Products offered: {site.products.join(', ')}</Typography>}
        {tutorial.referenceNote && section.id !== 'troubleshooting' && <Alert severity="info"><Stack spacing={1}>
          <Typography variant="body2">{tutorial.referenceNote}</Typography>
          {tutorial.exampleParticipants && <Box aria-label="People in these screenshots">{Object.entries(tutorial.exampleParticipants).map(([role, person]) => <Typography key={role} variant="body2" sx={{ overflowWrap: 'anywhere' }}><strong>{role}{person.name ? `: ${person.name}` : ''}</strong> — {person.email}</Typography>)}</Box>}
        </Stack></Alert>}
        {section.id === 'notifications' ? <TutorialNotifications tutorial={tutorial} library={library} /> : section.id === 'troubleshooting' ? <TutorialTroubleshooting collapsible={!embedded} /> : !steps.length ? <Alert severity="info">This part of the application does not apply to the selected Site.</Alert> : <>
        <Stack direction="row" spacing={2} alignItems="center" sx={{ p: 2, bgcolor: actor === 'Advisor' ? 'primary.dark' : 'secondary.dark', color: 'common.white', borderRadius: 2 }}><Avatar sx={{ bgcolor: 'rgba(255,255,255,.15)', color: 'inherit' }}><Icon /></Avatar><Box><Typography fontWeight={800} variant="h6">{actor}</Typography><Typography>This person is taking the action shown below.</Typography></Box></Stack>
        <Stack spacing={1}>
          <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1} aria-label="Application access in this example">{access.people.map(person => <Chip key={person.person} icon={person.status === 'unavailable' ? <LockRoundedIcon /> : <LockOpenRoundedIcon />} color={person.status === 'active' ? 'success' : person.status === 'available' ? 'info' : 'default'} variant={person.status === 'available' ? 'outlined' : 'filled'} label={person.label} />)}</Stack>
          <Typography variant="body2" color="text.secondary">{access.explanation}</Typography>
          <Typography variant="body2" color="text.secondary">{access.legend}</Typography>
        </Stack>
        <Card component="section" aria-labelledby="tutorial-step-title" variant="outlined"><CardContent><Stack spacing={2}>
          <Typography ref={heading} tabIndex={-1} component="h3" variant="h5" id="tutorial-step-title" sx={{ outline: 'none' }}>{step.title}</Typography>
          {step.paragraphs.map(text => <Typography key={text}>{text}</Typography>)}
          {step.note && <Alert severity="info">{step.note}</Alert>}
          {tutorial.variant === 'current' ? <><TutorialReferenceScreens tutorial={tutorial} screenIds={step.screens} />{step.placeholder && <TutorialScreenPlaceholder description={step.placeholder} />}</> : preview ? <TutorialLivePage siteId={siteId} preview={preview} actor={actor} step={step.id} template={expressGuide ? 'express' : undefined} /> : step.emailType || showRecoveryEmail ? <TutorialEmailPreview key={`${key}:${showRecoveryEmail}`} library={library} type={showRecoveryEmail ? 'advisor-sent-to-applicant' : step.emailType!} onContinue={openEmailLink} /> : null}
          {step.recovery && <Button variant="outlined" onClick={() => { if (step.recovery?.pageId) setOverride({ pageId: step.recovery.pageId, mode: step.recovery.mode! }); else { setOverride(null); setShowRecoveryEmail(true); } }}>{step.recovery.label}</Button>}
          <Stack direction="row" justifyContent="space-between" spacing={2}><Button disabled={index === 0} onClick={() => go(section.id, steps[index - 1].id)}>Previous step</Button><Button variant="contained" disabled={index === steps.length - 1} onClick={() => go(section.id, steps[index + 1].id)}>Next step</Button></Stack>
        </Stack></CardContent></Card>
        </>}
        {section.id !== 'troubleshooting' && <Typography variant="body2" color="text.secondary">{tutorial.variant === 'current' ? 'Existing-portal reference. Links visible inside captured emails are part of the image.' : section.id === 'notifications' ? 'Example email content. This preview does not send email.' : 'Interactive examples use fictional data. Access indicators illustrate the handoff model; real cross-user locks, delivery and underwriting services are not connected.'}</Typography>}
      </Stack>
    </Box>
  </>;
}
