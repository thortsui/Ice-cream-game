// 共用：開啟渲染頁，回傳 shot(邊長, 放大倍率) → PNG Buffer
import { serve, chromium } from '../../tests/serve.mjs';
export async function studio() {
  const s = await serve(), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1000, height: 1000 } }), log = [];
  p.on('pageerror', e => log.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) log.push(m.text()); }); p.on('response', q => { if (q.status() === 404 && !q.url().endsWith('favicon.ico')) log.push('找不到 ' + q.url()); }); await p.goto(s.url + 'tools/icon/index.html'); await p.waitForFunction(() => window.ready, null, { timeout: 60000 }).catch(e => { throw new Error('渲染頁沒有準備好：' + log.join('\n')); });
  return { p, log, shot: async (size, zoom = 1) => Buffer.from((await p.evaluate(([n, z]) => shot(n, z), [size, zoom])).split(',')[1], 'base64'), close: async () => { await b.close(); s.close(); } };
}
