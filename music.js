// 背景音樂：全部用程式合成，不下載音檔。開店時先算好兩段循環（平常、緊張），之後只播放，不佔用畫面的時間。
// 節奏與樂句長短參考使用者哼的錄音（約 129 BPM，三句：6 音、9 音、7 音），旋律、和弦、編曲都是新寫的。不依賴 3D，測試可以直接在 Node 裡算。

/* ---------- 可調整的數值 ---------- */
export const BGM = { sr: 24000, step: 2790, key: 3, vol: .3, fade: .7, slice: 5 }; // step：一個十六分音符幾個取樣（＝129.03 BPM）；key：全部升幾個半音；vol：總音量（音效的最大聲約 .5）；slice：每次最多算幾毫秒
/** 三句的節奏（第幾個十六分音符）：第一句、第二句（兩個弱起音）、第三句 */
export const RHYTHM = { a: [0, 4, 6, 8, 10, 14], up: [12, 13], b: [0, 3, 6, 8, 10, 12, 14], c: [0, 3, 6, 8, 9, 14] };
/* ---------- 旋律（MIDI 音高，C 大調寫好再整體移調）：每 4 小節一組 [第一句, 弱起, 第二句, 第三句] ---------- */
const TUNE = {
  A: [[[81, 76, 77, 79, 84, 83], [79, 81], [84, 81, 77, 76, 77, 81, 79], [74, 79, 83, 81, 79, 76]], [[81, 76, 77, 79, 84, 86], [84, 83], [81, 77, 81, 83, 84, 83, 79], [76, 79, 83, 84, 86, 84]]],
  B: [[[88, 86, 84, 79, 81, 78], [81, 83], [84, 81, 76, 79, 81, 84, 88], [86, 83, 79, 81, 83, 79]], [[83, 79, 76, 79, 83, 84], [88, 86], [84, 81, 77, 81, 84, 86, 89], [86, 83, 86, 84, 83, 79]]],
  T: [[[72, 75, 74, 72, 79, 77], [75, 74], [72, 68, 72, 75, 74, 72, 71], [67, 71, 74, 77, 75, 74]], [[79, 75, 77, 79, 84, 80], [79, 77], [77, 80, 77, 75, 74, 72, 75], [74, 71, 74, 77, 80, 79]]],
};
const CHORD = {
  A: [[53, [57, 60, 64, 67]], [52, [55, 59, 62, 67]], [50, [57, 60, 65, 69]], [43, [59, 62, 65, 69]], [53, [57, 60, 64, 67]], [52, [55, 59, 62, 67]], [50, [57, 60, 65, 71]], [48, [55, 59, 64, 67]]],
  B: [[45, [57, 60, 64, 67]], [50, [54, 60, 64, 69]], [53, [57, 60, 64, 67]], [43, [59, 62, 65, 69]], [52, [55, 59, 62, 67]], [45, [55, 60, 64, 69]], [50, [57, 60, 65, 69]], [43, [59, 62, 65, 71]]],
  T: [[48, [55, 60, 63]], [44, [56, 60, 63]], [41, [56, 60, 65]], [43, [55, 59, 65]], [48, [55, 60, 63]], [44, [56, 60, 63]], [50, [56, 60, 65]], [43, [56, 59, 65]]],
};
/** 編曲：回傳 { bars, notes: [樂器, 第幾步, 音高, 長度（步）, 力度, 左右] } */
export function compose(kind = 'calm') {
  const n = [], add = (i, s, p, l, v, pan = 0) => n.push([i, s, p, l, v, pan]);
  const lead = (i, bar, [a, up, b, c], v, oct = 0) => { const put = (k, r, l) => r.forEach((s, j) => add(i, (bar + k) * 16 + s, l[j] + oct, 4, v * (s % 8 ? .82 : 1) * (j === r.length - 1 ? .92 : 1), .12)); put(0, RHYTHM.a, a); put(1, RHYTHM.up, up); put(2, RHYTHM.b, b); put(3, RHYTHM.c, c); };
  if (kind === 'tense') { // 緊張版：小調、低音連續八分音符、滴答聲，16 小節，速度相同，可以直接對拍切換
    for (let r = 0; r < 2; r++) for (let b = 0; b < 8; b++) {
      const at = (r * 8 + b) * 16, [low, ch] = CHORD.T[b]; for (let s = 0; s < 16; s += 2) add('bass', at + s, low - 12 + (s === 6 || s === 14 ? 12 : 0), 1.6, s % 8 ? .62 : .9); for (const p of ch) { add('pad', at, p, 16, .5, (p % 5 - 2) * .2); add('keys', at + 3, p + 12, 1.4, .3, -.25); add('keys', at + 11, p + 12, 1.4, .26, .25); }
      for (let s = 0; s < 16; s += 4) { add('tick', at + s, s % 8 ? 84 : 91, 1, .55, s % 8 ? .3 : -.3); add('shaker', at + s + 2, 0, 1, .7, .2); } add('kick', at, 0, 1, .9); add('kick', at + 6, 0, 1, .6); add('kick', at + 8, 0, 1, .8); add('clap', at + 4, 0, 1, .6); add('clap', at + 12, 0, 1, .7);
      if (r) for (const s of [0, 2, 8, 10]) add('bell', at + s + 1, ch[s % 8 ? 2 : 1] + 24, 1, .2, -.35);
    } for (const r of [0, 8]) { lead('bell', r, TUNE.T[0], .7); lead('bell', r + 4, TUNE.T[1], .74); } return { bars: 16, notes: n };
  }
  const form = ['A', 'A', 'B', 'A']; form.forEach((f, k) => { // A 主題、A 加伴奏、B 換和弦、A 全部一起
    const o = k * 8; TUNE[f].forEach((t, j) => { lead('bell', o + j * 4, t, k === 2 ? .8 : .88); if (k === 2) lead('keys', o + j * 4, t, .34, -12); });
    CHORD[f].forEach(([low, ch], b) => {
      const at = (o + b) * 16, last = b === 7; ch.forEach((p, i) => { add('pad', at, p, 16, k ? .42 : .34, (i - 1.5) * .24); add('keys', at, p, 5, .34, (i - 1.5) * .2); add('keys', at + 6, p, 3, .26, (i - 1.5) * .2); if (b % 2) add('keys', at + 11, p, 3, .24, (i - 1.5) * .2); });
      const up = low < 46 ? 12 : 0; for (const [s, d, v] of [[0, 0, .9], [6, 12, .6], [8, 0, .74], [14, 7, .55]]) add('bass', at + s, low - 12 + up + d, s === 0 ? 5 : 2, v);
      if (k) { for (let s = 0; s < 16; s += 2) add('shaker', at + s, 0, 1, s % 4 ? .8 : .38, .22); add('kick', at, 0, 1, .7); add('kick', at + 8, 0, 1, .55); add('clap', at + 4, 0, 1, .5); add('clap', at + 12, 0, 1, .55); } else for (let s = 2; s < 16; s += 4) add('shaker', at + s, 0, 1, .6, .22);
      if (k === 1 || k === 3) [2, 5, 9, 11].forEach((s, i) => add('drop', at + s, ch[(i + b) % ch.length] + 24, 2, .24, i % 2 ? .55 : -.55)); // 第二次起加輕輕的琶音
      if (last && k < 3) [12, 13, 14, 15].forEach((s, i) => add('drop', at + s, ch[i] + 12, 2, .3, -.4 + i * .27));
    });
  }); return { bars: 32, notes: n };
}

