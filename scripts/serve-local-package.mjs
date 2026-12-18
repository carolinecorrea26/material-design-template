import { execFile } from 'node:child_process';
import { access, open, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const host = '127.0.0.1';
const port = 41880;
const origin = `http://${host}:${port}`;
const adminPage = join(import.meta.dirname, 'admin-center.html');
const storybook = await realpath(join(import.meta.dirname, 'storybook'));
await access(adminPage);

const mediaTypes = {
  '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.pdf': 'application/pdf',
};

function end(response, status) {
  response.writeHead(status).end();
}

async function serve(request, response) {
  if (request.headers.host !== `${host}:${port}`) return end(response, 403);
  if (request.method !== 'GET' && request.method !== 'HEAD') return end(response, 405);
  const url = new URL(request.url, origin);
  if (url.origin !== origin) return end(response, 400);
  let path = decodeURIComponent(url.pathname);
  if (path.endsWith('/')) path += 'index.html';

  let filePath = adminPage;
  if (path !== '/admin-center.html') {
    const requested = resolve(storybook, `.${path}`);
    if (!requested.startsWith(storybook + sep)) return end(response, 404);
    filePath = await realpath(requested);
    if (!filePath.startsWith(storybook + sep)) return end(response, 404);
  }

  const file = await open(filePath);
  const info = await file.stat();
  if (!info.isFile() || request.method === 'HEAD') await file.close();
  if (!info.isFile()) return end(response, 404);
  response.writeHead(200, {
    'Content-Type': mediaTypes[extname(filePath)] ?? 'application/octet-stream',
    'Content-Length': info.size,
    'X-Content-Type-Options': 'nosniff',
  });
  if (request.method === 'HEAD') return response.end();
  const stream = file.createReadStream();
  response.on('close', () => stream.destroy());
  stream.on('error', () => response.destroy());
  stream.pipe(response);
}

const server = createServer((request, response) => {
  serve(request, response).catch(error => {
    if (response.headersSent) return response.destroy();
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return end(response, 404);
    if (error instanceof URIError || error.code === 'ERR_INVALID_URL' || error.code === 'ERR_INVALID_ARG_VALUE') return end(response, 400);
    console.error(error);
    end(response, 500);
  });
});
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use. Close the earlier local preview before launching this copy.` : error.message);
  process.exitCode = 1;
});
server.listen(port, host, () => {
  const url = `${origin}/admin-center.html`;
  console.log(`Admin Center: ${url}\nKeep this window open while using the local preview. Press Control-C to stop it.`);
  if (!process.argv.includes('--no-open')) {
    execFile('/usr/bin/open', [url], error => {
      if (error) console.error(`Could not open the browser. Open ${url} in your browser.`);
    });
  }
});
