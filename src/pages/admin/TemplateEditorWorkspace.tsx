import { useEffect, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import {
  Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  MenuItem, Paper, Skeleton, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { usePortalUser } from '../../admin/AccountContext';
import { Workspace, WorkspaceHeader } from '../../components/admin/AdminPrimitives';
import ResponsiveTableContainer from '../../components/docs/ResponsiveTableContainer';
import { getSitePagePrototypeUrl } from '../../config/sitePrototype';
import { getPageDefinitions } from '../../config/pages';
import { canonicalSiteKey } from '../../domain/siteIdentity.mjs';
import { readLibraryCatalog } from '../../services/libraryCatalogService';
import { templateAssignmentPath, templateProperty, type TemplateEdit, type TemplateProperty } from '../../domain/templateEdits.mjs';
import { useServiceData } from '../../hooks/useServiceData';
import { openTemplateEditor, templateEditorRequest, type TemplateDraft, type TemplateEditorData } from '../../services/templateEditor';
import TemplateEditorChat from './TemplateEditorChat';
import TemplateEditorMap, { editorLocation, formatEditorValue, propertyLocation } from './TemplateEditorMap';

const editorColumns = { display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 320px' }, gap: 2, alignItems: 'start' };
const editorPadding = { p: { xs: 2, md: 3 } };
const statusLabels = { draft: 'Staged', discarded: 'Discarded', queued: 'Queued', publishing: 'Publishing', failed: 'Failed', published: 'Published' };

function EditorSkeleton() {
  return <Stack gap={2} role="status" aria-label="Loading Site map">
    <Skeleton aria-hidden="true" variant="rounded" width={240} height={48} />
    <Paper variant="outlined" sx={editorPadding} aria-hidden="true">
      <Skeleton variant="rounded" width={128} height={24} sx={{ mb: 2 }} />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 1.5 }}>
        {[0, 1, 2].map(index => <Skeleton key={index} variant="rounded" height={144} />)}
      </Box>
    </Paper>
  </Stack>;
}

function previewUrl(draft: TemplateDraft, site: string, page: Parameters<typeof getSitePagePrototypeUrl>[1]) {
  const path = getPageDefinitions(site).find(definition => definition.id === page)?.path;
  const url = new URL(getSitePagePrototypeUrl(site, page, path));
  url.searchParams.set('templateDraft', draft.id);
  url.searchParams.set('draftVersion', String(draft.version));
  return url.href;
}

function DraftDetails({ data, draft, siteContext, onEdit }: { data: TemplateEditorData; draft: TemplateDraft; siteContext: string; onEdit?: (edit: TemplateEdit) => void }) {
  const [previewSite, setPreviewSite] = useState('');
  const affected = [...new Set(draft.impact.map(item => item.site))];
  const site = [previewSite, siteContext, affected[0]].find(key => affected.includes(key));
  const affectedPages = [...new Set(draft.impact.filter(item => item.site === site).flatMap(item => templateProperty(item.property)?.pages ?? []))];

  return <Stack gap={2}>
    <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
      <Chip size="small" label={statusLabels[draft.status]} />
      <Typography>{draft.reason}</Typography>
    </Stack>
    {draft.conflict && <Alert severity="warning">A published value changed. Start a new draft with the current value.</Alert>}
    {draft.releaseError && <Alert severity="error">{draft.releaseError}</Alert>}
    {draft.status === 'queued' && <Alert severity="info">Queued for the release runner.</Alert>}
    <ResponsiveTableContainer>
      <Table size="small" aria-label="Draft assignments">
        <TableHead><TableRow><TableCell>Property</TableCell><TableCell>Scope</TableCell><TableCell>Previous assignment</TableCell><TableCell>Proposed assignment</TableCell>{onEdit && <TableCell />}</TableRow></TableHead>
        <TableBody>{draft.changes.map(edit => <TableRow key={`${edit.property}/${edit.site}`}>
          <TableCell>{templateProperty(edit.property)?.label}</TableCell><TableCell>{data.sites.find(site => site.key === edit.site)?.name ?? edit.site ?? 'Global template'}</TableCell>
          <TableCell>{edit.previous === null ? 'Use global default' : formatEditorValue(templateProperty(edit.property), edit.previous)}</TableCell><TableCell>{edit.value === null ? 'Use global default' : formatEditorValue(templateProperty(edit.property), edit.value)}</TableCell>
          {onEdit && <TableCell><Button onClick={() => onEdit(edit)}>Edit</Button></TableCell>}
        </TableRow>)}</TableBody>
      </Table>
    </ResponsiveTableContainer>
    {draft.impact.length > 0 && <>
      <Typography component="h3" variant="subtitle1" fontWeight={700}>Site impact</Typography>
      <ResponsiveTableContainer>
        <Table size="small" aria-label="Effective Site impact">
          <TableHead><TableRow><TableCell>Property</TableCell><TableCell>Site</TableCell><TableCell>Published</TableCell><TableCell>Preview</TableCell><TableCell>Source in preview</TableCell></TableRow></TableHead>
          <TableBody>{draft.impact.map(item => <TableRow key={`${item.property}/${item.site}`}>
            <TableCell>{templateProperty(item.property)?.label}</TableCell><TableCell>{data.sites.find(site => site.key === item.site)?.name ?? item.site}</TableCell>
            <TableCell>{formatEditorValue(templateProperty(item.property), item.before)}</TableCell><TableCell>{formatEditorValue(templateProperty(item.property), item.after)}</TableCell><TableCell>{item.inherited ? 'Global template' : 'Site override'}</TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </ResponsiveTableContainer>
      {site && <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} alignItems={{ sm: 'center' }}>
        <TextField select size="small" label="Preview Site" value={site} onChange={event => setPreviewSite(event.target.value)}>
          {affected.map(key => <MenuItem key={key} value={key}>{data.sites.find(candidate => candidate.key === key)?.name ?? key}</MenuItem>)}
        </TextField>
        {affectedPages.map(page => <Button key={page} href={previewUrl(draft, site, page)} target="_blank" rel="noopener noreferrer">Preview {getPageDefinitions(site).find(entry => entry.id === page)?.displayName ?? page}</Button>)}
      </Stack>}
    </>}
  </Stack>;
}

type SaveChanges = (changes: TemplateEdit[], reason: string) => Promise<boolean>;

function PropertyEditor({ property, data, site, busy, initialEdit, draftReason, onSave }: {
  property: TemplateProperty; data: TemplateEditorData; site: string; busy: boolean;
  initialEdit?: TemplateEdit; draftReason?: string; onSave: SaveChanges;
}) {
  const [scope, setScope] = useState(initialEdit ? (initialEdit.site ? 'site' : 'global') : site && property.siteOverride ? 'site' : 'global');
  const [targets, setTargets] = useState(initialEdit?.site ? [initialEdit.site] : site ? [site] : []);
  const [value, setValue] = useState(initialEdit?.value ?? '');
  const [inherit, setInherit] = useState(initialEdit?.value === null);
  const [reason, setReason] = useState(initialEdit ? draftReason ?? '' : '');
  const values = data.values[property.id];
  const global = values?.global;
  const effective = site ? values?.[site] : global;
  if (!global || !effective) return null;
  const provenance = !site || !property.siteOverride && !property.productAmount ? 'Shared' : effective.assigned === null ? 'Inherited' : 'Overridden';
  const siteName = data.sites.find(entry => entry.key === site)?.name;
  const provenanceText = {
    Shared: 'This value is maintained in the global template.',
    Inherited: `${siteName} uses the global template value.`,
    Overridden: `${siteName} has its own value for this setting.`,
  };
  const siteScope = scope === 'site';
  const selected = siteScope ? targets : [null];
  const restore = siteScope && inherit;
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    void onSave(selected.map(target => ({ property: property.id, site: target, value: restore ? null : value })), reason);
  };

  return <Box sx={property.productAmount ? undefined : editorColumns}>
    <Paper component="section" aria-label="Setting details" variant="outlined" sx={editorPadding}>
      <Stack component="form" onSubmit={submit} gap={2}>
        <Stack gap={0.75}>
          <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
            <Typography component="h3" variant="subtitle1" fontWeight={700}>Published value</Typography>
            <Chip size="small" label={provenance} variant="outlined" />
          </Stack>
          <Typography variant="h6">{formatEditorValue(property, effective.effective)}</Typography>
          <Typography color="text.secondary">{provenanceText[provenance]}</Typography>
          {provenance === 'Overridden' && <Typography variant="body2">Global default · {formatEditorValue(property, global.effective)}</Typography>}
          {property.productAmount && site && <Typography variant="body2">A change to this limit applies to every Site that uses the shared amount.</Typography>}
          <Typography variant="body2" color="text.secondary">Used in {property.usage}.</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
            {provenance === 'Overridden' ? templateAssignmentPath(site) : property.source}
          </Typography>
        </Stack>
        {property.siteOverride && <TextField select label="Change applies to" value={scope} onChange={event => setScope(event.target.value)}>
          <MenuItem value="global">Global template</MenuItem>
          <MenuItem value="site">Selected Sites</MenuItem>
        </TextField>}
        {siteScope && <>
          <Box component="fieldset" sx={{ border: 0, margin: 0, p: 0 }}>
            <Typography component="legend" fontWeight={700}>Apply to Sites</Typography>
            <Stack direction="row" flexWrap="wrap" sx={{ pl: 1 }}>
              {data.sites.map(entry => <FormControlLabel key={entry.key} label={entry.name} control={<Checkbox checked={targets.includes(entry.key)}
                onChange={(_, checked) => setTargets(previous => checked ? [...previous, entry.key] : previous.filter(key => key !== entry.key))} />} />)}
            </Stack>
          </Box>
          {targets.filter(target => target !== site && values?.[target]).map(target => <Typography variant="body2" key={target}>
            {data.sites.find(entry => entry.key === target)?.name} · {values![target]!.effective} ({values![target]!.assigned === null ? 'inherited' : 'overridden'})
          </Typography>)}
          <FormControlLabel label="Use global default" control={<Checkbox checked={inherit} onChange={(_, checked) => setInherit(checked)} />} />
        </>}
        <TextField label={property.productAmount ? 'Proposed maximum in dollars' : 'Proposed wording'} value={value} disabled={restore}
          onChange={event => setValue(event.target.value)} slotProps={{ htmlInput: property.productAmount ? { inputMode: 'numeric', pattern: '[1-9][0-9]*' } : { maxLength: 200 } }} />
        <TextField label="Reason for the edit" value={reason} placeholder={draftReason} onChange={event => setReason(event.target.value)} slotProps={{ htmlInput: { maxLength: 1000 } }} />
        <Box><Button type="submit" variant="contained" disabled={busy || !value.trim() && !restore || !reason.trim() && !draftReason || !selected.length}>
          {draftReason ? 'Save to draft' : 'Save draft'}
        </Button></Box>
      </Stack>
    </Paper>
    {!property.productAmount && <TemplateEditorChat property={property} site={site} data={data} busy={busy} draftReason={draftReason} onSave={onSave} />}
  </Box>;
}

const loadCatalog = () => readLibraryCatalog('all');

function Editor() {
  const { data, error, loading, refresh } = useServiceData(openTemplateEditor);
  const { data: catalog, error: catalogError, refresh: refreshCatalog } = useServiceData(loadCatalog);
  const [search, setSearch] = useSearchParams();
  const path = search.get('map')?.split('/') ?? [];
  const siteParam = canonicalSiteKey(search.get('site') ?? '');
  const site = data?.sites.some(entry => entry.key === siteParam) ? siteParam : '';
  const showDrafts = path[0] === 'drafts';
  const [draftId, setDraftId] = useState('');
  const [assignment, setAssignment] = useState<{ edit: TemplateEdit; site: string }>();
  const [errorMessage, setErrorMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const draft = data?.drafts.find(entry => entry.id === draftId);
  const releasePending = draft?.status === 'queued' || draft?.status === 'publishing';
  useEffect(() => {
    if (!releasePending || busy) return;
    let timer: number;
    let cancelled = false;
    const check = async () => {
      await refresh();
      if (!cancelled) timer = window.setTimeout(() => void check(), 5000);
    };
    timer = window.setTimeout(() => void check(), 5000);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [releasePending, busy, refresh]);

  const go = (next: string[], siteKey = site) => setSearch(editorLocation(siteKey, next).search);
  const perform = async (operation: () => Promise<void>) => {
    setBusy(true);
    setErrorMessage('');
    try { await operation(); await refresh(); return true; }
    catch (failure) {
      setErrorMessage(failure instanceof Error ? failure.message : String(failure));
      return false;
    }
    finally { setBusy(false); }
  };

  if (!data || !catalog) {
    const failure = error ?? catalogError;
    return failure ? <Alert severity="error" action={<Button onClick={() => void Promise.all([refresh(), refreshCatalog()])}>Retry</Button>}>{failure.message}</Alert> : <EditorSkeleton />;
  }
  const draftContext = draft?.status === 'draft' ? { id: draft.id, expectedVersion: draft.version } : {};
  const saveChanges: SaveChanges = (changes, reason) => perform(async () => {
    const saved = await templateEditorRequest<TemplateDraft>({
      action: 'save', baseRevision: data.revision, ...draftContext, reason: reason || draft?.reason, changes,
    });
    setDraftId(saved.id);
    setAssignment(undefined);
    go(['drafts']);
  });
  const editAssignment = (edit: TemplateEdit) => {
    const property = templateProperty(edit.property);
    if (!property) return;
    const currentSite = edit.site ?? (data.values[property.id]?.[site] ? site : '');
    setAssignment({ edit, site: currentSite });
    go(propertyLocation(property), currentSite);
  };
  const selectDraft = (id: string) => {
    setDraftId(id);
    setAssignment(undefined);
  };
  const transition = (action: string) => draft && perform(async () => {
    const updated = await templateEditorRequest<TemplateDraft>({ action, id: draft.id, expectedVersion: draft.version });
    selectDraft(updated.status === 'discarded' ? '' : updated.id);
  });

  return <Stack spacing={2}>
    {(errorMessage || error) && <Alert severity="error">{errorMessage || error?.message}</Alert>}
    {siteParam && !site && <Alert severity="info">The requested Site is unavailable. Choose an active Site to see its effective values.</Alert>}
    <Paper variant="outlined" sx={{ px: { xs: 2, md: 2.5 }, py: 1.5 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5} justifyContent="space-between" alignItems={{ sm: 'center' }}>
        <TextField select size="small" label="Site context" value={site} sx={{ width: { xs: '100%', sm: 320 } }}
          onChange={event => { setAssignment(undefined); go(path, event.target.value); }}>
          <MenuItem value="">Global template</MenuItem>
          {data.sites.map(entry => <MenuItem key={entry.key} value={entry.key}>{entry.name}</MenuItem>)}
        </TextField>
        <Button component={RouterLink} to={editorLocation(site, showDrafts ? [] : ['drafts'])}>{showDrafts ? 'Site map' : 'Drafts & releases'}</Button>
      </Stack>
    </Paper>
    <Paper variant="outlined" sx={editorPadding}>
      {showDrafts ? <Stack spacing={2}>
        <Typography component="h2" variant="h5" fontWeight={800}>Drafts & releases</Typography>
        <Stack direction="row" gap={1} alignItems="center">
          <TextField select label="Open a draft or release" value={draft?.id ?? ''} onChange={event => selectDraft(event.target.value)} fullWidth>
            <MenuItem value="">Choose a draft or release</MenuItem>
            {data.drafts.map(entry => <MenuItem key={entry.id} value={entry.id}>{statusLabels[entry.status]} · {entry.reason}</MenuItem>)}
          </TextField>
          <Button disabled={busy} loading={loading} onClick={() => void perform(async () => {})}>Refresh</Button>
        </Stack>
        {loading && draftId && !draft && <Stack spacing={1} role="status" aria-label="Loading draft details">
          <Skeleton aria-hidden="true" variant="rounded" width={180} height={24} />
          <Skeleton aria-hidden="true" variant="rounded" height={92} />
        </Stack>}
        {draft && <DraftDetails key={draft.id} data={data} draft={draft} siteContext={site} onEdit={draftContext.id && !draft.conflict ? editAssignment : undefined} />}
        {draft && <Stack direction="row" gap={1} flexWrap="wrap">
          {draft.status === 'draft' && <Button variant="contained" disabled={busy || draft.conflict} onClick={() => setPublishing(true)}>Publish</Button>}
          {(draft.status === 'draft' || draft.status === 'queued' || draft.status === 'failed' && !draft.targetRevision) && <Button disabled={busy} onClick={() => void transition('discard')}>Discard draft</Button>}
          {draft.status === 'failed' && <Button disabled={busy} onClick={() => void transition('retry')}>Retry release</Button>}
          {draft.status === 'published' && <Button disabled={busy} onClick={() => void transition('revert')}>Revert this change</Button>}
          <Button disabled={busy} onClick={() => { selectDraft(''); go([]); }}>New draft</Button>
        </Stack>}
      </Stack> : <TemplateEditorMap catalog={catalog} editor={data} site={site} path={path} renderProperty={property => {
        const initialEdit = assignment?.edit.property === property.id && assignment.site === site ? assignment.edit : undefined;
        return <PropertyEditor key={`${site}/${property.id}/${initialEdit?.site ?? ''}/${draft?.version ?? ''}/${initialEdit ? 'draft' : ''}`}
          property={property} data={data} site={site} busy={busy} initialEdit={initialEdit}
          draftReason={draftContext.id ? draft?.reason : undefined} onSave={saveChanges} />;
      }} />}
    </Paper>
    <Dialog open={publishing} onClose={() => setPublishing(false)}>
      <DialogTitle>Publish this draft?</DialogTitle>
      <DialogContent>The draft will be queued to update the Library and its published Sites.</DialogContent>
      <DialogActions><Button onClick={() => setPublishing(false)}>Cancel</Button><Button onClick={() => { setPublishing(false); void transition('queue'); }}>Queue publication</Button></DialogActions>
    </Dialog>
  </Stack>;
}

export default function TemplateEditorWorkspace() {
  const user = usePortalUser();
  return <Workspace>
    <WorkspaceHeader title="Template & Site Editor" description="Explore the Site and stage changes to the template or a Site’s values." />
    {user?.roleKey === 'portal-admin' ? <Editor /> : <Alert severity="info">Portal Admin access is required.</Alert>}
  </Workspace>;
}
