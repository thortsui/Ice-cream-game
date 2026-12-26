// 丟東西的路線：放手那一刻，從鏡頭正中央畫一條直線。東西從手上出發，很快併到這條線上，之後筆直飛，不往下掉。
// 打中什麼也照這條線算，所以一定是準心指的地方；手在右邊也不會先撞到旁邊的東西。
import { V, clamp } from './kit.js';
/** 速度（公尺／秒）：[輕丟, 蓄滿再加多少]。蓄力只影響快慢和力道，不影響準度 */
export const FAST = { item: [27, 9], money: [26, 8], prop: [27, 9], paint: 34, chair: [12, 6], table: [10, 5] };
export const paceOf = (k, power) => FAST[k][0] + FAST[k][1] * power;
/** 離手後幾公尺內併到準心的線上 */
const MERGE = .7;

export class Line {
  /** o 眼睛、d 方向（長度 1）、a 手上的位置、sp 速度、far 會打到的距離（太近就提早併過去） */
  constructor(o, d, a, sp, far = 30) { this.o = o.clone(); this.d = d.clone(); this.sp = sp; this.off = a.clone().sub(o); this.s0 = clamp(this.off.dot(d), 0, Math.max(0, far - .02)); this.off.addScaledVector(d, -this.off.dot(d)); this.s = this.s0; this.m = clamp((far - this.s0) * .7, .05, MERGE); }
  /** 飛到離眼睛 s 公尺時的位置，寫進 out */
  at(s, out) { const k = clamp((s - this.s0) / this.m, 0, 1); return out.copy(this.o).addScaledVector(this.d, s).addScaledVector(this.off, (1 - k) * (1 - k)); }
}
/** 按鍵先記著：動作還沒做完就按的，做完馬上補做。最多記兩下（一拿一丟），太久以前的不算 */
export class Next {
  constructor() { this.l = []; }
  get last() { return this.l.length ? this.l[this.l.length - 1].k : null; }
  add(k, t, up, c) { if (this.l.length >= 2 || this.last === k) return null; const e = { k, t, up: !!up, c: c || 0 }; this.l.push(e); return e; }
  /** 「砸」放開了：記下按了多久 */
  up(t) { for (const e of this.l) if (e.k === 'smash' && !e.up) { e.up = true; e.c = t - e.t; return true; } return false; }
  take(t) { while (this.l.length) { const e = this.l.shift(); if (!e.up && e.k === 'smash' || t - e.t < 1.5) return e; } return null; }
  clear() { this.l.length = 0; }
}
