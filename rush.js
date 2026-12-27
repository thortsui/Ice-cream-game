// 很急的客人（頭上倒數）和劫匪（搶托盤上的錢）；什麼時候來由 rough.js 決定，數值也在那裡（ROUGH.hurry、ROUGH.heist）
// 多人模式和其他客人一樣：think() 只有房主跑；倒數就是「等了多久」，跟著快照走，不用另外送
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, models, clamp, ease, rbox, sfx, mesh, mat } from './kit.js';
import { Customer, makeEasy, ik, wp } from './npc.js';
import { TOP } from './world.js';
import { moneyPile } from './coins.js';
import { ROUGH, paint, feel } from './rough.js';
import { hood } from './hair.js';

/* ================= 很急的客人：從頭上出現點單開始數，數完就生氣走掉 ================= */
export class Rush extends Customer {
  constructor(game, slot, order, shop, o = {}) { super(game, slot, order || makeEasy(game.open, shop), shop, o); this.rough = 'rush'; this.spent = 0; }
  more() { return { r: 'rush' }; }
  get left() { return ROUGH.hurry.sec - this.t; }
  heard(d) { super.heard(d); if (d.late) { this.late = true; this.wasHit = true; this.bubble.clock(null); this.bubble.say('太久了！', '#a5493c'); sfx.angry(); } }
  receive(s, a, v) { this.spent = 0; super.receive(s, a, v); }
  /** 被推開再走回來：接著數，不會重來 */
  arrive() { super.arrive(); if (this.state === 'wait') this.t = this.spent; }
  think(dt, cam) { super.think(dt, cam); if (this.state !== 'wait') return; this.spent = this.t; if (this.left > 0) return; this.hitYaw = this.yaw; this.state = 'angry'; this.t = 0; this.say({ late: 1 }); }
  show(dt, eye) {
    const H = ROUGH.hurry, on = this.state === 'wait', n = Math.ceil(this.left); if (this.late) this.bubble.want = this.state === 'angry' ? 1 : 0; this.bubble.clock(on ? this.left : null, H.sec, H.hot); if (on && n !== this.n && n <= 5 && n > 0) sfx.clack(.35); this.n = n; super.show(dt, eye);
  }
}