/* ---------- 樂器：每個音高只算一次，之後重複疊上去 ---------- */
const TAU = Math.PI * 2, hz = p => 440 * 2 ** ((p - 69) / 12);
function voice(i, p, len, sr) {
  const lenS = len * BGM.step / sr, f = hz(p + BGM.key), make = (sec, fn) => { const N = Math.ceil(sec * sr), a = new Float32Array(N), tail = Math.min(N, sr * .03); for (let k = 0; k < N; k++) a[k] = fn(k / sr); for (let k = 0; k < tail; k++) a[N - 1 - k] *= k / tail; return a; };
  /** 泛音：[倍數, 大小, 幾秒衰減到 1/e]；超過可表示的頻率就省略，才不會有雜音 */
  const bell = (L, sec) => { const q = L.filter(l => f * l[0] < sr * .45); return make(sec, t => { let s = 0; for (const [m, a, d] of q) s += a * Math.exp(-t / d) * Math.sin(TAU * f * m * t); return s * Math.min(1, t / .002); }); };
  if (i === 'bell') return bell([[1, .62, .42], [2, .1, .3], [4, .2, .13], [6.7, .07, .05], [10.1, .035, .02]], 1.7); // 清亮的電子鐘琴
  if (i === 'drop') return bell([[1, .6, .2], [3, .1, .08], [4, .1, .05]], .8);
  if (i === 'keys') { const r = .09; return make(lenS + r * 3, t => (Math.sin(TAU * f * t) * .55 + Math.sin(TAU * f * 2 * t) * .13 * Math.exp(-t / .25) + Math.sin(TAU * f * 3 * t) * .05 * Math.exp(-t / .12)) * Math.min(1, t / .006) * Math.exp(-t / .7) * (t > lenS ? Math.exp(-(t - lenS) / r) : 1)); }
  if (i === 'pad') { const r = .22; return make(lenS + r * 3, t => (Math.sin(TAU * f * 1.0015 * t) + Math.sin(TAU * f * .9985 * t) + .16 * Math.sin(TAU * f * 2 * t)) * .22 * Math.min(1, t / .16) * (t > lenS ? Math.exp(-(t - lenS) / r) : 1)); }
  if (i === 'bass') { const r = .05; return make(lenS + r * 4, t => (Math.sin(TAU * f * t) * .6 + Math.sin(TAU * f * 2 * t) * .22 * Math.exp(-t / .22) + Math.sin(TAU * f * 3 * t) * .1 * Math.exp(-t / .1)) * Math.min(1, t / .005) * Math.exp(-t / .6) * (t > lenS ? Math.exp(-(t - lenS) / r) : 1)); }
  if (i === 'tick') return bell([[1, .5, .035], [2.6, .25, .02]], .2);
  let s = 1234 + i.length * 77, lp = 0, hp = 0; const nz = () => { s = (s * 16807) % 2147483647; return s / 1073741824 - 1; };
  if (i === 'kick') return make(.24, t => Math.sin(TAU * (48 * t + 2.6 * (1 - Math.exp(-t / .028)))) * .7 * Math.exp(-t / .075) * Math.min(1, t / .002));
  if (i === 'shaker') return make(.07, t => { const x = nz(); hp = .55 * (hp + x - lp); lp = x; return hp * .3 * Math.min(1, t / .006) * Math.exp(-t / .017); });
  return make(.13, t => { const x = nz(); lp += (x - lp) * .5; hp += (lp - hp) * .12; return (lp - hp) * .4 * Math.min(1, t / .002) * Math.exp(-t / .032); }); // clap：很輕的拍手
}
const LEVEL = { bell: .3, drop: .22, keys: .19, pad: .15, bass: .34, kick: .42, shaker: .2, clap: .26, tick: .24 };
/** 一點一點算，每個音回到呼叫端一次；尾音繞回開頭，所以循環的接縫聽不出來。最後的值是 [左, 右] */
export function* bake(kind = 'calm') {
  const { bars, notes } = compose(kind), N = bars * 16 * BGM.step, L = new Float32Array(N), R = new Float32Array(N), bank = {};
  for (const [i, s, p, l, v, pan] of notes) { const k = i + p + '_' + l; if (!bank[k]) { bank[k] = voice(i, p, l, BGM.sr); yield 0; } const a = bank[k], g = LEVEL[i] * v, gl = g * Math.cos((pan + 1) * Math.PI / 4), gr = g * Math.sin((pan + 1) * Math.PI / 4); let o = Math.round(s * BGM.step) % N; for (let n = 0; n < a.length; n++) { L[o] += a[n] * gl; R[o] += a[n] * gr; if (++o === N) o = 0; } yield 0; }
  return [L, R];
}
export function bakeNow(kind) { const g = bake(kind); for (; ;) { const r = g.next(); if (r.done) return r.value; } }

