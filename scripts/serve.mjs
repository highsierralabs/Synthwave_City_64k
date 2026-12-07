// npm run serve: dist/ over http on 127.0.0.1 only, for the phone checkpoint (architecture.md 6.3;
// plans/T14-performance.md M4). Owner: T00 (written by T14 in its serial window). No dependency.
//
//   node scripts/serve.mjs [--port 5210] [--for minutes]
//
// Serves the regular files directly inside dist/ (the packed candidate, lab.html, lab-release.html),
// GET and HEAD only, nothing outside dist/ and no directory listing; `/` lists the HTML files as
// links. A symbolic link or junction in dist/ is neither served nor listed (review round 5, finding
// 3). A path that will not decode (a malformed percent-encoding) is answered 400, and any other
// error in a request 500, so the server stays up (finding 16).
// Binds 127.0.0.1 and nothing else: the operator maps a tailnet name to it themselves, and this
// build never runs a `tailscale` command. `--for 45` exits by itself after 45 minutes (default:
// runs until stopped with Ctrl+C), so a server is never left running overnight. Each request is
// logged with its time, so the orchestrator can see whether the phone opened the pages.
import { createServer } from 'node:http';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { ROOT } from './lib/bundle.mjs';
import { isMain, parseArgs } from './lib/browser.mjs';

export const PORT = 5210;
export const HOST = '127.0.0.1';
const DIST = join(ROOT, 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json' };

/** True for a regular file (not a link, not a folder) directly in `dir`. lstat does not follow a
 *  link, so a symbolic link or a junction is never one. */
const regular = (dir, name) => {
  const file = join(dir, name);
  return existsSync(file) && lstatSync(file).isFile();
};

/** The response for a request path: [status, content type, body]. Pure but for reading `dir`
 *  (dist/ unless a test names another). */
export function respond(path, dir = DIST) {
  let name;
  try {
    name = decodeURIComponent(String(path).split(/[?#]/)[0]).replace(/^\/+/, '');
  } catch {
    return [400, 'text/plain', 'bad request'];
  }
  if (!name) {
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.html') && regular(dir, f)).sort() : [];
    return [200, TYPES['.html'], `<!doctype html><meta name=viewport content="width=device-width"><title>dist</title><body style="font:18px sans-serif;line-height:2.2">${files.map((f) => `<a href="/${f}">${f}</a>`).join('<br>')}`];
  }
  // One file directly inside dist/: no separators, no parent references.
  if (name !== basename(name) || name.includes('..') || name.includes('\\') || name.includes('\0') || !regular(dir, name)) return [404, 'text/plain', 'not found'];
  const ext = name.slice(name.lastIndexOf('.'));
  return [200, TYPES[ext] ?? 'application/octet-stream', readFileSync(join(dir, name))];
}

/** Starts the server; resolves to { server, close() } once it listens. */
export function serve({ port = PORT, minutes = 0, log = console.log, dir = DIST } = {}) {
  return new Promise((resolveStart, reject) => {
    const server = createServer((req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { allow: 'GET, HEAD' });
        return res.end();
      }
      let status, type, body;
      try {
        [status, type, body] = respond(req.url, dir);
      } catch {
        [status, type, body] = [500, 'text/plain', 'server error'];
      }
      // No caching: a rebuilt file must reach the phone on the next load.
      res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : body);
      log(`${new Date().toISOString().slice(11, 19)} ${status} ${req.method} ${req.url}`);
    });
    server.on('error', reject);
    server.listen(port, HOST, () => {
      let timer = null;
      const close = () => new Promise((r) => { if (timer) clearTimeout(timer); server.close(() => r()); server.closeAllConnections?.(); });
      if (minutes > 0) timer = setTimeout(() => { log(`serve: ${minutes} minutes are up; stopping`); close().then(() => process.exit(0)); }, minutes * 60000);
      resolveStart({ server, close });
    });
  });
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const port = Number(args.port ?? PORT);
  const minutes = Number(args.for ?? 0);
  if (!(minutes >= 0)) {
    console.error('serve: --for takes minutes (a number)');
    process.exit(2);
  }
  if (!existsSync(DIST)) console.log('serve: dist/ does not exist yet; run npm run build and npm run lab first');
  await serve({ port, minutes });
  const files = existsSync(DIST) ? readdirSync(DIST).filter((f) => f.endsWith('.html')) : [];
  console.log(`serve: dist/ on http://${HOST}:${port}/ (${files.join(', ') || 'no HTML files yet'})` +
    (minutes > 0 ? `; stops by itself after ${minutes} minutes` : '; Ctrl+C stops it'));
}
