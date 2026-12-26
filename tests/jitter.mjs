// 走路抖動測試：真的觸控搖桿＋滑動視角，逐格記錄鏡頭、手、疊高的冰、客人的位置，量「和平滑曲線差多少」
// 用法：node tests/jitter.mjs [a|b|c|d]　a＝空地走路與轉視角　b＝貼牆、櫃檯、桌椅、客人　c＝客人自己走路　d＝真的一格一格畫、計時誤差　（ROOT=舊版資料夾 可量舊版）
import { start, ok, end } from './play.mjs';
const part = process.argv[2] || 'abcd', only = process.env.ONLY, g = await start({ seed: 11 }), D = Math.PI / 180;
let rs = 5; const rnd = () => (rs = rs * 16807 % 2147483647) / 2147483647;
const RATES = { '60': () => 1 / 60, '30': () => 1 / 30, '120': () => 1 / 120, '亂跳': () => .012 + rnd() * .033 };
/** 和前後時間內的二次曲線比，差多少；half 是前後各幾秒（0＝前後各 2 格） */
function rough(t, v, half) {
  const out = []; for (let i = 2; i < t.length - 2; i++) {
    let a = i - 2, b = i + 2; if (half) { if (t[i] - half < t[0] || t[i] + half > t.at(-1)) continue; while (a > 0 && t[a - 1] >= t[i] - half) a--; while (b < t.length - 1 && t[b + 1] <= t[i] + half) b++; }
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, y0 = 0, y1 = 0, y2 = 0; for (let j = a; j <= b; j++) { const x = t[j] - t[i], q = x * x, y = v[j] - v[i]; s0++; s1 += x; s2 += q; s3 += q * x; s4 += q * q; y0 += y; y1 += y * x; y2 += y * q; }
    const det = s0 * (s2 * s4 - s3 * s3) - s1 * (s1 * s4 - s3 * s2) + s2 * (s1 * s3 - s2 * s2), c = (y0 * (s2 * s4 - s3 * s3) - s1 * (y1 * s4 - s3 * y2) + s2 * (y1 * s3 - s2 * y2)) / det; out.push(Math.abs(c));
  } return out;
}
const rms = a => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / Math.max(1, a.length));
const vec = (t, L, half) => { const r = [0, 1, 2].map(k => rough(t, L.map(p => p[k]), half)); return r[0].map((_, i) => Math.hypot(r[0][i], r[1][i], r[2][i]) * 1000); };
const span = L => Math.hypot(...[0, 1, 2].map(k => Math.max(...L.map(p => p[k])) - Math.min(...L.map(p => p[k])))) * 1000;
/** 走一段：at 起點、看向；stick 搖桿方向；look(t) 每秒轉幾度；skip 前面不算的秒數 */
export async function run({ at, stick, look, sec = 3, rate = '60', skip = .5, before }) {
  await g.at(...at); if (before) await g.ev(before); await g.fast(.6); const [sx, sy] = await g.box('#stick'), t = [], F = []; let T = 0, lx = 330, ly = 300;
  if (stick) await g.down(1, sx + stick[0] * 44, sy - stick[1] * 44); if (look) await g.down(2, lx, ly);
  while (T < sec) {
    const dt = RATES[rate](); T += dt;
    if (look) { const [yaw, pitch] = look(T); lx += yaw * dt / .5; ly += pitch * dt / .36; await g.move(2, lx, ly); if (lx < 40 || lx > 370) { await g.up(2); lx = lx < 40 ? 340 : 60; await g.down(2, lx, ly); } }
    F.push(await g.ev(dt => { __game.fast(dt, dt); const { cam, game: G } = __game, inv = cam.matrixWorldInverse.copy(cam.matrixWorld).invert(), a = v => [v.x, v.y, v.z]; const h = G.hold, v = cam.position.clone(), arms = __game.arms; return { cam: a(cam.position), yaw: G.yaw, pitch: G.pitch, hold: h ? a(v.copy(h.root.position).applyMatrix4(inv)) : null, bend: h ? [h.bend.value.x, h.bend.value.y, 0] : null, cust: G.customers.map(c => [c.pos.x, c.pos.y, c.pos.z, c.yaw, c.speed]) }; }, dt)); t.push(T);
  }
  if (stick) await g.up(1); if (look) await g.up(2); const i0 = t.findIndex(x => x > skip), tt = t.slice(i0), f = F.slice(i0), cam = f.map(x => x.cam), flat = cam.map(c => [c[0], 0, c[2]]), y = cam.map(c => [0, c[1], 0]), hold = f[0].hold && f.map(x => x.hold), r = { t: tt, f,
    鏡頭逐格: rms(vec(tt, flat)), 鏡頭路線: rms(vec(tt, flat, .15)), 上下起伏: span(y), 手逐格: hold ? rms(vec(tt, hold)) : 0, 手左右: hold ? span(hold.map(p => [p[0], 0, 0])) : 0, 手晃動: hold && !look ? span(hold) : 0, 疊高逐格: hold ? rms(vec(tt, f.map(x => x.bend))) : 0, 疊高最大: hold ? Math.max(...f.map(x => Math.hypot(...x.bend))) * 1000 : 0 };
  return r;
}
const nums = r => Object.fromEntries(Object.entries(r).filter(([, v]) => typeof v === 'number').map(([k, v]) => [k, +v.toFixed(2)]));
const S = {
  a: {
    直走: { at: [-8, -2.7, -4, 1.35, -2.7], stick: [0, 1], sec: 3.4 },
    走路加轉視角: { at: [1.2, -6, 1.2, 1.3, -9], stick: [0, 1], look: t => [100 * Math.sin(t * 2.2), 25 * Math.cos(t * 3)], sec: 3 },
    原地轉視角: { at: [0, -6, 0, 1.3, -9], look: t => [120 * Math.sin(t * 2.5), 30 * Math.cos(t * 3)], sec: 2.4 },
  },
  b: {
    貼櫃檯走到內角: { at: [-1.7, -.94, -1.7, 1.3, -3], stick: [.72, .69], sec: 3 },
    貼貨架: { at: [-9.2, -2.7, -10, 1.35, -2.7], stick: [.72, .69], sec: 3 },
    貼L型櫃檯: { at: [5.4, -2.25, 5.4, 1.35, 0], stick: [-.72, .69], sec: 2.2 },
    擠過桌椅: { at: [-4.9, -8.2, 0, 1.35, -8.45], stick: [0, 1], sec: 3 },
    擠過客人: { at: [.35, -5, .12, 1.35, -2.4], stick: [0, 1], sec: 2.4, before: () => { const G = __game.game; while (G.customers.length) { const c = G.customers.pop(); c.dispose(); } __game.spawn(); const c = G.customers[0]; c.state = 'wait'; c.pos.set(.15, 0, -3.6); } },
  },
};
const LIM = { 鏡頭逐格: .6, 鏡頭路線: 6, 上下起伏: 6, 手逐格: .5, 手左右: 15, 手晃動: 20, 疊高逐格: .5 };
if (/[ab]/.test(part)) {
  await g.use('cones'); await g.ev(() => { const h = __game.game.hold; for (const f of ['choc', 'milk', 'straw', 'choc', 'milk']) h.push({ type: 'ball', f, r: .062 }); });
  for (const p of ['a', 'b']) if (part.includes(p)) for (const n in S[p]) if (!only || n === only) for (const rate in RATES) {
    const o = nums(await run({ ...S[p][n], rate })), bad = Object.keys(LIM).filter(k => o[k] > LIM[k]); ok(`${n}　${rate}`, !bad.length, (bad.length ? '超過：' + bad.join('、') + '　' : '') + Object.entries(o).map(([k, v]) => k + ' ' + v).join('　') + ' 毫米');
  }
}
if (part.includes('c')) for (const rate in RATES) {
  await g.at(0, 0, 0, 1.3, -5); await g.ev(() => { const G = __game.game; while (G.customers.length) G.customers.pop().dispose(); __game.setSeed(3); }); const tr = new Map(); let T = 0, n = 0;
  while (T < 16) { const steps = []; for (let i = 0; i < 40; i++) steps.push(RATES[rate]()); const rec = await g.ev(({ steps, n }) => { const G = __game.game, out = []; if (n % 3 === 0) __game.spawn(); for (const d of steps) { __game.fast(d, d); out.push(G.customers.map(c => { c.uid ??= Math.random(); return [c.uid, c.pos.x, c.pos.z, c.yaw, c.state]; })); } for (const c of G.customers) if (c.state === 'wait' && c.t > 2) c.go(c.exit(), 'leave'); return out; }, { steps, n: rate === '120' ? n / 2 : n }); n++;
    rec.forEach((l, i) => { T += steps[i]; for (const [id, x, z, yaw, st] of l) { if (!tr.has(id)) tr.set(id, { t: [], p: [], y: [] }); const q = tr.get(id); let u = yaw; if (q.y.length) { const pr = q.y.at(-1)[0]; u = pr + ((yaw - pr) % 6.28319 + 9.42478) % 6.28319 - Math.PI; } q.t.push(T); q.p.push([x, 0, z]); q.y.push([u, 0, 0]); } }); }
  const fine = [], path = [], turn = [], slide = []; for (const q of tr.values()) if (q.t.length > 60) { fine.push(...vec(q.t, q.p)); path.push(...vec(q.t, q.p, .15)); turn.push(...vec(q.t, q.y).map(x => x / 1000 / D)); for (let i = 1; i < q.t.length; i++) { const dx = q.p[i][0] - q.p[i - 1][0], dz = q.p[i][2] - q.p[i - 1][2], v = Math.hypot(dx, dz) / (q.t[i] - q.t[i - 1]); if (v > .5) slide.push(Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - q.y[i][0]), Math.cos(Math.atan2(dx, dz) - q.y[i][0]))) / D); } }
  const o = { 位置逐格: rms(fine), 位置最大: Math.max(...fine), 路線: rms(path), 轉身逐格度: rms(turn), 側滑度: rms(slide) }; ok(`客人走路（${tr.size} 位）　${rate}`, o.位置逐格 < .5 && o.位置最大 < 8 && o.側滑度 < 16, nums(o));
}
if (part.includes('d')) { // 真的用螢幕更新來跑，遊戲自己計時
  await g.at(-8, -2.7, -4, 1.35, -2.7); await g.ev(() => { while (__game.game.customers.length) __game.game.customers.pop().dispose(); __game.pause(false); }); await g.p.waitForTimeout(2500); const [x, y] = await g.box('#stick'); await g.down(1, x, y - 44);
  const rec = await g.ev(() => new Promise(r => { const o = []; const f = t => { o.push([t, __game.cam.position.x]); o.length < 180 ? requestAnimationFrame(f) : r(o); }; requestAnimationFrame(f); })); await g.up(1); await g.ev(() => __game.pause(true));
  const t = rec.slice(40).map(a => a[0] / 1000), q = rms(rough(t, rec.slice(40).map(a => a[1]))) * 1000; ok('真的逐格畫：直走平順', q < 1, `和平滑線差 ${q.toFixed(2)} 毫米，每格 ${((t.at(-1) - t[0]) / (t.length - 1) * 1000).toFixed(1)} 毫秒`);
  const k = await g.ev(() => { if (!__game.tick) return null; const f = __game.frames().sort((a, b) => a - b), m = f[f.length >> 1], l = f.filter(x => Math.abs(x - m) < m * .25), P = l.reduce((a, x) => a + x, 0) / l.length; let a = 0, b = 0, e = 0, p = 0, n = 0; const out = []; for (let i = 0; i < 300; i++) { p += P; const raw = Math.round(p) - Math.round(p - P); const d = __game.tick(raw) * 1000; a += raw; b += d; if (i > 60) { e += (d - P) ** 2; n++; } } return { 每格誤差: Math.sqrt(e / n), 總時間差: b - a }; });
  if (k) ok('計時只準到 1 毫秒的手機，每格前進仍一致、總時間不變', k.每格誤差 < .15 && Math.abs(k.總時間差) < 20, k);
}
await end(g);
