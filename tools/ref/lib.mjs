// Shared by the reference tools (ref:setup, ref:shots, compare, measure). Owner: T01.
//
// The original is read from its own repository with `git archive` only; it is built and served from
// a scratch copy under .tmp/ref/original. Servers bind 127.0.0.1 on a free port in 5231..5239 and
// live inside the command that started them.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { ROOT } from '../../scripts/lib/browser.mjs';

export { ROOT };

/** The commit of the original the design was written against (architecture.md, docs/original/). */
export const COMMIT = '9e8f90cd8bc58d1bcfa1c1d5ce364770d0609a48';
/** The original's repository: the sibling folder Synthwave_City, or SC_ORIGINAL when set. */
export const ORIGINAL_REPO = process.env.SC_ORIGINAL ?? resolve(ROOT, '..', 'Synthwave_City');
export const REF_DIR = join(ROOT, '.tmp', 'ref');
export const COPY = join(REF_DIR, 'original');
export const MARKER = join(COPY, '.ref-commit');
/** The production build (what measure --original serves) and the harness build (what shots use). */
export const COPY_DIST = join(COPY, 'dist');
export const COPY_HARNESS = join(COPY, 'dist-harness');
export const VIEWS_FILE = join(ROOT, 'tools', 'ref', 'views.json');
export const REFERENCE_DIR = join(ROOT, 'docs', 'reference');

export const PORT_FIRST = 5231;
export const PORT_LAST = 5239;

/** Tier and mood names in the original's order; this build uses the index. */
export const TIERS = ['low', 'medium', 'high'];
export const MOODS = ['sunset', 'midnight', 'miami'];
/** This build's layer names -> the original's harness layer ids (post is a switch there). */
export const LAYER_MAP = { sky: 'sky', ground: 'ground', buildings: 'buildings', street: 'streetlife', air: 'airtraffic', beams: 'beams', holo: 'holograms', post: 'post' };

/** Tier as a name ('low' | 'medium' | 'high') from a name or an index. */
export function tierName(q) {
  if (TIERS.includes(String(q))) return String(q);
  const n = Number(q);
  if (Number.isInteger(n) && TIERS[n]) return TIERS[n];
  throw new Error(`unknown tier: ${q} (low, medium, high or 0, 1, 2)`);
}
export const tierIndex = (q) => TIERS.indexOf(tierName(q));

/** Mood as a name from a name or an index. */
export function moodName(m) {
  if (MOODS.includes(String(m))) return String(m);
  const n = Number(m);
  if (Number.isInteger(n) && MOODS[n]) return MOODS[n];
  throw new Error(`unknown mood: ${m} (sunset, midnight, miami or 0, 1, 2)`);
}
export const moodIndex = (m) => MOODS.indexOf(moodName(m));

/** True when the scratch copy exists, is at COMMIT and has both builds. */
export function copyReady() {
  return existsSync(MARKER) && readFileSync(MARKER, 'utf8').trim() === COMMIT
    && existsSync(join(COPY_DIST, 'index.html')) && existsSync(join(COPY_HARNESS, 'dev', 'index.html'));
}

export function requireCopy() {
  if (!copyReady()) throw new Error('the scratch copy of the original is missing or incomplete: run `npm run ref:setup` first');
}

/**
 * The views of tools/ref/views.json, each completed with defaults:
 * { name, what, cam: [x,y,z,yaw,pitch], t, mood, q, seed, size: [w,h], phone, layers: [[...], ...] }.
 */
export function readViews(file = VIEWS_FILE) {
  const json = JSON.parse(readFileSync(file, 'utf8'));
  return json.views.map((v) => ({
    seed: json.defaults?.seed ?? 1984,
    q: v.phone ? 'medium' : (json.defaults?.q ?? 'high'),
    mood: json.defaults?.mood ?? 'sunset',
    t: json.defaults?.t ?? 10,
    layers: [],
    ...v,
    size: v.size ?? (v.phone ? [448, 998] : [1280, 720]),
  }));
}

/** Picks views by a comma list of names (all when empty); throws on an unknown name. */
export function pickViews(views, names) {
  if (!names || names === true) return views;
  const wanted = String(names).split(',').map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (const n of wanted) {
    const v = views.find((x) => x.name === n);
    if (!v) throw new Error(`unknown view "${n}"; views: ${views.map((x) => x.name).join(', ')}`);
    out.push(v);
  }
  return out;
}

