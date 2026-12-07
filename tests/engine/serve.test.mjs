// scripts/serve.mjs (the phone checkpoint's server; review round 5, findings 3 and 16): only regular
// files directly inside the served folder, never a symbolic link out of it; a malformed request is
// answered 400 and the server stays up. Uses a scratch folder of its own under .tmp/, removed after.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { request } from 'node:http';
import { ROOT } from '../../scripts/lib/bundle.mjs';
import { respond, serve } from '../../scripts/serve.mjs';

const DIR = join(ROOT, '.tmp', `serve-test-${process.pid}`);
const SERVED = join(DIR, 'dist');
let links = true;

beforeAll(() => {
  mkdirSync(SERVED, { recursive: true });
  writeFileSync(join(SERVED, 'page.html'), '<p>in');
  writeFileSync(join(DIR, 'outside.txt'), 'secret');
  try {
    symlinkSync(join(DIR, 'outside.txt'), join(SERVED, 'link.html'), 'file');
    symlinkSync(DIR, join(SERVED, 'up'), 'junction');
  } catch {
    links = false;
  }
});
afterAll(() => rmSync(DIR, { recursive: true, force: true }));

/** GET `path` from a server on 127.0.0.1:`port`: [status, body]. */
function get(port, path) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method: 'GET' }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve([res.statusCode, body]));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('serve', () => {
  it('serves a regular file inside the folder', () => {
    const [status, , body] = respond('/page.html', SERVED);
    expect(status).toBe(200);
    expect(String(body)).toBe('<p>in');
  });

  it('never follows a symbolic link out of the folder, and does not list one (finding 3)', () => {
    expect(links).toBe(true);
    expect(respond('/link.html', SERVED)[0]).toBe(404);
    expect(respond('/up', SERVED)[0]).toBe(404);
    const list = String(respond('/', SERVED)[2]);
    expect(list).toContain('page.html');
    expect(list).not.toContain('link.html');
  });

  it('answers a malformed percent-encoding 400 and keeps serving (finding 16)', async () => {
    expect(respond('/%E0%A4%A', SERVED)[0]).toBe(400);
    const s = await serve({ port: 0, dir: SERVED, log: () => {} });
    try {
      const port = s.server.address().port;
      expect((await get(port, '/%E0%A4%A'))[0]).toBe(400);
      expect((await get(port, '/%'))[0]).toBe(400);
      const [status, body] = await get(port, '/page.html');
      expect(status).toBe(200);
      expect(body).toBe('<p>in');
    } finally {
      await s.close();
    }
  });
});
