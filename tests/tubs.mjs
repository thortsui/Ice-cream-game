// 冰淇淋桶和配料盒：什麼東西掉進去都會彈出來，錢不會少，桶裡不留痕跡，挖冰照常
// 用法：node tests/tubs.mjs [a|b|c|pics]　a＝從上面掉、正面丟、斜角丟　b＝道具、桌椅、碎粒、挖冰　c＝多人：房主和訪客結果一樣　pics＝截圖（SHOTS=資料夾、NAME=檔名）
import { start, ok, end } from './play.mjs';
const part = process.argv[2] || 'a'; if (part === 'c') { await duo(); process.exit(process.exitCode || 0); }
const g = await start({ seed: +(process.argv[3] || 5), begin: { all: true } });
await g.ev(() => {
  const G = __game, q = G.game, W = G.W(), S = q.shelf, TOP = .9; window.TB = W.tubs; window.BX = W.tops;
  const ev = (id, sel, type) => (type === 'pointerup' ? window : document.querySelector(sel)).dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id })); window.tap = (sel, t = .05) => { ev(71, sel, 'pointerdown'); G.fast(t); ev(71, sel, 'pointerup'); let n = 0; do G.fast(.05); while (q.act && (n += .05) < 8); };
  window.make = s => { if (q.hold) q.hold.dispose(); if (s === 'shake') { q.hold = new S.x.Shake(); G.fast(.05); return; } const l = s.split(' '), h = new S.x.Stack(); if (l[0] !== '-') h.push({ type: l[0] }); for (const f of l.slice(1)) if (f[0] === '+') h.sprinkle(f.slice(1), 40); else if (f === 'ice') { h.startIce(); h.growIce(1); } else h.push({ type: 'ball', f, r: .065 }); q.hold = h; G.fast(.05); };
  window.wipe = () => { if (q.hold) { q.hold.dispose(); q.hold = null; } if (q.prop) q.props.drop(); for (const o of q.loose) o.fade = .01; for (const c of G.coins.splice(0)) { W.phys.removeBody(c.b); q.scene.remove(c.g); } q.slip.clear?.(); G.fast(.3); };
  /** 桶（或配料盒）裡面還有什麼：剛體的外框碰到開口、高度在桶口以下就算 */
  window.inside = () => { const r = [], L = [...TB.map(t => [t.f, t.pos.x, t.pos.z, t.rim, .262]), ...BX.map(t => [t.k, t.pos.x, t.pos.z, t.pos.y + .02, .1, t.pos.y - .06])], v = q.player.clone(); for (const [n, x, z, y, R, low = 0] of L) {
    const hit = (p, m) => Math.hypot(p.x - x, p.z - z) < R + m && p.y < y + .01 && p.y > TOP - .4; for (const c of G.coins) if (hit(c.g.position, .02)) r.push([n, '錢' + c.v]); for (const o of q.loose) if (hit(o.g.position, .03)) r.push([n, o.type]); for (const f of W.furniture) if (hit(f.g.position, .1)) r.push([n, f.kind]);
    for (const K of Object.values(q.guard ? q.guard.x.crumbs.k : {})) for (const e of K.l) if (!e.parent && !e.npc && hit(e.p, 0)) r.push([n, '碎粒']); for (const s of G.fx.sp) { if (s.npc) continue; v.copy(s.p); if (s.parent) v.applyMatrix4(s.parent.matrixWorld); if (v.y > low && hit(v, s.wall ? -.01 : s.r * .5 - .01)) r.push([n, s.paint ? '油漆' : '痕跡']); } } return r; };
  window.money = () => G.coins.reduce((a, c) => a + c.v, 0);
  /** 沒有卡住：剛體都停了，而且錢都撿得到 */
  window.stuck = () => [...q.loose.filter(o => !o.fade && (o.b.position.y > .3 && !W.onDesk(o.b.position.x, o.b.position.z) || !Number.isFinite(o.b.position.y))).map(o => o.type), ...G.coins.filter(c => !G.canReach(c.g.position)).map(c => '錢')];
  window.V3 = (x, y, z) => q.player.clone().set(x, y, z);
});
const clean = (n, r) => ok(n, !r.bad.length, r.bad.slice(0, 6));
if (part === 'a') {
  const T = ['cone milk', 'cup choc straw', 'bowl ice +taro', 'shake', '- straw', 'cone +rainbow', 'spoon', 'money'];
  for (const s of T) {
    const r = await g.ev(s => { const G = __game, q = G.game, bad = [], H0 = q.guard.hops; let cash = 0, falls = 0; for (const t of [...TB.map(t => [t.f, t.pos.x, t.pos.z]), ...BX.map(t => [t.k, t.pos.x, t.pos.z])]) for (const [dx, dz] of [[0, 0], [.18, 0], [-.12, .2], [0, -.24]]) { // 從上面掉
      const [n, x, z] = t; if (TB.every(b => b.f !== n) && (dx || dz)) continue; wipe(); if (s === 'money') { q.rough.x.spill(285, V3(x + dx, 1.5, z + dz), V3(0, 0, 0)); cash = money(); } else { make(s); const h = q.hold; q.hold = null; q.shatter(h, V3(x + dx, 1.4, z + dz), V3(0, 1, 0), V3(0, 0, 0), .3); } falls++; G.fast(3.5); const i = inside(), k = stuck(); if (i.length || k.length || s === 'money' && money() !== cash) bad.push([n, dx, dz, i.slice(0, 3), k, cash, money()]); } return { bad, falls, hops: q.guard.hops - H0 }; }, s);
    clean(`從上面掉：${s}（${r.falls} 次，彈 ${r.hops} 下）`, r); if (s !== '- straw') ok('　真的有掉到桶上', r.hops > 0);
  }
  for (const s of T) {
    const r = await g.ev(s => { const G = __game, q = G.game, bad = [], hit = {}; let n = 0; for (const t of TB) for (const [px, pz] of [[t.pos.x, -.75], [t.pos.x + .9, -.7], [t.pos.x - 1, -.5], [t.pos.x + .3, -3.2]]) { // 正面、斜角、客人那側
      wipe(); G.at(px, pz, t.pos.x, t.pos.y, t.pos.z); let cash = 0; if (s === 'money') { q.setPurse ? q.setPurse(285) : 0; if (!q.purse) { q.putMoney(285); G.at(1.7, -1, 2.44, .95, -1.02); G.fast(.3); tap('#act'); } G.at(px, pz, t.pos.x, t.pos.y, t.pos.z); cash = q.purse ? q.purse.value : -1; } else make(s); G.fast(.05); tap('#smash', .3 * (n % 3)); G.fast(4); n++; hit[q.lastHit && q.lastHit.kind] = 1; const i = inside(), k = stuck(); if (i.length || k.length || s === 'money' && money() !== cash) bad.push([t.f, px, pz, i.slice(0, 3), k, cash, money()]); } return { bad, n, hit }; }, s);
    clean(`丟進桶：${s}（${r.n} 次）`, r);
  }
  const r = await g.ev(() => { const G = __game, q = G.game; wipe(); for (let i = 0; i < 40; i++) { const t = TB[i % 3]; q.rough.x.spill(120, V3(t.pos.x + (i % 5 - 2) * .1, 1.3 + i % 4 * .2, t.pos.z + (i % 7 - 3) * .07), V3(i % 3 - 1, -4, i % 2 * 2 - 1)); G.fast(.1); } const a = money(); G.fast(6); return { a, b: money(), i: inside(), s: stuck(), p: q.act }; }); ok('連續丟 40 次錢：總額不變、桶裡沒有、都撿得到', r.a === r.b && !r.i.length && !r.s.length, r);
}
if (part === 'b') {
  await g.p.waitForFunction(() => __game.game.props.ready, null, { timeout: 60000 });
  for (const k of ['tomato', 'pie', 'peel', 'paint']) { const r = await g.ev(k => { const G = __game, q = G.game, P = q.props, bad = []; let n = 0; for (const t of TB) for (const [px, pz] of [[t.pos.x, -.75], [t.pos.x + .8, -.7]]) { wipe(); const p = P.show[k].g.position; G.at(Math.max(-2.2, Math.min(-.75, p.x)), 3.35, p.x, p.y + .12, p.z); G.fast(.06); tap('#act'); if (!q.prop) { bad.push('沒拿到'); continue; } G.at(px, pz, t.pos.x, t.pos.y, t.pos.z); G.fast(.1); tap('#smash', .1); n++; G.fast(3); const i = inside(); if (i.length) bad.push([t.f, px, i.slice(0, 3)]); for (const o of P.peels) if (Math.hypot(o.m.position.x - t.pos.x, o.m.position.z - t.pos.z) < .3 && o.m.position.y > .3) bad.push('香蕉皮'); } return { bad, n }; }, k); clean(`道具丟進桶：${k}（${r.n} 次）`, r); }
  let r = await g.ev(() => { const G = __game, q = G.game, bad = [], y = TB.map(t => t.depth()); for (const t of TB) { wipe(); G.at(t.pos.x, -.8, t.pos.x, t.pos.y, t.pos.z); G.fast(.2); const id = q.target && q.target.id, d = t.depth(); tap('#act', 1.2); G.fast(.3); const b = q.hold && q.hold.items.filter(i => i.type === 'ball'); if (id !== 'tub_' + t.f || !b || b.length !== 1 || b[0].f !== t.f || t.depth() >= d) bad.push([t.f, id, q.hold && q.hold.items.map(i => i.type), d, t.depth()]); } wipe(); return { bad }; }); clean('三桶都照常挖得到自己的口味，冰面有凹下去', r);
  r = await g.ev(() => { const G = __game, q = G.game, W = G.W(), bad = []; wipe(); for (const F of [W.furniture.find(f => f.kind === 'chair'), W.furniture.find(f => f.kind === 'table')]) for (const t of TB) { F.b.wakeUp(); F.mv = 1e-6; F.b.position.set(t.pos.x, 1.9, t.pos.z); F.b.velocity.set(0, -2, 0); G.fast(8); const i = inside(), p = F.g.position; if (i.length || W.onDesk(p.x, p.z) || F.to) bad.push([F.kind, t.f, i, p.x, p.y, p.z]); } return { bad }; }); clean('椅子、桌子掉到桶上：會跳回地上', r);
  r = await g.ev(() => { const G = __game, q = G.game; wipe(); const h = q.guard.hops, W = G.W(); const c = q.player.clone(); q.rough.x.spill(5, V3(-1.7, 1.1, -1.56), V3(0, 0, 0)); G.fast(2); return { d: q.guard.hops - h, n: money(), s: stuck() }; }); ok('掉在一般檯面的錢不受影響', r.n === 5 && !r.s.length, r);
}
if (part === 'pics') { // 前後對照：同樣的東西倒在三個桶上
  await g.ev(() => { const G = __game, q = G.game; for (const s of ['cone milk', 'cup choc straw', 'bowl', 'cone straw +rainbow']) TB.forEach((t, i) => { make(s); const h = q.hold; q.hold = null; q.shatter(h, V3(t.pos.x, 1.3, t.pos.z), V3(0, 1, 0), V3(0, 0, 0), .3); q.rough.x.spill(120, V3(t.pos.x, 1.3, t.pos.z), V3(0, 0, 0)); G.fast(.2); G.fx.splat(V3(t.pos.x + .1, t.pos.y + .06, t.pos.z), V3(0, 1, 0), .07, [0xf4f0e0, 0xd86a80, 0x6b4028][i]); }); G.fast(2.6); G.at(0, -.55, 0, .7, -1.75); G.fast(.3); }); await g.shot((process.env.SHOTS || '.') + '/' + (process.env.NAME || '後') + '.png');
}
await end(g);
async function duo() {
  const { team } = await import('./team.mjs'), T = await team(2, { name: 'tubs' }); await T.up({}); const [h, g] = T.P, w = ms => new Promise(r => setTimeout(r, ms));
  const see = q => q.ev(() => { const G = __game, W = G.W(), v = G.game.player.clone(), hit = (p, m) => W.tubs.some(t => Math.hypot(p.x - t.pos.x, p.z - t.pos.z) < .262 + m && p.y < t.rim + .01 && p.y > .5); return { coins: G.coins.map(c => [c.u, c.v, +c.g.position.x.toFixed(2), +c.g.position.z.toFixed(2)]).sort((a, b) => a[0] - b[0]), sum: G.coins.reduce((a, c) => a + c.v, 0), bad: [...G.coins.filter(c => hit(c.g.position, .02)).map(c => c.v), ...G.game.loose.filter(o => !o.fade && hit(o.g.position, .03)).map(o => o.type), ...G.fx.sp.filter(s => !s.npc && !s.parent && hit(s.p, -.01)).map(() => '痕跡')], hops: G.game.guard.hops }; });
  for (const [q, n, f] of [[g, '訪客', 'milk'], [h, '房主', 'choc']]) { await q.use('cones'); await q.use('straw', 900); await q.ev(f => { const t = __game.W().tubs.find(t => t.f === f); __game.at(t.pos.x, -.75, t.pos.x, t.pos.y, t.pos.z); }, f); await w(500); await q.smash(); await w(3500); const [a, b] = [await see(h), await see(g)]; ok(n + '把甜筒丟進桶：兩邊桶裡都沒有東西', !a.bad.length && !b.bad.length, [a.bad, b.bad, a.hops, b.hops]); }
  await h.ev(() => { const G = __game, p = G.game.player; for (const t of G.W().tubs) G.game.rough.x.spill(185, p.clone().set(t.pos.x, 1.4, t.pos.z), p.clone().set(0, 0, 0)); }); await w(6000); const [a, b] = [await see(h), await see(g)], far = a.coins.filter((c, i) => !b.coins[i] || b.coins[i][0] !== c[0] || Math.hypot(b.coins[i][2] - c[2], b.coins[i][3] - c[3]) > .03);
  ok('錢掉進三個桶：兩邊桶裡都沒有、總額 555、位置一樣', !a.bad.length && !b.bad.length && a.sum === 555 && b.sum === 555 && !far.length && a.hops > 0, { a: a.bad, b: b.bad, far, sum: [a.sum, b.sum] }); const l = await T.same(); ok('兩邊的東西一致', !l.length, l); ok('主控台沒有錯誤', !T.errors.length, T.errors.slice(0, 3)); await T.close();
}
