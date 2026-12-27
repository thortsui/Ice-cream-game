// 特殊客人：暴躁的西裝客、亂點餐的客人、黑道，以及管理他們的總管
// 多人模式：think() 只有房主跑，show()／pose() 每個人都跑；途中變化用 say() 送出、heard() 收下
import * as THREE from 'three';
import { V, rnd, rr, clamp, damp, ease, mat, mesh, rbox, models, loadExtra, sfx } from './kit.js';
import { Customer, price, ik, wp } from './npc.js';
import { BAR, ROOM } from './world.js';
import { makePiece } from './coins.js';
import { DOOR } from './lounge.js';
import { DISHES } from './dishes.js';
import { HAIR, growHair, growHood, wear } from './hair.js';
import { Rush, Robber } from './rush.js';

/* ---------- 可調整的數值 ---------- */
export const ROUGH = {
  need: 'tops', // 這樣東西解鎖、而且教學做完，才會有特殊客人
  suit: .145, odd: 1 / 12, rush: 1 / 8, // 西裝客、亂點餐的客人、很急的客人各占全部客人的比例
  hurry: { sec: 30, hot: 10 }, // 很急的客人：等幾秒、剩幾秒泡泡變紅
  heist: { every: [450, 510], old: 60, run: 2.3, take: .9, stay: .75, flee: 2.2, scared: 3.2 }, // 劫匪：隔幾秒一次；錢在托盤上放超過幾秒才會來；衝進來多快、拿錢幾秒、拿到後停多久、帶錢跑多快、被砸後跑多快
  first: [40, 70], thug: [108, 128], // 第一位黑道、之後每位黑道隔幾秒（時間到了，下一位進門的就是他）
  max: { suit: 2, odd: 2, thug: 1, rush: 2 }, keep: 1, // 同時最多幾位；每一隊至少留幾個位子給正常客人
  tip: .2, // 西裝客滿意時多給的小費
  aim: .6, wad: { acc: 85, paid: .3, speed: 7.5, dist: .4 }, // 瞄準幾秒；丟出的錢＝他那份餐在這個分數的價錢，已經付過錢就只剩這個比例；飛行速度；擊退公尺
  hp: 3, scare: 8, each: 3.5, near: 7, // 黑道：幾格血；發火幾秒後開始嚇人、每隔幾秒一位、多遠以內
  speed: 1.75, reach: 1, over: 1.72, wind: .55, cool: 4, spot: [.58, -4.2], dist: .4, // 追人速度、拳頭距離、隔著櫃檯的距離、預備動作秒數、每次間隔、站的位置、擊退公尺
};
const R = ROUGH, yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), turned = (a, b) => ((a - b) % 6.28319 + 9.42478) % 6.28319 - Math.PI;
/** 這些狀態的客人才嚇得跑 */
const CALM = ['enter', 'toshelf', 'pick', 'browse', 'line', 'wait', 'taste', 'topay', 'pay', 'toseat', 'sit', 'eat', 'stand'];

