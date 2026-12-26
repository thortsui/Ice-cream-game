// 轉視角的測試：量「鏡頭」本身順不順。照真手機的方式模擬觸控（自己的時脈、不等間隔、座標取整、雜訊、晚到），走遊戲自己的主迴圈
// 用法：node tests/look.mjs [a|b|c]　a＝各種觸控與畫面頻率、快中慢　b＝起步、停住、放手、來回　c＝真的播放，轉一圈的最長一格（單獨跑）　WEBKIT=1　（ROOT=舊版資料夾 可量舊版）
import { open } from './serve.mjs'; import { ok, end } from './play.mjs';
const part = process.argv[2] || 'a', g = await open({ webkit: !!process.env.WEBKIT, ctx: { viewport: { width: 390, height: 844 }, deviceScaleFactor: part === 'c' ? 2 : 1 }, init: part === 'c' ? undefined : () => { window.RAF = null; window.requestAnimationFrame = f => { window.RAF = f; return 1; }; } });
await g.p.waitForFunction(p => document.getElementById('load').classList.contains('off') && (p === 'c' || window.RAF), part, { timeout: 90000, polling: 200 });
if (part !== 'c') await g.p.evaluate(() => {
  const G = __game, q = G.game, X = window.X = {}, D2 = 180 / Math.PI; G.begin({ all: true }); q.spawning = false; G.renderer().render = () => { }; let T = 5000, seed = 1; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const send = (type, id, x, y, t) => { const e = new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch' }); Object.defineProperty(e, 'timeStamp', { value: Math.round(t) }); (type === 'pointerdown' ? G.renderer().domElement : window).dispatchEvent(e); };
  const gap = r => r === '亂跳' ? [8.333, 16.667, 16.667, 25, 33.333][Math.floor(rnd() * 5)] : 1000 / r, frame = ms => { T += ms; const f = window.RAF; window.RAF = null; f(Math.round(T)); };
  /** path(秒)＝手指真正的位置（px）。回傳每格：時間、鏡頭換算回手指的 px */
  X.play = o => {
    seed = o.seed || 11; G.at(0, -6, 0, 1.2, -9); q.pitch = q.sp = -.1; for (let i = 0; i < 60; i++) frame(gap(o.fps)); const t0 = T + 3 + rnd() * 9, s = G.CFG.sens[G.sens()], Y0 = q.yaw, out = [], cnt = []; let nt = t0, dn = false, up = false; const Q = [], qz = o.q || 1 / 3, N = o.noise ?? .3, hz = o.hz || 60, R = v => Math.round(v / qz) * qz;
    const total = (o.sec + (o.tail ?? .5)) * 1000; while (T < t0 + total) {
      const ms = gap(o.fps), next = T + ms; while (nt <= next) { const t = (nt - t0) / 1000; if (t <= o.sec) Q.push({ t: nt, at: nt + 2 + rnd() * (o.late ?? 6), p: o.path(t) }); else if (!up) { up = true; Q.push({ t: nt, at: nt + 8.1, up: true }); } nt += 1000 / hz * (1 + (rnd() - .5) * (o.uneven ?? .3)); }
      Q.sort((a, b) => a.at - b.at); let n = 0; while (Q.length && Q[0].at <= next) { const e = Q.shift(); if (e.up) { send('pointerup', 2, 0, 0, e.t); continue; } const x = 195 + R(e.p + (rnd() - .5) * 2 * N), y = 380 + R((rnd() - .5) * 2 * N); if (!dn) { dn = true; send('pointerdown', 2, x, y, e.t); } else { send('pointermove', 2, x, y, e.t); n++; } }
      frame(ms); cnt.push(n); out.push({ t: (T - t0) / 1000, x: (Y0 - q.yaw) * D2 / s });
    } return { out, cnt };
  };
  /** 每格和附近五格的平滑曲線差多少，換算成畫面中央的 px（手指 1 px 在畫面上約 5 px） */
  X.rough = (o, a, b) => { const k = G.CFG.sens[G.sens()] / D2 * innerHeight / 2 / Math.tan(G.cam.fov / 2 / D2), w = o.filter(p => p.t >= a && p.t <= b), e = []; for (let i = 2; i < w.length - 2; i++) { const S = [0, 0, 0, 0, 0], Y = [0, 0, 0]; for (let j = -2; j < 3; j++) { const u = (w[i + j].t - w[i].t) * 60, v = w[i + j].x - w[i].x; let p = 1; for (let m = 0; m < 5; m++) { S[m] += p; if (m < 3) Y[m] += p * v; p *= u; } } const det = S[0] * (S[2] * S[4] - S[3] * S[3]) - S[1] * (S[1] * S[4] - S[3] * S[2]) + S[2] * (S[1] * S[3] - S[2] * S[2]); e.push(k * (Y[0] * (S[2] * S[4] - S[3] * S[3]) - S[1] * (Y[1] * S[4] - S[3] * Y[2]) + S[2] * (Y[1] * S[3] - S[2] * Y[2])) / det); } return Math.sqrt(e.reduce((x, y) => x + y * y, 0) / e.length); };
  /** 逐格角速度的變異（標準差÷平均） */
  X.vary = (o, a, b) => { const w = o.filter(p => p.t >= a && p.t <= b), v = []; for (let i = 1; i < w.length; i++) v.push((w[i].x - w[i - 1].x) / (w[i].t - w[i - 1].t)); const m = v.reduce((x, y) => x + y, 0) / v.length; return Math.sqrt(v.reduce((x, y) => x + (y - m) ** 2, 0) / v.length) / Math.abs(m); };
});
const f = (v, n = 2) => +v.toFixed(n);
if (part === 'a') {
  // 亂跳時每格時間本身就取整到 1 毫秒，快速轉動時 1 毫秒＝2.8 px，所以標準放寬；30 格的一格是兩倍時間，也放寬
  for (const [name, v] of [['快', 600], ['中', 160], ['慢', 24]]) for (const [hz, fps] of [[60, 60], [60, 120], [120, 60], [120, 120], [60, 30], [120, 30], [60, '亂跳']]) {
    const r = await g.p.evaluate(({ v, hz, fps }) => { const sec = 1.6, R = []; for (const [seed, q] of [[3, 1 / 3], [8, 1]]) { const { out, cnt } = X.play({ seed, q, hz, fps, sec, path: t => v * t }), w = out.filter(p => p.t > .5 && p.t < 1.5), last = out.at(-1).x; R.push({ rough: X.rough(out, .5, 1.5), vary: X.vary(out, .5, 1.5), lag: w.reduce((a, p) => a + (v * p.t - p.x), 0) / w.length / v * 1000, err: last - v * sec, n: [0, 1, 2].map(k => cnt.filter(c => Math.min(2, c) === k).length) }); } const m = k => Math.max(...R.map(r => Math.abs(r[k]))); return { rough: m('rough'), vary: m('vary'), lag: R[0].lag, err: m('err'), n: R[0].n }; }, { v, hz, fps });
    const lim = { 快: [1.6, .13], 中: [.8, .16], 慢: [.45, .45] }[name]; ok(`${name}速　觸控 ${hz}　畫面 ${fps}`, r.rough < lim[0] * (fps === '亂跳' ? 2 : fps === 30 ? 1.5 : 1) && r.vary < lim[1] * (fps === '亂跳' ? 1.3 : 1) && (name === '慢' || r.lag < (fps === '亂跳' ? 50 : 42)) && r.err < v / 45 + 2.2, `抖動 ${f(r.rough)} px　角速度變異 ${f(r.vary * 100, 0)}%　延遲 ${f(r.lag, 0)} ms　總量差 ${f(r.err)} px　每格觸控 0/1/2 次 ${r.n}`);
  }
} else if (part === 'b') {
  for (const fps of [60, 120, 30]) {
    const r = await g.p.evaluate(fps => { const o = {}; { const { out } = X.play({ fps, sec: .5, tail: .8, path: t => 500 * t }), e = out.at(-1).x; o.放手 = [Math.max(...out.map(p => p.x)) - e, (out.find(p => p.x > e - .3).t - .5) * 1000, e - 250, out.filter(p => p.t > .75).reduce((a, p) => Math.max(a, Math.abs(p.x - e)), 0)]; }
      { const { out } = X.play({ fps, sec: 1.6, path: t => t < .5 ? 400 * t : 200 }), a = out.filter(p => p.t > .85 && p.t < 1.55).map(p => p.x); o.停住 = [Math.max(...a) - Math.min(...a), Math.max(...out.filter(p => p.t < .8).map(p => p.x)) - 200]; } { const { out } = X.play({ fps, sec: 1.5, path: () => 0 }); o.按著 = Math.max(...out.map(p => Math.abs(p.x))); }
      { const { out } = X.play({ fps, sec: 2, tail: .1, noise: .2, path: t => 80 * Math.sin(t * 7) }); o.來回 = X.rough(out, .3, 1.9); } { const { out } = X.play({ fps, sec: 3, noise: .1, path: t => 8 * t }), w = out.filter(p => p.t > .8 && p.t < 2.9), d = []; for (const p of w) { const q = w.find(k => k.t >= p.t + .2); if (q) d.push(q.x - p.x); } o.極慢 = [Math.min(...d), Math.max(...d), X.rough(out, .8, 2.9), out.at(-1).x - 24]; } return o; }, fps), F = a => [].concat(a).map(v => f(v, 2)).join(' / ');
    ok(`${fps} 格　放手：不過衝、0.12 秒內停、總量正確、之後不漂移`, r.放手[0] < .35 && r.放手[1] < 120 && Math.abs(r.放手[2]) < 10 && r.放手[3] < .02, F(r.放手)); ok(`${fps} 格　滑到一半停住：停住後不動、不過衝`, r.停住[0] < .5 && r.停住[1] < .8, F(r.停住)); ok(`${fps} 格　手指按著不動`, r.按著 < .1, F(r.按著)); ok(`${fps} 格　來回滑`, r.來回 < (fps === 30 ? 2.6 : .8), F(r.來回)); ok(`${fps} 格　很慢地轉（每秒 8 px）不會走走停停`, r.極慢[0] > .9 && r.極慢[1] < 2.3 && r.極慢[2] < .35 && Math.abs(r.極慢[3]) < 1.3, F(r.極慢));
  }
} else {
  await g.p.evaluate(() => __game.begin({ all: true })); const run = (n, locked) => g.p.evaluate(async ([n, locked]) => { const G = __game, q = G.game; if (locked) G.begin({ cash: 0 }); q.spawning = false; G.at(0, .2, 0, 1.2, -4); await new Promise(r => setTimeout(r, 900)); const y0 = q.yaw, L = [], m0 = { ...G.renderer().info.memory, p: G.renderer().info.programs.length }; let t0 = 0, last = 0; await new Promise(done => { const f = t => { if (!t0) t0 = last = t; else L.push(t - last); last = t; const s = (t - t0) / 1000; q.yaw = y0 - s * 1.6; if (s < 4.2) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); }); const s = L.slice().sort((a, b) => a - b), mid = s[s.length >> 1], i = G.renderer().info; return { 圈: n, 格數: L.length, 中位: +mid.toFixed(1), 最長: +s.at(-1).toFixed(1), 超過一格半: L.filter(x => x > mid * 1.5).length, 轉的時候新增: [i.programs.length - m0.p, i.memory.textures - m0.textures, i.memory.geometries - m0.geometries] }; }, [n, locked]);
  // 開店後馬上轉第一圈
  const a = await run(1), b = await run(2), c = await run('剪影', true); for (const r of [a, b, c]) console.log('　' + JSON.stringify(r)); ok('第一次轉一整圈：沒有新的著色器、貼圖、幾何要上傳', [a, b, c].every(r => r.轉的時候新增[0] === 0 && r.轉的時候新增[1] === 0 && r.轉的時候新增[2] <= 5)); ok('最長一格不超過 50 毫秒', a.最長 < 50 && c.最長 < 50, [a.最長, c.最長]);
}
await end(g);
