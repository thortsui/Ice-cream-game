// 拖把：靠在洗手台旁邊，一直可以用。拿著對準髒的地方按住「互動」就擦掉；輕點乾淨的地方（或對準架子）就收回去；「丟」丟出去，幾秒後自己回到架上
// 全店只有一支。多人模式由房主決定誰拿著、擦了哪裡、丟中誰（judge），結果每個人都照做（hear）
import * as THREE from 'three';
import { Vec3 } from 'cannon-es';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, rr, clamp, damp, ease, lathe, mesh, rbox, sfx, buzz } from './kit.js';
import { ROOM, TOP } from './world.js';
import { DONE } from './guide.js';

/* ---------- 可調整的數值 ---------- */
export const MOP = {
  at: [1.2, ROOM.z1 - .16], far: 1.8, // 架子的位置；拖把頭最遠伸到幾公尺
  r: .23, sweep: .15, beat: 9, tick: .07, // 擦掉的半徑、左右擺多寬、擺多快、每隔幾秒擦一次（公尺、弧度／秒）
  tap: .25, fade: .6, pull: .42, // 按得比這個短、又沒擦到東西就是收拖把；擦掉的東西多快淡掉；髒東西離準心多近會自己靠過去
  fly: 12, back: 3, home: .5, power: .5, // 丟出去的速度；落地幾秒後回架上、回去花幾秒；打到人的力道
};
const UP = V(0, 1, 0), L0 = 1.42, Q = () => new THREE.Quaternion(), HARD = ['cone', 'cup', 'bowl', 'shake', 'spoon'], q0 = Q(), arr = v => [v.x, v.y, v.z].map(n => Math.round(n * 1000) / 1000);