/** 專用模型沒下載到時，替簡單的黏土人加上配件，仍然認得出來 */
function dress(c, k) {
  if (models[k === 'suit' && c.kind % 2 ? 'suit_f' : k]) return; const B = c.B, blk = mat('clay', 0x17151a), gold = mat('clay', 0xf0b429, { roughness: .35 });
  if (k === 'suit') { for (const x of [-.055, .055]) B.head.add(mesh(rbox(.085, .055, .02, .012), blk, x, .125, .15)); B.head.add(mesh(rbox(.05, .012, .015, .004), blk, 0, .135, .152)); B.chest.add(mesh(rbox(.05, .2, .02, .008), mat('clay', 0xd8432f), 0, .02, .165), mesh(rbox(.12, .16, .015, .005), mat('clay', 0xfffaf0), 0, .06, .152)); }
  else { for (let i = 0; i < 26; i++) { const a = i * 2.4, y = 1 - i / 26 * 1.25, q = Math.sqrt(1 - y * y); B.head.add(mesh(new THREE.SphereGeometry(.06, 10, 8), blk, Math.cos(a) * q * .17, .17 + y * .15, Math.sin(a) * q * .15 - .045)); } const t = mesh(new THREE.TorusGeometry(.12, .02, 8, 24), gold, 0, .1, .07); t.rotation.x = 1.15; B.chest.add(t, mesh(rbox(.06, .07, .02, .01), gold, 0, -.02, .175)); for (const s of ['L', 'R']) for (const y of [-.05, -.1, -.15]) { const b = mesh(new THREE.TorusGeometry(.044, .007, 6, 16), mat('clay', 0x2f6f8f), 0, y, 0); b.rotation.x = Math.PI / 2; B['lowerArm' + s].add(b); } }
}
/** 西裝和墨鏡的配色：避開膚色和店裡的底色 */
const SUITS = [[0x2f55a4, 0x17151a], [0x7b2f86, 0xc4306a], [0x1f7f63, 0x17151a], [0xa82f3c, 0x1f4f9c], [0x6b7078, 0x8f2f9c], [0x12808f, 0xb8322c]];
/** 專用造型的編號從 20 開始，不佔一般客人的 8 種長相；西裝客的編號決定男女和配色 */
const look = (o, k, n) => { const kind = o.kind ?? 20 + Math.floor(rnd() * n), i = kind - 20, suit = k === 'suit'; return { ...o, kind, look: suit && i % 2 ? 'suit_f' : k, cloth: suit ? SUITS[(i >> 1) % SUITS.length][0] : 0x1d1b20 }; };
/* ---------- 專用模型：開始玩之後才在背景一個一個下載，全部有結果之後才會有特殊客人 ---------- */
const LATER = ['bill_wad', ...DISHES.map(d => 'dish_' + d), 'suit', 'suit_f', 'thug'], FACES = {}, face = (k, m) => FACES[k + m] ||= (() => { const t = new THREE.TextureLoader().load(`assets/models/${k}_face_${m}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; return t; })();
/** 複製會變的材質（衣服、墨鏡、臉），每位客人各自一份；遠景版也一樣 */
export function paint(c, k) {
  c.own = []; c.skin = []; if (!models[k]) return; c.face = k; const pal = SUITS[((c.kind - 20) >> 1) % SUITS.length], done = new Map(); for (const s of [...c.skins, ...c.far]) { const m0 = s.material; if (!/^(tint2?|skin)$/.test(m0.name)) continue; let m = done.get(m0); if (!m) { done.set(m0, m = m0.clone()); c.own.push(m); if (m.name === 'tint') m.color.set(pal[0]); else if (m.name === 'tint2') m.color.set(pal[1]); else if (m.map) c.skin.push([m, m.map]); } s.material = m; }
}
/** 換表情：null 是平常的臉 */
export function feel(c, m) { if (!c.face || c.mood === m) return; c.mood = m; for (const [t, d] of c.skin) t.map = m ? face(c.face, m) : d; }
const wadMesh = () => makePiece({ k: 'wad' });

/* ================= 西裝客：正常點餐；被砸就瞄準、丟錢、走人 ================= */
export class Suit extends Customer {
  constructor(game, slot, order, shop, o = {}) { super(game, slot, order, shop, look(o, 'suit', SUITS.length * 2)); this.rough = 'suit'; dress(this, 'suit'); paint(this, this.kind % 2 ? 'suit_f' : 'suit'); }
  more() { return { r: 'suit' }; }
  heard(d) { super.heard(d); if (d.toss) this.game.rough.launch(this, d.toss); }
  receive(s, acc, v) { super.receive(s, acc, v + (acc >= 70 ? Math.max(5, Math.round(v * R.tip / 5) * 5) : 0)); }
  hit(dir, power, big) { super.hit(dir, power, big); this.mad = true; }
  /** 不管丟什麼到他身上都會生氣 */
  annoy() { this.w.hit = .35; sfx.oof(); if (this.game.guest || this.state === 'fall' || this.state === 'stagger') return; this.mad = true; if (!this.threw && !this.out) this.fume(); }
  fume() { if (this.carry && !this.paid) this.game.dropCarry(this); this.standUp(); this.bubble.want = 0; this.wasHit = true; this.path = []; this.state = 'aim'; this.t = 0; sfx.angry(); }
  think(dt, cam) {
    if (this.mad && !this.threw && !this.out && ((this.state === 'stagger' && this.t + dt > .7) || (this.state === 'fall' && this.t + dt > 2.25) || this.state === 'angry')) this.fume();
    if (this.state === 'aim') { const p = this.game.who(this.foe, this.pos).pos; if (!this.threw) this.hitYaw = yawTo(this.pos, p); if (!this.threw && this.t > R.aim) { this.threw = true; this.game.rough.toss(this, p); } if (this.t > R.aim + .45) this.go(this.exit(), 'storm', 2.3); } super.think(dt, cam);
  }
  show(dt, eye) { // 手上那疊錢只在瞄準時看得到
    feel(this, this.w.hit > .3 || this.state === 'fall' || this.state === 'slip' ? 'hurt' : this.mad || this.state === 'aim' || this.state === 'angry' ? 'angry' : null); super.show(dt, eye); const on = this.state === 'aim' && this.t < R.aim; if (on && !this.wad) this.game.scene.add(this.wad = wadMesh()); else if (!on && this.wad) this.dropWad(); if (this.wad) { this.wad.position.copy(wp(this.B['hand' + this.free])).y += .04; this.wad.rotation.y = this.yaw; }
  }
  dropWad() { if (this.wad) this.game.scene.remove(this.wad); this.wad = null; }
  pose(cam) { // 舉到頭後面瞄準，再往前甩
    super.pose(cam); if (this.state !== 'aim') return; const s = this.free, B = this.B, x = s === 'L' ? 1 : -1, k = ease(this.t / .3), f = ease((this.t - R.aim + .08) / .14), S = this.tilt.worldToLocal(wp(B['upperArm' + s])), len = this.dim.arm, tg = V(S.x + x * .12, S.y + len * (.55 - .5 * f), S.z + len * (-.35 + 1.2 * f)); tg.lerp(V(S.x + x * .05, S.y - len * .9, S.z), 1 - k); ik(B['upperArm' + s], B['lowerArm' + s], B['hand' + s], this.tilt.localToWorld(tg), V(x, -.4, -.5).applyQuaternion(this.g.quaternion));
  }
  dispose() { this.dropWad(); for (const m of this.own) m.dispose(); super.dispose(); }
}

/* ================= 亂點餐的客人：什麼都不收、一直佔位子，被冰丟到或被趕才走 ================= */
export class Odd extends Customer {
  constructor(game, slot, order, shop, o = {}) { super(game, slot, order || { type: 'dish', dish: DISHES[Math.floor(rnd() * DISHES.length)], items: [] }, shop, o); this.rough = 'odd'; this.no = 0; }
  more() { return { r: 'odd' }; }
  heard(d) { if (d.no) { this.no = 1.2; sfx.meh(); } }
  /** 拿冰淇淋給他：搖頭不收，東西留在玩家手上 */
  refuse() { this.say({ no: 1 }); }
  /** 玩家按「趕走」：不高興地走掉，沒有被丟到的反應。只有單人或房主呼叫，訪客看到狀態變了就照做；回傳這次有沒有趕成 */
  shoo() { if (this.state !== 'wait' || this.dead) return false; this.hitYaw = this.yaw; this.bubble.want = 0; this.state = 'angry'; this.t = 0; sfx.angry(); return true; }
  hit(dir, power, big, icy) { icy === false ? this.annoy() : super.hit(dir, power, big); }
  show(dt, eye) { this.no = Math.max(0, this.no - dt); super.show(dt, eye); }
  pose(cam) { super.pose(cam); if (this.no > 0) { const k = Math.min(1, this.no * 3, (1.2 - this.no) * 6); this.B.head.rotateY(Math.sin(this.no * 15) * .42 * k); this.B.head.updateWorldMatrix(false, true); } }
}

/* ================= 黑道 ================= */
let hpG;
/** 頭上三格紅色黏土血條 */
class Health {
  constructor(scene, n) { this.g = new THREE.Group(); this.scene = scene; hpG ||= rbox(.115, .085, .05, .018); this.back = mesh(rbox(n * .13 + .035, .125, .03, .02), mat('clay', 0x2b2226), 0, 0, -.02, false); this.g.add(this.back); this.l = []; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * .13, m = mesh(hpG, mat('clay', 0xd8342c, { roughness: .5 }), x, 0, .012, false); this.g.add(m); this.l.push({ m, x, k: 0 }); } this.g.visible = false; scene.add(this.g); this.s = 0; }
  update(dt, hp, x, y, z, cam, show) {
    this.s = damp(this.s, show ? 1 : 0, 8, dt); this.g.visible = this.s > .01; this.g.scale.setScalar(Math.max(.001, this.s)); this.g.position.set(x, y, z); this.g.rotation.y = Math.atan2(cam.x - x, cam.z - z);
    this.l.forEach((b, i) => { if (i < hp || b.k >= 1 || this.s < .7) return; b.k = Math.min(1, b.k + dt / .5); const k = b.k; b.m.scale.setScalar(k < .25 ? 1 + k * 2 : Math.max(.001, 1.5 * (1 - k) / .75)); b.m.position.set(b.x + k * .05, Math.sin(k * 3) * .09 - k * k * .16, .03); b.m.rotation.z = -k * 2.4; b.m.visible = k < 1; }); // 被打掉的那格放大、翻落、消失
  }
  dispose() { this.scene.remove(this.g); this.back.geometry.dispose(); }
}
let lastHair = -1;
export class Thug extends Customer {
  constructor(game, slot, order, shop, o = {}) {
    if (o.kind == null) { let h; do h = Math.floor(rnd() * HAIR.length); while (h === lastHair); lastHair = h; o = { ...o, kind: 20 + h }; } super(game, slot, order, shop, look(o, 'thug', 1)); this.rough = 'thug'; this.hair = this.kind - 20; dress(this, 'thug'); paint(this, 'thug'); wear(this, this.hair);
    this.crown = this.h - this.dim.head + (models.thug ? .13 : .33); this.mad = !!(o.more && o.more.mad); this.hp = o.more && o.more.hp != null ? o.more.hp : R.hp; this.bar = new Health(game.scene, R.hp); this.cd = this.clock = this.swings = this.lost = this.still = this.look = this.fright = 0; this.was = V();
  }
  more() { return { r: 'thug', hp: this.hp, mad: this.mad ? 1 : 0 }; }
  heard(d) { if (d.mad && !this.mad) { this.mad = true; this.bubble.want = 0; sfx.angry(); } if (d.hp != null) { this.hp = d.hp; if (this.hp <= 0) this.wasHit = true; } if (d.yell) { this.yell = 1; sfx.angry(); } }
  /** 被砸滿三次，抱頭逃走中（還沒發火就自己走掉的不算） */
  get fleeing() { return this.hp <= 0; }
  /** 追不到人：先退到店中間，再追一次 */
  roam() { const t = V(R.spot[0], 0, R.spot[1]), w = this.game.world, d = V(0, 0, ROOM.z0 + .5); this.go(this.out ? [d, ...w.path(d, t)] : w.path(this.pos, t), 'prowl', 1.35); }
  arrive() { if (this.state === 'prowl') { this.state = 'menace'; this.t = this.clock = 0; sfx.angry(); } else if (this.state !== 'hunt') super.arrive(); }
  /** 發火：放下手上的東西、離開座位，之後一直追打到被砸滿三次。付過的錢留著 */
  rage(o = {}) { if (this.carry) this.game.dropCarry(this); this.standUp(); this.pos.y = 0; this.pick = this.after = this.lie = null; this.fear = false; this.dodgeT = 0; this.path = []; this.say({ mad: 1, ...o }); }
  /** 冰、桌椅、道具能扣血（惹火他的那一下也算）；空杯子、錢只會惹火他 */
  hit(dir, power, big, icy) {
    if (icy === false) { this.annoy(); return; } if (this.fleeing || this.out) return; this.w.hit = .8; sfx.oof(); this.rage({ hp: this.hp - 1 }); this.pushed.copy(dir).setY(0).normalize().multiplyScalar(1.6 + power * .9); this.hitYaw = Math.atan2(-dir.x, -dir.z); this.game.rough.stats.thugHits++;
    if (this.hp > 0) { this.state = 'reel'; this.t = 0; } else { sfx.angry(); this.go(this.exit(), 'storm', 3); }
  }
  annoy() { this.w.hit = Math.max(this.w.hit, .25); if (this.mad) { sfx.angry(); return; } sfx.oof(); if (this.game.guest || this.out) return; this.hitYaw = this.yaw; this.rage(); this.state = 'reel'; this.t = 0; }
  flinch() { this.w.hit = .8; sfx.oof(); }
  dodge(k) { if (!this.mad) super.dodge(k); }
  /** 出拳距離：中間隔著櫃檯時手伸得比較遠 */
  range(p) { const q = this.pos; for (let i = 1; i < 10; i++) if (this.game.world.onDesk(q.x + (p.x - q.x) * i / 10, q.z + (p.z - q.z) * i / 10)) return R.over; return R.reach; }
  /** 追到哪裡：玩家靠在正面櫃檯後時，站在排隊的空隙隔著櫃檯打；其他情況從出口繞進來 */
  goal(p) { if (p.z > ROOM.z1 - .3) p = { x: DOOR.x, z: ROOM.z1 - .75 }; /* 玩家躲在員工休息室：在門口等 */ if (Math.abs(p.x) < BAR.ix && p.z < BAR.iz + .55 && p.z > BAR.oz && this.pos.z < BAR.oz) { const x = [p.x, -1.72, -.58, .58, 1.72].sort((a, b) => Math.abs(a - p.x) - Math.abs(b - p.x)).find((x, i) => i === 4 || !this.game.customers.some(c => c !== this && Math.hypot(c.pos.x - x, c.pos.z - BAR.oz + .42) < .5)); return V(x, 0, BAR.oz - .38); } return V(p.x, 0, p.z); }
  hunt() { this.go([], 'hunt', R.speed); this.look = this.still = this.lost = 0; this.to = null; this.was.copy(this.pos); }
  think(dt, cam) {
    if (!this.mad) { super.think(dt, cam); return; } // 還沒被惹火：和一般客人一樣
    const foe = this.game.nearest(this.pos), p = foe.pos, S = this.state, near = flat(p, this.pos); this.cd = Math.max(0, this.cd - dt); if (['menace', 'hunt', 'glare', 'punch', 'reel'].includes(S) || this.fright > 0 && S === 'prowl') { const o = this.fright, n = c => c < R.scare ? -1 : Math.floor((c - R.scare) / R.each); this.fright += dt; if (n(this.fright) > n(o)) this.spook(); } // 站著、追人時都會繼續嚇跑客人
    if (S === 'prowl' && this.t > 16) { this.path = []; this.arrive(); } // 擠不過去就在原地站著
    else if (S === 'menace') { this.hitYaw = yawTo(this.pos, this.yell > 0 && this.prey || p); if ((this.clock += dt) > .4) this.hunt(); }
    else if (S === 'reel') { if (this.t > .55) this.hunt(); }
    else if (S === 'hunt') {
      if (near < this.range(p) - .06) { this.path = []; this.t = 0; this.hitYaw = yawTo(this.pos, p); if (this.cd > 0) this.state = 'glare'; else { this.state = 'punch'; this.done = false; this.cd = R.cool; sfx.angry(); } }
      else if ((this.look -= dt) <= 0) { // 每半秒重新找路；一直沒前進就先退到店中間，再馬上重新追過來
        this.look = .55; const g = this.goal(p); if (!this.path.length || !this.to || flat(g, this.to) > .35) { this.to = g; this.path = this.game.world.path(this.pos, g); } if (flat(this.pos, this.was) > .08) { this.still = 0; this.was.copy(this.pos); } else if (++this.still > 5) { this.still = 0; this.to = null; if (++this.lost > 2) this.roam(); } }
    } else if (S === 'glare') { this.hitYaw = yawTo(this.pos, p); if (near > this.range(p) + .15 || this.cd <= 0) { this.state = 'hunt'; this.look = 0; } }
    else if (S === 'punch') {
      if (this.t < R.wind - .15) this.hitYaw = yawTo(this.pos, p); if (!this.done && this.t >= R.wind) { this.done = true; this.swings++; if (near < this.range(p) + .1 && Math.abs(turned(yawTo(this.pos, p), this.yaw)) < .9) { this.game.rough.stats.punched++; this.game.knock(foe.id, V(p.x - this.pos.x, 0, p.z - this.pos.z), { dist: R.dist, src: 'fist' }); } }
      if (this.t > R.wind + .5) { this.state = 'hunt'; this.look = 0; }
    } super.think(dt, cam);
  }
  /** 嚇跑最近的一位客人；亂點餐的不怕 */
  spook() { const c = this.game.customers.filter(c => !c.fear && c.rough !== 'odd' && c.rough !== 'thug' && !c.wasHit && CALM.includes(c.state) && !c.out && flat(c.pos, this.pos) < R.near).sort((a, b) => flat(a.pos, this.pos) - flat(b.pos, this.pos))[0]; if (!c) return; this.prey = c.pos; this.say({ yell: 1 }); scare(c); this.game.rough.stats.scared++; }
  show(dt, eye) {
    this.yell = Math.max(0, (this.yell || 0) - dt * .75); this.pm = damp(this.pm || 0, ['menace', 'glare', 'reel'].includes(this.state) ? 1 : 0, 8, dt); if (this.state !== this.shown) { if (this.shown === 'punch') this.sw = 0; this.shown = this.state; } if (this.state === 'punch' && this.t < .1) this.long = this.range(this.game.nearest(this.pos).pos) > R.reach; if (this.state === 'punch' && this.t >= R.wind - .05 && !this.sw) { this.sw = 1; sfx.whoosh(.5); }
    feel(this, this.w.hit > .2 || this.fleeing || this.state === 'slip' ? 'hurt' : this.yell > 0 || ['hunt', 'glare', 'punch', 'menace', 'angry'].includes(this.state) ? 'angry' : null); super.show(dt, eye); const h = wp(this.B.head); this.bar.update(dt, this.hp, h.x, h.y + this.crown, h.z, eye, this.mad && !this.out && !(this.fleeing && this.t > 1)); if (this.fleeing) this.anger.visible = false;
  }
  pose(cam) {
    super.pose(cam); const B = this.B, S = this.state, len = this.dim.arm, sh = s => this.tilt.worldToLocal(wp(B['upperArm' + s])), arm = (s, tg, k) => { const x = s === 'L' ? 1 : -1, h = this.tilt.worldToLocal(wp(B['hand' + s])); ik(B['upperArm' + s], B['lowerArm' + s], B['hand' + s], this.tilt.localToWorld(h.lerp(tg, clamp(k, 0, 1))), V(x, -.5, -.4).applyQuaternion(this.g.quaternion)); };
    if (S === 'punch') { const w = ease(this.t / (R.wind * .7)), f = ease((this.t - R.wind + .07) / .09), b = ease((this.t - R.wind - .18) / .3); B.spine.rotateX((-.14 * w + (this.long ? .62 : .3) * f) * (1 - b)); B.chest.rotateY((-.55 * w + 1.05 * f) * (1 - b)); B.spine.updateWorldMatrix(false, true); B.chest.updateWorldMatrix(false, true); const a = sh('R'), l = sh('L'); arm('R', V(a.x - .16 * (1 - f) + .12 * f, a.y + .04, a.z + len * (-.5 + 1.45 * f)), w * (1 - b)); arm('L', V(l.x - .02, l.y - .06, l.z + len * .45), w * (1 - b)); } // 拉弓後退、停一下，再出拳
    else if (this.fleeing) for (const s of ['L', 'R']) { const a = sh(s); arm(s, V(a.x * .7, a.y + len * .55 + Math.sin(this.t * 17 + (s === 'L' ? 0 : 2)) * .05, a.z + len * .25), 1); } // 抱頭逃跑
    else if (this.pm > .02) for (const s of ['L', 'R']) { const a = sh(s), x = s === 'L' ? 1 : -1, y = Math.min(1, this.yell * 2); arm(s, V(a.x + x * len * (.42 + .2 * y), a.y - len * (.52 - .85 * y) + Math.sin(this.t * 3 + x) * .01, a.z + len * (.22 + .2 * y)), this.pm); } // 手肘張開站著；嚇人時張開雙手
  }
  dispose() { this.bar.dispose(); for (const m of this.own) m.dispose(); super.dispose(); }
}
/** 受驚：丟下還沒付錢的東西，抱頭跑出門；付過的錢不退 */
export function scare(c) { if (c.carry && !c.paid) c.game.dropCarry(c); c.standUp(); c.bubble.want = 0; c.wasHit = true; c.say({ fear: 1 }); c.go(c.exit(), 'storm', 3); }

/* ================= 總管：誰會來、飛出來的錢 ================= */
export class RoughSquad {
  /** x：{ spill, targets, id, warm }，由主程式提供 */
  constructor(game, x) { this.game = game; this.x = x; this.on = false; this.ready = false; this.wads = []; this.reset(); }
  /** 在背景下載專用模型，下載失敗就用內建造型；warm(場景們, 貼圖們) 先送進顯示卡，第一次出現才不會頓 */
  load() { return this.loading ||= (async () => { for (const k of LATER) { try { await loadExtra(k); } catch { console.warn('模型載入失敗，改用內建造型：' + k); } await new Promise(f => setTimeout(f, 60)); } if (models.thug) try { await growHair(models.thug, () => this.x.still ? this.x.still(40) : new Promise(f => setTimeout(f, 40))); } catch (e) { console.warn('髮型沒做成，都用爆炸頭', e); } if (models.thug) try { growHood(models.thug); } catch (e) { console.warn('頭套沒做成', e); } const l = LATER.filter(k => models[k]), t = l.filter(k => /^(suit|thug)/.test(k)).flatMap(k => ['hurt', 'angry'].map(m => face(k, m))); try { await this.x.warm(l.flatMap(k => [models[k].scene, models[k].far].filter(Boolean)), t); } catch { } this.ready = true; this.refit(); })(); }
  /** 中途加入的人：模型還沒下載完就先看到的特殊客人，下載好之後換成正確的樣子 */
  refit() {
    const G = this.game; if (G.guest) G.customers.forEach((c, i) => { if (!/^(suit|thug|robber)$/.test(c.rough) || c.face || !models[c.rough === 'robber' ? 'thug' : c.rough] || c.dead) return; const n = G.customers[i] = summon(G, c.slot, c.order, c.shop, { id: c.id, kind: c.kind, remote: true, more: c.more() }); n.pos.copy(c.pos); n.yaw = n.g.rotation.y = c.yaw; for (const k of ['state', 't', 'speed', 'eaten', 'ate', 'paid', 'wasHit', 'fear', 'carry']) n[k] = c[k]; n.bubble.want = c.bubble.want; c.carry = null; c.dispose(); });
  }
  reset() { this.seen = { all: 0, suit: 0, odd: 0, thug: 0, rush: 0 }; this.heist = rr(...R.heist.every); this.age = [0, 0]; this.wait = rr(...R.first); this.last = null; this.stats = { thugHits: 0, scared: 0, punched: 0, thrown: 0, thrownSum: 0, hitMe: 0, raids: 0, stolen: 0 }; for (const w of this.wads.splice(0)) this.game.scene.remove(w.g); }
  /** 教學做完、配料解鎖之後才會有特殊客人 */
  get open() { return this.on && this.ready && this.game.tut && this.game.open(R.need); }
  count(k) { return this.game.customers.filter(c => c.rough === k).length; }
  /** 有新客人要來時決定是不是特殊客人；回傳 null 就是一般客人 */
  make(slot, shop, o) {
    if (this.on && this.ready && !this.game.guest && this.game.teach.live.odd(shop)) { this.last = 'odd'; return summon(this.game, slot, null, shop, { ...o, more: { r: 'odd' } }); } // 第一次教怎麼趕走亂點餐的人，不等配料解鎖
    if (!this.open) return null; const s = this.seen, k = this.pick(shop); s.all++; this.last = k; if (!k) return null; s[k]++; if (k === 'thug') this.wait = rr(...R.thug); return summon(this.game, slot, null, shop, { ...o, more: { r: k } });
  }
  /** 這一位的身分：黑道看時間；其他用抽的，會自動往設定的比例靠近。亂點餐的、很急的都不會連續來兩位 */
  pick(shop) {
    if (this.wait <= 0 && this.count('thug') < R.max.thug && !this.count('robber')) return 'thug'; const s = this.seen, p = k => clamp(R[k] + (R[k] * s.all - s[k]) * .08, R[k] * .2, R[k] * 3), q = rnd(), a = p('odd'); if (q < a) return this.last !== 'odd' && this.count('odd') < R.max.odd && this.game.customers.filter(c => c.shop === shop && c.rough === 'odd').length < 3 - R.keep ? 'odd' : null; const b = a + p('suit'); if (q < b) return this.count('suit') < R.max.suit ? 'suit' : null; return q < b + p('rush') && this.last !== 'rush' && this.count('rush') < R.max.rush ? 'rush' : null;
  }
  /** 直接叫一位來 */
  call(k, slot = 0, shop = 0, order = null, o = {}) { const g = this.game, c = summon(g, slot, order, shop, { id: this.x.id(), ...o, more: { r: k, ...o.more } }); g.customers.push(c); if (g.co) g.co.came(c); return c; }
  /** 正在店裡鬧事的黑道；還沒被惹火的不算 */
  get boss() { return this.game.customers.find(c => c.rough === 'thug' && c.mad && !c.fleeing && !c.out); }
  update(dt) {
    const g = this.game; if (g.teach.quiet || g.teach.live.calm) this.wait = Math.max(this.wait, 8); if (!g.guest && this.open && g.spawning) this.wait -= dt;
    if (!g.guest) this.watch(dt); if (g.music) g.music.tense(!!this.boss || this.count('robber') > 0); this.wads = this.wads.filter(w => this.fly(w, dt));
  }
  /** 劫匪：離上次夠久、托盤上有錢放太久、店裡沒有黑道，三個都成立才來。托盤的錢一次全部收走，所以從「變成有錢」開始算就是最久的那一筆 */
  watch(dt) {
    const g = this.game, H = R.heist; g.till.forEach((t, i) => { this.age[i] = t.v > 0 ? this.age[i] + dt : 0; }); if (!this.open || !g.spawning || g.teach.quiet || g.teach.live.calm) return;
    this.heist -= dt; if (this.heist > 0 || this.count('thug') || this.count('robber')) return; const i = this.age[1] > this.age[0] ? 1 : 0; if (this.age[i] <= H.old) return; this.heist = rr(...H.every); this.stats.raids++; this.call('robber', 0, i);
  }
  /** 這位客人會丟多少錢：不超過一份完美餐點 */
  worth(c) { const g = this.game, full = price(c.order, { tops: {} }, R.wad.acc, g.all ? 1e9 : g.rich()); return c.paid ? Math.max(5, Math.round(full * R.wad.paid / 5) * 5) : full; }
  /** 房主：朝玩家現在的位置丟出一疊錢；丟出去之後不會轉彎，走開就閃得掉 */
  toss(c, at) { const a = wp(c.B['hand' + c.free]).add(V(0, .05, 0)), v = V(at.x, 1.25, at.z).sub(a), T = Math.max(.12, v.length() / R.wad.speed); v.divideScalar(T).y += 4.9 * T; c.say({ toss: { p: a.toArray(), v: v.toArray(), sum: this.worth(c) } }); }
  launch(c, d) { const g = wadMesh(); this.game.scene.add(g); g.position.set(...d.p); this.wads.push({ g, p: V(...d.p), v: V(...d.v), t: 0, sum: d.sum }); this.stats.thrown++; this.stats.thrownSum += d.sum; sfx.whoosh(.6); }
  /** 飛行；打中玩家、牆、櫃檯或地板就散開。訪客的畫面只看飛行，結果由房主決定 */
  fly(w, dt) {
    w.t += dt; const a = w.p.clone(); w.v.y -= 9.8 * dt; w.p.addScaledVector(w.v, dt); w.g.position.copy(w.p); w.g.rotation.set(w.t * 9, w.t * 5, 0); const G = this.game, d = w.p.clone().sub(a), L = d.length() || 1e-6; let at = null, back = V();
    const f = G.nearest(w.p), P = f.pos, q = clamp(((P.x - a.x) * d.x + (P.z - a.z) * d.z) / Math.max(1e-6, d.x * d.x + d.z * d.z), 0, 1), h = a.clone().addScaledVector(d, q);
    if (Math.hypot(h.x - P.x, h.z - P.z) < .33 && h.y > .3 && h.y < 1.85) { const n = w.v.clone().setY(0).normalize(); at = h.addScaledVector(n, -.28); back = n.clone().multiplyScalar(-.7); if (!G.guest) { this.stats.hitMe++; G.knock(f.id, n, { dist: R.wad.dist, dark: true, src: 'wad' }); } sfx.thud(.4); }
    else { const r = this.ray ||= new THREE.Raycaster(); r.layers.enable(1); r.set(a, d.clone().divideScalar(L)); r.far = L + .03; const s = r.intersectObjects(this.x.targets().filter(m => !m.userData.npc && !m.userData.mate), false)[0]; if (s) { at = s.point.clone().addScaledVector(d, -.06 / L); back = w.v.clone().multiplyScalar(-.12).setY(.4); } else if (w.p.y < .03 || w.t > 4) at = w.p.clone(); }
    if (!at) return true; G.scene.remove(w.g); if (!G.guest) this.x.spill(w.sum, at, back); return false;
  }
}
/** 依身分建立客人；多人模式的訪客也用這個（o.more 由房主送來） */
export function summon(game, slot, order, shop, o = {}) { const r = o.more && o.more.r; return r === 'suit' ? new Suit(game, slot, order, shop, o) : r === 'odd' ? new Odd(game, slot, order, shop, o) : r === 'thug' ? new Thug(game, slot, order, shop, o) : r === 'rush' ? new Rush(game, slot, order, shop, o) : r === 'robber' ? new Robber(game, slot, order, shop, o) : new Customer(game, slot, order, shop, o); }
