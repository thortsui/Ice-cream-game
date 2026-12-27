// 滑動轉視角：把觸控換成「每一格畫面」該轉多少。
// 觸控和畫面各走各的時脈，一格可能收到 0、1、2 次，直接加上去畫面就會一頓一頓。
// 這裡依觸控的時間記下手指走過的路線，每格在畫面的時間點往回看一小段取平均：速度平均、不會衝過頭、總量不變。
// 取平均的長度只在一直很慢的時候加長，而且只能慢慢變：縮得太快等於把落後的路一次補完，加速時畫面會突然衝到手指的 1.6 倍，看起來就是一頓一頓
export const SWIPE = { slop: 1, rest: 250, hold: [6, 26], win: [30, 80], fast: 100, slow: 25, grow: .04, cut: .15 };
const lim = (v, a, b) => Math.min(b, Math.max(a, v));
export class Swipe {
  constructor() { this.L = [{ t: -1e9, x: 0, y: 0 }]; this.now = 0; this.R = -1e9; this.D = 17; this.W = 30; this.gap = 16.7; this.out = { x: 0, y: 0 }; this.on = false; this.ages = []; }
  get end() { return this.L[this.L.length - 1]; }
  /** 觸控時間和畫面時間對不起來（舊瀏覽器、測試）就改用收到的時間 */
  time(t) { return Math.abs(t - this.now) < 200 ? t : this.now; }
  down(t, x, y) { this.on = true; this.still = true; this.px = this.ax = x; this.py = this.ay = y; this.at = this.time(t); this.debt = { x: 0, y: 0 }; this.last = null; }
  move(t, x, y) {
    if (!this.on) return; t = this.time(t); const e = this.end; if (this.last != null) { const g = t - this.last; if (g > 3 && g < 40) this.gap += (g - this.gap) * .1; } const prev = this.last; this.last = t;
    if (Math.hypot(x - this.ax, y - this.ay) > SWIPE.slop) { this.ax = x; this.ay = y; this.at = t; if (this.still) { this.still = false; this.debt.x += x - this.px; this.debt.y += y - this.py; this.px = x; this.py = y; } } else if (this.still || t - this.at > SWIPE.rest) { if (!this.still) { this.still = true; } return; } // 手指按著不動的細微雜訊不算
    let dx = x - this.px, dy = y - this.py; this.px = x; this.py = y; const m = Math.hypot(dx, dy), d = this.debt, k = Math.hypot(d.x, d.y); if (k > 1e-4 && m) { const p = Math.min(1, m * .15 / k); dx += d.x * p; dy += d.y * p; d.x *= 1 - p; d.y *= 1 - p; } // 起步那一點點位移慢慢補回來，不會跳
    if (t <= e.t) t = e.t + .5; if (t - e.t > this.gap * 2.2 || prev == null) this.L.push({ t: Math.max(e.t + .1, this.R, t - this.gap), x: e.x, y: e.y }); const q = this.end; this.L.push({ t: Math.max(t, q.t + .1), x: e.x + dx, y: e.y + dy });
  }
  up() { this.on = false; }
  /** 路線從 a 到 b 的平均位置（路線是折線，兩端之外視為不動） */
  mean(a, b) { const L = this.L; let x = 0, y = 0; const add = (p, q, u, v) => { const n = q.t - p.t, f = n > 0 ? ((u + v) / 2 - p.t) / n : 1, w = v - u; x += (p.x + (q.x - p.x) * f) * w; y += (p.y + (q.y - p.y) * f) * w; }; const e = this.end, s = L[0]; if (b > e.t) { const w = b - Math.max(a, e.t); x += e.x * w; y += e.y * w; } if (a < s.t) { const w = Math.min(b, s.t) - a; x += s.x * w; y += s.y * w; } for (let i = L.length - 1; i > 0; i--) { const p = L[i - 1], q = L[i], u = Math.max(a, p.t), v = Math.min(b, q.t); if (v > u) add(p, q, u, v); if (p.t < a) break; } return { x: x / (b - a), y: y / (b - a) }; }
  /** 中間重、兩頭輕的平均：手指座標取整的一格一格比較不會透出來 */
  soft(a, b) { const q = (b - a) / 4, m = { x: 0, y: 0 }; for (let i = 0; i < 4; i++) { const p = this.mean(a + q * i, a + q * (i + 1)), w = i % 3 ? .375 : .125; m.x += p.x * w; m.y += p.y * w; } return m; }
  /** 這一格要轉多少（手指的 px）。now＝畫面時間、dt＝離上一格多久（毫秒） */
  frame(now, dt) {
    this.now = now; const S = SWIPE, e = this.end; if (this.on && !this.still && this.last != null) { const age = now - this.last; if (age >= 0 && age < this.gap * 2 + 6) { this.ages.push(age); if (this.ages.length > 30) this.ages.shift(); } }
    const want = lim(Math.max(this.gap * .3, ...this.ages.slice(-30)), ...S.hold); this.D += lim(want - this.D, -.02 * dt, .08 * dt); this.R = Math.max(this.R, now - this.D);
    const a = this.mean(this.R - 70, this.R - 69), b = this.mean(this.R - 1, this.R), v = Math.hypot(b.x - a.x, b.y - a.y) / 69 * 1000, w = S.win[1] + (S.win[0] - S.win[1]) * lim((v - S.slow) / (S.fast - S.slow), 0, 1); this.W = e.t < this.R - 150 ? S.win[0] : this.W + lim(w - this.W, -S.cut * dt, S.grow * dt); /* 畫面停著時才能直接換 */
    const m = this.soft(this.R - this.W, this.R), dx = m.x - this.out.x, dy = m.y - this.out.y; this.out = m; while (this.L.length > 2 && this.L[1].t < this.R - 220) this.L.shift(); if (!this.on && this.R - this.W > e.t && this.L.length > 1) this.L = [e]; return { x: dx, y: dy };
  }
  /** 直接補到手指現在的位置（快轉測試用） */
  flush() { const e = this.end, r = { x: e.x - this.out.x, y: e.y - this.out.y }; this.out = { x: e.x, y: e.y }; this.L = [{ t: -1e9, x: e.x, y: e.y }]; this.R = -1e9; return r; }
}
