import SitePreview from '../../../components/docs/SitePreview';
import type { TutorialPreview } from '../../../domain/tutorials';
import { tutorialPreviewPath } from '../../../domain/tutorialPreviewLocation';
export function tutorialPreviewUrl(siteId: string, preview: TutorialPreview, actor: string, step?: string, record?: string, template?: 'express') {
  const standalone = import.meta.env.VITE_STANDALONE_HTML;
  const url = standalone ? new URL(window.location.href) : new URL(`${import.meta.env.BASE_URL}${tutorialPreviewPath.slice(1)}`, window.location.origin);
  if (standalone) {
    url.hash = tutorialPreviewPath;
    url.search = '';
  }
  url.searchParams.set('site', siteId); url.searchParams.set('page', preview.pageId); url.searchParams.set('mode', preview.mode); url.searchParams.set('actor', actor);
  if (step) url.searchParams.set('step', step);
  if (record) url.searchParams.set('record', record);
  if (template) url.searchParams.set('template', template);
  return url.toString();
}
export default function TutorialLivePage({ siteId, preview, actor, step, template }: { siteId: string; preview: TutorialPreview; actor: string; step?: string; template?: 'express' }) {
  const url = tutorialPreviewUrl(siteId, preview, actor, step, undefined, template);
  return <SitePreview key={url} siteId={siteId} clientName={siteId} previewUrl={url} />;
}
