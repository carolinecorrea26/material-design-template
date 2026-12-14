import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { createApplicantHandler } from './server/applicant.mjs';

const handleApplicant = createApplicantHandler(randomBytes(32));
function applicantApi(server) {
  server.middlewares.use(async (incoming, outgoing, next) => {
    if (!incoming.url?.startsWith('/api/applicant/')) return next();
    try {
      const url = new URL(incoming.url, `http://${incoming.headers.host}`);
      const request = new Request(url, {
        method: incoming.method,
        headers: incoming.headers,
        ...(incoming.method === 'POST' ? { body: Readable.toWeb(incoming), duplex: 'half' } : {}),
      });
      const response = await handleApplicant(request);
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      outgoing.writeHead(500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      outgoing.end(JSON.stringify({ message: 'The portal is temporarily unavailable.' }));
    }
  });
}

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [
    react(),
    { name: 'applicant-api', configureServer: applicantApi, configurePreviewServer: applicantApi },
  ],
  server: { host: '127.0.0.1', port: 5190, strictPort: true },
  preview: { host: '127.0.0.1', port: 5190, strictPort: true },
  build: { outDir: 'dist' },
});