/** Query of the original's dev harness for a view. layers: this build's names (empty = all). */
export function originalQuery(view, { layers = [], q, mood } = {}) {
  const parts = [`cam=${view.cam.join(',')}`, `t=${view.t}`, `q=${tierName(q ?? view.q)}`, `mood=${moodName(mood ?? view.mood)}`, `seed=${view.seed}`, 'hud=0'];
  if (layers.length) {
    const ids = layers.filter((l) => l !== 'post').map((l) => {
      if (!LAYER_MAP[l]) throw new Error(`unknown layer "${l}"; layers: ${Object.keys(LAYER_MAP).join(', ')}`);
      return LAYER_MAP[l];
    });
    parts.push(`layers=${ids.join(',')}`);
    if (!layers.includes('post')) parts.push('post=0');
  }
  return parts.join('&');
}

/** Query of this build's harness for a view (layers are chosen when the entry is bundled). */
export function buildQuery(view, { layers = [], q, mood } = {}) {
  const parts = [`cam=${view.cam.join(',')}`, `t=${view.t}`, `q=${tierIndex(q ?? view.q)}`, `mood=${moodIndex(mood ?? view.mood)}`, `seed=${view.seed}`];
  if (layers.length && !layers.includes('post')) parts.push('post=0');
  return parts.join('&');
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.map': 'application/json', '.wasm': 'application/wasm' };

/**
 * Serves `root` statically on 127.0.0.1 at the first free port of 5231..5239. Text is gzipped
 * (level 9), as GitHub Pages serves it, so a start-up measurement sees realistic transfer sizes.
 * Returns { port, base, close() }.
 */
export async function startServer(root, { gzip = true } = {}) {
  const top = resolve(root);
  const cache = new Map();
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    let path = normalize(join(top, decodeURIComponent(url.pathname)));
    if (path !== top && !path.startsWith(top + sep)) { res.writeHead(403).end(); return; }
    if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
    if (!existsSync(path)) { res.writeHead(404).end('not found'); return; }
    const type = TYPES[extname(path)] ?? 'application/octet-stream';
    let body = readFileSync(path);
    const headers = { 'content-type': type, 'cache-control': 'no-store' };
    if (gzip && /text|javascript|json|svg/.test(type) && /gzip/.test(String(req.headers['accept-encoding'] ?? ''))) {
      const key = path + ':' + body.length;
      if (!cache.has(key)) cache.set(key, gzipSync(body, { level: 9 }));
      body = cache.get(key);
      headers['content-encoding'] = 'gzip';
    }
    headers['content-length'] = body.length;
    res.writeHead(200, headers).end(body);
  });
  const sockets = new Set();
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  for (let port = PORT_FIRST; port <= PORT_LAST; port++) {
    const ok = await new Promise((done) => {
      const fail = () => { server.off('listening', win); done(false); };
      const win = () => { server.off('error', fail); done(true); };
      server.once('error', fail);
      server.once('listening', win);
      server.listen(port, '127.0.0.1');
    });
    if (ok) {
      const close = () => new Promise((done) => { for (const s of sockets) s.destroy(); server.close(() => done()); });
      return { port, base: `http://127.0.0.1:${port}`, close };
    }
  }
  throw new Error(`no free port in ${PORT_FIRST}..${PORT_LAST}`);
}

/** min / median / max of repeated values: { med, min, max, spreadRatio } (spreadRatio = (max-min)/med). */
export function spreadOf(xs) {
  const d = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!d.length) return { med: NaN, min: NaN, max: NaN, spreadRatio: NaN, n: 0 };
  const med = d[Math.floor(d.length / 2)];
  const min = d[0], max = d[d.length - 1];
  return { med, min, max, spreadRatio: med ? (max - min) / Math.abs(med) : 0, n: d.length };
}

/** "med [min..max]" with `digits` decimals. */
export function fmtSpread(s, digits = 2) {
  if (!s.n) return 'n/a';
  if (s.n === 1 || s.min === s.max) return s.med.toFixed(digits);
  return `${s.med.toFixed(digits)} [${s.min.toFixed(digits)}..${s.max.toFixed(digits)}]`;
}

/** Percentiles of a list of numbers. */
export function stats(values) {
  const d = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  const q = (p) => (d.length ? d[Math.min(d.length - 1, Math.floor(d.length * p))] : NaN);
  const mean = d.reduce((s, x) => s + x, 0) / (d.length || 1);
  return { n: d.length, mean, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: d[d.length - 1] ?? NaN, min: d[0] ?? NaN };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
