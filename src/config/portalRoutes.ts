const adminCenterPath = '/admin-center';
const tutorialPreviewPrefix = `${adminCenterPath}/tutorial-preview/`;
export const tutorialPreviewPath = `${tutorialPreviewPrefix}page`;

export function portalPathname() {
  if (import.meta.env.VITE_STANDALONE_HTML) return window.location.hash.slice(1).split(/[?#]/, 1)[0];
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const { pathname } = window.location;
  return pathname.toLowerCase().startsWith(`${base.toLowerCase()}/`) ? pathname.slice(base.length) : pathname;
}

export function isAdminCenterRoute(pathname = portalPathname()) {
  const route = pathname.toLowerCase();
  return route === adminCenterPath || route.startsWith(`${adminCenterPath}/`);
}

export function isTutorialPreviewRoute(pathname = portalPathname()) {
  return pathname.toLowerCase().startsWith(tutorialPreviewPrefix);
}
