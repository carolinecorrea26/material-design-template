import { useCanEdit, usePortalUser } from '../../admin/AccountContext';
import { useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { Alert, Autocomplete, Button, Paper, Stack, Step, StepLabel, Stepper, Tab, Tabs, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { mockRequest } from '../../mock/client';
import LibraryDraftEditor from './LibraryDraftEditor';
import { createLibraryDraft, hasLibraryDraftSnapshot, isLibraryDraft, type LibraryDraft } from '../../domain/libraryDraft';
import { createSiteBuild, newBuildKey, siteBuildIdentityIssue, type SiteBuildIdentity } from '../../domain/siteBuild';
import { canonicalSiteKey, isSiteKey } from '../../domain/siteIdentity.mjs';
import RadioSelectionGroup from '../../components/forms/RadioSelectionGroup';
import SiteBuilderIdentityFields, { BuilderText } from './SiteBuilderIdentityFields';
import { createPortalDataRepository } from '../../repositories/portalDataRepository';
import { persistence } from '../../persistence/client';
import type { Json } from '../../persistence/types';
import { prototypeCatalogData, readSharedCatalog } from '../../persistence/sharedCatalog';
import { browserSiteDrafts } from '../../services/browserSiteDrafts';
import { readLibraryIdentities } from '../../services/libraryCatalogService';
import { siteBuilderService, type BuilderDraftView } from '../../services/siteBuilderService';
import { buildPreviewUrl } from '../../services/prototypeReleaseService';
import { DEMO_ACTOR } from '../../services/serviceUtils';
import { useServiceData } from '../../hooks/useServiceData';
import { StatusChip, Workspace, WorkspaceHeader } from '../../components/admin/AdminPrimitives';
import ResponsiveTableContainer from '../../components/docs/ResponsiveTableContainer';
import ThemeConfigurationPreview from '../../components/docs/ThemeConfigurationPreview';
import LibrarySiteSelector, { useLibrarySelection } from './library/LibrarySiteSelector';
import { LibraryCatalogProvider, useLibraryCatalog } from './library/LibraryCatalogContext';
import { resolveCompiledPrototypeLibrary } from '../../domain/prototypeLibrary';

function SavedThemePreview({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  if (siteKey === 'all') return <Typography color="text.secondary">Choose a Site to preview its application theme.</Typography>;
  const library = resolveCompiledPrototypeLibrary(catalog.data, siteKey, catalog.revision);
  return <ThemeConfigurationPreview key={`${siteKey}:${catalog.revision}`} library={library} />;
}

const steps = ['TPA', 'Association', 'Site and template', 'Library configuration', 'Site review', 'Scheduled launch'];
const initial: SiteBuildIdentity = { siteKey: '', siteName: '', template: 'multi', organizationKey: '', organizationName: '', hostingAssociationKey: '', associationName: '', newOrganization: true, newAssociation: true };
const tpaChoices = [{ value: 'new', label: 'New TPA' }, { value: 'existing', label: 'Existing TPA' }];
export default function SiteBuilderWorkspace({ browserDrafts = false }: { browserDrafts?: boolean }) {
  const [search] = useSearchParams();
  const [previewSite, setPreviewSite] = useLibrarySelection(true);
  const canEdit = useCanEdit();
  const user = usePortalUser();
  const ownerId = user?.id ?? DEMO_ACTOR;
  const editable = (row: BuilderDraftView) => row.canEdit ?? row.ownerId === ownerId;
  const { data, error, loading, refresh } = useServiceData(
    () => browserDrafts ? browserSiteDrafts.list(ownerId) : siteBuilderService.getDrafts({ includeArchived: true }),
    [browserDrafts, ownerId],
  );
  const identities = useServiceData(readLibraryIdentities);
  const browserCatalog = useServiceData(() => browserDrafts ? readSharedCatalog() : Promise.resolve(null), [browserDrafts]);
  const [tab, setTab] = useState(search.get('view') === 'theme' ? 'theme' : search.get('view') === 'progress' ? 'progress' : 'new'), [step, setStep] = useState(0), [identity, setIdentity] = useState(initial);
  const [editing, setEditing] = useState<{ id: string; draft: LibraryDraft } | null>(null);
  const [selectedSite, setSelectedSite] = useState(''), [draftError, setDraftError] = useState(''), [busy, setBusy] = useState(false);
  const [activeBuildStep, setActiveBuildStep] = useState(3);
  const [source, setSource] = useState<LibraryDraft | null>(null);
  const [attemptedStep, setAttemptedStep] = useState<number>();
  const sources = (identities.data?.sites ?? []).filter(site => site.status === 'active' && !site.deletedAt).map(site => ({
    key: site.key,
    label: site.name,
    association: identities.data?.associationEntities.find(row => row.id === site.hostingAssociationId)?.acronym ?? site.hostingAssociationId,
  })).sort((a, b) => a.association.localeCompare(b.association) || a.label.localeCompare(b.label));
  const selection = sources.find(site => site.key === selectedSite) ?? sources[0] ?? null;
  const draftSite = selection?.key;
  const usesMockServer = !browserDrafts && !!import.meta.env.VITE_MOCK_PLATFORM_ENABLED;
  const openSaved = (row: BuilderDraftView) => {
    if (hasLibraryDraftSnapshot(row.draftDataJson)) {
      setEditing({ id: row.id, draft: row.draftDataJson });
      setActiveBuildStep(3);
    }
  };
  const loadLibrary = async () => {
    if (!draftSite) throw new Error('Choose an enrolled Site.');
    if (browserDrafts) {
      const catalog = await readSharedCatalog();
      return { formatVersion: 1, siteKey: draftSite, baseRevision: catalog.revision, editVersion: 0, data: prototypeCatalogData(catalog) } satisfies LibraryDraft;
    }
    if (usesMockServer) {
      const [saved, catalog, added] = await Promise.all([
        mockRequest<{ payload: LibraryDraft; draft: LibraryDraft['mockTransport'] }>('/prototype/library', { siteKey: draftSite }),
        mockRequest<{ data: Pick<LibraryDraft['data'], 'organizations' | 'organizationProfiles' | 'associationEntities'> }>('/library/catalog', { siteKey: 'all', tables: ['organizations', 'organizationProfiles', 'associationEntities'], includeAnalytics: false }),
        mockRequest<Pick<LibraryDraft['data'], 'configurationValues' | 'brandingProfiles' | 'supportProfiles'>>('/builder/catalog', {}),
      ]);
      if (!isLibraryDraft(saved.payload)) throw new Error('Invalid persisted prototype Library');
      const data = { ...structuredClone(saved.payload.data), ...catalog.data };
      for (const key of ['configurationValues', 'brandingProfiles', 'supportProfiles'] as const) {
        const current = data[key] as { id: string }[];
        const ids = new Set(current.map(r => r.id));
        current.push(...(added[key] ?? []).filter(r => !ids.has(r.id)));
      }
      return { ...saved.payload, data, ...(saved.draft ? { mockTransport: saved.draft } : {}) };
    }
    const draft = createLibraryDraft(await createPortalDataRepository(persistence).open(), draftSite);
    draft.data.organizations = await persistence.list('organizations');
    draft.data.organizationProfiles = await persistence.list('organizationProfiles');
    return draft;
  };
  const run = async (fn: () => Promise<void>) => { setBusy(true); setDraftError(''); try { await fn(); } catch(e) { setDraftError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); } };
  const patch = (value: Partial<SiteBuildIdentity>) => setIdentity(current => ({ ...current, ...value }));
  const organizations = [...(source?.data.organizations ?? [])].filter(o => !/Compatibility TPA|not recorded in MCR/.test(o.name)).sort((a, b) => a.name.localeCompare(b.name));
  const associations = source?.data.associationEntities.filter(c => c.organizationId === organizations.find(o => o.key === identity.organizationKey)?.id).sort((a, b) => a.acronym.localeCompare(b.acronym)) ?? [];
  const acronym = identity.siteName.trim().toLowerCase();
  const acronymIssue = !isSiteKey(acronym)
    ? 'Enter a Site acronym of 3–80 letters, numbers or hyphens, starting with a letter.'
    : canonicalSiteKey(acronym) !== acronym || identities.data?.sites.some(site => site.key === acronym) || data?.some(draft => draft.siteKey === acronym)
      ? 'That Site acronym is already in use.'
      : undefined;
  const stepIssue = step < 2 ? siteBuildIdentityIssue(identity, step === 0 ? 'tpa' : 'association') : acronymIssue;
  return <Workspace><WorkspaceHeader title="Site Builder" description={browserDrafts ? "Build, save, and preview Site drafts in this browser." : "Build a Site and review its configuration and applicant journey."} />
    {browserDrafts && <Alert severity="info">Drafts are saved in this browser profile. Open their preview links here.</Alert>}
    <Tabs value={tab} onChange={(_, value) => { setTab(value); setDraftError(''); }} aria-label="Site Builder views" variant="scrollable" scrollButtons="auto"><Tab value="new" label="Build new site" /><Tab value="progress" label="Sites in progress" /><Tab value="theme" label="Application theme preview" /></Tabs>
    {tab === 'theme' && <><LibrarySiteSelector siteId={previewSite} onChange={setPreviewSite} /><LibraryCatalogProvider siteKey={previewSite}><SavedThemePreview siteKey={previewSite} /></LibraryCatalogProvider></>}
    {draftError && <Alert severity="error">{draftError}</Alert>}
    {tab === 'new' && <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}><Stack spacing={3}>
      <Stepper activeStep={source ? step : 0} alternativeLabel sx={{ overflowX: 'auto' }}>{steps.slice(0, 3).map(label => <Step key={label}><StepLabel>{label}</StepLabel></Step>)}</Stepper>
      {!source ? <Stack spacing={2} sx={{ maxWidth: 640 }}>
        <Typography>Choose the Library configuration to use as a starting point.</Typography>
        {identities.error && <Alert severity="error" action={<Button onClick={() => void identities.refresh()}>Retry</Button>}>{identities.error.message}</Alert>}
        <Autocomplete options={sources} value={selection} loading={identities.loading} disableClearable groupBy={site => site.association}
          getOptionLabel={site => site.label} isOptionEqualToValue={(site, value) => site.key === value.key}
          onChange={(_, site) => setSelectedSite(site.key)} renderInput={params => <TextField {...params} required label="Starting Library site" />} />
        <Button variant="contained" disabled={!canEdit || busy || !draftSite} onClick={() => void run(async () => {
          setSource(await loadLibrary());
          setIdentity({ ...initial, organizationKey: newBuildKey('tpa'), hostingAssociationKey: newBuildKey('association') });
          setAttemptedStep(undefined); setStep(0);
        })}>{busy ? 'Loading Library…' : 'Start site build'}</Button>
      </Stack> : <Stack component="form" noValidate onSubmit={event => { event.preventDefault(); if (!canEdit || busy) return; if (stepIssue) { setAttemptedStep(step); return; } if (step < 2) { setStep(step + 1); return; } void run(async () => {
        const draft = createSiteBuild(source, { ...identity, siteKey: acronym, siteName: acronym });
        const site = draft.data.sites.find(s => s.key === draft.siteKey)!;
        const input = { hostingAssociationId: site.hostingAssociationId, siteKey: site.key, siteName: site.name, status: 'Draft', currentStep: 'Library configuration', draftDataJson: draft as unknown as Json } as const;
        const row = await (browserDrafts ? browserSiteDrafts.create(input, ownerId) : siteBuilderService.createDraft(input));
        setEditing({ id: row.id, draft: isLibraryDraft(row.draftDataJson) ? row.draftDataJson : draft }); setActiveBuildStep(3); setTab('progress'); setSource(null); await refresh();
      }); }} spacing={2} sx={{ maxWidth: 640 }}>
        {step === 0 && <>
          <RadioSelectionGroup name="tpa-selection" label="TPA" options={tpaChoices} value={identity.newOrganization ? 'new' : 'existing'} required
            onChange={value => { const isNew = value === 'new'; patch({
              newOrganization: isNew, newAssociation: isNew, organizationKey: isNew ? newBuildKey('tpa') : '', organizationName: '',
              organizationAcronym: undefined, hostingAssociationKey: isNew ? newBuildKey('association') : '', associationName: '',
            }); }} />
          {identity.newOrganization ? <SiteBuilderIdentityFields kind="organization" draft={source} identity={identity} patch={patch} />
            : <Autocomplete options={organizations} value={organizations.find(o => o.key === identity.organizationKey) ?? null} getOptionLabel={o => o.name}
              onChange={(_, o) => patch({ organizationKey: o?.key ?? '', organizationName: o?.name ?? '', hostingAssociationKey: '', associationName: '' })}
              renderInput={params => <TextField {...params} required label="Existing TPA" />} />}
        </>}
        {step === 1 && <>
          {!identity.newOrganization && <RadioSelectionGroup name="association-selection" label="Association" value={identity.newAssociation ? 'new' : 'existing'} required
            options={[{ value: 'existing', label: 'Existing Association under this TPA' }, { value: 'new', label: 'New Association' }]}
            onChange={value => patch({ newAssociation: value === 'new', hostingAssociationKey: value === 'new' ? newBuildKey('association') : '', associationName: '' })} />}
          {identity.newAssociation ? <SiteBuilderIdentityFields kind="association" draft={source} identity={identity} patch={patch} />
            : <Autocomplete options={associations} value={associations.find(c => c.key === identity.hostingAssociationKey) ?? null} getOptionLabel={c => `${c.acronym} · ${c.name}`}
              onChange={(_, c) => patch({ hostingAssociationKey: c?.key ?? '', associationName: c?.name ?? '' })}
              renderInput={params => <TextField {...params} required label="Existing Association" />} />}
        </>}
        {step === 2 && <>
          <BuilderText field={{ id: 'site-name', label: 'Site acronym', inputType: 'text', required: true }} value={identity.siteName} onChange={value => patch({ siteName: value })} />
          <RadioSelectionGroup name="site-layout" label="Application layout" required value={identity.template} options={[{ value: 'multi', label: 'Multi-page' }, { value: 'single', label: 'Single-page' }]}
            onChange={value => patch({ template: value === 'single' ? 'single' : 'multi' })} />
          <Alert severity="info">Starts with {draftSite}'s Library configuration. Review copied product rules and branding before launch.</Alert>
        </>}
        {attemptedStep === step && stepIssue && <Alert severity="error">{stepIssue}</Alert>}
        <Stack direction="row" spacing={1}><Button disabled={!canEdit || busy} onClick={() => setSource(null)}>Cancel</Button>{step > 0 && <Button disabled={!canEdit || busy} onClick={() => setStep(step - 1)}>Back</Button>}<Button type="submit" variant="contained" disabled={!canEdit || busy}>{step < 2 ? 'Continue' : busy ? 'Creating draft…' : 'Create and configure site'}</Button></Stack>
      </Stack>}
    </Stack></Paper>}
    {tab === 'progress' && <>
      <Typography color="text.secondary">Resume a saved build or open its saved coverage and applicant previews.</Typography>
      {error && <Alert severity="error">{error.message}</Alert>}{loading && <Typography>Loading builds…</Typography>}
      <ResponsiveTableContainer>
        <Table size="small" aria-label="Sites in progress">
          <TableHead><TableRow><TableCell>Site</TableCell><TableCell>Started by</TableCell><TableCell>Progress</TableCell><TableCell>Status</TableCell><TableCell>Actions</TableCell></TableRow></TableHead>
          <TableBody>
            {data?.map(row => {
              const draft = hasLibraryDraftSnapshot(row.draftDataJson) ? row.draftDataJson : null;
              const needsCurrentLibrary = !!(browserDrafts && draft && draft.baseRevision !== browserCatalog.data?.revision);
              const coverageQuery = new URLSearchParams({ [browserDrafts ? "browserDraft" : "siteBuilderDraft"]: row.id });
              return <TableRow key={row.id}>
                <TableCell>{row.siteName}</TableCell><TableCell>{row.ownerId === ownerId && user ? user.displayName : row.ownerId ?? 'Unassigned'}</TableCell>
                <TableCell>{needsCurrentLibrary ? browserCatalog.loading ? "Checking Library revision…" : browserCatalog.error ? "Library revision unavailable" : "Earlier Library revision" : row.currentStep}</TableCell><TableCell><StatusChip label={row.deletedAt ? 'Archived' : row.status} /></TableCell>
                <TableCell><Stack direction="row" flexWrap="wrap">
                  {draft && !row.deletedAt && !needsCurrentLibrary && <>
                    <Button component={RouterLink} to={`/admin-center/library/coverage?${coverageQuery}`}>View coverage</Button>
                    <Button component="a" href={buildPreviewUrl(draft, undefined, undefined, browserDrafts ? row.id : undefined)} target="_blank" rel="noopener noreferrer">View site</Button>
                  </>}
                  {canEdit && editable(row) && <>
                    <Button disabled={!!row.deletedAt || !draft || needsCurrentLibrary} onClick={() => openSaved(row)}>Resume build / review</Button>
                    <Button disabled={busy} onClick={() => void run(async () => {
                      if (browserDrafts) await browserSiteDrafts.update(row.id, ownerId, { deletedAt: row.deletedAt ? null : new Date().toISOString() });
                      else await (row.deletedAt ? siteBuilderService.restoreDraft(row.id) : siteBuilderService.archiveDraft(row.id));
                      if (editing?.id === row.id) setEditing(null);
                      await refresh();
                    })}>{row.deletedAt ? 'Restore' : 'Archive'}</Button>
                  </>}
                </Stack></TableCell>
              </TableRow>;
            })}
            {!loading && !data?.length && <TableRow><TableCell colSpan={5}>No builds started yet.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </ResponsiveTableContainer>
      {editing && canEdit && <>
        <Stepper activeStep={activeBuildStep} alternativeLabel sx={{ overflowX: 'auto' }}>{(browserDrafts ? steps.slice(0, -1) : steps).map(label => <Step key={label}><StepLabel>{label}</StepLabel></Step>)}</Stepper>
        <LibraryDraftEditor key={editing.id} draft={editing.draft} browserDraft={browserDrafts} onViewChange={view => setActiveBuildStep(view === 'configure' ? 3 : 4)} onSave={async draft => {
          let savedDraft = draft;
          if (usesMockServer) {
            const { mockTransport, ...payload } = draft;
            const saved = await mockRequest<{ id: string; version: number; baseReleaseId: string | null }>('/library/save', { id: mockTransport?.id, expectedVersion: mockTransport?.version ?? 0, payload });
            savedDraft = { ...payload, mockTransport: { id: saved.id, version: saved.version, baseReleaseId: saved.baseReleaseId } };
          }
          const patch = { draftDataJson: savedDraft as unknown as Json, currentStep: 'Site review', status: 'In Progress' } as const;
          if (browserDrafts) await browserSiteDrafts.update(editing.id, ownerId, patch, editing.draft.editVersion);
          else await siteBuilderService.updateDraft(editing.id, patch);
          setEditing({ id: editing.id, draft: savedDraft });
          await refresh();
          return savedDraft;
        }} />
      </>}
    </>}
  </Workspace>;
}
