// 桌椅：搬起來、放下、丟出去砸人、倒在地上、座位、存檔
// 多人：判斷都在房主。lift／slide／hurl／砸中會用 tell() 告訴大家（carry.js），訪客照資料擺；F.by 是搬著它、或剛把它丟出去的玩家
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, rnd, rr, clamp, damp, ease, sfx, buzz } from './kit.js';
import { ROOM, TOP, BAR, SPOT } from './world.js';
import { SHOPS } from './npc.js';
import { Line, FAST } from './throw.js';

/* ---------- 可調整的數值 ---------- */
export const FURN = {
  reach: 1.75, far: 1.95, slow: { chair: 1, table: .72 }, // 搬得到、放得到的距離（公尺）；搬著時的走路速度
  small: { chair: .62, table: .5 }, hold: { chair: [.12, -.4, -.62], table: [0, -.68, -.76] }, tilt: -.75, // 拿在手上畫小一點、放低一點，才不會擋住畫面；椅子往前斜，看得到手握著柱子
  slip: .3, // 落點離可以放的地方不到這麼遠，就自動移過去
};
const N = { chair: '椅子', table: '桌子' }, TQ = new THREE.Quaternion(), UP = V(0, 1, 0), RX = V(1, 0, 0), SIT = ['sit', 'eat', 'stand'], WALK = ['enter', 'topay', 'line', 'toshelf', 'toseat', 'leave', 'storm', 'prowl', 'raid', 'flee'], CS = .25, NX = Math.round((ROOM.x1 - ROOM.x0) / CS), NZ = Math.round((ROOM.z1 - ROOM.z0) / CS);
/** 別人搬著時畫多大、離手多遠 */
const MATE = { chair: { k: .85, at: [0, .02, -.06] }, table: { k: .72, at: [0, -.12, -.12] } }, R4 = v => Math.round(v * 1e4) / 1e4;
const no = r => ({ no: r }), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), cx = i => ROOM.x0 + (i + .5) * CS, cz = j => ROOM.z0 + (j + .5) * CS, ci = x => clamp(Math.floor((x - ROOM.x0) / CS), 0, NX - 1), cj = z => clamp(Math.floor((z - ROOM.z0) / CS), 0, NZ - 1);

