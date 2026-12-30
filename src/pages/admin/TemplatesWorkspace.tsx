import LibraryTag from "../../components/docs/LibraryTag";
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardActions, CardContent, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import AdminSiteSelector from '../../components/admin/AdminSiteSelector';
import { Workspace, WorkspaceHeader } from '../../components/admin/AdminPrimitives';
import SitePreview from '../../components/docs/SitePreview';
import { getSiteTemplatePrototypeUrl } from '../../config/sitePrototype';
import { expressTemplate } from '../../config/template/express';
import type { FormLayout } from '../../config/template/resolveTemplate';
import { templateLabels } from '../../domain/libraryProjectState';
import { resolvePageCatalog } from '../../domain/pageCatalog';
import { useServiceData } from '../../hooks/useServiceData';
import { readLibraryCatalog } from '../../services/libraryCatalogService';
import { useLibrarySelection } from './library/shared/LibrarySiteSelector';

const templates = [
  { id: 'multi', name: templateLabels.multi, status: 'Current',
    description: 'Start from the Site landing page and complete the application one page at a time.' },
  { id: 'single', name: templateLabels.single, status: 'Current',
    description: 'Complete the application in sections below the Site’s landing content, with progress tracked on the same page.' },
  { id: expressTemplate, name: templateLabels.express, status: 'Future',
    description: 'Uses the Multi-page layout and collects applicable payment and beneficiary information in Applicant Admin after approval.' },
  { id: 'fast-track', name: 'Fast Track', status: 'Standalone demo',
    description: 'Explore a short member life insurance journey from quote through application. The demo uses sample data.' },
] as const;

type Template = (typeof templates)[number];
type SiteTemplate = { key: string; templateType: FormLayout; homePath: string };

function useFastTrackUrl() {
  const [embeddedUrl, setEmbeddedUrl] = useState<string>();
  useEffect(() => {
    if (!import.meta.env.VITE_STANDALONE_HTML) return;
    const embedded = document.getElementById('standalone-fast-track')?.textContent;
    if (!embedded) return;
    const url = URL.createObjectURL(new Blob([JSON.parse(embedded)], { type: 'text/html' }));
    setEmbeddedUrl(url);
    return () => URL.revokeObjectURL(url);
  }, []);
  return import.meta.env.VITE_STANDALONE_HTML
    ? embeddedUrl
    : new URL('fast-track/index.html', new URL(import.meta.env.BASE_URL, window.location.origin)).href;
}

async function readSiteTemplate(siteKey: string): Promise<SiteTemplate | null> {
  const { data } = await readLibraryCatalog(siteKey);
  const site = data.sites.find(site => site.key === siteKey);
  const home = resolvePageCatalog(data, siteKey).find(page => page.enabled && page.definition.type === 'home');
  return site && home ? { key: site.key, templateType: site.templateType, homePath: home.definition.path } : null;
}

function TemplateGallery({ site, fastTrackUrl }: { site?: SiteTemplate; fastTrackUrl?: string }) {
  const [preview, setPreview] = useState<Template>();
  const getUrl = (id: Template['id']) => id === 'fast-track' ? fastTrackUrl
    : site && getSiteTemplatePrototypeUrl(site.key, id, site.homePath);
  const previewUrl = preview && getUrl(preview.id);
  const previewTitle = preview && `${preview.name} preview${site && preview.id !== 'fast-track' ? ` for ${site.key}` : ''}`;

  return <>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(4, minmax(0, 1fr))' }, gap: 2 }}>
      {templates.map(template => {
        const url = getUrl(template.id);
        return <Card key={template.id} component="article" variant="outlined" sx={{ display: 'flex', flexDirection: 'column' }}>
          <CardContent sx={{ flex: 1 }}>
            <Stack spacing={1}>
              <Typography component="h2" variant="h6">{template.name}</Typography>
              <Stack direction="row" useFlexGap flexWrap="wrap" gap={0.75}>
                <LibraryTag label={template.status} />
                {site?.templateType === template.id && <LibraryTag label="Site default" />}
              </Stack>
              <Typography variant="body2" color="text.secondary">{template.description}</Typography>
            </Stack>
          </CardContent>
          <CardActions sx={{ px: 2, pb: 2, gap: 0.5, flexWrap: 'wrap' }} disableSpacing>
            <Button aria-label={`Preview ${template.name}`} disabled={!url} onClick={() => setPreview(template)}>Preview</Button>
            <Button component={url ? 'a' : 'button'} href={url} disabled={!url} target={url ? '_blank' : undefined} rel={url ? 'noopener noreferrer' : undefined}
              aria-label={`Open ${template.name} prototype`} endIcon={<OpenInNewRoundedIcon fontSize="small" />}>Open prototype</Button>
          </CardActions>
        </Card>;
      })}
    </Box>
    <Dialog open={Boolean(previewUrl)} onClose={() => setPreview(undefined)} fullWidth maxWidth="xl" aria-labelledby="template-preview-title">
      {previewUrl && <>
        <DialogTitle id="template-preview-title">{previewTitle}</DialogTitle>
        <DialogContent dividers><SitePreview clientName={preview?.name ?? 'Template'} previewUrl={previewUrl} /></DialogContent>
        <DialogActions><Button onClick={() => setPreview(undefined)}>Close</Button></DialogActions>
      </>}
    </Dialog>
  </>;
}

function SelectedSiteTemplates({ siteKey, fastTrackUrl }: { siteKey: string; fastTrackUrl?: string }) {
  const { data, error, loading, refresh } = useServiceData(() => readSiteTemplate(siteKey), [siteKey]);
  return <>
    {loading && <Typography role="status">Loading Site template…</Typography>}
    {error && <Alert severity="error" action={<Button onClick={refresh}>Retry</Button>}>{error.message}</Alert>}
    {!loading && !error && !data && <Alert severity="info">The selected Site has no available landing page.</Alert>}
    <TemplateGallery site={data ?? undefined} fastTrackUrl={fastTrackUrl} />
  </>;
}

export default function TemplatesWorkspace() {
  const [siteKey, setSiteKey] = useLibrarySelection();
  const fastTrackUrl = useFastTrackUrl();
  return <Workspace>
    <WorkspaceHeader title="Templates" description="Choose a Site to see its default template and preview any application layout." />
    <AdminSiteSelector siteId={siteKey === 'all' ? null : siteKey} onChange={setSiteKey} defaultSiteId={null}
      emptyContent={<TemplateGallery fastTrackUrl={fastTrackUrl} />}>
      {selected => <SelectedSiteTemplates siteKey={selected} fastTrackUrl={fastTrackUrl} />}
    </AdminSiteSelector>
  </Workspace>;
}
