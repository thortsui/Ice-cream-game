// 地上的東西：客人走路踩到會滑倒，爬起來再繼續；踩到的那一件就消失
// 判斷（誰踩到、爬起來做什麼）只有單人或房主執行；訪客照狀態 'slip' 播動作
// 多人：每件東西有 key（從哪一次砸、第幾件），房主說它停在哪裡、什麼時候不見（coop.js 的 junk），每個人地上的才一樣
import { V, clamp, sfx } from './kit.js';
import { ROOM } from './world.js';

/* ---------- 可調整的數值 ---------- */
export const SLIP = {
  max: 20, // 地上最多幾件會絆倒人的東西，超過就淡掉最舊的
  down: 2, safe: 1.5, gone: 4, // 滑倒到站好幾秒；爬起來後幾秒內不會再滑；客人掉的東西留幾秒
  slide: 1.1, foot: .1, speed: .2, // 往前滑的速度；腳的半徑（公尺）；走得比這個慢不算踩到
};
const WALK = ['enter', 'toshelf', 'topay', 'line', 'toseat', 'leave', 'storm', 'prowl', 'hunt', 'raid', 'flee'], HARD = ['cone', 'cup', 'bowl', 'shake', 'spoon'];

export class Slips {
  /** x：{ fx } */
  constructor(game, x) { this.game = game; this.x = x; this.pools = []; this.n = 0; this.tick = 0; this.count = 0; this.fading = []; this.from = 0; this.gone = []; }
  /** 接下來散開的東西是哪一次事件的；key() 給每一件一個編號 */
  tag(id) { this.from = id; this.fn = 0; }
  key() { return this.from ? this.from + '.' + this.fn++ : ''; }
  /** 一攤冰：p 位置、r 半徑、c 顏色、sp 畫面上的那幾片 */
  add(p, r, c, sp) { if (this.drop) { this.drop.push(...sp); return; } this.pools.push({ n: ++this.n, key: this.from ? this.from + 'p' : '', p: V(p.x, 0, p.z), r: clamp(r, .1, .24), c, sp }); }
  /** 散在地上的容器、湯匙；錢、架上和手上的都不算 */
  get things() { return this.game.loose.filter(o => { if (o.fade || o.safe || !HARD.includes(o.type) || o.g.position.y > .13) return false; o.n ||= ++this.n; return true; }); }
  /** 現在會絆倒人的東西：[{ n, p, r, … }] */
  get list() { return [...this.pools, ...this.things.map(o => ({ n: o.n, p: o.g.position, r: o.type === 'spoon' ? .1 : .08, o }))]; }
  remove(h) { if (h.key) this.gone.push(h.key); if (h.o) h.o.fade = 1; else { this.pools = this.pools.filter(q => q !== h); for (const s of h.sp) s.fade ||= 1; } }
  /** 客人滑倒時掉的東西：不再絆倒別人（不然會一個接一個滑下去），過幾秒自己淡掉 */
  lose(c) { this.hush(() => this.game.dropCarry(c)); }
  hush(run) { const had = new Set(this.game.loose), sp = this.drop = []; run(); this.drop = null; const o = this.game.loose.filter(o => !had.has(o) && HARD.includes(o.type)); for (const q of o) q.safe = true; this.fading.push({ t: SLIP.gone, l: [...sp, ...o] }); }
  update(dt) {
    this.fading = this.fading.filter(f => { if ((f.t -= dt) > 0) return true; for (const q of f.l) q.fade ||= 1; return false; }); const guest = this.game.guest; if (guest) for (const o of this.game.loose) if (o.k < 1) { o.k = Math.min(1, o.k + dt * 5); o.g.position.lerpVectors(o.at, o.b.position, o.k); o.g.quaternion.slerp(o.b.quaternion, o.k); }
    if ((this.tick -= dt) <= 0) { this.tick = .4; const on = new Set(this.x.fx.sp); this.pools = this.pools.filter(h => h.sp.some(s => !s.fade && on.has(s)) || (h.key && this.gone.push(h.key), false)); if (this.gone.length && (guest || !this.game.co)) this.gone = []; if (guest) return; const L = this.list.sort((a, b) => a.n - b.n); for (const h of L.slice(0, Math.max(0, L.length - SLIP.max))) this.remove(h); }
    if (guest) return; let L = null; for (const c of this.game.customers) {
      const a = c.stepped, p = c.pos; c.stepped = p.clone(); if (c.noSlip > 0) { c.noSlip -= dt; continue; } if (!a || !WALK.includes(c.state) || c.speed < SLIP.speed || p.z < ROOM.z0 + .3) continue; L ||= this.list; if (!L.length) return;
      const dx = p.x - a.x, dz = p.z - a.z, q = dx * dx + dz * dz; if (q > 1) continue; const h = L.find(h => { const k = q ? clamp(((h.p.x - a.x) * dx + (h.p.z - a.z) * dz) / q, 0, 1) : 0; return Math.hypot(a.x + dx * k - h.p.x, a.z + dz * k - h.p.z) < h.r + SLIP.foot; }); if (h) { L = null; this.fall(c, h); }
    }
  }
  /** 躺下時身體在腳後面：挑一個後面沒有牆、櫃檯、家具的方向 */
  room(c, yaw) { const W = this.game.world; for (const d of [-.35, .3, .6, .9, 1.15]) { const x = c.pos.x - Math.sin(yaw) * d, z = c.pos.z - Math.cos(yaw) * d; if (Math.abs(x) > ROOM.x1 - .15 || z < ROOM.z0 + .15 || z > ROOM.z1 - .15 || W.onBar(x, z, .12) || W.onDesk(x, z) || W.walls.some(q => x > q[0] - .12 && x < q[1] + .12 && z > q[2] - .12 && z < q[3] + .12) || W.furniture.some(f => f !== c.seat && Math.hypot(f.g.position.x - x, f.g.position.z - z) < f.r)) return false; } return true; }
  fall(c, h) {
    const dir = V(Math.sin(c.yaw), 0, Math.cos(c.yaw)); this.count++; this.remove(h); this.x.fx.burst(V(h.p.x, .03, h.p.z), V(0, 1, 0), h.c ?? 0xf1e6d0, .35, h.o ? 4 : 12); if (this.game.co) this.game.co.slipped(h); if (h.o) { h.o.b.wakeUp(); h.o.b.velocity.set(dir.x * 2.2, 1.2, dir.z * 2.2); }
    c.after = { state: c.state, t: c.t, lost: !!c.carry }; if (c.carry) this.lose(c); const t = [0, .5, -.5, 1, -1, 1.57, -1.57, 2.2, -2.2, 3.14].find(a => this.room(c, c.yaw + a)) || 0;
    c.hitYaw = c.yaw + t; c.pushed.set(Math.sin(c.hitYaw), 0, Math.cos(c.hitYaw)).multiplyScalar(SLIP.slide); c.state = 'slip'; c.t = 0; c.boom = false; c.w.hit = .5; c.dodgeT = c.fear ? c.dodgeT : 0; sfx.whoosh(.35); sfx.oof();
  }
  think(c) { if (c.state === 'slip' && c.t > SLIP.down) this.up(c); }
  /** 站好了：照滑倒前的事繼續做 */
  up(c) {
    const a = c.after; c.after = null; c.noSlip = SLIP.safe; c.stepped = null; c.state = a.state; c.t = a.t; if (!a.lost) return;
    if (c.paid) { c.leaveSeat(); c.go(c.exit(), a.state === 'storm' ? 'storm' : 'leave', a.state === 'storm' ? c.maxSpeed : 1.15); } // 付過錢的就回家
    else if (a.state === 'topay' || a.state === 'line') { c.bubble.ask(); c.bubble.want = 1; c.happy = false; c.amount = 0; this.game.shelf.redo(c); } // 還沒付錢：再去貨架拿，或回櫃檯重新點
  }
}
