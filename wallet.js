// 多人的帳：誰賺多少、解鎖看哪個數、還沒確認送到的入帳。只有房主用；不依賴畫面，node 可以直接測
// 訪客那一側（收到、加進自己的存檔、不重複）在 progress.js 的 credit()
import { ONE, MAX } from './progress.js';
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
export class Bank {
  /** io：{read(), save(資料)}，存在這個分頁裡，房主重新整理後同一間房（sid 相同）接著用 */
  constructor(io, sid) {
    Object.assign(this, { io, sid, top: 0, rich: new Map(), who: new Map(), owed: new Map(), /** 這個人現在在場嗎（斷線中的不算進總和） */ here: () => true }); const o = io.read(); if (!o || o.sid !== sid) return; if (int(o.top, 0, MAX)) this.top = o.top;
    for (const e of Array.isArray(o.owed) ? o.owed : []) if (Array.isArray(e) && typeof e[0] === 'string' && int(e[1], 0, 1e9) && Array.isArray(e[2])) this.owed.set(e[0], { n: e[1], l: e[2].filter(q => Array.isArray(q) && int(q[0], 1, 1e9) && int(q[1], 1, ONE)) });
  }
  save() { this.io.save({ sid: this.sid, top: this.top, owed: [...this.owed].map(([t, o]) => [t, o.n, o.l]) }); }
  /** 在場的人現在的總額相加。同一支手機（who 相同）只算最近的那一個，關掉分頁重開不會算兩次 */
  sum() { const l = new Map(); for (const [id, v] of this.rich) if (this.here(id)) l.set(this.who.get(id) || 'id' + id, v); return Math.min(MAX, [...l.values()].reduce((a, b) => a + b, 0)); }
  /** 某人現在的總額。解鎖看大家的總和，而且只會變大（這一局出現過的最高值），到房間結束為止。回傳「解鎖用的數有沒有變大」 */
  set(id, v, who) { if (who) { if (this.who.get(id) !== who) this.rich.delete(id); this.who.set(id, who); } this.rich.set(id, Math.min(MAX, v)); const s = this.sum(); if (s <= this.top) return false; this.top = s; this.save(); return true; }
  /** 訪客報上自己的總額 c、收到第 n 筆：之後的還在路上，一起算進去 */
  report(id, token, c, n, who) { this.ack(token, n); return this.set(id, c + this.pending(token).reduce((a, e) => a + e[1], 0), who); }
  /** 訪客放了 v 元進收銀機：記一筆（太大就拆開），先存起來再送。回傳這次新增的 [編號, 金額] */
  owe(id, token, v) { let o = this.owed.get(token); if (!o) this.owed.set(token, o = { n: 0, l: [] }); const add = []; for (let r = v; r > 0; r -= ONE) add.push([++o.n, Math.min(ONE, r)]); o.l.push(...add); this.save(); this.set(id, (this.rich.get(id) || 0) + v); return add; }
  /** 對方已經存好第 n 筆（含）以前的 */
  ack(token, n) { const o = this.owed.get(token); if (!o || !o.l.length) return; const l = o.l.filter(e => e[0] > n); if (l.length === o.l.length) return; o.l = l; this.save(); }
  pending(token) { const o = this.owed.get(token); return o ? o.l : []; }
  /** 離開：名單拿掉，已開放的留著；還沒確認的也留著，同一個人回來再補送 */
  leave(id) { this.rich.delete(id); this.who.delete(id); }
  list() { return [...this.rich]; }
}
