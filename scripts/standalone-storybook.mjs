import { readFile, readdir } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { build } from 'vite';

const staticDirectory = resolve('storybook-static');

function replaceExpected(source, pattern, replacement, description, count = 1) {
  const matches = typeof pattern === 'string' ? source.split(pattern).length - 1 : [...source.matchAll(pattern)].length;
  if (matches !== count) {
    throw new Error(`Storybook export expected ${count} ${description} match(es), found ${matches}. Check the Storybook build adapter.`);
  }
  return source.replace(pattern, replacement);
}

// The manager runs its own router. Keep its query in the fragment because
// file-backed history entries can change the fragment without reloading.
function managerRouting(source) {
  source = replaceExpected(source, '} = window2.location;\n    return createLocation(', '} = window.offlineStorybook.route();\n    return createLocation(', 'manager history location');
  source = replaceExpected(source, /function createBrowserHref\(window2, to\) \{\s+return typeof to == "string" \? to : createPath\(to\);/g, 'function createBrowserHref(window2, to) { return "#" + (typeof to == "string" ? to : createPath(to));', 'manager history URL');
  source = replaceExpected(source, /getBase = \(\) => `\$\{\w+\.location\.pathname\}\?`/g, 'getBase = () => "/?"', 'manager link base');
  source = replaceExpected(source, /document\d+\.location\.search/g, 'window.offlineStorybook.route().search', 'manager query', 2);
  source = replaceExpected(source, /managerHref: `\$\{managerBase\}(\?path=[^\n]+)`,/g, 'managerHref: window.offlineStorybook.managerUrl(`$1`),', 'manager share URL');
  return replaceExpected(source, /previewHref: `\$\{previewBase\}(\?id=[^`]+)`/g, 'previewHref: refId ? `${previewBase}$1` : window.offlineStorybook.previewUrl(`$1`)', 'manager preview URL');
}

function previewRouting(source) {
  // Storybook's UrlStore uses replaceState when the manager changes selection.
  // Keep that state in the fragment for the same reason as manager history.
  source = replaceExpected(source, /\b[\w$]+\??\.location\.search\.slice\(1\)/g, 'window.offlineStorybook.previewSearch().slice(1)', 'preview query', 3);
  return replaceExpected(source, /[\w$]+\.replaceState\(\{\},``,`\$\{[\w$]+\.location\.pathname\}\$\{([\w$]+)\}\$\{[\w$]+\}`\)/g, 'window.offlineStorybook.replacePreviewSearch($1)', 'preview history URL', 2);
}

async function bundleScripts(modules, mode) {
  const entry = resolve(staticDirectory, `offline-${mode}.js`);
  const result = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    define: { 'import.meta.url': 'window.location.href' },
    build: {
      write: false,
      minify: false,
      modulePreload: false,
      lib: { entry, name: 'Storybook', formats: ['iife'] },
    },
    plugins: [{
      name: 'standalone-storybook',
      resolveId(id) {
        if (id === entry) return entry;
      },
      load(id) {
        if (id === entry) return modules.map(path => `import ${JSON.stringify(resolve(staticDirectory, path))};`).join('\n');
      },
      transform(source, id) {
        if (!id.startsWith(staticDirectory + '/')) return;
        const file = basename(id);
        if (file === 'globals-runtime.js') return managerRouting(source);
        if (file === 'runtime.js') {
          return replaceExpected(source, /`\$\{document\d+\.location\.pathname\}(\?path=\/\$\{item\.type\}\/\$\{createId\(item\.id, refId\)\})`/g, 'window.offlineStorybook.managerUrl(`$1`)', 'sidebar story URL');
        }
        if (file.startsWith('iframe-') && source.includes('__STORYBOOK_PREVIEW_NAVIGATOR__')) return previewRouting(source);
        if (file.startsWith('preload-helper-')) {
          // Vite has already generated the dependency graph. This second build
          // inlines it and the preview styles are embedded beside the script.
          return replaceExpected(source, /^[\s\S]+export\{[^,]+ as n,[^}]+ as t\};/g, 'export const n = () => {}, t = load => load();', 'Vite preload module');
        }
      },
    }],
  });
  const chunks = (Array.isArray(result) ? result : [result]).flatMap(item => item.output).filter(item => item.type === 'chunk');
  if (chunks.length !== 1) throw new Error(`Standalone Storybook ${mode} must have one script bundle.`);
  return chunks[0].code;
}

async function inlineCss(css, directory) {
  for (const match of css.matchAll(/url\(["']?(\.[^)'"]+)["']?\)/g)) {
    const asset = await readFile(resolve(directory, match[1]));
    if (!match[1].endsWith('.woff2')) throw new Error(`Unexpected Storybook style asset ${match[1]}`);
    css = css.replaceAll(match[0], `url("data:font/woff2;base64,${asset.toString('base64')}")`);
  }
  return css;
}

async function packDocument(mode) {
  const html = await readFile(resolve(staticDirectory, mode === 'manager' ? 'index.html' : 'iframe.html'), 'utf8');
  const modules = [...html.matchAll(/<script type="module"([^>]*)>([\s\S]*?)<\/script>/g)].flatMap(([, attributes, contents]) => {
    const src = attributes.match(/\bsrc="([^"]+)"/)?.[1];
    return src ? [src] : [...contents.matchAll(/import\s+['"]([^'"]+)['"]/g)].map(match => match[1]);
  });
  if (!modules.length) throw new Error(`Missing Storybook ${mode} entry scripts.`);
  const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]);
  const inlineStyles = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(match => match[1]).join('\n');
  const body = html.match(/<body>([\s\S]*?)<\/body>/)?.[1].replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '').trim();
  if (!body) throw new Error(`Missing Storybook ${mode} markup.`);
  const style = [await inlineCss(inlineStyles, staticDirectory)];
  if (mode === 'preview') {
    const stylesheets = (await readdir(resolve(staticDirectory, 'assets'))).filter(name => name.endsWith('.css'));
    for (const filename of stylesheets.sort()) {
      const path = resolve(staticDirectory, 'assets', filename);
      style.push(await inlineCss(await readFile(path, 'utf8'), dirname(path)));
    }
  }
  const code = await bundleScripts(modules, mode);
  return { body, style: style.join('\n'), script: inlineScripts.join('\n') + '\n' + code };
}

export async function packStorybook(catalog) {
  const [manager, preview, index, storybookCatalog] = await Promise.all([
    packDocument('manager'), packDocument('preview'),
    readFile(resolve(staticDirectory, 'index.json'), 'utf8'),
    readFile(resolve(staticDirectory, 'catalog/portal.json'), 'utf8'),
  ]);
  if (storybookCatalog !== catalog) throw new Error('The Storybook build uses a different catalog. Rebuild Storybook before exporting.');
  return { manager, preview, index };
}