export class Furniture {
  /** K：主程式提供的手、鏡頭、提示…（見 game.js 的 main） */
  constructor(game, K) {
    this.game = game; this.K = K; const W = this.W = game.world; this.L = W.furniture; this.ver = 1; this.map = { ver: 0 }; this.stats = { hits: 0, thrown: 0, hops: 0 }; this.pull = 0; this.lift0 = 0; this.shown = {};
    for (const F of this.L) {
      const s = F.sync, px = F.proxies; Object.assign(F, { R: F.r, px, held: false, live: false, fly: 0, mv: 0, hops: 0, big: 1, home: this.pose(F), n: N[F.kind] }); F.rest = F.home;
      /** 拿在手上的不照物理擺；剛丟出去時從手上的大小長回來 */
      F.sync = m => { if (F.held || F.to) return; s.call(F, m); if (F.big < 1) this.draw(F, F.big); };
      F.b.addEventListener('collide', e => { if (e.body.mass === 0 && (e.body.position.y < 0 || Math.abs(e.contact.getImpactVelocityAlongNormal()) > 2.5)) F.live = false; }); // 落地、撞到牆或櫃檯就不算砸了；只是擦過檯面還算
    }
    /** 手上那一件另外畫（不收影子，才不會閃）；預覽是同樣形狀的半透明版 */
    const g = this.scene = K.scene; this.hand = {}; this.ghost = {}; this.gm = new THREE.MeshBasicMaterial({ color: 0x5fd18a, transparent: true, opacity: .5, toneMapped: false });
    for (const k of ['chair', 'table']) {
      const h = this.hand[k] = new THREE.Group(), src = W.furnParts[k].l, F = this.L.find(f => f.kind === k), l = []; src.forEach((m, i) => { const o = new THREE.Mesh(m.geometry, i ? m.material : m.material.clone()); o.applyMatrix4(m.userData.m); o.frustumCulled = false; h.add(o); const q = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.userData.m); for (const a of Object.keys(q.attributes)) if (a !== 'position') q.deleteAttribute(a); l.push(q); });
      l.push(new THREE.RingGeometry(F.R + .03, F.R + .075, 40).rotateX(-Math.PI / 2).translate(0, .012, 0).toNonIndexed()); for (const a of ['normal', 'uv']) l.at(-1).deleteAttribute(a); const o = this.ghost[k] = new THREE.Mesh(mergeGeometries(l), this.gm); o.renderOrder = 3; h.matrixAutoUpdate = false; h.visible = o.visible = false; g.add(h, o);
    }
    this.bed(); this.keys = [...SHOPS.flatMap(s => [...s.wait, ...s.pay]), [1.4, -.7], [-1.4, .4], [0, -.7], [3.45, .85], [6.7, -.6], [8.7, -.6], [ROOM.x0 + 1, (W.shelfZ[0] + W.shelfZ[1]) / 2], [ROOM.x0 + 1, -6.5]]; const free = this.flood(null, null, true); this.keys = this.keys.filter(k => this.got(free, k[0], k[1]));
  }
  /** 多人時的 carry.js；單人是 null */
  get co() { const c = this.game.co; return c && c.movers || null; }
  tell(d) { const c = this.co; if (c) c.say(d); }
  /** 這位玩家搬著的那一件 */
  with(id) { return this.L.find(F => F.held && F.by === id) || null; }
  /** 不在自己手上了 */
  letgo(F) { if (this.game.lug !== F) return; this.game.lug = null; this.hand[F.kind].visible = this.ghost[F.kind].visible = false; }
  /** 訪客：房主說砸到人了，直線飛到這裡為止，先往回彈一點，等房主的位置 */
  cut(F, p) { if (!F.line) return; const L = F.line, q = F.g.quaternion; F.line = null; F.fly = 0; this.set(F, p.x, p.y, p.z, q.x, q.y, q.z, q.w); this.W.phys.addBody(F.b); this.on(F); F.drift = L.d.clone().multiplyScalar(-L.sp * .22).setY(.9); }
  /** 訪客：房主的位置還沒到之前，自己先往下掉 */
  fall(F, dt) { const v = F.drift, p = F.b.position, q = F.b.quaternion; if (F.want || (v.t = (v.t || 0) + dt) > 1.2) { F.drift = null; return; } v.y -= 9.8 * dt; let y = p.y + v.y * dt; const g = F.R * .8; if (y < g) { y = g; v.y = 0; v.x *= .9; v.z *= .9; } this.set(F, clamp(p.x + v.x * dt, ROOM.x0 + F.R, ROOM.x1 - F.R), y, clamp(p.z + v.z * dt, ROOM.z0 + F.R, ROOM.z1 - F.R), q.x, q.y, q.z, q.w); }
  /** 別人搬著的：跟著他的手 */
  follow(F, dt) {
    const m = this.game.mates.get(F.by); if (!m || !m.state) return; const T = F.kind === 'table', y = m.yaw, k = MATE[F.kind], p = T ? m.hand('L').add(m.hand('R')).multiplyScalar(.5) : m.hand('R'), q = new THREE.Quaternion().setFromAxisAngle(UP, y); if (!T) q.multiply(TQ.setFromAxisAngle(RX, FURN.tilt)); p.add(V(...k.at).applyAxisAngle(UP, y)); F.k = Math.min(1, F.k + dt * 5); const e = ease(F.k); F.g.position.lerpVectors(F.from[0], p, e); F.g.quaternion.slerpQuaternions(F.from[1], q, e); F.g.updateMatrixWorld(true); this.draw(F, 1 + (k.k - 1) * e);
  }
  pose(F) { const p = F.b.position, q = F.b.quaternion; return [p.x, p.y, p.z, q.x, q.y, q.z, q.w]; }

  /* ---------- 哪裡走得到 ---------- */
  /** 不會動的障礙物，只算一次 */
  bed() { const W = this.W, b = this.base = new Uint8Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = cx(i), z = cz(j); if (!i || !j || i === NX - 1 || j === NZ - 1 ? !(Math.abs(x) < .4 && !j) : W.onBar(x, z, .3) || W.walls.some(q => x > q[0] - .3 && x < q[1] + .3 && z > q[2] - .3 && z < q[3] + .3) || W.obst.some(o => Math.hypot(o[0] - x, o[1] - z) < o[2] + .24)) b[j * NX + i] = 1; } }
  /** 從大門開始，走得到的格子；F 當成放在 p（p 是 null 就當它不在）。bare：不算桌椅 */
  flood(F, p, bare) {
    const bl = this.base.slice(), put = (x, z, r) => { for (let j = cj(z - r); j <= cj(z + r); j++) for (let i = ci(x - r); i <= ci(x + r); i++) if (Math.hypot(cx(i) - x, cz(j) - z) < r) bl[j * NX + i] = 1; }; if (!bare) for (const f of this.L) if (f !== F && f.r > 0) put(f.g.position.x, f.g.position.z, f.r + .2); if (F && p) put(p.x, p.z, F.R + .2);
    const s = ci(.1), q = [s]; if (bl[s]) return bl.fill(0); bl[s] = 2; while (q.length) { const c = q.pop(), i = c % NX, j = (c / NX) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b, n = y * NX + x; if (x >= 0 && y >= 0 && x < NX && y < NZ && !bl[n]) { bl[n] = 2; q.push(n); } } } return bl;
  }
  got(m, x, z) { for (let j = cj(z) - 1; j <= cj(z) + 1; j++) for (let i = ci(x) - 1; i <= ci(x) + 1; i++) if (i >= 0 && j >= 0 && i < NX && j < NZ && m[j * NX + i] === 2 && Math.hypot(cx(i) - x, cz(j) - z) < .3) return true; return false; }
  reach() { if (this.map.ver !== this.ver) this.map = { ver: this.ver, m: this.flood() }; return this.map.m; }
  /** F 放在 p 之後，排隊、付錢、櫃檯裡、貨架前都還走得到。本來就不通的不算在它頭上 */
  open(F, p) { const a = this.flood(F, p), bad = this.keys.filter(k => !this.got(a, k[0], k[1])); if (!bad.length) return true; const b = this.flood(F, null); return !bad.some(k => this.got(b, k[0], k[1])); }
  /** 一定要留空的地方：大門、出口通道、排隊與付錢的位置、收銀機與托盤前、貨架前 */
  kept(p, r) {
    const rect = (a, b, c, d) => p.x > a - r && p.x < b + r && p.z > c - r && p.z < d + r, ring = (x, z, q) => Math.hypot(p.x - x, p.z - z) < q + r;
    return rect(-.85, .85, ROOM.z0, ROOM.z0 + 1.6) || rect(BAR.ix, BAR.ox + .75, BAR.rz, ROOM.z1) || rect(ROOM.x0, ROOM.x0 + 1.25, ...this.W.shelfZ) || SHOPS.some(s => [...s.wait, ...s.pay].some(q => ring(q[0], q[1], .34))) || SHOPS[0].pay.some(q => ring(q[0] + .7, q[1], .3)) || SHOPS[1].pay.some(q => ring(q[0], q[1] - .7, .3)) || ring(BAR.ix - .35, SPOT.register[1], .3) || ring(BAR.ix - .35, SPOT.tray[1], .3) || ring(SPOT.register2[0], -.85, .3) || ring(SPOT.tray2[0], -.85, .3);
  }
  /** 碰到牆、櫃檯、擺設、其他桌椅、人的時候，要往哪裡推開；沒碰到回傳 null */
  bump(F, p) {
    const r = F.R, W = this.W, G = this.game; if (p.x < ROOM.x0 + r + .06 || p.x > ROOM.x1 - r - .06 || p.z < ROOM.z0 + r + .06 || p.z > ROOM.z1 - r - .06) return V(clamp(p.x, ROOM.x0 + r + .07, ROOM.x1 - r - .07), 0, clamp(p.z, ROOM.z0 + r + .07, ROOM.z1 - r - .07));
    const q = V(p.x, 0, p.z); W.push(q, r + .02); if (dist(p, q) > 1e-4) return q; const C = [...W.obst.map(o => [o[0], o[1], o[2]]), ...this.L.filter(f => f !== F && f.r > 0).map(f => [f.g.position.x, f.g.position.z, f.R - .01 + (f.up < .9 ? .1 : 0)]), ...G.folks().map(o => [o.x, o.z, .23])];
    for (const c of G.customers) { if (c.out) continue; C.push([c.pos.x, c.pos.z, .27]); if (c.front && SIT.includes(c.state)) C.push([c.front.x, c.front.z, .25]); } for (const f of this.L) if (f.to && f !== F) C.push([f.to.p.x, f.to.p.z, f.R]);
    for (const [x, z, a] of C) { const d = Math.hypot(p.x - x, p.z - z); if (d < a + r) { const k = (a + r + .005) / Math.max(d, .01); return d < .01 ? V(p.x + a + r, 0, p.z) : V(x + (p.x - x) * k, 0, z + (p.z - z) * k); } } return null;
  }
  fits(F, p) { return !this.bump(F, p) && !this.kept(p, F.R) && this.open(F, p); }
  /** 離 p 最近、放得下的地方 */
  spot(F, p) { for (let r = 0; r < 14; r += .2) for (let i = 0, n = r ? Math.ceil(r * 14) : 1; i < n; i++) { const q = V(p.x + Math.cos(i / n * 6.283) * r, 0, p.z + Math.sin(i / n * 6.283) * r); if (this.fits(F, q)) return q; } return V(F.home[0], 0, F.home[2]); }

  /* ---------- 瞄準：現在能不能搬、能不能放 ---------- */
  busy(F) { if (this.game.guest) return this.game.customers.some(c => SIT.includes(c.state) && dist(c.pos, F.g.position) < (F.kind === 'chair' ? .45 : .85)); /* 訪客只看得到人坐在哪，最後由房主決定 */ return F.kind === 'chair' ? !!F.used && SIT.includes(F.used.state) : this.game.customers.some(c => c.table === F && c.seat && SIT.includes(c.state)); }
  /** 視線對到的桌椅；o 是眼睛、d 是視線 */
  aim(o, d) {
    const G = this.game, P = G.player; let best = null, bs = 1;
    for (const F of this.L) { if (F.held || F.to || F.line || Math.abs(F.g.position.x - P.x) > 2.4 || Math.abs(F.g.position.z - P.z) > 2.4) continue; for (const y of [F.hh, 0]) { const v = V(0, F.up > .7 ? y * .8 : 0, 0).add(F.g.position).sub(o), z = v.dot(d); if (z < .05) continue; const s = Math.sqrt(Math.max(0, v.lengthSq() - z * z)) / (F.R * .85 + .05 * z); if (s < bs) { bs = s; best = F; } } }
    if (!best) return null; const F = best, e = Math.max(0, dist(F.g.position, P) - (F.kind === 'table' ? .2 : 0)); return { id: F.kind, furn: F, pos: F.g.position, reach: FURN.reach, d: e, label: '搬' + F.n, run: G.hold || G.purse ? no('先空出手') : this.busy(F) ? no(F.kind === 'chair' ? '有人坐著' : '有人在用') : () => this.lifting(F) };
  }
  /** 搬著的時候，「互動」只有放下 */
  target() { const F = this.game.lug, s = this.at; return { id: 'put', pos: F.g.position, reach: 1, d: 0, label: '放下', run: s && s.ok ? () => this.putting() : no('這裡放不下') }; }
  /** 落點：視線打到地板的地方，太遠太近就拉回來；稍微碰到東西會自動讓開 */
  look(dt) {
    const F = this.game.lug, { look: d, P, cam } = this.K, h = Math.hypot(d.x, d.z) || 1, l = clamp(d.y < -.02 ? cam.position.y / -d.y * h : 9, F.R + .32, FURN.far), a = V(P.x + d.x / h * l, 0, P.z + d.z / h * l), s = this.at; this.wait = (this.wait || 0) - dt; if (s && dist(s.a, a) < .015 && this.wait > 0) return; this.wait = .12;
    const p = a.clone(); let hit = null; for (let i = 0; i < 6 && (hit = this.bump(F, p)); i++) p.copy(hit); if (hit && this.bump(F, p) || dist(p, a) > FURN.slip) this.at = { a, p: a, ok: false }; else this.at = { a, p, ok: !this.kept(p, F.R) && this.open(F, p) };
  }

  /* ---------- 改變狀態（單人或房主） ---------- */
  /** 離開地面：不擋路、不被瞄到、不參加物理 */
  off(F) { F.line = F.drift = F.want = null; F.r = -1; F.proxies = []; F.live = false; F.fly = F.mv = 0; F.big = 1; this.W.phys.removeBody(F.b); this.ver++; }
  /** 站好或倒好，回到店裡 */
  on(F) { F.r = F.R; F.proxies = F.px; this.ver++; }
  /** by：多人時是誰搬的；from：從誰手上搶來的 */
  lift(F, by = 0, from = 0) {
    const G = this.game, c = F.used, me = G.co ? G.co.id : 0; this.letgo(F); if (!G.guest) this.nudge(F); this.off(F); F.to = null; F.held = true; F.by = by; F.k = 0; F.from = [F.g.position.clone(), F.g.quaternion.clone()]; this.tell({ a: 'lift', i: this.L.indexOf(F), by, from }); if (from && from === me && !G.guest) { this.K.abort(); this.co.robbed(by); }
    if (by === me) this.mine(F); if (c && !G.guest) { c.leaveSeat(); if (!c.findSeat()) c.go(c.exit(), 'leave'); } // 正要來坐的客人改找別張
  }
  mine(F) {
    this.game.lug = F; this.at = null; this.draw(F, 0); const h = this.hand[F.kind], col = new THREE.Color(); this.W.furnParts[F.kind].l[0].getColorAt(F.i, col); h.children[0].material.color.copy(col); this.carry(0); h.visible = true;
  }
  /** 上面或旁邊靠著的東西會跟著掉下來 */
  nudge(F) { for (const b of this.W.phys.bodies) if (b !== F.b && b.mass > 0 && b.position.distanceTo(F.b.position) < 1.1) b.wakeUp(); }
  /** 從手上到 p，扶正。yaw 是轉向 */
  drop(F, p, yaw) { this.slide(F, V(p.x, F.hh + .003, p.z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), FURN.small[F.kind], 5, 0, true); }
  /** 平順移到一個位置；還沒到之前不擋路 */
  slide(F, p, q, big, sp, arc, still) { this.letgo(F); if (F.r > 0) this.off(F); F.held = false; F.by = 0; F.line = F.drift = F.want = null; this.tell({ a: 'slide', i: this.L.indexOf(F), p: p.toArray().map(R4), q: q.toArray().map(R4), big, sp, arc, still }); F.to = { a: F.g.position.clone(), b: F.g.quaternion.clone(), p, q, big, sp, arc, still, k: 0 }; }
  /** 丟出去：中心照準心的直線飛（飛的時候不算物理、不會被旁邊的東西擦歪），碰到東西才交給物理 */
  hurl(F, o, d, a, sp, stop, n, by = 0) {
    this.letgo(F); this.off(F); F.to = null; F.held = false; F.by = by; this.tell({ a: 'hurl', i: this.L.indexOf(F), by, power: F.power, o: o.toArray().map(R4), d: d.toArray().map(R4), p: a.toArray().map(R4), v: R4(sp), stop: R4(stop), n: n ? n.toArray().map(R4) : 0 }); F.big = FURN.small[F.kind]; F.fly = 1e-6; F.live = true; F.line = new Line(o, d, a, sp, stop); F.stop = stop; F.wall = n; F.was = F.line.s; F.spin = V(0, 1, 0).cross(d).setY(0).normalize().multiplyScalar(F.kind === 'table' ? 2.2 : 4.5); this.stats.thrown++;
  }
  /** 直線飛的每一格 */
  glide(F, dt) {
    const L = F.line, b = F.b, a = L.at(F.was, V()), s = Math.min(F.stop, L.s + L.sp * dt), p = L.at(s, V()), w = F.spin, q = new THREE.Quaternion(w.x * dt / 2, 0, w.z * dt / 2, 1).normalize().multiply(F.g.quaternion); F.fly += dt; F.big = Math.min(1, F.big + dt * 5); const guest = this.game.guest, hit = !guest && this.meets(F, a, p, F.man && s >= F.stop - 1e-6 ? .5 : .34); /* 準心對著人丟的：停在他身前也算打中 */ if (hit) p.copy(a).lerp(p, hit.k);
    L.s = F.was = s; this.set(F, p.x, p.y, p.z, q.x, q.y, q.z, q.w); F.sync(); if (!hit && s < F.stop - 1e-6) return;
    F.line = null; F.at = p.clone(); const r = F.R + .04, B = b.position; B.x = clamp(B.x, ROOM.x0 + r, ROOM.x1 - r); B.z = clamp(B.z, ROOM.z0 + r, ROOM.z1 - r); B.y = Math.max(B.y, F.hh * .6); this.set(F, B.x, B.y, B.z, q.x, q.y, q.z, q.w); F.last = p.clone(); F.mv = 1e-6; b.linearDamping = .02; b.angularDamping = .2; this.W.phys.addBody(b); b.wakeUp(); F.told = false;
    const v = L.d.clone().multiplyScalar(L.sp); if (guest) { F.mv = 0; this.on(F); } b.velocity.copy(v); if (hit) { this.strike(F, hit.c, p); return; } F.live = false; const n = F.wall; if (n) { const k = v.dot(n); v.addScaledVector(n, -k).multiplyScalar(.45).addScaledVector(n, Math.max(0, -k) * .22); } if (guest) { b.velocity.setZero(); /* 訪客的位置只照房主 */ F.drift = v; F.fly = 0; sfx.thud(.4 + (F.power || 0) * .5); return; } b.velocity.copy(v); b.angularVelocity.set(w.x, rr(-1.5, 1.5), w.z); sfx.thud(.4 + F.power * .5);
  }
  set(F, x, y, z, a, b, c, w) { const B = F.b; B.position.set(x, y, z); B.previousPosition.copy(B.position); B.interpolatedPosition.copy(B.position); B.quaternion.set(a, b, c, w); B.quaternion.normalize(); B.previousQuaternion.copy(B.quaternion); B.interpolatedQuaternion.copy(B.quaternion); B.velocity.setZero(); B.angularVelocity.setZero(); B.aabbNeedsUpdate = true; }
  /** 停下來了：掉到拿不到、擋住通道的地方就跳回最近放得下的位置 */
  settle(F) {
    const p = F.b.position; F.mv = F.fly = 0; F.live = false; F.big = 1; F.b.linearDamping = .25; F.b.angularDamping = .35; F.sync(); if (this.stray(F, p)) { this.hop(F); return; } F.hops = 0; F.rest = this.pose(F); F.told = false; this.on(F); this.reroute(); this.K.keep();
  }
  stray(F, p) { const W = this.W, x = p.x, z = p.z, m = .1; return this.lost(p) || [...W.rects, ...W.walls].some(q => x > q[0] - m && x < q[1] + m && z > q[2] - m && z < q[3] + m) || W.obst.some(o => Math.hypot(o[0] - x, o[1] - z) < o[2] + .12) || p.y > 1.15 || this.kept(p, F.R * .7) || !this.open(F, p); }
  lost(p) { return !Number.isFinite(p.x + p.y + p.z) || p.y < -.1 || p.y > 6 || p.x < ROOM.x0 || p.x > ROOM.x1 || p.z < ROOM.z0 || p.z > ROOM.z1; }
  hop(F) {
    const b = F.b, o = b.position, bad = !Number.isFinite(o.x + o.y + o.z + b.quaternion.x + b.quaternion.w), f = bad ? V(...F.rest) : V(clamp(o.x, ROOM.x0 + .5, ROOM.x1 - .5), o.y, clamp(o.z, ROOM.z0 + .5, ROOM.z1 - .5)); this.off(F); this.stats.hops++; const p = this.spot(F, f), up = Math.min(1, Math.abs(F.up)), flat = !bad && F.up < .9 && ++F.hops < 4, q = flat ? F.g.quaternion.clone() : new THREE.Quaternion();
    if (bad) F.g.position.copy(f); p.y = flat ? F.hh * up + F.R * Math.sqrt(1 - up * up) + .02 : F.hh + .003; this.slide(F, p, q, 1, 1.7, .5, !flat);
  }
  /** 桌椅換了位置：正在走路的客人重新找路 */
  reroute() { for (const c of this.game.customers) if (c.path && c.path.length && WALK.includes(c.state)) this.redo(c); }
  redo(c) { if (c.out) return; if (['leave', 'storm', 'flee'].includes(c.state)) c.path = c.exit(); else c.path = this.W.path(c.pos, c.path.at(-1)); }

  /* ---------- 動作：手怎麼動 ---------- */
  *lifting(F) {
    const G = this.game, { rh, lh, wait, ORI, POSE, hint } = this.K, T = F.kind === 'table', side = V(1, 0, 0).applyAxisAngle(UP, G.yaw), p = F.g.position.clone(); yield* wait(.14, () => { const a = s => p.clone().addScaledVector(side, s * F.R * .8).setY(Math.max(.75, p.y)); rh(T ? a(1) : p.clone().setY(Math.max(.75, p.y)), ORI.hold, POSE.open, 20, G.yaw); if (T) lh(a(-1), ORI.hold, POSE.open, 20, G.yaw); });
    if (F.held || F.to || F.line || this.busy(F) || G.hold || G.purse) return; if (G.co) { if (!(yield* this.K.ask('furn', { a: 'lift', i: this.L.indexOf(F) })) || G.lug !== F) return; } else this.lift(F); sfx.take(); buzz(12); if (!this.told) { this.told = true; hint('按「放下」擺好，按「丟」丟出去', 2.4); } yield* wait(.16);
  }
  *putting() { const F = this.game.lug, s = this.at; if (!F || !s || !s.ok || !this.fits(F, s.p)) return; const yaw = Math.atan2(Math.sin(this.game.yaw), Math.cos(this.game.yaw)); if (this.game.co) { if (!(yield* this.K.ask('furn', { a: 'put', i: this.L.indexOf(F), p: [s.p.x, 0, s.p.z], yaw }))) return; } else this.drop(F, s.p, yaw); yield* this.K.wait(.12); }
  *throwing(power) {
    this.game.threw = this.game.time;
    const G = this.game, F = G.lug, { wait, cam, look } = this.K; if (!F) return; const o = cam.position.clone(), d = look.clone(), a = F.g.position.clone(); this.shoot(F, o, d, a, power, G.co ? G.co.id : 0); if (G.guest) this.co.toss(F, o, d, a, power);
    G.target = null; G.act.soft = G.act.thrown = true; sfx.whoosh(power); buzz(18); yield* wait(.15);
  }
  /** 從眼睛 o 往 d 丟，算出飛到哪裡為止；a 是手上的位置 */
  shoot(F, o, d, a, power, by) {
    const { ray, targets } = this.K; ray.set(o, d); ray.far = 30; const hit = ray.intersectObjects(by ? targets(by) : targets(), false)[0], n = hit ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : null; if (n && n.dot(d) > 0) n.negate(); let s = hit ? hit.distance : 12;
    /* 中心停在離表面一個身體遠的地方，還是在準心的線上，不會插進牆裡 */ if (hit) s -= hit.object.userData.npc || hit.object.userData.mate ? .1 : Math.min((n.y > .7 ? F.hh : F.R) / Math.max(-n.dot(d), .12), s * .6); const r = F.R + .04; for (const [k, a, b] of [['x', ROOM.x0 + r, ROOM.x1 - r], ['z', ROOM.z0 + r, ROOM.z1 - r]]) if (Math.abs(d[k]) > 1e-4) { const e = ((d[k] > 0 ? b : a) - o[k]) / d[k]; if (e > 0) s = Math.min(s, e); } s = Math.max(.35, s);
    const [v0, dv] = FAST[F.kind]; F.power = power; F.man = !!hit && !!(hit.object.userData.npc || hit.object.userData.mate); this.hurl(F, o, d, a, v0 + dv * power, s, n, by);
  }
  /** 手的目標（身體座標）；椅子用右手握住中間的柱子，桌子兩手抬桌邊 */
  hands(s, o) {
    const G = this.game, F = G.lug, { ORI, POSE, PALM, yawQ } = this.K, T = F.kind === 'table', g = s === 'R' ? 1 : -1; if (!T && g < 0) return; const c = this.center(F), q = o.q = yawQ(0, T ? ORI.hold : ORI.spoon, g), t = T ? 'cup' : 'cone', m = PALM[t].clone(); m.x *= g; o.pose = POSE[t]; o.k = 13; if (T) c.add(V(g * F.R * FURN.small.table, F.hh * FURN.small.table - .015, .02)); o.p = c.sub(m.applyQuaternion(q)); this.goal ||= {}; this.goal[s] = o.p.clone();
  }
  center(F) { const G = this.game, c = Math.max(0, Math.min(1, G.charge)), l = this.lift0; const p = V(...FURN.hold[F.kind]).applyAxisAngle(RX, G.sp); p.x += Math.sin(G.bob) * .0025 * (G.sway || 0); p.y += .06 * c + .3 * l; p.z += .1 * c + this.pull; return p; }

  /* ---------- 每一格 ---------- */
  draw(F, k) { const m = new THREE.Matrix4(); if (k) m.multiplyMatrices(F.g.matrixWorld, new THREE.Matrix4().makeScale(k, k, k)).multiply(F.off); else m.makeScale(0, 0, 0); this.W.furnParts[F.kind].set(F.i, m); }
  /** 手上那一件跟著手：手更新完才擺，同一格、同一個偏移量，不會抖 */
  carry(dt) {
    const G = this.game, F = G.lug, { arm, rigQ, rigP } = this.K, T = F.kind === 'table', k = FURN.small[F.kind], p = this.center(F), L = T ? ['R', 'L'] : ['R']; if (dt && this.goal) for (const s of L) if (this.goal[s]) p.addScaledVector(V().subVectors(arm[s].pos, this.goal[s]), 1 / L.length); p.applyQuaternion(rigQ).add(rigP); F.k = Math.min(1, F.k + dt * 5); const e = ease(F.k), g = F.g; g.position.lerpVectors(F.from[0], p, e); g.quaternion.slerpQuaternions(F.from[1], T ? rigQ : TQ.setFromAxisAngle(RX, FURN.tilt).premultiply(rigQ), e); g.updateMatrixWorld(true); const z = 1 + (k - 1) * e; this.hand[F.kind].matrix.multiplyMatrices(g.matrixWorld, new THREE.Matrix4().makeScale(z, z, z)).multiply(F.off);
  }
  /** 面前是牆或貨架時，把東西收近一點，才不會插進去 */
  close(dt) { const { P } = this.K, G = this.game, d = V(-Math.sin(G.yaw), 0, -Math.cos(G.yaw)); let f = 9; if (Math.abs(d.x) > 1e-3) f = Math.min(f, ((d.x > 0 ? ROOM.x1 : ROOM.x0) - P.x) / d.x); if (Math.abs(d.z) > 1e-3) f = Math.min(f, ((d.z > 0 ? ROOM.z1 : ROOM.z0) - P.z) / d.z); this.pull = damp(this.pull, clamp(1.02 - f, 0, .34), 9, dt); }
  update(dt) {
    const G = this.game, F0 = G.lug; if (F0) { this.close(dt); this.carry(dt); this.look(dt); const o = this.ghost[F0.kind], s = this.at; o.visible = true; o.position.copy(s.p); o.rotation.y = G.yaw; this.gm.color.set(s.ok ? 0x4fcf80 : 0xe2402f); }
    for (const F of this.L) {
      if (F.held && F !== F0) { this.follow(F, dt); continue; } if (F.drift) { this.fall(F, dt); F.big = Math.min(1, F.big + dt * 5); F.sync(); continue; } if (G.guest && F.big < 1 && !F.to && !F.line) { F.big = Math.min(1, F.big + dt * 5); F.sync(); }
      if (F.to) { const t = F.to; t.k = Math.min(1, t.k + dt * t.sp); const e = ease(t.k); F.g.position.lerpVectors(t.a, t.p, e).y += Math.sin(t.k * Math.PI) * t.arc; F.g.quaternion.slerpQuaternions(t.b, t.q, e); F.g.updateMatrixWorld(true); this.draw(F, t.big + (1 - t.big) * e); if (t.k >= 1) { F.to = null; this.set(F, t.p.x, t.p.y, t.p.z, ...t.q.toArray()); this.W.phys.addBody(F.b); F.told = false; if (G.guest) { F.sync(); this.on(F); } else if (t.still) { F.b.sleep(); F.hops = 0; F.rest = this.pose(F); F.sync(); this.on(F); this.reroute(); this.K.keep(); } else { F.b.wakeUp(); F.mv = 1e-6; } sfx.thud(.25); } continue; }
      if (F.held) continue; if (F.line) { this.glide(F, dt); continue; } if (G.guest) continue; if (F.big < 1) F.big = Math.min(1, F.big + dt * 5); if (F.b.sleepState === 2) { if (F.mv) this.settle(F); continue; } F.mv += dt; if (F.fly) this.flight(F, dt); if (this.lost(F.b.position)) this.hop(F); else if (F.mv > 9) { F.b.sleep(); this.settle(F); }
    }
    if (!G.guest) for (const c of G.customers) this.free(c, dt);
  }
  /** 飛行中：第一個碰到的人算砸中，一次丟擲只算一次 */
  flight(F, dt) { F.fly += dt; const a = F.last, b = F.last = V().copy(F.b.position); if (!F.live) return; const h = this.meets(F, a, b, F.R * .8 + .2); if (h) this.strike(F, h.c, a.clone().lerp(b, h.k)); }
  /** 從 a 到 b 碰到的第一個人；r 是離中心多近算碰到 */
  meets(F, a, b, r) {
    const d = b.clone().sub(a), G = this.game, L = d.x * d.x + d.z * d.z; let who = null, bq = 2; for (const c of G.customers) { if (c.dead || c.state === 'fall' || c.fleeing) continue; const q = L > 1e-9 ? clamp(((c.pos.x - a.x) * d.x + (c.pos.z - a.z) * d.z) / L, 0, 1) : 1, y = a.y + d.y * q, sat = SIT.includes(c.state) ? .3 : 0; if (Math.hypot(a.x + d.x * q - c.pos.x, a.z + d.z * q - c.pos.z) < r && y - F.hh < c.h + .08 - sat && y + F.hh > .1 && q < bq) { bq = q; who = c; } } if (G.co) for (const [id, o] of [[1, G.player], ...[...G.mates].filter(e => e[1].state).map(e => [e[0], e[1].pos])]) { if (id === F.by) continue; const q = L > 1e-9 ? clamp(((o.x - a.x) * d.x + (o.z - a.z) * d.z) / L, 0, 1) : 1, y = a.y + d.y * q; if (Math.hypot(a.x + d.x * q - o.x, a.z + d.z * q - o.z) < r && y - F.hh < 1.66 && y + F.hh > .1 && q < bq) { bq = q; who = { mate: id, pos: o, h: 1.6 }; } } return who ? { c: who, k: bq } : null;
  }
  strike(F, c, p) {
    const G = this.game, { fx } = this.K, b = F.b, v = V().copy(b.velocity), dir = v.clone().setY(0).normalize(), T = F.kind === 'table', str = clamp(.45 + F.power * .4 + (T ? .2 : 0), 0, 1); F.live = false; this.stats.hits++; b.velocity.set(-v.x * .22, Math.max(.9, v.y * .2), -v.z * .22); b.angularVelocity.set(rr(-4, 4), rr(-2, 2), rr(-4, 4)); const at = V(c.pos.x, clamp(p.y, .5, c.h), c.pos.z).addScaledVector(dir, -.24);
    if (G.co) this.tell({ a: 'hit', i: this.L.indexOf(F), npc: c.mate ? 0 : c.id, p: p.toArray().map(R4), at: at.toArray().map(R4), dir: dir.toArray().map(R4), str: R4(str) }); if (c.mate) { this.co.hit(F, c.mate, at, dir, str); sfx.thud(.6 + str * .4); return; } if (F.by) c.foe = F.by;
    c.hit(dir, str, T || F.power > .5, c.rough !== 'odd'); /* 亂點餐的客人只怕冰 */ this.smack(F, c, at, dir, str); G.lastHit = { kind: 'npc', str, has: false, furn: F.kind }; for (const o of G.customers) if (o !== c) { const q = dist(o.pos, c.pos); if (q < 2.4) o.dodge(1 - q / 2.6); }
  }
  /** 砸到客人的樣子和聲音 */
  smack(F, c, at, dir, str) {
    const G = this.game, { fx, cam } = this.K; fx.ring(at, dir.clone().negate(), str * 1.9 + .3); sfx.thud(.6 + str * .4); sfx.clack(1); G.shake((.01 + .014 * str) * (G.co ? clamp(1.4 - at.distanceTo(cam.position) / 4, 0, 1) : 1)); if (!G.co) G.stop = .05; if (!G.co || F.by === G.co.id) buzz(45); G.bonk.hit({ who: c, src: F.kind, p: at, dir, str });
  }
  /** 客人走不動：先重新找路，再不行就讓他擠過去，不會卡死 */
  free(c, dt) { if (!WALK.includes(c.state) || !c.path || !c.path.length) { c.idle = 0; c.ghost = false; c.was0 = null; return; } if (!c.was0 || dist(c.was0, c.pos) > .2) { c.was0 = c.pos.clone(); c.idle = 0; if (c.ghost && (c.ghost -= 1) <= 0) c.ghost = false; return; } const o = c.idle; c.idle += dt; if (o < 2 && c.idle >= 2) this.redo(c); if (c.idle >= 4) { c.idle = 0; c.ghost = 6; if (!c.out && c.state !== 'leave' && c.state !== 'storm') c.path = [c.path.at(-1)]; } }

  /* ---------- 座位：跟著椅子走 ---------- */
  /** 找一張站得好好、沒人坐、走得到的椅子；旁邊有桌子就面向桌子。回傳 {f, table, front, yaw} */
  seat() {
    const m = this.reach(), T = this.L.filter(f => f.kind === 'table' && f.r > 0 && f.up > .97), O = [];
    for (const f of this.L) {
      if (f.kind !== 'chair' || f.used || f.r < 0 || f.fly || f.up <= .97 || f.b.position.y >= f.hh + .05) continue; const c = f.g.position; let t = null, n = .95; for (const o of T) { const d = dist(o.g.position, c); if (d < n) { n = d; t = o; } } const e = V(0, 0, 1).applyQuaternion(f.g.quaternion), d0 = t ? c.clone().sub(t.g.position).setY(0).normalize() : V(e.x, 0, e.z).normalize();
      for (const a of t ? [0, .6, -.6, 1.2, -1.2] : [0, .8, -.8, 1.6, -1.6, 2.4, -2.4, 3.14]) { const d = d0.clone().applyAxisAngle(UP, a), front = V(c.x, 0, c.z).addScaledVector(d, .48); if (!this.got(m, front.x, front.z)) continue; O.push({ f, table: t, front, yaw: t ? Math.atan2(-d0.x, -d0.z) : Math.atan2(d.x, d.z) }); break; }
    } return O.length ? O[Math.floor(rnd() * O.length)] : null;
  }

  /* ---------- 存檔 ---------- */
  /** 動過的才存：[第幾件, x, y, z, 方向…]。拿在手上、飛在半空的，存原本的位置 */
  save() { const o = []; this.L.forEach((F, i) => { if (F.rest.some((v, k) => Math.abs(v - F.home[k]) > 1e-3)) o.push([i, ...F.rest.map(v => +v.toFixed(3))]); }); return o; }
  /** 沒有存檔、舊存檔、壞掉的資料：放回原位 */
  load(l) {
    const want = this.L.map(F => F.home); if (Array.isArray(l)) for (const e of l) if (Array.isArray(e) && this.L[e[0]] && e.length === 8 && e.every(Number.isFinite) && Math.hypot(...e.slice(4)) > .5 && !this.lost({ x: e[1], y: e[2], z: e[3] })) want[e[0]] = e.slice(1); const F0 = this.game.lug; if (F0) this.letgo(F0); this.at = null;
    this.L.forEach((F, i) => { const w = want[i]; if (!F.held && !F.to && !F.mv && !F.line && this.pose(F).every((v, k) => Math.abs(v - w[k]) < 2e-3)) return; const away = F.held || F.to || F.line; /* 直線飛到一半的也不在物理世界裡 */ F.held = false; F.by = 0; F.to = F.line = F.drift = F.want = null; F.fly = F.mv = F.hops = 0; F.live = false; F.big = 1; F.b.linearDamping = .25; F.b.angularDamping = .35; if (away) this.W.phys.addBody(F.b); this.set(F, ...w); F.b.sleep(); F.sync(); this.on(F); F.rest = w; });
    for (const F of this.L) if (F.rest !== F.home && this.stray(F, F.b.position)) { this.set(F, ...F.home); F.b.sleep(); F.sync(); F.rest = F.home; this.ver++; }
  }
}
