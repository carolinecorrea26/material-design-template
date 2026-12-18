/* global DecompressionStream, atob, Blob, document, fetch, location, MutationObserver, Request, Response, URL */

function decodeOfflineBase64(value) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(value);
  const decoded = atob(value);
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index += 1) bytes[index] = decoded.charCodeAt(index);
  return bytes;
}

async function loadOfflineStorybook(page) {
  const files = new Map(JSON.parse(document.getElementById('offline-storybook-files').textContent)
    .map(([path, type, compressed, data]) => [path, { type, compressed, data }]));
  const catalog = document.getElementById('standalone-catalog');
  const file = new URL(location.href);
  file.search = '';
  file.hash = '';
  const folder = new URL('.', file);
  const virtualRoot = 'https://storybook-offline.invalid/';
  const objectUrls = new Map();
  const stylesheets = new Map();

  function pathFor(reference, from = '') {
    const url = new URL(reference, virtualRoot + from);
    if (url.protocol === 'file:' && url.pathname.startsWith(folder.pathname)) {
      return decodeURIComponent(url.pathname.slice(folder.pathname.length));
    }
    if (url.origin + '/' === virtualRoot) return decodeURIComponent(url.pathname.slice(1));
    return null;
  }

  function fileResponse(path) {
    if (path === 'catalog/portal.json') return new Response(catalog.textContent, { headers: { 'Content-Type': 'application/json' } });
    const entry = files.get(path);
    if (!entry) return null;
    const bytes = decodeOfflineBase64(entry.data);
    const body = entry.compressed ? new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')) : bytes;
    return new Response(body, { headers: { 'Content-Type': entry.type } });
  }

  function mediaUrl(path) {
    const entry = files.get(path);
    if (!entry || entry.compressed) return null;
    if (!objectUrls.has(path)) {
      objectUrls.set(path, URL.createObjectURL(new Blob([decodeOfflineBase64(entry.data)], { type: entry.type })));
    }
    return objectUrls.get(path);
  }

  function cssWithLocalAssets(css, path) {
    return css.replace(/url\(\s*(['"]?)([^'"()]+)\1\s*\)/g, (token, _quote, reference) => {
      const local = mediaUrl(pathFor(reference.trim(), path));
      return local ? `url("${local}")` : token;
    });
  }

  function loadStylesheet(path) {
    if (!stylesheets.has(path)) {
      stylesheets.set(path, fileResponse(path).text().then(text => {
        const style = document.createElement('style');
        style.textContent = cssWithLocalAssets(text, path);
        document.head.append(style);
      }));
    }
    return stylesheets.get(path);
  }

  const nativeFetch = fetch.bind(globalThis);
  globalThis.fetch = (input, options) => {
    const method = options?.method ?? (input instanceof Request ? input.method : 'GET');
    const path = pathFor(input instanceof Request ? input.url : String(input));
    const response = method === 'GET' && fileResponse(path);
    return response ? Promise.resolve(response) : nativeFetch(input, options);
  };
  globalThis.portalStorybookAsset = mediaUrl;
  globalThis.portalStorybookFile = file.href;
  globalThis.PREVIEW_URL = file.href;
  globalThis.portalStorybookPreload = async (load, dependencies = []) => {
    await Promise.all(dependencies.filter(path => path.endsWith('.css')).map(path => {
      const key = pathFor(path, 'assets/');
      return loadStylesheet(files.has(key) ? key : pathFor(path));
    }));
    return load();
  };

  const storybook = new DOMParser().parseFromString(await fileResponse(page).text(), 'text/html');
  const originalScripts = [...storybook.querySelectorAll('script')];
  for (const script of originalScripts) script.remove();
  for (const tag of storybook.querySelectorAll('link[rel="modulepreload"]')) tag.remove();
  const linkedStyles = [...storybook.querySelectorAll('link[rel="stylesheet"]')].map(link => {
    const path = pathFor(link.getAttribute('href'));
    link.remove();
    return path;
  });
  for (const style of storybook.querySelectorAll('style')) style.textContent = cssWithLocalAssets(style.textContent, page);
  for (const icon of storybook.querySelectorAll('link[rel="icon"]')) {
    const local = mediaUrl(pathFor(icon.getAttribute('href')));
    if (local) icon.setAttribute('href', local);
  }

  document.documentElement.replaceChildren(storybook.head, storybook.body);
  document.body.append(catalog);
  const imports = {};
  const isManagerModule = path => path.startsWith('sb-manager/') || path.startsWith('sb-addons/');
  await Promise.all([...files.keys()].filter(path => path.endsWith('.js') && isManagerModule(path) === (page === 'index.html')).map(async path => {
    const blob = await fileResponse(path).blob();
    imports[`offline-storybook/${path}`] = URL.createObjectURL(blob);
  }));
  const importMap = document.createElement('script');
  importMap.type = 'importmap';
  importMap.textContent = JSON.stringify({ imports });
  document.head.append(importMap);
  await Promise.all(linkedStyles.map(loadStylesheet));

  function applyMedia(element) {
    for (const attribute of ['src', 'poster', 'href']) {
      const value = element.getAttribute(attribute);
      if (!value || /^(?:blob|data):/.test(value)) continue;
      const local = mediaUrl(pathFor(value));
      if (local) element.setAttribute(attribute, local);
    }
  }
  const selector = 'img[src], source[src], video[poster], image[href], a[href]';
  function applyMediaWithin(node) {
    if (node.nodeType !== 1) return;
    if (node.matches(selector)) applyMedia(node);
    for (const element of node.querySelectorAll(selector)) applyMedia(element);
  }
  applyMediaWithin(document.body);
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes' && record.target.matches(selector)) applyMedia(record.target);
      for (const node of record.addedNodes) applyMediaWithin(node);
    }
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'href', 'poster'] });

  for (const original of originalScripts) {
    const script = document.createElement('script');
    if (original.type === 'module') {
      script.type = 'module';
      const src = original.getAttribute('src');
      const url = src ? imports['offline-storybook/' + pathFor(src)]
        : URL.createObjectURL(new Blob([original.textContent], { type: 'text/javascript' }));
      if (!url) throw new Error(`Missing embedded Storybook entry ${src}.`);
      script.src = url;
      await new Promise((resolve, reject) => {
        script.addEventListener('load', resolve, { once: true });
        script.addEventListener('error', () => reject(new Error('Failed to load the embedded Storybook module.')), { once: true });
        document.body.append(script);
      });
    } else {
      script.textContent = original.textContent;
      document.body.append(script);
    }
  }
}

function showOfflineStorybookError(error) {
  console.error(error);
  const message = document.createElement('p');
  message.textContent = 'Storybook could not start. Open this HTML file in a current browser.';
  const back = document.createElement('a');
  back.textContent = 'Open Admin Center';
  const url = new URL(location.href);
  url.search = '';
  url.hash = '/admin-center';
  back.href = url.href;
  document.body.replaceChildren(message, back);
}