/* ================= 劫匪：衝進來、拿走托盤上的錢、跑出門；砸一下或把錢搶回來就停 ================= */
let gunG; /** 圓滾滾的玩具手槍，槍口朝 +Z，握把在原點；橘色槍口一看就是玩具 */
function gun() {
  gunG ||= (() => { const l = [], c = new THREE.Color(), add = (g, x, y, z, k, rx = 0) => { g = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(g.attributes)) if (!['position', 'normal'].includes(n)) g.deleteAttribute(n); g.rotateX(rx).translate(x, y, z); c.set(k); const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) c.toArray(a, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); l.push(g); }; add(rbox(.05, .062, .2, .018), 0, .062, .06, 0x3b4252); add(rbox(.042, .12, .056, .016), 0, -.005, -.012, 0x7a4a2c, .25); add(new THREE.CylinderGeometry(.023, .023, .05, 14), 0, .066, .178, 0xff7a2f, Math.PI / 2); add(new THREE.TorusGeometry(.024, .006, 6, 14).rotateY(Math.PI / 2), 0, .018, .05, 0x3b4252); add(rbox(.014, .018, .022, .005), 0, .1, -.02, 0x3b4252); return mergeGeometries(l); })();
  const m = new THREE.Mesh(gunG, gun.m ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 })); m.castShadow = true; return m;
}
export class Robber extends Customer {
  constructor(game, slot, order, shop, o = {}) {
    super(game, 0, { type: 'none', items: [] }, shop, { ...o, kind: 40, look: 'thug', cloth: 0x1d1b20 }); const m = o.more || {}; this.rough = 'robber'; this.slot = -1; this.order = { type: 'none', items: [] }; if (!models.thug) this.B.head.add(mesh(new THREE.SphereGeometry(.172, 20, 16, 0, 7, 1.62, 1.6), mat('clay', 0x1b1a22), 0, .125, 0), mesh(new THREE.SphereGeometry(.172, 20, 16, 0, 7, 0, 1.38), mat('clay', 0x1b1a22), 0, .125, 0)); /* 模型沒下載到：簡單的黑頭套，中間留一條縫露出眼睛 */ paint(this, 'thug'); hood(this); for (const s of this.skins) if (s.material.name === 'gold') s.scale.setScalar(.001), s.layers.disableAll(); this.gun = gun(); game.scene.add(this.gun); this.loot = 0; this.over = !!m.over; this.up = 0; if (m.loot) this.take(m.loot);
    if (!o.remote) { const D = this.path[0]; this.go([D, ...game.world.path(D, V(this.S.pay[0][0], 0, this.S.pay[0][1]))], 'raid', ROUGH.heist.run); }
  }
  more() { return { r: 'robber', loot: this.loot, over: this.over ? 1 : 0 }; }
  /** 手上的錢：看得到、會閃，金額跟著房主 */
  take(v) { if (this.wad) this.game.scene.remove(this.wad); this.wad = null; this.loot = v; if (v) this.game.scene.add(this.wad = moneyPile(v)); }
  heard(d) {
    super.heard(d); const T = this.game.teach; if (d.loot != null) { this.take(d.loot); if (d.loot) sfx.coin(); } if (d.over) { this.over = true; this.w.hit = .9; sfx.oof(); }
    if (d.lost) T.x.hint(`劫匪搶走了 $${d.lost}`, 3); if ((d.over || d.lost) && !T.mute) T.say('錢放太久會引來劫匪，快點收', null, { once: 'robber2', sec: 4 });
  }
  /** 停手：剩下的只有逃跑 */
  quit(yaw) { this.hitYaw = yaw; this.path = []; this.state = 'reel'; this.t = 0; this.say({ over: 1, loot: 0 }); }
  /** 被砸：錢掉在地上，可以撿 */
  hit(dir) {
    if (this.over) { this.w.hit = .8; sfx.oof(); return; } const v = this.loot; this.pushed.copy(dir).setY(0).normalize().multiplyScalar(2); this.quit(Math.atan2(-dir.x, -dir.z)); if (v) this.game.rough.x.spill(v, this.pos.clone().setY(1.05), V(dir.x * .5, .8, dir.z * .5));
  }
  annoy() { this.hit(V(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))); }
  /** 被人從手上把錢搶回去；回傳多少 */
  snatched(by) { const v = this.loot; this.quit(Math.atan2(by.x - this.pos.x, by.z - this.pos.z)); return v; }
  flinch() { this.w.hit = .8; sfx.oof(); }
  dodge() { }
  arrive() {
    if (this.state === 'raid') { this.state = 'loot'; this.t = 0; this.got = false; } else if (this.state === 'flee') { if (this.loot && this.out) { this.game.rough.stats.stolen += this.loot; this.say({ lost: this.loot, loot: 0 }); } this.dead = true; }
  }
  think(dt, cam) {
    const S = this.state, H = ROUGH.heist, T = this.game.world[this.S.tray].pos; if (S === 'raid' && this.t > 8) { const d = Math.hypot(this.pos.x - this.S.pay[0][0], this.pos.z - this.S.pay[0][1]); if (d < 1.3) { this.path = []; } else if (this.t > 16) this.go(this.exit(), 'flee', H.flee); } // 前面擠滿人：夠近就伸手，擠不進去就放棄
    if (S === 'loot') { this.hitYaw = Math.atan2(T.x - this.pos.x, T.z - this.pos.z); if (!this.got && this.t > H.take) { this.got = true; const v = this.game.takeTill(this.shop); if (v) this.say({ loot: v }); else this.go(this.exit(), 'flee', H.flee); } else if (this.t > H.take + H.stay) this.go(this.exit(), 'flee', H.flee); }
    if (S === 'reel' && this.t > .55) this.go(this.exit(), 'flee', H.scared); super.think(dt, cam);
  }
  show(dt, eye) {
    const S = this.state; if (!this.cried) { this.cried = true; if (!this.over) { const T = this.game.teach; T.x.hint('劫匪衝進來搶錢了！', 2.5); sfx.angry(); if (!T.mute) T.say('劫匪搶錢！砸他或把錢搶回來', '劫匪搶錢！按 F 砸他，或按 E 搶回錢', { once: 'robber', sec: 4.5 }); } } if (S === 'loot') this.reachAt.copy(this.game.world[this.S.tray].pos).setY(TOP + .07); feel(this, this.over ? 'hurt' : 'angry'); this.up += ((this.over ? 1 : 0) - this.up) * (1 - Math.exp(-9 * dt)); super.show(dt, eye);
    const h = wp(this.B['hand' + this.side]), e = wp(this.B['lowerArm' + this.side]), d = h.clone().sub(e).normalize(); this.gun.position.copy(h).addScaledVector(d, .05); this.gun.quaternion.setFromUnitVectors(V(0, 0, 1), V(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(1 - this.up * .8).addScaledVector(V(0, 1, 0), this.up).normalize()); if (this.wad) { this.wad.position.copy(wp(this.B['hand' + this.free])).y += .02; this.wad.rotation.y = this.yaw + .4; }
  }
  pose(cam) {
    super.pose(cam); const B = this.B, len = this.dim.arm, S = this.state, arm = (s, f, k) => { const a = this.tilt.worldToLocal(wp(B['upperArm' + s])), x = s === 'L' ? 1 : -1, h = this.tilt.worldToLocal(wp(B['hand' + s])); ik(B['upperArm' + s], B['lowerArm' + s], B['hand' + s], this.tilt.localToWorld(h.lerp(f(a, x), clamp(k, 0, 1))), V(x, -.6, -.4).applyQuaternion(this.g.quaternion)); }, q = 1 - this.w.fall, u = this.up;
    arm(this.side, (a, x) => V(a.x * (1 - .5 * (1 - u)) + x * .1 * u, a.y - .03 + len * .72 * u + Math.sin(this.ph * 2) * .012, a.z + len * (.9 - .65 * u)), q); // 舉槍往前；被砸到就雙手舉高逃跑
    if (u > .02 || this.loot) arm(this.free, (a, x) => V(a.x + x * .1, a.y + len * (.72 * u + (.12 - .1 * u) * (this.loot ? 1 : 0)), a.z + len * (.62 - .4 * u)), this.loot ? ease((this.t + (S === 'loot' ? -.95 : 1)) / .3) * q : u * q); // 拿到的錢舉在胸前，看得清楚
  }
  dispose() { this.game.scene.remove(this.gun); if (this.wad) this.game.scene.remove(this.wad); this.wad = null; for (const m of this.own) m.dispose(); super.dispose(); }
}
