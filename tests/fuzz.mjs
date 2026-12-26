// 亂按測試：隨機走動、轉視角、按互動、砸、切到背景、轉直橫式、觸控被系統中斷，連續數分鐘（快轉）
// 找：例外、卡住、金額不合理、NaN、物件與記憶體越來越多
// 用法：node tests/fuzz.mjs [種子] [遊戲分鐘數]
import { start, ok, end } from './play.mjs';
const seed = +(process.argv[2] || 1), MIN = +(process.argv[3] || 6), g = await start({ seed }); let s = seed * 7919 + 13; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(R() * a.length)];
const [ax, ay] = await g.box('#act'), [bx, by] = await g.box('#smash').catch(() => g.box('#throw')), [jx, jy] = await g.box('#stick'), vp = g.p.viewportSize();
await g.ev(() => { // 錢的收支：客人付的＋找到的 = 收銀機＋托盤＋手上＋地上＋冰上＋洗手台＋丟掉的
  const G = __game, q = G.game; q.spawning = true; window.AIM = (p, dx = 0) => { const x = Math.max(-1.75, Math.min(1.75, p[0])), z = Math.abs(p[0]) > 2.1 ? p[2] : p[2] < 0 ? -.8 : p[2] - .75; G.at((p[2] > 2 ? p[0] : x) + dx, z, p[0], p[1], p[2]); }; window.PAID = 0; const pm = q.putMoney.bind(q); q.putMoney = (v, f) => { PAID += v; return pm(v, f); };
  window.TOT = () => { const st = h => !h ? 0 : (h.cash || 0) + (h.items || []).reduce((a, i) => a + (i.type === 'money' ? i.value : 0), 0) + (h.junk || []).reduce((a, i) => a + (i.type === 'money' ? i.value || 0 : 0), 0); return q.cash + q.tray + (q.purse ? q.purse.value : 0) + st(q.hold) + st(q.mcup) + G.W().sink.money + G.coins.reduce((a, c) => a + (c.v ?? c.value ?? 0), 0); };
  window.BAD = () => { const b = [], n = v => !Number.isFinite(v); if (n(q.yaw) || n(q.pitch) || n(q.cash) || n(q.tray)) b.push('數值不是數字'); for (const k of ['R', 'L']) { const p = G.arms[k].pos; if (n(p.x) || n(p.y) || n(p.z)) b.push('手不見了'); } if (q.hold) { const p = q.hold.root.position; if (n(p.x + p.y + p.z) || n(q.hold.top ?? 0)) b.push('手上的東西位置壞掉'); } const P = G.cam.position; if (Math.abs(P.x) > 11 || P.z < -13 || P.z > 6 || n(P.x + P.z)) b.push('人跑到店外 ' + P.x.toFixed(1) + ',' + P.z.toFixed(1)); if (q.cash < 0 || q.tray < 0) b.push('錢是負的'); if (q.customers.length > 8) b.push('客人超過 8 位'); return b; };
});
const ids = ['choc', 'milk', 'straw', 'cones', 'cups', 'spoons', 'machine', 'shake', 'tray', 'register', 'sink', 'trash', 'rainbow', 'sugar', 'choco', 'jam', 'cookie', 'nut', 'marsh'], pts = await g.ev(() => { const W = __game.W(), o = {}, v = p => [p.x, p.y, p.z]; for (const t of W.tubs) o[t.f] = [t.pos.x, .84, t.pos.z]; for (const t of W.tops) o[t.k] = v(t.pos); for (const [k, p] of [['cones', W.cones.pos], ['cups', W.cups.pos], ['spoons', W.spoons.pos], ['machine', W.machine.nozzle], ['shake', W.shake.cup]]) o[k] = v(p); for (const k of ['tray', 'register', 'sink', 'trash']) { const p = W[k] && (W[k].pos || W[k].p); if (p) o[k] = v(p); } return o; });
const log = [], bad = new Set(), mem = []; let stuck = 0, T = 0, n = 0, maxCash = 0; const down = {};
const press = async (id, x, y) => { if (down[id]) return; down[id] = [x, y]; await g.down(id, x, y); }, lift = async id => { if (!down[id]) return; delete down[id]; await g.up(id); }, liftAll = async () => { for (const id of Object.keys(down)) await lift(+id); };
while (T < MIN * 60) {
  const r = R(); let a = ''; n++;
  if (r < .5) { const k = pick(ids), p = pts[k]; a = '對準 ' + k; if (p) await g.ev(([p, dx]) => AIM(p, dx), [p, (R() - .5) * .2]); }
  else if (r < .62) { a = '看客人'; await g.ev(i => { const c = __game.game.customers, k = c[i % Math.max(1, c.length)]; if (k) __game.at(Math.max(-1.4, Math.min(1.4, k.pos.x)), Math.abs(k.pos.x) < 1.5 ? -.9 : k.pos.z + .9, k.pos.x, 1, k.pos.z); }, Math.floor(R() * 8)); }
  else if (r < .67) { a = '做一份給客人'; await liftAll(); const tap = async (p, t = .06, w = .9) => { await g.ev(p => { AIM(p); __game.fast(.03); }, p); await press(9, ax, ay); await g.fast(t); await lift(9); await g.fast(w); T += t + w; }; await tap(pts.cones, .06, R()); await tap(pts[pick(['choc', 'milk', 'straw'])], .3, 1.5); if (R() < .4) await tap(pts[pick(['nut', 'jam', 'sugar'])], .06, 1.2); const c = await g.ev(() => { const c = __game.game.customers.find(c => Math.abs(c.pos.x) < 1.6 && c.pos.z > -2.9); return c && [c.pos.x, 1, c.pos.z]; }); if (c) { await g.ev(c => { __game.at(c[0], -.9, ...c); __game.fast(.05); }, c); await press(9, ax, ay); await g.fast(.06); await lift(9); await g.fast(1.6); await tap(pts.tray, .06, .5); await tap(pts.register, .06, .6); } }
  else if (r < .74) { a = '走'; await press(1, jx, jy); await g.move(1, jx + (R() - .5) * 90, jy + (R() - .5) * 90); }
  else if (r < .8) { a = '轉'; await press(2, vp.width * .55, vp.height * .3); await g.move(2, vp.width * (.3 + R() * .5), vp.height * (.15 + R() * .3)); }
  else if (r < .84) { a = '放開'; await liftAll(); }
  else if (r < .87) { a = '切到背景'; await g.ev(() => { window.dispatchEvent(new Event('blur')); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); }); }
  else if (r < .89) { a = '觸控中斷'; if (Object.keys(down).length) { await g.ev(() => { for (const e of document.querySelectorAll('*')) for (let i = 0; i < 12; i++) e.dispatchEvent(new PointerEvent('pointercancel', { pointerId: i, pointerType: 'touch' })); }); await liftAll(); } }
  else if (r < .9) { a = '轉向'; await liftAll(); await g.p.setViewportSize({ width: vp.height, height: vp.width }); await g.ev(() => dispatchEvent(new Event('resize'))); await g.fast(.3); await g.p.setViewportSize(vp); await g.ev(() => dispatchEvent(new Event('resize'))); }
  else { a = '砸'; await press(8, bx, by); await g.fast(R() * .9); T += .5; await lift(8); }
  if (R() < .75) { a += '＋互動'; for (let i = 0, c = R() < .25 ? 4 : 1; i < c; i++) { await press(9, ax, ay); const t = R() < .3 ? R() * 2.5 : .06; await g.fast(t); T += t; await lift(9); const w = R() * .5; await g.fast(w); T += w; } }
  const w = R() * .8; await g.fast(w); T += w; log.push(a); if (log.length > 12) log.shift();
  if (n % 6 === 0) { for (const b of await g.ev(() => BAD())) if (!bad.has(b)) { bad.add(b); console.log('　' + b, log.join('→')); } }
  if (n % 40 === 0) { // 全部放開後，動作一定要結束
    await liftAll(); await g.fast(4); T += 4; const st = await g.ev(() => ({ act: !!__game.game.act, sp: !!__game.game.lspoon, held: __game.game.held, tot: TOT(), paid: PAID, cash: __game.game.cash })); if (st.act || st.sp || st.held) { stuck++; console.log('　卡住', JSON.stringify(st), log.join('→')); } if (st.tot > st.paid + .01) { bad.add('錢變多了'); console.log('　錢變多', st, log.join('→')); } maxCash = st.cash; }
  if (n % 100 === 0) { await g.ev(() => __game.render()); mem.push(await g.ev(() => { const i = __game.renderer().info; let o = 0; __game.game.scene.traverse(() => o++); return [i.memory.geometries, i.memory.textures, o, i.programs.length]; })); }
}
await liftAll(); await g.fast(6);
await g.ev(() => { const q = __game.game; q.spawning = false; q.customers.forEach(c => { c.dead = true; }); if (q.hold) { q.hold.dispose(); q.hold = null; } }); await g.fast(1); await g.ev(() => __game.render());
console.log(`　種子 ${seed}：${n} 個隨機操作、遊戲時間 ${(T / 60).toFixed(1)} 分鐘、收銀 ${maxCash}`); ok('沒有不合理的數值', !bad.size, [...bad]); ok('放開後動作都會結束', !stuck, stuck);
const h = Math.max(1, Math.floor(mem.length / 2)), avg = (l, k) => l.reduce((a, m) => a + m[k], 0) / Math.max(1, l.length), A = mem.slice(0, h), B = mem.slice(h); ok('幾何、貼圖、物件數沒有越來越多', mem.length < 3 || (avg(B, 0) < avg(A, 0) + 70 && avg(B, 1) < avg(A, 1) + 25 && avg(B, 2) < avg(A, 2) * 1.35 + 60), mem); await end(g);
