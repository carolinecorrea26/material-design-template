import insurer from '../../requirements/global/content/insurer.json';
import homeContent from '../../requirements/global/content/home.json';
import home from '../../requirements/parked/home.json';

export function homeStartupMessages(messages: readonly string[]) {
  return messages.map(message => message.replaceAll('{{insurer}}', insurer['insurer.name']));
}

export function startupMessages(url: URL, base: string) {
  const normalize = (pathname: string) => pathname.toLowerCase().replace(/\/+$/, '');
  const homePath = normalize(new URL(base, url).pathname) + home.definition.path;
  return normalize(url.pathname) === normalize(homePath)
    ? homeStartupMessages(homeContent['home.startup-messages'])
    : undefined;
}
