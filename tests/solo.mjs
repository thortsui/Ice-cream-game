// 多人模式還沒開放：按鈕藏起來、?room= 進不去、不下載連線的檔案；單人照常玩。用法：node tests/solo.mjs
import { serve, chromium } from './serve.mjs'; import { ok, start } from './play.mjs';
const s = await serve(), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--mute-audio'] });
for (const [n, q, keep] of [['一般網址', '', false], ['帶房號的網址', '?room=123456', false], ['以前開過房間', '', true]]) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }), got = [], err = []; p.on('request', r => got.push(r.url())); p.on('pageerror', e => err.push(String(e))); if (keep) await p.addInitScript(() => sessionStorage.setItem('iceRoom', JSON.stringify({ code: '123456', token: 'a', sid: 'b', at: Date.now(), seats: [] })));
  await p.goto(s.url + q); await p.waitForFunction(() => document.getElementById('load').classList.contains('off'), null, { timeout: 45000 }); ok(n + '：停在開始畫面，沒有多人模式按鈕', await p.locator('#go').isVisible() && !await p.locator('#team').isVisible() && !await p.locator('#room').count()); ok(n + '：從測試介面也打不開', await p.evaluate(() => __game.multi().then(() => false, () => true)));
  await p.locator('#go').click(); await p.waitForFunction(() => __game.game.rough.ready, null, { timeout: 30000 }); await p.waitForTimeout(500); const bad = got.filter(u => /\/(net|qr|coop|lobby|mates)\.js|staff|peer/i.test(u)); ok(n + '：沒有下載連線、QR Code、店員的檔案', !bad.length, bad); ok(n + '：遊戲正常開始', !err.length && await p.evaluate(() => !__game.game.menu && !__game.game.co), err); await p.close();
}
await b.close(); s.close();
{ // 太快放開霜淇淋按鈕：不會留下看不見的一層，之後照常能擠、能賣
  const g = await start({ seed: 4 }), it = async () => ((await g.state()).hold?.items || []).map(i => i.split(':')[0]).join(); const out = []; for (const f of ['cones', 'cups', 'bowls']) { await g.use(f); const a = await it(), t0 = (await g.state()).hold.top; await g.use('machine', .01); const s = (await g.state()).hold; out.push([a, await it(), s.top === t0]); await g.use('machine', 1); out.at(-1).push(await it()); await g.use('trash'); } ok('太快放開霜淇淋按鈕：不會留下看不見的一層，再擠也正常', out.every(o => o[0] === o[1] && o[2] && o[3] === o[0] + ',soft'), out); ok('主控台沒有錯誤', !g.errors.length, g.errors); await g.close(); }
