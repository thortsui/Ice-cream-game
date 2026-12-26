// 測試共用：用真的觸控事件按按鍵，遊戲時間用快轉（結果可重現）
import { open } from './serve.mjs';
export async function start(o = {}) {
  const t = await open(o), { p, c } = t, cdp = await c.newCDPSession(p), pts = new Map(); await p.waitForFunction(() => document.getElementById('load').classList.contains('off'), null, { timeout: 45000 });
  await p.evaluate(s => { __game.setSeed(s); if (!window.live) __game.pause(true); __game.game.spawning = false; }, o.seed || 7); if (!o.menu) await p.evaluate(b => { if (__game.begin) __game.begin(b); }, o.begin || { all: true }); if (o.begin && o.begin.rough) await p.waitForFunction(() => __game.game.rough.ready, null, { timeout: 30000 }); // 預設全部解鎖、原價，和以前一樣測玩法 if (!o.live) await p.waitForTimeout(80);
  const send = (type, l) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: l }), g = {
    ...t, ev: (f, a) => p.evaluate(f, a), state: () => p.evaluate(() => __game.state()), fast: s => p.evaluate(s => __game.fast(s), s), cpu: rate => cdp.send('Emulation.setCPUThrottlingRate', { rate }), hint: () => p.evaluate(() => __game.hint()),
    async box(sel) { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; },
    async down(id, x, y) { pts.set(id, { x, y, id }); await send('touchStart', [...pts.values()]); }, async move(id, x, y) { pts.set(id, { x, y, id }); await send('touchMove', [...pts.values()]); }, async up(id) { const o = pts.get(id); pts.delete(id); await send('touchEnd', pts.size ? [o] : []); },
    async at(x, z, tx, ty, tz) { await p.evaluate(a => { __game.at(...a); __game.fast(.05); }, [x, z, tx, ty, tz]); },
    async idle(max = 8) { await p.evaluate(m => { let n = 0; do __game.fast(.05); while (__game.state().act && (n += .05) < m); __game.fast(.05); }, max); },
    async press(sel, sec = .05, drag) { const [x, y] = await g.box(sel); await g.down(9, x, y); if (drag) await drag(x, y, 9); await g.fast(sec); await g.up(9); },
    act: async (sec, drag) => { await g.press('#act', sec, drag); await g.idle(); }, smash: async (sec = .05) => { await g.press('#smash', sec); await g.fast(1.2); },
    /** 走到定點看著目標，再按「互動」 */
    async use(name, sec, drag) { const s = await p.evaluate(n => { const W = __game.W(), top = W.tops.find(t => t.k === n), tub = W.tubs.find(t => t.f === n), q = top ? top.pos : tub ? tub.pos : { cones: W.cones, cups: W.cups, shakes: W.shakes, spoons: W.spoons, tray: W.tray, register: W.register, trash: W.trash, sink: W.sink, bowls: W.bowls, tray2: W.tray2, register2: W.register2 }[n]?.pos || (n === 'machine' ? W.machine.nozzle : n === 'shaver' ? W.shaver.cup : W.shake.cup), y = tub ? .84 : n === 'machine' ? 1.3 : n === 'shake' ? 1.06 : n === 'shaver' ? 1.14 : q.y; if (q.x > 4) { const L = q.x < 6; __game.at(L ? 6.3 : Math.min(9.3, q.x), L ? q.z : -.8, q.x, y, q.z); __game.fast(.05); return __game.state().target; } let x = Math.max(-1.75, Math.min(1.75, q.x)), z = q.x > 2.1 || q.x < -2.1 ? q.z : q.z < 0 ? -.8 : q.z - .75; if (q.z > .9 && Math.abs(q.x) < 2) x = q.x; __game.at(x, z, q.x, y, q.z); __game.fast(.05); return __game.state().target; }, name); await g.act(sec, drag); return s; },
    shot: async f => { await p.evaluate(() => __game.render()); await p.screenshot({ path: f }); }, spawn: (order, slot) => p.evaluate(([o, s]) => { const R = __game.game; const c = __game.spawn(o); if (c && s != null) { c.slot = s; } return !!c; }, [order, slot]),
    /** 叫一位客人來，等他走到櫃檯 */
    async guest(order) { await p.evaluate(o => { __game.spawn(o); let n = 0; while (!__game.game.customers.some(c => c.state === 'wait') && n++ < 400) __game.fast(.1); }, order); },
    async give() { await p.evaluate(() => { const c = __game.game.customers.find(c => c.state === 'wait'); c.shop ? __game.at(Math.max(6.3, c.pos.x), -.85, c.pos.x, 1.25, c.pos.z) : __game.at(c.pos.x * .3, c.pos.z * .3, c.pos.x, 1.25, c.pos.z); __game.fast(.05); }); await g.act(); return p.evaluate(() => __game.game.lastSale); },
  }; return g;
}
let fail = 0; export const ok = (n, c, x = '') => { console.log((c ? '通過 ' : '失敗 ') + n + (x !== '' ? '　' + (typeof x === 'string' ? x : JSON.stringify(x)) : '')); if (!c) { fail++; process.exitCode = 1; } };
export const end = async t => { ok('主控台沒有錯誤', !t.errors.length, t.errors.slice(0, 3)); await t.close(); };
