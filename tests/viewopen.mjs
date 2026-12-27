// 開店後前 20 秒一直轉視角（CPU 放慢 4 倍、客人照常進門）：背景準備工作有沒有讓畫面頓住
// 用法：node tests/viewopen.mjs [CPU 降速=4] [次數=1]　ROOT=舊版資料夾 可比較；電腦有別的工作在跑時數字會變大，要單獨跑、新舊交錯比
import { start, ok } from './play.mjs';
const rate = +process.argv[2] || 4, runs = +process.argv[3] || 1, all = [];
for (let k = 0; k < runs; k++) {
  const g = await start({ seed: 5, begin: { all: true }, ctx: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.25 } }); await g.cpu(rate);
  const r = await g.ev(() => new Promise(done => {
    const G = __game, q = G.game, L = [], W = G.swipe, f = W.frame; let t0 = 0; q.spawning = true; G.at(0, -.4, 0, 1.2, -4); q.rough.load(); G.renderer().domElement.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 3, clientX: 100, clientY: 300, bubbles: true, pointerType: 'touch' })); W.frame = function (c, d) { const r = f.call(W, c, d); r.x += d * .42; return r; };
    window.DBG = raw => { const n = performance.now(); t0 ||= n; L.push(raw); if (n - t0 > 20000) { window.DBG = null; const s = L.slice(1).sort((a, b) => a - b), P = p => +s[Math.floor(s.length * p)].toFixed(1); done({ 格數: L.length, 中位: P(.5), p95: P(.95), p99: P(.99), 超過33毫秒: s.filter(x => x > 33.5).length, 超過50毫秒: s.filter(x => x > 50).length, 最長: +s.at(-1).toFixed(0), 頓住合計: Math.round(s.reduce((a, x) => a + Math.max(0, x - 25), 0)), 特殊客人準備好: q.rough.ready }); } }; G.pause(false);
  })); all.push(r); console.log(process.env.ROOT || '這版', JSON.stringify(r)); await g.close();
}
ok('特殊客人的模型 20 秒內準備好', all.every(r => r.特殊客人準備好));
