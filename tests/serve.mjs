// 測試共用：啟動本機靜態伺服器與 Chrome（用電腦已安裝的 Chrome）
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { execSync } from 'child_process';
const req = createRequire(execSync('npm root -g').toString().trim() + '/x.js'); export const { chromium, webkit } = req('playwright');
export const ROOT = process.env.ROOT || path.resolve(import.meta.dirname, '..');
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
export function serve() { return new Promise(r => { const s = http.createServer((q, a) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { a.writeHead(404); a.end(); } else { a.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); a.end(d); } }); }).listen(0, () => r({ url: `http://localhost:${s.address().port}/`, close: () => s.close() })); }); }
export async function open(o = {}) {
  const sv = o.url ? { url: o.url, close() { } } : await serve(), b = o.webkit ? await webkit.launch() : await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, ...o.ctx }), p = await c.newPage(), errors = []; if (o.init) await p.addInitScript(o.init);
  p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) errors.push(m.text()); }); p.on('pageerror', e => errors.push(String(e.stack || e)));
  await p.goto(sv.url + (o.query || '')); return { p, c, b, errors, url: sv.url, close: async () => { await b.close(); sv.close(); } };
}
