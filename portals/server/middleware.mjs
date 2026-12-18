import { Readable } from 'node:stream';
import { createSandbox } from './portal.mjs';

export function expressPortalApi({ statePath, prototypeStatePath }) {
  const handlePortal = createSandbox({ statePath, prototypeStatePath, demoAccess: true, expressOnly: true });
  return { name: 'local-express-workspaces', configureServer(server) {
  server.middlewares.use(async (incoming, outgoing, next) => {
    if (!/^\/api\/express\/(applicant|advisor|tpa|underwriter)\//.test(incoming.url ?? '')) return next();
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(incoming.socket.remoteAddress)) {
      outgoing.writeHead(404);
      outgoing.end();
      return;
    }
    try {
      const url = new URL(incoming.url.replace(/^\/api\/express\//, '/api/'), `http://${incoming.headers.host}`);
      const request = new Request(url, {
        method: incoming.method,
        headers: incoming.headers,
        ...(incoming.method === 'POST' ? { body: Readable.toWeb(incoming), duplex: 'half' } : {}),
      });
      const response = await handlePortal(request);
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      outgoing.writeHead(500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      outgoing.end(JSON.stringify({ message: 'The portal is temporarily unavailable.' }));
    }
  });
  } };
}
