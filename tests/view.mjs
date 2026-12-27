// 轉視角順不順（真的播放、店裡 8 位客人）：手指用固定速度一直轉，量每格時間、每格轉多少、每格花在哪裡
// 用法：node tests/view.mjs [pc|phone|phone4] [px/秒=420] [秒=8]　pc＝滑鼠 1280×720　phone＝觸控 390×844　phone4＝再把 CPU 放慢 4 倍　（ROOT=舊版資料夾；要單獨跑）　RAW=檔案 存逐格資料
import fs from 'fs'; import { start, ok, end } from './play.mjs'; import { LIB } from './perfscan.mjs';
const kind = process.argv[2] || 'pc', v = +process.argv[3] || 420, sec = +process.argv[4] || 8, pc = kind === 'pc';
const g = await start({ seed: 5, begin: { all: true }, ctx: pc ? { viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: +process.env.DPR || 1.25 } }); await g.ev(LIB);
await g.ev(async () => { await PX.fill(); PX.cone(); __game.at(0, -.4, 0, 1.2, -4); }); if (kind === 'phone4') await g.cpu(4);
await g.ev(([v, sec, touch]) => new Promise(done => {
  const G = __game, q = G.game, el = G.renderer().domElement, D = 180 / Math.PI, L = window.VL = [], send = (type, x, t) => { const e = new PointerEvent(type, { pointerId: 3, clientX: x, clientY: 300, bubbles: true, cancelable: true, pointerType: touch ? 'touch' : 'mouse' }); Object.defineProperty(e, 'timeStamp', { value: t }); (type === 'pointerdown' ? el : window).dispatchEvent(e); };
  const R = G.renderer(), r0 = R.render, hz = touch ? 60 : 125, now = () => performance.now(); let rt = 0; R.render = function (...a) { const t = now(); r0.apply(R, a); rt += now() - t; }; const i = R.info;
  let t0 = 0, n = 0, last = 0, y0 = 0, a = 0, end = 0; const W = G.swipe, f0 = W.frame, wait = now() + 1500; W.frame = function (c, dt) { // 遊戲每格算「轉多少」之前：補上這段時間手指該有的點
    const t = document.timeline.currentTime; a = now(); rt = 0; if (end) return f0.call(W, c, dt); if (!t0) { if (a > wait) { t0 = last = t; y0 = q.yaw; send('pointerdown', 100, t); n = 1; } return f0.call(W, c, dt); }
    while (t0 + n * 1000 / hz < t - 1) { send('pointermove', Math.round(100 + v * n / hz), t0 + n * 1000 / hz); n++; } L.push({ t: t - t0, d: t - last, p: i.programs.length, x: i.memory.textures, m: i.memory.geometries }); last = t; if (t - t0 > sec * 1000) { end = 1; send('pointerup', 0, t); done(); } return f0.call(W, c, dt);
  }; window.DBG = (raw, d) => { const o = L.at(-1); if (o && !end) { o.js = now() - a; o.r = rt; o.y = (y0 - q.yaw) * D; o.sim = d * 1000; } }; G.pause(false);
}), [v, sec, !pc]);
const s = await g.ev(([v, sec]) => {
  const L = VL.filter(o => o.t > 700 && o.y != null && o.js != null), k = __game.CFG.sens[__game.sens()], S = a => a.slice().sort((x, y) => x - y), P = (a, p) => +S(a)[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(2), d = L.map(o => o.d), mid = P(d, .5); let w = []; for (let i = 1; i < L.length; i++) w.push((L[i].y - L[i - 1].y) / (L[i].d) * 1000 / (v * k)); const m = w.reduce((a, b) => a + b, 0) / w.length, sd = Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / w.length), lag = L.map(o => o.t - o.y / (v * k) * 1000), dl = []; for (let i = 1; i < lag.length; i++) dl.push(Math.abs(lag[i] - lag[i - 1]));
  const half = [0, 1].map(e => P(L.filter((o, i) => i % 2 === e).map(o => o.js), .5));
  return { 格數: L.length, FPS: +(1000 * d.length / d.reduce((a, b) => a + b, 0)).toFixed(1), 每格中位: mid, p95: P(d, .95), 最長: P(d, 1), 掉格: d.filter(x => x > mid * 1.5).length, 轉速變異百分比: +(sd * 100).toFixed(1), 轉速平均: +m.toFixed(3), 落後ms: [P(lag, .02), P(lag, .5), P(lag, .98)], 相鄰兩格落後差p95: P(dl, .95), 主執行緒中位: P(L.map(o => o.js), .5), 主執行緒p95: P(L.map(o => o.js), .95), 主執行緒最長: P(L.map(o => o.js), 1), 奇偶格: half, 畫面部分中位: P(L.map(o => o.r), .5), 轉時新增: [L.at(-1).p - L[0].p, L.at(-1).x - L[0].x, L.at(-1).m - L[0].m], 像素比: __game.ratio(), 客人: __game.game.customers.length };
}, [v, sec]); if (process.env.RAW) fs.writeFileSync(process.env.RAW, JSON.stringify(await g.ev(() => VL)));
console.log(kind, process.env.ROOT || '這版', JSON.stringify(s)); await end(g);
