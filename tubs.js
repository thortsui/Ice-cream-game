// 冰淇淋桶和配料盒：掉進去的東西像碰到看不見的蓋子，輕輕彈到玩家這一側的地上；濺進去的冰、油漆融掉不留
// 每支手機自己算自己畫面上的東西；多人時錢停在哪裡仍以房主為準
import { V, sfx, rr } from './kit.js';
import { TOP } from './world.js';

const UPV = 2.2, G = 9.8, BIG = .287, IN = .27; // 彈起的速度；桶的外緣與內緣半徑

export class Tubs {
  /** x：{ fx, coins, crumbs } */
  constructor(game, x) {
    this.game = game; this.x = x; this.hops = 0; this.quiet = 0; this.beat = 0; const W = game.world;
    this.L = [...W.tubs.map(t => ({ x: t.pos.x, z: t.pos.z, low: t.pos.y - .12, rim: t.rim + .01, r: BIG })), ...W.tops.map(t => ({ x: t.pos.x, z: t.pos.z, low: t.pos.y - .06, rim: t.pos.y + .035, w: .12, d: .135 }))]; for (const o of this.L) { o.out = o.z; while (W.onDesk(o.x, o.out) && o.out < o.z + 1.5) o.out += .02; o.out += .24; } // out：彈出去的落點
  }
  /** 平面上離開口外緣多遠（負的＝在裡面） */
  gap(o, x, z) { return o.r ? Math.hypot(x - o.x, z - o.z) - o.r : Math.max(Math.abs(x - o.x) - o.w, Math.abs(z - o.z) - o.d); }
  /** 這個物體碰到哪一個開口 */
  over(b, dt) {
    const p = b.position; if (p.y < TOP - .12 || p.y > TOP + .7 || p.z > -.9 || p.z < -2.2) return null; b.updateAABB(); const { lowerBound: a, upperBound: c } = b.aabb, y = a.y + Math.min(0, b.velocity.y) * dt * 1.5;
    return this.L.find(o => y < o.rim && this.gap(o, Math.max(a.x, Math.min(o.x, c.x)), Math.max(a.z, Math.min(o.z, c.z))) < 0) || null;
  }
  /** 往玩家這一側的地上彈一下 */
  hop(b, o) {
    const p = b.position, h = Math.max(0, o.rim + .01 - b.aabb.lowerBound.y); p.y += Math.min(h, .12); const T = (UPV + Math.sqrt(UPV * UPV + 2 * G * p.y)) / G; b.wakeUp(); b.velocity.set(rr(-.12, .12), UPV, (o.out - p.z) / T * 1.1); b.angularVelocity.set(rr(2, 5), rr(-2, 2), rr(-2, 2)); this.hops++;
  }
  /** 圓的硬幣、甜筒躺平後會一直微微顫動，物理引擎不讓它睡；一秒內沒移動就直接睡，不再計算 */
  rest(b) { if (b.sleepState === 2) return; const p = b.position, o = b.was; if (o && Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z) < .004) { if (++o.n >= 2) { b.velocity.setZero(); b.angularVelocity.setZero(); b.sleep(); b.was = null; } } else b.was = { x: p.x, y: p.y, z: p.z, n: 0 }; }
  update(dt) {
    const { fx, coins, crumbs } = this.x, t = this.game.time; this.quiet -= dt; let n = 0;
    const one = b => { if (b.sleepState === 2 || b.hopT > t) return; /* 靜止的不用看：會停在桶裡的在停下來之前就彈走了 */ const o = this.over(b, dt); if (o) { this.hop(b, o); b.hopT = t + .22; n++; } };
    for (const c of coins) if (!c.to && !c.got && !c.pick && !c.still) one(c.b); for (const o of this.game.loose) one(o.b); if (n && this.quiet <= 0) { sfx.clack(.25); this.quiet = .15; }
    if ((this.beat -= dt) <= 0) { this.beat = .5; for (const c of coins) if (!c.to && !c.pick) this.rest(c.b); for (const o of this.game.loose) this.rest(o.b); }
    if (!this.game.guest) for (const F of this.game.world.furniture) if (F.b.sleepState !== 2 && !F.held && !F.to && !F.line /* 直線飛越過冰桶的不攔 */ && F.b.position.y > TOP && F.b.velocity.length() < 1.5 /* 正飛過去砸客人的不攔 */ && this.over(F.b, dt)) { this.game.furn.hop(F); this.hops++; }
    for (const k in crumbs.k) { const K = crumbs.k[k]; if (K.i !== K.was) { K.was = K.i; K.hot = t + 4; } if (!(K.hot > t)) continue; /* 只看剛撒出去的那幾秒 */ for (const e of K.l) if (e.still && !e.ok) { e.ok = true; const p = e.p, o = p.y > TOP - .1 && !e.parent && this.L.find(o => p.y < o.rim && this.gap(o, p.x, p.z) < 0); if (o) { e.v = V(rr(-.2, .2), rr(1.6, 2.2), (o.out - p.z) / .66 * rr(.9, 1.3)); e.still = e.ok = false; } } }
    for (let i = fx.sp.length - 1; i >= 0 && !fx.sp[i].seen; i--) { const s = fx.sp[i]; s.seen = true; if (!s.npc) this.melt(s); } // 新的都排在最後面，看到舊的就停
  }
  /** 濺到桶裡的很快融掉；濺在桶邊的縮到不會蓋進桶裡 */
  melt(s) {
    const p = s.p.clone(); if (s.parent) p.applyMatrix4(s.parent.matrixWorld); if (p.y < TOP - .12 || p.z > -1 || p.z < -2.1) return;
    for (const o of this.L) { if (p.y < o.low || p.y > o.rim + .012) continue; const g = this.gap(o, p.x, p.z), e = o.r ? IN - BIG : -.015; if (g < e) { s.fade = Math.min(s.fade || 1, .45); s.slide = 0; return; } if (o.r && !s.wall && g < s.r * 1.1) { s.r = Math.max(0, g) / 1.1; if (s.r < .02) { s.fade = .01; return; } } }
  }
}
