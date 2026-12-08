const modeParameter = 'offline-storybook';

export function standaloneStorybookMode(href: string) {
  return new URL(href).searchParams.get(modeParameter);
}

export function standaloneStorybookUrl(href: string, route = '') {
  const url = new URL(href);
  url.search = '';
  url.hash = '';
  if (route.startsWith('iframe.html?')) {
    url.search = route.slice('iframe.html'.length);
    url.searchParams.set(modeParameter, 'preview');
  } else {
    url.searchParams.set(modeParameter, 'manager');
    url.hash = '/' + route.replace(/^\/+/, '');
  }
  return url.href;
}
