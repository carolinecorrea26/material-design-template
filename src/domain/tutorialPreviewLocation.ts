const tutorialPreviewRoot = '/admin-center/tutorial-preview/';

export const tutorialPreviewPath = `${tutorialPreviewRoot}page`;

export function isTutorialPreviewLocation(location: Pick<Location, 'pathname' | 'hash'>) {
  const path = import.meta.env.VITE_STANDALONE_HTML ? location.hash.slice(1).split('?')[0] : location.pathname;
  return path.includes(tutorialPreviewRoot);
}