/* ---------- 播放 ---------- */
const KEY = 'iceMusic';
export class Music {
  /** ctx()：和音效共用的聲音裝置，第一次觸控之後才會有 */
  constructor(ctx) { this.ctx = ctx; this.on = true; try { this.on = localStorage.getItem(KEY) !== '0'; } catch { } this.pcm = {}; this.mood = 'calm'; this.work = null; }
  /** 交給背景執行緒算，畫面完全不受影響；不支援或太久沒回應就照舊趁空檔算 */
  aside() { return new Promise((done, no) => { const w = new Worker(import.meta.url, { type: 'module' }), end = f => { clearTimeout(t); w.terminate(); f(); }, t = setTimeout(() => end(no), 20000); w.onerror = () => end(no); w.onmessage = e => { this.pcm[e.data.k] = e.data.r; if (this.pcm.calm && this.pcm.tense) end(done); }; w.postMessage('bake'); }); }
  /** 把兩段音樂算好；在主執行緒算時每次只算幾毫秒 */
  prepare(busy = () => false) { if (this.work) return this.work; return this.work = (async () => { try { await this.aside(); } catch { } for (const k of ['calm', 'tense']) { if (this.pcm[k]) continue; const g = bake(k); for (let r; ;) { const t = performance.now(); while (!(r = g.next()).done && performance.now() - t < BGM.slice); if (r.done) { this.pcm[k] = r.value; break; } await new Promise(f => setTimeout(f, busy() ? 40 : 10)); } } this.sync(); })(); }
  /** 依目前的狀態開始、停止或切換；隨時可以呼叫 */
  sync() {
    const ac = this.ctx(); if (!ac || !this.pcm.tense) return; if (!this.bus) this.build(ac); const t = ac.currentTime, want = this.on ? BGM.vol : 0, set = (g, v, s) => { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + s); };
    if (want !== this.want) { this.want = want; set(this.bus.gain, want, .25); } if (this.mood !== this.now) { this.now = this.mood; for (const k in this.g) set(this.g[k].gain, k === this.mood ? 1 : 0, BGM.fade); }
  }
  /** 有人被打中的瞬間小聲一下，讓「咚」更清楚 */
  duck() { const ac = this.ctx(); if (!ac || !this.bus || !this.on) return; const g = this.bus.gain, t = ac.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(BGM.vol * .35, t + .025); g.setValueAtTime(BGM.vol * .35, t + .12); g.linearRampToValueAtTime(BGM.vol, t + .5); }
  build(ac) { this.bus = ac.createGain(); this.bus.gain.value = 0; this.bus.connect(ac.destination); this.g = {}; this.src = {}; const at = ac.currentTime + .06; for (const k of ['calm', 'tense']) { const [L, R] = this.pcm[k], b = ac.createBuffer(2, L.length, BGM.sr), s = ac.createBufferSource(), g = ac.createGain(); b.getChannelData(0).set(L); b.getChannelData(1).set(R); g.gain.value = k === this.mood ? 1 : 0; s.buffer = b; s.loop = true; s.connect(g).connect(this.bus); s.start(at); this.g[k] = g; this.src[k] = s; } this.now = this.mood; this.pcm = { calm: true, tense: true }; } // 兩段同時開始，隨時都對得上拍子
  /** 黑道在場時換成緊張版 */
  tense(v) { const m = v ? 'tense' : 'calm'; if (m === this.mood) return; this.mood = m; this.sync(); }
  toggle() { this.on = !this.on; try { localStorage.setItem(KEY, this.on ? '1' : '0'); } catch { } this.sync(); return this.on; }
  /** 切到背景就暫停聲音，回來再繼續；手機不准自動繼續時，下一次觸控會恢復 */
  hush(hidden) { const ac = this.ctx(); if (!ac) return; try { const p = hidden ? ac.suspend() : ac.resume(); p && p.catch && p.catch(() => { }); } catch { } }
}
/* 這個檔在背景執行緒裡被打開時，只負責算音樂 */
if (typeof document === 'undefined' && typeof postMessage === 'function' && typeof self !== 'undefined') self.onmessage = e => { if (e.data === 'bake') for (const k of ['calm', 'tense']) { const r = bakeNow(k); postMessage({ k, r }, r.map(a => a.buffer)); } };