/* ================= 造型：柄、拖把頭、架子各一個網格 ================= */
const tint = (g, c, f) => { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = p.count, a = new Float32Array(n * 3), k = new THREE.Color(c); for (let i = 0; i < n; i++) { if (f) k.set(c).multiplyScalar(f(p.getX(i), p.getY(i), p.getZ(i))); k.toArray(a, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const q of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(q)) g.deleteAttribute(q); return g; };
/** 拖把頭：一圈胖胖的布條，原點在底面中央 */
function headGeo() {
  const l = []; for (let q = 0; q < 2; q++) for (let i = 0, n = q ? 8 : 14; i < n; i++) { const a = i / n * 6.283 + q * .3, R = (q ? .075 : .135) + .012 * Math.sin(i * 2.7), c = new THREE.CatmullRomCurve3([V(0, .118, 0), V(Math.cos(a) * R * .5, .108, Math.sin(a) * R * .5), V(Math.cos(a + .1) * R * .93, .055, Math.sin(a + .1) * R * .93), V(Math.cos(a + .22) * R * 1.08, .018, Math.sin(a + .22) * R * 1.08)]), g = new THREE.TubeGeometry(c, 7, q ? .02 : .0215, 7), e = new THREE.SphereGeometry(q ? .02 : .0215, 7, 5).translate(...c.getPoint(1).toArray()), k = i % 3 ? 1 : .9; l.push(tint(g, 0xf3ead6, (x, y) => k * (.8 + Math.min(.2, y * 2.2))), tint(e, 0xf3ead6, () => k * .82)); }
  l.push(tint(lathe([[.001, .1], [.05, .1], [.054, .115], [.05, .14], [.026, .165], [.02, .2], [.001, .2]], 20), 0x3d74a5)); return mergeGeometries(l);
}
/** 柄：長度 1，畫的時候再拉長 */
const poleGeo = () => mergeGeometries([tint(new THREE.CylinderGeometry(.0135, .0145, .93, 14).translate(0, .465, 0), 0xc08a52), tint(new THREE.CylinderGeometry(.0165, .0165, .07, 14).translate(0, .955, 0), 0x3d74a5), tint(new THREE.SphereGeometry(.0165, 14, 8).scale(1, .75, 1).translate(0, .99, 0), 0x3d74a5)]);
/** 牆上的木架和地上的接水盤 */
function rackGeo() { const [x, z] = MOP.at, w = ROOM.z1; return mergeGeometries([tint(rbox(.3, .075, .03, .01), 0x9c6a3d).translate(x, 1.3, w - .016), ...[-1, 1].map(s => tint(rbox(.026, .03, .11, .008), 0xc99a42).translate(x + s * .034, 1.3, w - .075)), tint(new THREE.CylinderGeometry(.16, .16, .008, 30).translate(x, .004, z), 0x35638e), tint(new THREE.TorusGeometry(.162, .013, 8, 34).rotateX(Math.PI / 2).translate(x, .013, z), 0x3d74a5)]); }

export class Mop {
  /** X：主程式提供的手、鏡頭、髒東西…（見 game.js 的 main） */
  constructor(game, X) {
    this.game = game; this.X = X; const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62 }), g = this.g = new THREE.Group(); this.head = mesh(headGeo(), m); this.pole = mesh(poleGeo(), m); g.add(this.head, this.pole); for (const o of g.children) o.frustumCulled = false; this.rack = mesh(rackGeo(), m); X.scene.add(g, this.rack);
    this.H = V(); this.U = V(0, 1, 0); this.N = V(0, 1, 0); this.L = L0; this.stats = { wiped: 0, hits: 0 }; this.reset(); if (game.teach) game.teach.add(this.lesson());
  }
  get me() { return this.game.co ? this.game.co.id : 1; }
  /** 架上那支立著的位置：頭在接水盤、柄靠著牆 */
  get spot() { const [x, z] = MOP.at; return V(x, 1.02, z); }
  reset() { this.by = 0; this.at = 'rack'; this.t = 0; this.fly = null; this.game.mop = null; this.act = null; this.dirt = null; this.look = 0; this.shelve(); }
  shelve() { const [x, z] = MOP.at; this.set(V(x, .012, z), V(0, 1.3, ROOM.z1 - .075 - z).normalize(), UP, L0); this.shadow(true); }
  shadow(v) { this.head.castShadow = this.pole.castShadow = this.head.receiveShadow = this.pole.receiveShadow = v; }
  /** h 拖把頭底面、u 柄的方向、n 頭貼著的表面朝哪裡、l 柄長 */
  set(h, u, n, l) { this.H.copy(h); this.U.copy(u); this.N.copy(n); this.L = l; this.head.position.copy(h); this.head.quaternion.setFromUnitVectors(UP, V().copy(n).lerp(u, .3).normalize()); const c = V(0, .15, 0).applyQuaternion(this.head.quaternion).add(h), e = V().copy(h).addScaledVector(u, l), d = e.sub(c); this.pole.position.copy(c); this.pole.scale.set(1, d.length(), 1); this.pole.quaternion.setFromUnitVectors(UP, d.normalize()); }

  /* ================= 髒東西 ================= */
  /** 離 p 不到 r 的髒東西，逐一交給 f；錢、客人身上的、貨架上的、手上的都不算 */
  each(p, r, f) {
    const { X, game: G } = this, v = V(), near = (q, e = 0) => Math.abs(q.y - p.y) < r + .05 && q.distanceTo(p) < r + e;
    for (const s of X.fx.sp) { if (s.fade || s.npc) continue; v.copy(s.p); if (s.parent) { if (s.fu && s.r < .001) continue; v.applyMatrix4(s.parent.matrixWorld); if (this.inHand(s.parent)) continue; } if (near(v, Math.min(.16, s.r * .6))) f('sp', s, v); }
    for (const o of G.loose) if (!o.fade && HARD.includes(o.type) && near(o.g.position, .06)) f('loose', o, o.g.position);
    for (const o of G.props.peels) if (o.t >= 1 && !o.end && near(o.p, .08)) f('peel', o, o.p);
    X.crumbs().near(p, r, (e, q) => f('crumb', e, q));
  }
  inHand(o) { const h = this.game.hold && this.game.hold.root; for (; o; o = o.parent) if (o === h || o.userData.held) return true; return false; }
  /** 擦掉 p 附近的；回傳幾樣 */
  wipe(p, dir) {
    const { X, game: G } = this, S = G.slip, l = []; this.each(p, MOP.r, (k, o) => l.push([k, o])); if (l.length) G.spark.clean(p); for (const [k, o] of l) if (k === 'sp') { o.fade = MOP.fade; o.slide = 0; } else if (k === 'loose') { o.fade = MOP.fade; if (dir) { o.b.wakeUp(); o.b.velocity.set(dir.x * 1.4 + rr(-.3, .3), .5, dir.z * 1.4 + rr(-.3, .3)); } } else if (k === 'peel') o.end = .3; else X.crumbs().drop(o);
    if (p.y < .3) for (const h of S.pools.slice()) if (Math.hypot(h.p.x - p.x, h.p.z - p.z) < MOP.r + .1) { S.remove(h); l.push(0); } return l.length;
  }
  /** 離 p 最近的一樣 */
  nearest(p, r) { let b = null, d = 9; this.each(p, r, (k, o, q) => { const e = q.distanceTo(p); if (e < d) { d = e; b = q.clone(); } }); return b; }
  /** 視線打到的表面；太遠的地板拉回搆得到的地方 */
  aim() {
    const { X } = this, c = X.cam.position, d = X.look, P = X.P; X.ray.set(c, d); X.ray.far = 4; const h = X.ray.intersectObjects(X.targets(this.me).filter(o => !o.userData.npc && !o.userData.mate), false)[0]; let p, n; if (h) { p = h.point; n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (n.dot(d) > 0) n.negate(); }
    const l = p ? Math.hypot(p.x - P.x, p.z - P.z) : 9; if (l > MOP.far) { const f = V(d.x, 0, d.z).normalize(); p = V(P.x, 0, P.z).addScaledVector(f, MOP.far); n = UP; const w = this.block(c, p); if (w) { p = w.p; n = w.n; } } return { p, n };
  }
  /** 眼睛到 p 中間有沒有東西擋著 */
  block(a, p) { const { X } = this, d = p.clone().sub(a), L = d.length(); X.ray.set(a, d.divideScalar(L)); X.ray.far = L - .02; const h = X.ray.intersectObjects(X.targets(this.me).filter(o => !o.userData.npc && !o.userData.mate), false)[0]; return h && { p: h.point, n: h.face.normal.clone().transformDirection(h.object.matrixWorld) }; }

  /* ================= 拿、收、擦、丟 ================= */
  options(add, need) { const G = this.game, busy = G.hold || G.purse; if (this.at === 'hand') { if (this.by !== this.me) add('mop', this.spot, .2, .05, '拖把', need('有人正在用拖把')); return; } /* 丟出去之後不用等它自己回來：對準架子或地上的拖把都能馬上再拿 */ const run = busy ? need('先空出手，才能拿拖把') : () => this.take(); add('mop', this.spot, .2, .05, '拿拖把', run, { tall: 1.35, lo: .3 }); if (this.at === 'floor') add('mop', V().copy(this.H).addScaledVector(this.U, .7), .22, .05, '拿拖把', run); }
  /** 拿著的時候，「互動」只有擦和收 */
  target() { return { id: 'mopping', pos: this.X.P, reach: 9, d: 0, label: this.dirt ? '擦掉' : '收拖把', run: () => this.mopping() }; }
  *take() {
    const { X, game: G } = this, s = this.spot, co = G.co, q = co && co.ask('mop', { a: 'take' }); if (this.at !== 'rack' && !q) { this.hear({ a: 'take', by: 1 }); sfx.take(); G.act.soft = true; this.tell(); return; } yield* X.wait(.24, () => { X.rh(V(s.x - .02, 1.06, s.z - .03), X.ORI.hold, X.POSE.spoon, 20); X.lh(V(s.x - .05, .8, s.z - .04), X.ORI.hold, X.POSE.spoon, 18); }); if (q) { if (!(yield* X.ask(q))) return; } else if (this.at === 'hand' || G.hold || G.purse) return; else this.hear({ a: 'take', by: 1 }); sfx.take(); this.tell(); G.act.soft = true; yield* X.wait(.1);
  }
  /** 第一次拿起來：說一句怎麼用 */
  tell() { const T = this.game.teach; if (T) T.say('按住「互動」擦，按「丟」丟出去', null, { once: 'mop', sec: 3.5 }); }
  *mopping() {
    const { X, game: G } = this, co = G.co, a = { t: 0, k: 0, p: null, n: V(0, 1, 0), hit: 0 }, w = V(); let beat = 0, sent = 0, snd = 0; this.act = a;
    try {
      while (this.mine && (G.held || a.t < .12)) {
        const dt = yield; a.t += dt; const s = this.aim(), d = this.nearest(s.p, MOP.pull); w.copy(s.p); if (d && Math.abs(V().copy(d).sub(s.p).dot(s.n)) < .12) w.lerp(d, .65); if (!a.p) { a.p = w.clone(); a.n.copy(s.n); } a.p.lerp(w, 1 - Math.exp(-11 * dt)); a.n.lerp(s.n, 1 - Math.exp(-12 * dt)).normalize(); a.k = Math.min(1, a.k + dt * 5.5);
        if (a.t < .13) continue; if ((beat -= dt) <= 0) { beat = MOP.tick; const h = this.tipAt(a), e = V(Math.cos(a.t * MOP.beat), 0, 0).applyAxisAngle(UP, G.yaw), n = this.wipe(h, e); if (n) { a.hit += n; this.stats.wiped += n; buzz(10); } if (co && (sent -= MOP.tick) <= 0) { sent = .14; co.ask('mop', { a: 'wipe', p: arr(h) }); } } if ((snd -= dt) <= 0) { snd = Math.PI / MOP.beat; sfx.mop ? sfx.mop() : sfx.soft(); }
      }
    } finally { this.act = null; this.ease = { p: a.p, n: a.n, k: a.k }; }
    if (this.mine && a.t < MOP.tap && !a.hit) { if (co) { if (!(yield* X.ask('mop', { a: 'back' }))) return; } else this.hear({ a: 'back' }); sfx.clack(.4); G.act.soft = true; yield* X.wait(.1); }
  }
  get mine() { return !!this.game.mop; }
  /** 這一刻拖把頭在哪裡：沿著表面左右擺 */
  tipAt(a) { const side = V(1, 0, 0).applyAxisAngle(UP, this.game.yaw), p = side.addScaledVector(a.n, -side.dot(a.n)).normalize().multiplyScalar(Math.sin(a.t * MOP.beat) * MOP.sweep * a.k).add(a.p).addScaledVector(a.n, .006); const m = .13; p.x = clamp(p.x, ROOM.x0 + (Math.abs(a.n.x) > .5 ? .005 : m), ROOM.x1 - (Math.abs(a.n.x) > .5 ? .005 : m)); return p; }
  *hurl(power) {
    this.game.threw = this.game.time;
    const { X, game: G } = this; if (!this.mine) return; /* 放手就飛出去，沒有預備動作 */
    X.ray.set(X.cam.position, X.look); X.ray.far = 30; const h = X.ray.intersectObjects(X.targets(this.me), false)[0], to = h ? h.point : X.cam.position.clone().addScaledVector(X.look, 12), p = X.cam.position.clone().addScaledVector(X.look, .35).add(V(.12, -.12, 0).applyAxisAngle(UP, G.yaw)), v = to.sub(p).normalize().multiplyScalar(MOP.fly * (.8 + .5 * power)), d = { a: 'throw', p: arr(p), v: arr(v) };
    if (G.co) { if (!(yield* X.ask('mop', d))) return; } else this.hear({ ...d, by: 1 }); G.target = null; G.act.soft = G.act.thrown = true; sfx.whoosh(power); buzz(15); yield* X.wait(.17, k => X.rh(X.cam.position.clone().addScaledVector(X.look, .62).add(V(.08, -.12 - k * .06, 0).applyAxisAngle(UP, G.yaw)), X.ORI.reach, X.POSE.open, 26, G.yaw));
  }

  /* ================= 多人：房主裁定、大家照做 ================= */
  /** 房主：from 想做的事行不行；行就告訴所有人。單人不會走到這裡 */
  /** 這位玩家正拿著拖把 */
  held(id) { return this.at === 'hand' && this.by === id; }
  judge(d, from) {
    const co = this.game.co, own = this.by === from; if (d.a === 'take') { if (this.at === 'hand') return { no: 'busy' }; if (co.L.in('h' + from) || co.L.in('p' + from)) return { no: 'full' }; if (co.far(from, this.spot) && (this.at !== 'floor' || co.far(from, V().copy(this.H).addScaledVector(this.U, .7)))) return { no: 'far' }; } else if (!own) return { no: 'gone' };
    if ((d.a === 'wipe' || d.a === 'throw') && (!d.p || d.p.length !== 3 || co.far(from, { x: d.p[0], z: d.p[2] }, MOP.far + .3))) return { no: 'far' }; if (d.a === 'throw' && (!d.v || d.v.length !== 3 || Math.hypot(...d.v) > MOP.fly * 1.4)) return { no: 'bad' }; if (d.a === 'wipe' && co.slow(from, 'mop', 1, 10, 12)) return { no: 'busy' };
    const e = { ...d, by: from }; co.tell('mop', e); this.hear(e); return { ok: 1 };
  }
  hear(d) {
    const G = this.game; if (d.a === 'take') { this.fly = this.vy = null; this.by = d.by; this.at = 'hand'; this.ease = null; this.grab = 0; this.from = [this.H.clone(), this.U.clone()]; if (d.by === this.me) G.mop = this; this.shadow(d.by !== this.me); }
    else if (d.a === 'wipe') { if (d.by !== this.me) { this.wipe(V(...d.p)); } this.scrub = { p: V(...d.p), t: .35 }; }
    else if (d.a === 'throw') { this.free(); this.at = 'fly'; this.fly = { p: V(...d.p), v: V(...d.v), by: d.by, t: 0, r: Math.atan2(-d.v[0], -d.v[2]) }; this.shadow(true); }
    else if (d.a === 'back') { this.free(); this.home(); }
  }
  free() { this.by = 0; if (this.mine) { this.game.mop = null; this.ease = null; } this.shadow(true); }
  home() { this.at = 'home'; this.t = 0; this.from = [this.H.clone(), this.U.clone(), this.L]; }
  /** 有人離開：他拿著的拖把回架上（房主呼叫） */
  left(id) { if (this.by !== id) return; const e = { a: 'back', by: id }; this.game.co.tell('mop', e); this.hear(e); }
  /** 剛進來的人：現在是誰拿著 */
  join(by) { this.reset(); if (by) this.hear({ a: 'take', by }); }

  /* ================= 每一格 ================= */
  update(dt) {
    const { X, game: G } = this; if (this.mine && (G.hold || G.lug || G.prop)) { if (!G.co) this.hear({ a: 'back' }); } if (this.mine && (this.look -= dt) <= 0) { this.look = .1; this.dirt = this.nearest(this.aim().p, MOP.pull); } if (this.scrub && (this.scrub.t -= dt) <= 0) this.scrub = null;
    if (this.at === 'hand' && !this.mine) { const m = G.mates.get(this.by); if (m && m.state) this.carried(m, dt); return; }
    if (this.at === 'fly') this.soar(dt); else if (this.at === 'floor') { this.t += dt; if (this.vy != null) { this.vy -= 9.8 * dt; const y = Math.max(this.fy, this.H.y + this.vy * dt); this.set(this.H.setY(y), this.U, this.N, L0); if (y <= this.fy) { if (this.vy < -1) sfx.clack(.7); this.vy = null; } } this.tip = damp(this.tip, 0, 9, dt); this.set(this.H, this.U.setY(this.tip).normalize(), this.U, L0); if (this.t > MOP.back) this.home(); }
    else if (this.at === 'home') { this.t = Math.min(1, this.t + dt / MOP.home); const [x, z] = MOP.at, k = ease(this.t), h = this.from[0].clone().lerp(V(x, .012, z), k), u = this.from[1].clone().lerp(V(0, 1.3, ROOM.z1 - .075 - z).normalize(), k); h.y += Math.sin(this.t * Math.PI) * .25; if (u.lengthSq() < .01) u.set(0, 1, 0); this.set(h, u.normalize(), UP.clone().lerp(this.from[1], 1 - k).normalize(), this.from[2] + (L0 - this.from[2]) * k); if (this.t >= 1) { this.at = 'rack'; this.shelve(); sfx.clack(.5); } }
  }
  /** 直直飛出去，邊飛邊轉；撞到第一樣東西就掉下來 */
  soar(dt) {
    const { X, game: G } = this, f = this.fly, a = f.p.clone(); f.t += dt; f.p.addScaledVector(f.v, dt); const d = f.p.clone().sub(a), L = d.length(); if (L < 1e-6) return; d.divideScalar(L); X.ray.set(a, d); X.ray.far = L + .05; const h = X.ray.intersectObjects(X.targets(f.by), false)[0], s = f.t * 13; this.set(f.p.clone().addScaledVector(V(Math.sin(f.r) * Math.cos(s), -Math.sin(s), Math.cos(f.r) * Math.cos(s)), .7), V(-Math.sin(f.r) * Math.cos(s), Math.sin(s), -Math.cos(f.r) * Math.cos(s)), this.U, L0); if (!h && f.t < 3) return;
    const p = h ? h.point.clone().addScaledVector(d, -.22) : f.p, x = clamp(p.x, ROOM.x0 + .2, ROOM.x1 - .2), z = clamp(p.z, ROOM.z0 + .2, ROOM.z1 - .2), bar = G.world.onBar(x, z) && p.y > TOP; this.fly = null; this.at = 'floor'; this.t = 0; this.fy = (bar ? TOP : 0) + .07; this.vy = 0; const c = Math.cos(f.r + 1.2), e = Math.sin(f.r + 1.2); this.tip = .5; this.set(V(x, Math.max(this.fy, p.y), z), V(e, .5, c).normalize(), V(e, .2, c).normalize(), L0); if (h) this.struck(h, d, f);
  }
  /** 打到誰：和一般的砸一樣算一次。只有單人或房主判定，其他人只聽到聲音 */
  struck(h, d, f) {
    const { X, game: G } = this, o = h.object.userData, dir = V(d.x, 0, d.z).normalize(); sfx.thud(.8); sfx.clack(.8); X.fx.ring(h.point, h.face.normal.clone().transformDirection(h.object.matrixWorld), .3); if (o.npc) G.bonk.hit({ who: o.npc, src: 'mop', p: h.point, dir, str: .6 }); if (G.guest) return; if (o.npc) { this.stats.hits++; o.npc.foe = f.by; o.npc.hit(dir, MOP.power, false); } else if (o.mate) { this.stats.hits++; G.knock(o.mate, dir, { src: 'mop' }); }
    else if (o.furn) { const F = o.furn, k = F.kind === 'table' ? 8 : 4, p = h.point; F.b.wakeUp(); F.b.applyImpulse(new Vec3(dir.x * k, k * .14, dir.z * k), new Vec3(p.x - F.b.position.x, p.y - F.b.position.y, p.z - F.b.position.z)); if (F.used && ['eat', 'sit', 'stand'].includes(F.used.state)) F.used.hit(dir, .4, true); } if (o.npc || o.mate) buzz(35); for (const c of G.customers) if (c !== o.npc && Math.hypot(c.pos.x - h.point.x, c.pos.z - h.point.z) < 1.6) c.dodge(.5);
  }

  /* ================= 拿在手上 ================= */
  /** 沒有在擦的時候：斜斜地拿在身體前面，頭在左下。身體座標 */
  pose(k, t) { const G = this.game, w = Math.min(.17, X0(this.X.cam) * .62), h = V(-w - .16, -.6, -.66), r = V(w * .75, -.235, -.46), c = this.cock || 0; h.y += Math.sin(G.bob * 2) * .003 * G.sway; { const d = Math.max(0, -G.sp - .25) * .3; h.y -= d; r.y -= d; } /* 低頭時放低一點，看得到地板 */ if (G.charge > .08) { const q = Math.min(1, G.charge); r.add(V(.05 * q, .06 * q, .14 * q)); h.add(V(.05 * q, .06 * q, .14 * q)); } return { h, r }; }
  /** 這一格拖把該在哪裡（世界座標），兩隻手握在柄上哪裡。每格算一次，手和拖把都照它 */
  plan() {
    const { X, game: G } = this, R = X.arm.R.root, e = this.pose(), a = this.act || this.ease, k = a && a.p ? ease(a.k) : 0, w = v => R.localToWorld(v); let h = w(e.h.clone()), r = w(e.r.clone()), n = V().subVectors(r, h).normalize(), s1 = Math.min(1.3, r.distanceTo(h)), gap = .36; if (this.act && this.act.p) this.last = this.tipAt(this.act);
    if (k > 0) { const t = this.act ? this.last : a.p, b = w(V(.2 + Math.sin((a.t || 0) * MOP.beat) * .025, -.64, -.2)), far = b.distanceTo(t); if (far > 1.38) b.lerp(t, 1 - 1.38 / far); h.lerp(t, k); r.lerp(b, k); n.lerp(a.n, k).normalize(); s1 = r.distanceTo(h); } const u = r.clone().sub(h).divideScalar(s1); this.fresh = true; return this.now = { h, u, n, s1, s2: Math.max(.24, s1 - gap), l: clamp(s1 + .1 + (1 - k) * .3, .6, 1.5) };
  }
  /** 手的目標：右手在上、左手在下，手掌包住柄。o 的座標是身體座標 */
  hands(s, o) { const { X } = this, p = s === 'R' ? this.plan() : this.now || this.plan(), g = s === 'R' ? 1 : -1, root = X.arm[s].root, at = root.worldToLocal(p.h.clone().addScaledVector(p.u, s === 'R' ? p.s1 : p.s2)), u = p.u.clone().applyQuaternion(q0.copy(root.quaternion).invert()), q = X.yawQ(0, X.ORI.hold, g).premultiply(Q().setFromUnitVectors(UP, u)), c = X.PALM.spoon.clone(); c.x *= g; o.q = q; o.p = at.sub(c.applyQuaternion(q)); o.pose = X.POSE.spoon; o.k = this.act ? 30 : 22; }
  /** 手更新完才擺拖把：跟著右手實際的位置走，柄不會離開手 */
  place(dt) {
    if (!this.mine || !this.now) return; const { X } = this, p = this.now, k = this.grab = Math.min(1, this.grab + dt * 6), grip = s => { const c = X.PALM.spoon.clone(); if (s === 'L') c.x *= -1; return X.arm[s].grip.localToWorld(c); }, pt = (s, d) => grip(s).sub(V().copy(p.h).addScaledVector(p.u, d)); if (!this.fresh) { const a = grip('R'), u = a.clone().sub(grip('L')).normalize(); this.set(a.addScaledVector(u, -p.s1), u, u, p.l); return; } this.fresh = false; const e = pt('R', p.s1).add(pt('L', p.s2)).multiplyScalar(.5); if (e.length() > .3) e.setLength(.3); const h = p.h.clone(), top = p.h.clone().addScaledVector(p.u, p.s1).add(e); if (!this.act) h.add(e); const u = top.sub(h).normalize();
    if (k < 1) { const q = ease(k); h.lerp(this.from[0], 1 - q); u.lerp(this.from[1], 1 - q).normalize(); } this.set(h, u, p.n, p.l); if (this.ease && (this.ease.k -= dt * 5) <= 0) this.ease = null;
  }
  /** 別的玩家拿著：照他兩隻手的位置擺；正在擦就把頭放到擦的地方 */
  carried(m, dt) { const a = m.hand('R'), b = m.hand('L'), h = this.scrub ? this.scrub.p.clone() : b.clone().addScaledVector(V().subVectors(b, a).normalize(), .35), u = a.clone().sub(h), l = u.length() || 1; this.mk = damp(this.mk || 0, this.scrub ? 1 : 0, 10, dt); this.set(h.lerp(this.mh || h, Math.exp(-16 * dt)), u.divideScalar(l), this.scrub ? UP : u, clamp(l + .15, .7, 1.7)); this.mh = this.H.clone(); }

  /* ================= 第一次有髒東西時的箭頭 ================= */
  lesson() {
    let n = null; return { id: 'mop', lock: 'mop', name: '拖把', fresh: true, loud: true, can: g => { const T = g.teach, other = T.list.some(t => t.id !== 'mop' && !T.done.has(t.id) && g.open(t.lock) && (!t.can || t.can(g))), ok = !other && !g.hold && !g.purse && !g.lug && !g.prop && (this.mine || this.at === 'rack' && !!this.mess()); if (!ok && !(n != null && this.stats.wiped > n)) { n = null; return false; } return true; },
      step: x => { if (n == null) n = this.stats.wiped; if (this.stats.wiped > n) return DONE; if (!this.mine) return x.at('mop_take', { x: this.spot.x, y: 1.3, z: this.spot.z - .1 }, .12, '地上髒了，按「互動」拿拖把'); const p = this.mess(); return p && x.at('mop_wipe', p, .22, '按住「互動」擦掉'); } };
  }
  /** 離玩家最近、站在店裡看得到的一處髒東西 */
  mess() { const G = this.game, P = this.X.P; if (this.mt > G.time && this.mt < G.time + 1) return this.mp; this.mt = G.time + .5; let b = null, d = 7; const v = V(), t = p => { const e = Math.hypot(p.x - P.x, p.z - P.z); if (e < d && p.y < 1.2) { d = e; b = p.clone(); } }; for (const s of this.X.fx.sp) if (!s.fade && !s.npc && s.r > .05) { v.copy(s.p); if (s.parent) v.applyMatrix4(s.parent.matrixWorld); t(v); } for (const h of G.slip.things) t(h.g.position); return this.mp = b; }
}
const X0 = cam => Math.tan(Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect)) * .5;
