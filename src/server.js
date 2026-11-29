import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { SessionStore, defaultRoots } from './sessions.js';

const embeddedAssets = globalThis.__SESSION_ATLAS_ASSETS__;
const publicDir = embeddedAssets ? '' : fileURLToPath(new URL('../public/', import.meta.url));
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']]
]);

function json(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(JSON.stringify(value));
}

export async function startServer({ port = 4317, open = true, codexDir, claudeDir } = {}) {
  const store = new SessionStore({ codex: codexDir || defaultRoots.codex, claude: claudeDir || defaultRoots.claude });
  await store.refresh();
  const server = http.createServer(async (request, response) => {
    try {
      const host = request.headers.host || '';
      if (!/^(?:127\.0\.0\.1|localhost):\d+$/i.test(host)) return json(response, 403, { error: 'Local requests only' });
      const url = new URL(request.url, 'http://localhost');
      if (request.method !== 'GET') return json(response, 405, { error: 'Method not allowed' });
      if (url.pathname === '/api/graph') return json(response, 200, store.graph());
      if (url.pathname === '/api/refresh') return json(response, 200, await store.refresh());
      if (url.pathname.startsWith('/api/session/')) {
        const detail = await store.detail(decodeURIComponent(url.pathname.slice('/api/session/'.length)));
        return json(response, detail ? 200 : 404, detail || { error: 'Session not found' });
      }
      const asset = assets.get(url.pathname);
      if (!asset) return json(response, 404, { error: 'Not found' });
      response.writeHead(200, {
        'Content-Type': asset[1],
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'",
        'X-Content-Type-Options': 'nosniff'
      });
      if (embeddedAssets) response.end(embeddedAssets[url.pathname]);
      else fs.createReadStream(path.join(publicDir, asset[0])).pipe(response);
    } catch (error) {
      console.error(error);
      if (!response.headersSent) json(response, 500, { error: 'Internal server error' });
      else response.end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  const url = `http://127.0.0.1:${server.address().port}`;
  console.log(`Session Atlas: ${url}`);
  const projectCount = store.graph().projects.length;
  console.log(`${store.sessions.length} sessions across ${projectCount} project${projectCount === 1 ? '' : 's'}. Press Ctrl+C to stop.`);
  if (open) {
    const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
    const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
    const child = spawn(command, args, { stdio: 'ignore', detached: true });
    child.on('error', () => {});
    child.unref();
  }
  return server;
}
