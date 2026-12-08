import { standaloneStorybookMode, standaloneStorybookUrl } from '../config/standaloneStorybook';

const documentUrl = window.location.href;

function addScript(code: string) {
  const script = document.createElement('script');
  script.text = code;
  document.body.append(script);
}

async function startApplication() {
  if (!location.hash || location.hash === '#') history.replaceState(history.state, '', '#/admin-center');
  const [app, assets] = await Promise.all([
    readArchive<EmbeddedDocument>('standalone-app'),
    readArchive<AssetArchive>('standalone-assets'),
  ]);
  const root = document.getElementById('root')!;
  installDocumentAssets(assets, document.body, () => localizeApplicationLinks(root));
  addStyle(app.style);
  addScript(app.script);
}

function localizeApplicationLinks(root: HTMLElement) {
  // React Router already emits hash links. Resolve ordinary prototype anchors here.
  const base = location.href.split('#')[0];
  const route = location.hash.slice(1).split('#')[0];
  for (const link of root.querySelectorAll<HTMLAnchorElement>('a[href^="/"], a[href^="#"]')) {
    const href = link.getAttribute('href')!;
    if (href.startsWith('/') && !href.startsWith('//')) link.href = base + '#' + href;
    if (href.startsWith('#') && !href.startsWith('#/')) link.href = base + '#' + route + href;
  }
}

type EmbeddedDocument = { style: string; script: string };
type StorybookDocument = EmbeddedDocument & { body: string };
type StorybookArchive = {
  manager: StorybookDocument;
  preview: StorybookDocument;
  index: string;
};
type AssetArchive = Record<string, string>;

function decodeBase64(encoded: string) {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < bytes.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function readArchive<T>(id: string): Promise<T> {
  const encoded = document.getElementById(id)!;
  const bytes = decodeBase64(encoded.textContent!);
  encoded.remove();
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}

function addStyle(css: string) {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
}

function installDocumentAssets(assets: AssetArchive, root: HTMLElement, afterAssets: (root: HTMLElement) => void, storyIndex?: string) {
  const fetchNetwork = window.fetch.bind(window);
  window.fetch = (input, init) => {
    if (typeof input === 'string') {
      const path = input.replace(/^\.?\//, '');
      if (storyIndex && path === 'index.json') return Promise.resolve(new Response(storyIndex));
      const asset = assets['/' + path];
      if (asset) return fetchNetwork(asset, init);
    }
    return fetchNetwork(input, init);
  };

  const documentAssets = new Map<string, string>();
  function localizeLinks() {
    for (const element of root.querySelectorAll('[src^="/"], [href^="/"]')) {
      for (const attribute of ['src', 'href']) {
        const value = element.getAttribute(attribute);
        if (!value) continue;
        const [path, fragment] = value.split('#', 2);
        let asset = assets[path];
        if (!asset) continue;
        if (element instanceof HTMLAnchorElement && /\.(pdf|xml)$/.test(path)) {
          if (!documentAssets.has(path)) {
            const comma = asset.indexOf(',');
            const bytes = decodeBase64(asset.slice(comma + 1));
            const type = asset.slice('data:'.length, asset.indexOf(';'));
            documentAssets.set(path, URL.createObjectURL(new Blob([bytes], { type })));
          }
          asset = documentAssets.get(path)!;
        }
        element.setAttribute(attribute, asset + (fragment ? '#' + fragment : ''));
      }
    }
    afterAssets(root);
  }
  localizeLinks();
  new MutationObserver(localizeLinks).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'href'] });
}

async function startStorybook(mode: 'manager' | 'preview') {
  document.getElementById('standalone-app')?.remove();
  if (mode === 'manager') document.getElementById('standalone-catalog')?.remove();
  const [archive, assets] = await Promise.all([
    readArchive<StorybookArchive>('standalone-storybook'),
    readArchive<AssetArchive>('standalone-assets'),
  ]);
  document.title = 'Storybook';
  const route = () => new URL(location.hash.slice(1) || '/', 'https://storybook.invalid');
  const previewSearch = () => location.hash.startsWith('#?') ? location.hash.slice(1).split('#')[0] : location.search;
  const managerUrl = (search: string) => standaloneStorybookUrl(documentUrl, search);
  const previewUrl = (search: string) => standaloneStorybookUrl(documentUrl, 'iframe.html' + search);
  const replacePreviewSearch = (search: string) => {
    const anchor = location.hash.startsWith('#?') ? location.hash.slice(1).split('#')[1] : location.hash.slice(1);
    history.replaceState(history.state, '', '#' + search + (anchor ? '#' + anchor : ''));
  };
  Object.assign(window, { offlineStorybook: { route, managerUrl, previewUrl, previewSearch, replacePreviewSearch } });

  const page = archive[mode];
  addStyle(page.style);
  if (mode === 'preview') {
    const base = document.createElement('base');
    base.target = '_parent';
    document.head.append(base);
  } else {
    // Storybook's in-page skip links must leave its hash route in place.
    document.addEventListener('click', event => {
      if (event.defaultPrevented || !(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
      const anchor = link?.getAttribute('href')?.slice(1);
      const target = anchor && document.getElementById(anchor);
      if (!target) return;
      event.preventDefault();
      if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
      target.focus();
    });
  }
  document.body.insertAdjacentHTML('afterbegin', page.body);
  installDocumentAssets(assets, document.body, root => {
    const home = mode === 'manager' ? root.querySelector<HTMLAnchorElement>('a[href="./"]') : null;
    if (home) home.href = managerUrl('');
    for (const link of root.querySelectorAll<HTMLAnchorElement>('a[href^="./?path="], a[href^="/?path="]')) {
      const href = link.getAttribute('href')!;
      link.href = managerUrl(href.slice(href.indexOf('?')));
    }
  }, archive.index);
  addScript(page.script);
}

const mode = standaloneStorybookMode(documentUrl);
if (mode === 'manager' || mode === 'preview') {
  document.getElementById('root')?.remove();
  void startStorybook(mode).catch(error => {
    console.error('Storybook startup failed', error);
    document.body.append('Storybook could not open. Try rebuilding the standalone HTML.');
  });
} else {
  document.getElementById('standalone-storybook')?.remove();
  void startApplication().catch(error => {
    console.error('Standalone Admin Center startup failed', error);
    document.getElementById('root')!.textContent = 'Admin Center could not open. Try rebuilding the standalone HTML.';
  });
}
