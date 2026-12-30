import homeContent from '../../requirements/global/content/wording/home.json';
import home from '../../requirements/global/pages/definitions/home.json';

export function homeStartupMessages(acronym?: string, messages: readonly string[] = homeContent['home.startup-messages']) {
  // The opening message can render before the effective Site has loaded.
  if (!acronym) return messages.slice(0, 1);
  return messages.map(message => message.replaceAll('{{clientAcronym}}', () => acronym));
}

export function startupMessages(url: URL, base: string, standalone = false) {
  const normalize = (pathname: string) => pathname.toLowerCase().replace(/\/+$/, '');
  const pathname = standalone ? url.hash.slice(1).split('?')[0] : url.pathname;
  if (!pathname.startsWith('/')) return;
  const basePath = standalone ? '' : normalize(new URL(base, url).pathname);
  if (normalize(pathname) === normalize(basePath + home.definition.path)) return homeStartupMessages();
}
