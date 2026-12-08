import { useCanEdit } from '../../admin/AccountContext';
import { foundationRepositories } from "../../repositories/foundations";
import { Link as RouterLink, useParams } from "react-router-dom";
import { Alert, Button, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { applicationService } from "../../services/applicationService";
import { persistence } from "../../persistence/client";
import { useServiceData } from "../../hooks/useServiceData";
import { Section, StatusChip, Workspace, WorkspaceHeader } from "../../components/admin/AdminPrimitives";
import ResponsiveTableContainer from "../../components/docs/ResponsiveTableContainer";
import { useState } from 'react';
import { portalDatabaseEnabled, portalRequest } from '../../services/portalClient';
import type { Application, ApplicationEvent } from '../../persistence/types';
import { projectLibrarySites, readLibraryCatalog } from '../../services/libraryCatalogService';
import { libraryApplicantLabel } from './library/libraryApplicants';
import { formatUSD } from '../../utils/formatUSD';

async function load() {
  const [operation, sites, associations, catalog] = await Promise.all([
    portalDatabaseEnabled
      ? portalRequest<{ applications: Application[]; events: ApplicationEvent[] }>('/applications', { action: 'list' })
      : Promise.all([applicationService.getApplications(), persistence.list('applicationEvents')]).then(([applications, events]) => ({ applications, events })),
    foundationRepositories.sites.list(), foundationRepositories.associationEntities.list(), readLibraryCatalog('all').catch(() => null),
  ]);
  const sitesById = new Map(sites.map(site => [site.id, site]));
  const productNames = new Map(catalog?.data.products.map(product => [product.key, product.definition.name]));
  const siteProducts = new Map([...new Set(operation.applications.map(application => application.siteId))].map(id => {
    const site = sitesById.get(id);
    try {
      const products = site && catalog ? projectLibrarySites(catalog, site.key)[0]?.products : undefined;
      return [id, new Map(products?.map(product => [product.id, product.name]))] as const;
    } catch {
      // Historical records can reference Sites or products outside the current requirements.
      return [id, undefined] as const;
    }
  }));
  const productName = (application: Application, key: string) => siteProducts.get(application.siteId)?.get(key) ?? productNames.get(key) ?? key;
  const applicationProducts = (application: Application) => [...new Set(application.coverages?.length
    ? application.coverages.map(coverage => coverage.productKey)
    : [application.productKey])].map(key => productName(application, key));
  return { ...operation, sitesById, associations, productName, applicationProducts };
}

const stateChange = (from: string | null, to: string | null) => from && to && from !== to ? `${from} → ${to}` : to ?? from ?? '—';
export default function ApplicationsWorkspace() {
  const canEdit = useCanEdit();
  const { applicationId } = useParams(); const { data, error, loading, refresh } = useServiceData(load);
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);
  async function transition(id: string, action: 'approve' | 'reject' | 'advisor') {
    setActionError('');
    setSaving(true);
    try {
      if (portalDatabaseEnabled) await portalRequest('/applications', { action, id });
      else if (action === 'approve') await applicationService.approveApplication(id);
      else if (action === 'reject') await applicationService.rejectApplication(id);
      else await applicationService.transitionApplication(id, 'Waiting for Advisor', 'Advisor', { notes: 'Advisor follow-up requested' });
      await refresh();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setSaving(false);
    }
  }
  if (loading) return <Workspace><Typography>Loading applications…</Typography></Workspace>; if (error) return <Workspace><Alert severity="error">{error.message}</Alert></Workspace>;
  const application = data?.applications.find((entry) => entry.id === applicationId || entry.applicationNumber === applicationId);
  if (application && data) { const site = data.sitesById.get(application.siteId); const association = data.associations.find((item) => item.id === site?.hostingAssociationId); const events = data.events.filter((event) => event.applicationId === application.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const reviewDisabled = !canEdit || saving || application.status !== 'Pending TPA Review';
    return <Workspace><WorkspaceHeader title={application.applicationNumber} actions={<Button component={RouterLink} to="/admin-center/applications">Applications</Button>} />
      {actionError && <Alert severity="error">{actionError}</Alert>}
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, gap: 2 }}>
          <Meta label="Status"><StatusChip label={application.status} /></Meta>
          <Meta label="Action owner"><StatusChip label={application.currentActionOwnerType} /></Meta>
          <Meta label="Site">{site?.key ?? '—'}</Meta>
          <Meta label="Association">{association?.name ?? '—'}</Meta>
          <Meta label="Coverage">{application.coverages?.length ? <ul style={{ paddingInlineStart: 20, margin: 0 }}>{application.coverages.map(item => <li key={`${item.productKey}:${item.applicant}`}>
            {data.productName(application, item.productKey)} · {libraryApplicantLabel(item.applicant) ?? item.applicant}{item.amount !== null && ` · ${formatUSD(item.amount, 0)}`}
          </li>)}</ul> : data.productName(application, application.productKey)}</Meta>
          <Meta label="Submitted">{application.submittedAt?.slice(0, 10) ?? '—'}</Meta>
        </Stack>
        <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 2 }}>
          <Button variant="contained" disabled={reviewDisabled} onClick={() => void transition(application.id, 'approve')}>Approve</Button>
          <Button color="error" variant="outlined" disabled={reviewDisabled} onClick={() => void transition(application.id, 'reject')}>Reject</Button>
          <Button variant="outlined" disabled={portalDatabaseEnabled ? reviewDisabled : !canEdit || saving} onClick={() => void transition(application.id, 'advisor')}>Send to advisor</Button>
        </Stack>
      </Paper>
      <Section title="Application history">{events.length === 0 ? <Typography color="text.secondary">No events recorded.</Typography> : <ResponsiveTableContainer><Table size="small" aria-label="Application history"><TableHead><TableRow><TableCell>When</TableCell><TableCell>Event</TableCell><TableCell>Status</TableCell><TableCell>Action owner</TableCell><TableCell>Notes</TableCell></TableRow></TableHead><TableBody>{events.map((event) => <TableRow key={event.id}><TableCell>{event.createdAt.slice(0, 19).replace("T", " ")}</TableCell><TableCell>{event.eventType}</TableCell><TableCell>{stateChange(event.fromStatus, event.toStatus)}</TableCell><TableCell>{stateChange(event.fromOwnerType, event.toOwnerType)}</TableCell><TableCell>{event.notes}</TableCell></TableRow>)}</TableBody></Table></ResponsiveTableContainer>}</Section>
    </Workspace>;
  }
  if (applicationId) return <Workspace><Alert severity="info">Application unavailable.</Alert><Button component={RouterLink} to="/admin-center/applications">View applications</Button></Workspace>;
  return <Workspace><WorkspaceHeader title="Applications" />
    {!data?.applications.length ? <Alert severity="info">No applications.</Alert> : <ResponsiveTableContainer><Table size="small" aria-label="Applications"><TableHead><TableRow><TableCell>Application</TableCell><TableCell>Site</TableCell><TableCell>Coverage</TableCell><TableCell>Status</TableCell><TableCell>Action owner</TableCell><TableCell>Updated</TableCell></TableRow></TableHead><TableBody>{data.applications.map((entry) => <TableRow key={entry.id}><TableCell><Button component={RouterLink} to={`/admin-center/applications/${entry.applicationNumber}`} size="small">{entry.applicationNumber}</Button></TableCell><TableCell>{data.sitesById.get(entry.siteId)?.key ?? '—'}</TableCell><TableCell>{data.applicationProducts(entry).join(', ')}</TableCell><TableCell><StatusChip label={entry.status} /></TableCell><TableCell><StatusChip label={entry.currentActionOwnerType} /></TableCell><TableCell>{entry.updatedAt.slice(0, 10)}</TableCell></TableRow>)}</TableBody></Table></ResponsiveTableContainer>}
  </Workspace>;
}
function Meta({ label, children }: { label: string; children: React.ReactNode }) { return <Stack gap={0.25}><Typography variant="caption" color="text.secondary">{label}</Typography><Typography component="div" variant="body2" sx={{ fontWeight: 700 }}>{children}</Typography></Stack>; }
