// 遊戲主程式：操作、鏡頭、挖冰、疊放、奶昔、清洗、砸、計分、收錢
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { V, rnd, rr, setSeed, clamp, damp, ease, mat, iceMat, mesh, mixColor, FLAVOR, sfx, audioOn, audio, renderSound, buzz, loadModels, models, setMood } from './kit.js';
import { buildWorld, makeCone, makeCup, makeShakeCup, makeBowl, makeSnow, makeSpoon, layingSpoon, standSpoon, makeBall, makeSwirl, CONE, CUP, BOWL, SPOON, SHAKE, TOP, ROOM } from './world.js';
import { TOPS, Heap, Crumbs, MISS } from './toppings.js';
import { Soft, starR, chunk } from './rope.js';
import { Arm, POSE, ORI, mirrorQ } from './hands.js';
import { Customer, softTone, farSwap, STAY, ORDER, makeOrder, makeIce, makeEasy, score, pay, price, verdict } from './npc.js';
import { MONEY, pieces, makePiece, moneyPile, layTray, Twinkle } from './coins.js';
import { LOCKS, RATE, rate, charge, load, save, wipe, ready as readSaves, adopt, watch, stale, healthy, persist } from './progress.js';
import { Locks, Guide } from './locks.js';
import { Teach } from './guide.js';
import { hurt, stain, darken, unstain, primeHurt } from './hurt.js';
import { Swipe } from './swipe.js';
import { RoughSquad, ROUGH, summon } from './rough.js';
import { Music } from './music.js';
import { Bonk, knockSound } from './bonk.js';
import { Sparks } from './sparks.js';
import { Batch, shadowKind, twoPass } from './batch.js';
import { Shelf, SHELF } from './shelf.js';
import { Slips } from './slip.js';
import { Tubs } from './tubs.js';
import { Furniture, FURN } from './furniture.js';
import { Props, PROPS, PROP } from './props.js';
import { Mop, MOP } from './mop.js';
import { sewAll } from './looks.js';
import { hold as stand, DOOR, LOUNGE } from './lounge.js';
import { Line, Next, paceOf } from './throw.js';
const swipe = new Swipe();

/* ---------- 可調整的數值 ---------- */
export const CFG = {
  sens: { 低: .34, 中: .5, 高: .7 }, pitchK: .72, down: -66, up: 43, eye: 1.65, bob: .004, walk: 2.3, reach: 1.75, give: 2.5,
  ballMin: .062, ballHand: .195, ballSpoon: .135, grow: .044, spawn: [6, 10], queue: 3, dollar: 5,
  splats: 150, loose: 26, shakeTime: 2.5, shakeCap: 4, wash: 1.7,
  shave: .42, block: 3.2, // 刨冰：每秒幾份（1 份＝滿滿一碗）、一塊冰能刨幾份
};
const $ = id => document.getElementById(id), D2R = Math.PI / 180, UP = V(0, 1, 0), TYPES = { cone: CONE, cup: CUP, bowl: BOWL, spoon: SPOON, shake: SHAKE }, MAKE = { cone: makeCone, cup: makeCup, bowl: makeBowl, spoon: makeSpoon, shake: makeShakeCup };
/** 冰球放進容器時，球心比容器口高多少；寬口的碗放得進去，會沉到碗底 */
const seat = (T, r) => r > T.r ? Math.sqrt(r * r - T.r * T.r) * .92 : T.in != null ? Math.max(T.in + r - T.h, (r - T.r) * .5) : r * .25, EDIBLE = { ball: 1, soft: 1, ice: 1 };
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(70, 1, .03, 30); let renderer, W, ps = false;

/* ================= 一整疊：容器、冰球、霜淇淋、錢、湯匙 ================= */
class Stack {
  constructor() { this.root = new THREE.Group(); scene.add(this.root); this.items = []; this.bend = { value: new THREE.Vector3(0, 0, 1) }; this.v = V(); this.last = null; this.top = 0; }
  get base() { return this.items[0]; }
  /** 太快放開、一點都沒擠出來：拿掉空的霜淇淋，不然會被當成多一層 */
  trimSoft() { const t = this.items[this.items.length - 1]; if (!t || t.type !== 'soft' || t.eaten || t.soft.n) return; this.items.pop(); t.mesh.removeFromParent(); t.soft.dispose(); this.top = t.base; }
  get grip() { return { cone: .118, cup: .08, bowl: .06, spoon: .07, ball: 0 }[this.base.type] ?? 0; }
  get hand() { const t = this.base.type; return t === 'topping' || t === 'ice' ? 'ball' : t; }
  get tops() { const o = {}; for (const i of this.items) if (i.heap) for (const k in i.heap.tot) o[k] = (o[k] || 0) + i.heap.tot[k]; return o; }
  get edible() { return this.items.some(i => EDIBLE[i.type]); }
  get soft() { const t = this.items[this.items.length - 1]; return t && t.type === 'soft' && !t.eaten ? t : null; }
  get money() { return this.items.reduce((a, i) => a + (i.value || 0), 0); }
  /** 上面要再放東西：最上面是霜淇淋就壓平尖端 */
  settle() { const p = this.items[this.items.length - 1]; if (p && p.type === 'soft' && !p.eaten) this.top = p.soft.press(); else if (p && p.type === 'topping' && !p.eaten) { const b = this.items[this.items.length - 2]; if (b && b.type === 'soft' && !b.eaten) { b.soft.press(); this.top = Math.max(b.soft.top, p.y + p.heap.rise); } } return p; }
  /** 加一件到最上面；回傳它的位置 */
  push(it, from) {
    const p = this.settle(), open = p && TYPES[p.type], bowl = p && p.type === 'bowl' ? BOWL : null;
    let y = this.top, x = p && p.type === 'soft' ? p.soft.tx * .25 : 0, z = p && p.type === 'soft' ? p.soft.tz * .25 : 0;
    if (it.type === 'ball') { it.mesh = makeBall(it.f); it.mesh.scale.setScalar(it.r); it.mesh.rotation.y = rnd() * 6; y = !p ? it.r * .95 : p.type === 'topping' ? this.onHeap(p, it.r) : open ? this.top + seat(open, it.r) : this.top + it.r * (p.type === 'ball' || p.type === 'ice' ? .7 : p.type === 'money' ? .88 : .8); this.top = Math.max(open ? this.top : 0, y + it.r * .97); }
    else if (TYPES[it.type]) { const T = TYPES[it.type]; it.mesh = MAKE[it.type](); y = !p ? 0 : bowl && it.type !== 'bowl' ? this.top - bowl.h + bowl.in + .002 : it.type === 'bowl' && open && !bowl ? this.top - .004 : open ? this.top - (p.type === it.type ? T.h - T.nest : it.type === 'cone' ? T.h * .72 : T.h * .3) : this.top - (p.type === 'money' || p.type === 'layspoon' || p.type === 'topping' ? .004 : it.type === 'cone' ? Math.min(.06, T.h * .3) : .02); if (p && p.type === 'spoon' && open) y = this.top - .012; this.top = Math.max(bowl ? this.top : 0, y + T.h); }
    else if (it.type === 'layspoon') { it.mesh = layingSpoon(); it.mesh.rotation.y = rr(-.6, .6) + 1.2; y = this.top - (open ? .004 : .012); this.top = y + .03; } // 湯匙比碗還長，橫放在碗口
    else if (it.type === 'money') { it.mesh = moneyPile(it.value, !!open); y = this.top - (bowl && it.value < 100 ? .036 : open ? .002 : .006); /* 錢比杯口大，擱在口緣；只有硬幣時陷進碗裡一點 */ this.top = Math.max(bowl ? this.top - bowl.h * .55 : 0, y + new THREE.Box3().setFromObject(it.mesh).max.y); }
    it.y = y; it.x = x; it.z = z; it.pop = from ? 0 : 1; it.from = from ? this.root.worldToLocal(from.clone()) : null; this.root.add(it.mesh); this.items.push(it); this.place(); return it;
  }
  /** 冰球壓在配料上：稍微陷進去；配料在容器裡時，球不會比容器口撐住的位置低 */
  onHeap(p, r) { const s = p.heap.surf, b = this.items[this.items.length - 2], T = b && TYPES[b.type], y = p.y + p.heap.rise + r * (s.ball ? .78 : .86); return T && !b.eaten ? Math.max(y - r * .1, p.base0 + seat(T, r)) : y; }
  /** 灑配料：黏在最上面那一件的表面，越加越密、越厚，沒有上限 */
  sprinkle(k, n, from) {
    let i = this.items[this.items.length - 1]; if (!i || i.type !== 'topping') {
      const p = i, T = p && TYPES[p.type]; let s, y = 0, x = 0, z = 0; if (!p) s = { r: .04 }; else if (p.type === 'ball' && !p.eaten) { s = { ball: true, r: p.r }; y = p.y; x = p.x; z = p.z; } else if (p.type === 'ice' && !p.eaten) { s = { ball: true, r: p.r * .985, k: p.h / p.r }; y = p.y; x = p.x; z = p.z; } else if (p.type === 'bowl') { s = { r: .06 }; y = this.top - BOWL.h + BOWL.in + .002; } else if (p.type === 'soft' && !p.eaten) { p.soft.freeze(); this.top = p.soft.body; y = this.top - .014; x = z = 0; s = { r: .03, pts: p.soft.surface().map(e => [e[0] - x, e[1] - y, e[2] - z, e[3], e[4], e[5]]) }; } else { s = { r: T ? T.r - .006 : .04 }; y = this.top - (T ? .012 : .004); x = p.x || 0; z = p.z || 0; }
      i = { type: 'topping', heap: new Heap(s), y, x, z, pop: 1, from: null, base0: this.top }; i.mesh = i.heap.g; this.root.add(i.mesh); this.items.push(i); }
    this.place(); this.root.updateMatrixWorld(true); i.heap.add(k, n, from ? i.mesh.worldToLocal(from.clone()) : null); this.top = Math.max(i.base0, i.y + i.heap.rise); return i;
  }
  /** 刨冰落在最上面：碗裡先鋪滿再堆高；徒手就捧成一坨；其他東西上面像一頂雪帽。u 是份量，1＝滿 */
  startIce() {
    let t = this.items[this.items.length - 1]; if (t && t.type === 'ice' && !t.eaten) return t; const p = this.settle(), T = p && TYPES[p.type];
    t = { type: 'ice', f: 'ice', u: 0, r: .03, h: .01, x: p && p.x || 0, z: p && p.z || 0, y: this.top, y0: this.top, pop: 1, from: null, on: !p ? 'hand' : p.type === 'bowl' ? 'bowl' : T ? 'open' : 'top', lim: !p ? .08 : p.type === 'ball' && !p.eaten ? Math.max(.045, p.r * 1.02) : T ? T.r * .97 : .07, sink: p && p.type === 'ball' && !p.eaten ? p.r * .34 : p && p.heap && p.heap.surf.ball ? p.heap.surf.r * .3 : T ? .006 : .012, mesh: makeSnow() }; t.mesh.rotation.y = rnd() * 6; this.root.add(t.mesh); this.items.push(t); this.growIce(0); return t;
  }
  growIce(du) {
    const t = this.items[this.items.length - 1]; t.u = Math.min(1, t.u + du); const u = t.u, B = BOWL;
    if (t.on === 'bowl') { const k = Math.min(1, u / .3), s = Math.max(0, (u - .3) / .7), l = Math.pow(k, .7); t.y = t.y0 - (B.h - B.in) * (1 - l) - .01 * l; t.r = (B.r0 + (B.r - B.r0) * l) * .985; t.h = Math.max(.012, t.r * (.12 + .2 * k + 1.0 * ease(s))); }
    else if (t.on === 'hand') { t.r = .035 + (t.lim - .035) * Math.sqrt(u); t.h = t.r * (.55 + .5 * u); t.y = t.r * .35; }
    else { t.r = Math.min(t.lim, .022 + t.lim * Math.sqrt(u)); t.h = t.r * (.35 + .95 * u); t.y = t.y0 - t.sink; }
    t.mesh.scale.set(t.r, t.h, t.r); this.top = Math.max(t.on === 'hand' ? 0 : t.y0, t.y + t.h); return u < 1;
  }
  startSoft() { let t = this.soft; if (!t) { const p = this.settle(), T = TYPES[p.type], h = p.type === 'topping' && !p.eaten && p.heap, sup = p.type === 'ball' && !p.eaten ? { kind: 'ball', y: p.y, r: p.r } : h && h.surf.ball ? { kind: 'ball', y: p.y, r: h.rise } : h ? { kind: 'bowl', y: this.top - .002, r: Math.max(.036, h.surf.r) } : p.type === 'ice' && !p.eaten ? { kind: 'ball', y: this.top - Math.min(p.r, p.h), r: Math.min(p.r, p.h) } : p.type === 'bowl' ? { kind: 'bowl', y: this.top - BOWL.h + BOWL.in + .014, r: .058 } : { kind: 'bowl', y: this.top - (T ? 0 : .004), r: T ? T.r - .004 : p.type === 'soft' ? .035 : .05 }; const s = new Soft(sup, this.bend); t = { type: 'soft', f: 'soft', soft: s, mesh: s.mesh, y: 0, x: 0, z: 0, pop: 1, base: this.top }; this.root.add(s.mesh); this.items.push(t); } t.soft.start(); return t.soft; }
  /** 整疊彎曲：越高彎越多 */
  place() { const H = Math.max(this.top, .1), b = this.bend.value; b.z = H; for (const i of this.items) { if (i.type === 'soft' && !i.eaten) continue; const k = Math.max(0, i.y) / H, q = k * k, m = i.mesh; m.position.set(i.x + b.x * q, i.y, i.z + b.y * q); if (i.from && i.pop < 1) m.position.lerp(i.from, 1 - ease(i.pop)); m.rotation.x = 2 * b.y * k / H; m.rotation.z = -2 * b.x * k / H; } }
  update(dt, sim) { // sim：玩家拿著時，用走路速度和平滑過的轉向算慣性，手指的抖動不會傳到冰上
    const p = sim ? sim.p : this.root.position, H = this.top; if (this.simed !== !!sim) { this.simed = !!sim; this.last = null; } if (!this.last) { this.last = p.clone(); this.lv = V(); } const s = this.soft; if (s) { this.top = Math.max(s.base, s.soft.top); } for (const i of this.items) if (i.heap) i.heap.update(dt); { const i = this.items[this.items.length - 1]; if (i && i.heap && !i.eaten) this.top = Math.max(i.base0, i.y + i.heap.rise); }
    if (dt > 0) { // 越高越重越晃，但幅度有上限，不會倒
      const vel = p.clone().sub(this.last).divideScalar(dt), acc = vel.sub(this.lv).multiplyScalar((1 - Math.exp(-12 * dt)) / dt); this.lv.addScaledVector(acc, dt); acc.applyAxisAngle(UP, -(sim ? sim.yaw : this.root.rotation.y)); const b = this.bend.value, w = 11 / (1 + H * 1.5), mass = this.items.reduce((a, i) => a + (i.type === 'ball' ? (i.r / .1) ** 3 : i.type === 'soft' ? 1 : i.type === 'ice' ? .6 * i.u : .15), 0), g = Math.min(1, H * H * .55 * (1 + mass * .06)), cap = Math.min(.13 * H, .16), t = this.tm = (this.tm || 0) + dt, cl = v => clamp(v, -14, 14), N = Math.ceil(dt * 120 - 1e-6), h = dt / N;
      for (let i = 0; i < N; i++) { // 固定的小步長，幀率怎麼跳晃法都一樣；接近上限時慢慢變硬，不會撞到就彈
        const l = Math.hypot(b.x, b.y), f = Math.max(0, l / cap - .6), kk = w * w * (1 + f * f * 30), dm = 1.5 * w * .35 * (1 + f * 6); this.v.x += (-b.x * kk - this.v.x * dm - cl(acc.x) * g * .6 + Math.sin(t * 1.7) * g * .25) * h; this.v.y += (-b.y * kk - this.v.y * dm - cl(acc.z) * g * .6 + Math.cos(t * 1.3) * g * .25) * h; b.x += this.v.x * h; b.y += this.v.y * h; const m = Math.hypot(b.x, b.y); if (m > cap) { b.x *= cap / m; b.y *= cap / m; const o = (this.v.x * b.x + this.v.y * b.y) / (cap * cap); if (o > 0) { this.v.x -= b.x * o; this.v.y -= b.y * o; } }
      }
    }
    this.last.copy(p); for (const i of this.items) if (i.pop < 1) i.pop = Math.min(1, i.pop + dt * 5); this.place();
  }
  /** 讓客人拿著走 */
  follow(h, yaw) { this.root.position.set(h.x, h.y - this.grip + (this.base.type === 'ball' ? .03 : 0), h.z); this.root.rotation.set(0, yaw, 0); if (this.base.type === 'spoon') this.root.position.add(V(0, 0, -SPOON.back).applyAxisAngle(UP, yaw)); this.update(1 / 60); }
  made() { let bottom = null, extras = 0; const items = []; this.items.forEach((i, k) => { if (i.type === 'cone' || i.type === 'cup' || i.type === 'bowl' || i.type === 'shake' || (i.type === 'spoon' && !k)) bottom ? extras++ : bottom = i.type; else if (i.type === 'money' || i.type === 'layspoon') extras++; else if (i.type === 'topping') return; else if (i.type === 'ice') { const l = items[items.length - 1]; l && l.f === 'ice' ? l.u += i.u : items.push({ f: 'ice', u: i.u }); } else if (i.type === 'soft') { const l = items[items.length - 1], c = i.count ?? i.soft.count; l && l.f === 'soft' ? l.count += c : items.push({ f: 'soft', count: c }); } else items.push({ f: i.f, r: i.r }); }); return { bottom, extras, items, tops: this.tops }; }
  /** 吃掉一部分（k：0～1），由上往下變少 */
  consume(k) {
    const L = this.items.filter(i => EDIBLE[i.type]), n = L.length, left = (1 - k * .93) * n; L.forEach((i, j) => { const f = clamp(left - j, .04, 1), g = Math.cbrt(f); if (i.type === 'ball') { i.r0 ||= i.r; i.y0 ??= i.y - i.r; i.r = i.r0 * g; i.y = i.y0 + i.r; i.mesh.scale.setScalar(i.r); if (f < 1) i.eaten = true; } else if (i.type === 'ice') { i.h0 ||= i.h; i.h = i.h0 * f; i.mesh.scale.set(i.r * (.7 + .3 * g), i.h, i.r * (.7 + .3 * g)); if (f < 1) i.eaten = true; } else { if (!i.eaten) { i.soft.freeze(); i.eaten = f < 1; i.c0 = i.soft.count; i.b0 = i.base; } if (i.eaten) { i.count = i.c0 * f; i.mesh.scale.set(.6 + .4 * g, f, .6 + .4 * g); i.mesh.position.y = i.b0 * (1 - f); } } });
    this.items.forEach((i, j) => { if (!i.heap) return; const b = this.items[j - 1], m = L.indexOf(b), f = m < 0 ? 1 - k : clamp(left - m, 0, 1); if (f < 1) { i.eaten = true; i.mesh.scale.setScalar(Math.max(.001, f * 1.5 - .5)); if (b && b.type === 'ball') i.y = b.y; } });
    let top = 0; for (const i of this.items) if (i.heap) top = Math.max(top, i.y + i.heap.rise * i.mesh.scale.y); else top = Math.max(top, i.type === 'ball' ? i.y + i.r : i.type === 'ice' ? i.y + i.h : i.type === 'soft' ? i.b0 != null ? i.b0 + (i.soft.top - i.b0) * i.mesh.scale.y : i.soft.top : i.y + (TYPES[i.type] ? TYPES[i.type].h : .02)); this.top = top;
  }
  removeAbove(n) { this.items.splice(n).forEach(i => { this.root.remove(i.mesh); i.soft && i.soft.dispose(); i.heap && i.heap.dispose(); }); const b = this.base; this.top = b ? TYPES[b.type].h : 0; this.v.set(0, 0, 0); this.bend.value.set(0, 0, 1); }
  dispose() { scene.remove(this.root); this.items.forEach(i => { i.soft && i.soft.dispose(); i.heap && i.heap.dispose(); }); }
}

const JAM = new THREE.Color(TOPS.jam.colors[0]);
/* ================= 專用奶昔杯 ================= */
class Shake {
  constructor() {
    this.root = makeShakeCup(); scene.add(this.root); this.raw = []; this.mix = []; this.junk = []; this.lay = []; this.tops = {}; this.prog = 0; this.level = 0; this.vort = 0; this.items = [{ type: 'shake' }]; this.color = new THREE.Color(1, 1, 1);
    const pts = []; for (let i = 0; i < 12; i++) pts.push(new THREE.Vector2(.01, 0)); this.liq = mesh(new THREE.LatheGeometry(pts, 28), new THREE.MeshStandardMaterial({ roughness: .32, side: THREE.DoubleSide }), 0, 0, 0, false); this.root.add(this.liq); this.lumps = new THREE.Group(); this.root.add(this.lumps); this.draw();
  }
  get grip() { return SHAKE.h * .5; } get units() { return [...this.raw, ...this.mix].reduce((a, b) => a + b[1], 0); } get blended() { return !this.raw.length && this.mix.length > 0 && !this.stir; } get empty() { return !this.raw.length && !this.mix.length && !this.junk.length && !Object.keys(this.tops).length; } get full() { return this.units >= CFG.shakeCap - .01; } get edible() { return this.units > 0; } get money() { return this.junk.reduce((a, j) => a + (j.gone ? 0 : j.value || 0), 0); } get top() { return SHAKE.h; }
  radius(y) { return SHAKE.r0 + (SHAKE.r1 - SHAKE.r0) * clamp((y - SHAKE.y0) / (SHAKE.y1 - SHAKE.y0), 0, 1); }
  /** 加冰（u 是份量，約 1 份 = 6.5 公分冰球） */
  add(f, u, from) { u = Math.min(u, CFG.shakeCap - this.units); if (u <= 0) return; const l = this.lay[this.lay.length - 1]; if (this.blended) { this.prog = 0; if (this.lay.some(q => q.heap && !q.specks)) this.stir = true; } if (l && l.ice && l.ice[0] === f && (f === 'soft' || f === 'ice')) { l.ice[1] += u; return; } const e = [f, u], m = f === 'soft' ? makeSwirl() : makeBall(f); this.raw.push(e); this.lay.push({ ice: e, m, a: rnd() * 6, t: 0, from: from ? this.root.worldToLocal(from.clone()) : V(0, SHAKE.h + .05, 0) }); this.lumps.add(m); }
  /** 配料留在丟進去的那一層，後來的東西壓在上面；打完才混進奶昔、只剩少許顆粒。打好之後才灑的留在奶昔表面，不用重打 */
  addTop(k, n, from) { const done = this.blended; this.tops[k] = (this.tops[k] || 0) + n; let l = this.lay[this.lay.length - 1]; if (!l || !l.heap || l.specks) { l = { heap: new Heap({ r: SHAKE.r1 - .006 }, { maxH: .05, shadow: false }), y: null }; this.lay.push(l); this.lumps.add(l.heap.g); this.stack(0); } this.root.updateMatrixWorld(true); l.heap.add(k, n, from ? l.heap.g.worldToLocal(from.clone()) : null); if (!done) this.stir = true; }
  /** 由下往上排每一層；裝太滿就壓扁一點 */
  stack(dt) {
    const y0 = SHAKE.y0 + (SHAKE.y1 - SHAKE.y0) * this.level * .92, spin = this.vort * 9 * dt, keep = 1 - this.prog, done = this.blended, Y1 = SHAKE.y0 + (SHAKE.y1 - SHAKE.y0) * this.level - .001; let y = y0; const at = [];
    for (const l of this.lay) { if (l.ice) { const r = Math.min(.047, .031 * Math.cbrt(l.ice[1]) + .004) * (1 - this.prog * .93); at.push([y + r * (y > y0 ? .72 : .85), r]); y += r * 1.25; } else if (l.heap && !l.specks && done) { y = Math.max(y, Y1); at.push([y, 0]); y += l.heap.rise * .8; } else if (l.heap) { at.push([y + .001, 0]); if (!l.specks) y += Math.min(.022, l.heap.rise) * .8 * keep; } else if (!l.gone) { at.push([y, 0]); y += (l.type === 'money' ? l.mesh.userData.pile.h * l.fit : l.type === 'spoon' ? .004 : l.type === 'cone' ? .07 : .045) * keep; } else at.push([y, 0]); }
    const lim = SHAKE.y1 + .035, k = y > lim ? (lim - y0) / (y - y0) : 1;
    this.lay.forEach((l, i) => {
      const [h, r] = at[i], Y = y0 + (h - y0) * k; l.t = Math.min(1, (l.t || 0) + dt * 4); if (l.ice) { const R0 = Math.max(0, this.radius(Y) - r) * .8 * (i ? .55 : 1); l.a += spin * (1 + i * .1); const soft = l.ice[0] === 'soft', q = V(Math.cos(l.a + i * 2.4) * R0, Y - (soft ? r * .85 : 0), Math.sin(l.a + i * 2.4) * R0); l.m.position.lerpVectors(l.from, q, ease(l.t)); l.m.scale.setScalar(Math.max(.001, soft ? r / .05 : r)); }
      else if (l.heap) { l.heap.update(dt); l.y = l.y == null || !dt ? Y : damp(l.y, Y, 9, dt); l.heap.g.position.y = l.y; l.heap.g.rotation.y += spin; const s = done ? 1 - (this.ate || 0) * .9 : Math.max(.01, keep), w = l.specks ? 1 : Math.min(1, (this.radius(Y) - .004) / l.heap.surf.r) * s; l.heap.g.scale.set(w, l.specks ? 1 : s, w); }
      else if (!l.gone) { l.rot += spin; const s = 1 - this.prog * .97; l.mesh.position.lerpVectors(l.from, V(Math.sin(l.rot * 2) * .012, Y + .002, Math.cos(l.rot * 2) * .012), ease(l.t)); l.mesh.rotation.set(l.type === 'money' ? .12 : .05, l.rot, .04); l.mesh.scale.setScalar((l.type === 'bowl' ? .52 : l.type === 'cup' || l.type === 'cone' || l.type === 'shake' ? .6 : l.type === 'money' ? l.fit : 1) * s); }
    });
  }
  addJunk(type, value, from) { const m = type === 'spoon' ? standSpoon() : MAKE[type] ? MAKE[type]() : moneyPile(value, true), e = { type, value, mesh: m, t: 0, from: from ? this.root.worldToLocal(from.clone()) : V(0, SHAKE.h + .1, 0), rot: rr(-.3, .3) }; if (type === 'money') e.fit = (SHAKE.r1 - .003) / m.userData.pile.r; /* 縮到放得進杯子 */ this.junk.push(e); this.lay.push(e); this.lumps.add(m); }
  draw() {
    const g = this.liq.geometry, p = g.attributes.position, H = SHAKE.y0 + (SHAKE.y1 - SHAKE.y0) * this.level, v = this.vort * Math.min(.045, this.level * .1); this.liq.visible = this.level > .015; if (!this.liq.visible) return;
    for (let i = 0; i <= 28; i++) { const a = i / 28 * 6.2832; for (let j = 0; j < 12; j++) { let r, y; if (j < 2) { r = j ? this.radius(SHAKE.y0) : .0005; y = SHAKE.y0; } else { const k = 1 - (j - 2) / 9; r = Math.max(.0005, this.radius(H) * k); y = H + v * (k * k - .55) + this.vort * .003 * Math.sin(a * 3 + k * 9 - performance.now() * .02); } p.setXYZ(i * 12 + j, Math.sin(a) * r, y, Math.cos(a) * r); } } p.needsUpdate = true; g.computeVertexNormals();
  }
  blend(dt) { this.prog = Math.min(1, this.prog + dt / CFG.shakeTime); this.vort = damp(this.vort, 1, 5, dt); if (this.prog >= 1) { for (const l of this.lay) if (l.heap) l.heap.dispose(); for (const e of this.raw) { const m = this.mix.find(q => q[0] === e[0]); m ? m[1] += e[1] : this.mix.push([e[0], e[1]]); } this.raw = []; this.lay = []; this.lumps.clear(); this.stir = false; for (const j of this.junk) j.gone = true; if (Object.keys(this.tops).some(k => k !== 'jam')) { const h = new Heap({ r: this.radius(SHAKE.y0 + (SHAKE.y1 - SHAKE.y0) * this.units / CFG.shakeCap) - .006 }, { shadow: false, size: .8 }); for (const k in this.tops) if (k !== 'jam') h.add(k, Math.min(22, this.tops[k])); this.lumps.add(h.g); this.lay.push({ heap: h, specks: true, y: null }); } return true; } }
  update(dt, on) {
    if (!on) this.vort = damp(this.vort, 0, 3, dt); const mu = this.mix.reduce((a, b) => a + b[1], 0), ru = this.raw.reduce((a, b) => a + b[1], 0), want = (mu + ru * (.35 + .65 * this.prog) * (this.prog > 0 || mu ? 1 : 0)) / CFG.shakeCap; this.level = damp(this.level, clamp(want, 0, 1), 5, dt);
    const l = [...this.mix, ...this.raw.map(e => [e[0], e[1] * Math.max(.02, this.prog)])]; if (l.length) { const c = mixColor(l); const jam = (this.tops.jam || 0) - (this.blended ? this.lay.reduce((a, l) => a + (l.heap && !l.specks && l.heap.tot.jam || 0), 0) : 0); /* 淋在表面的果醬不會染色 */ if (jam > 0) c.lerp(JAM, Math.min(.55, jam * .07) * (this.stir ? this.prog : 1)); this.liq.material.color.lerp(c, 1 - Math.exp(-6 * dt)); } this.stack(dt);
    this.draw();
  }
  follow(h, yaw) { this.root.position.set(h.x, h.y - this.grip, h.z); this.root.rotation.y = yaw; this.update(1 / 60); }
  made() { return { bottom: 'shake', extras: 0, blended: this.blended, units: this.units0 ?? this.units, junk: this.junk.filter(j => j.type !== 'cone').length, tops: { ...this.tops }, items: [...this.mix, ...this.raw].map(e => ({ f: e[0], r: .065 * e[1], count: e[1] * 90 })) }; }
  consume(k) { this.ate = k; this.k0 ||= [...this.raw, ...this.mix].map(e => [e, e[1]]); for (const [e, u] of this.k0) e[1] = u * (1 - k * .95); }
  clear() { for (const l of this.lay) if (l.heap) l.heap.dispose(); this.lay = []; this.raw = []; this.mix = []; this.junk = []; this.lumps.clear(); this.prog = 0; this.tops = {}; this.stir = false; }
  dispose() { scene.remove(this.root); for (const l of this.lay) if (l.heap) l.heap.dispose(); this.liq.geometry.dispose(); this.liq.material.dispose(); }
}

/* ================= 噴濺、痕跡、衝擊圈 ================= */
/** 飛在空中的噴濺顆粒，最多幾顆（共用一次繪圖） */
const DROPS = 240;
const fx = {
  sp: [], drops: [], rings: [], pool: [], M: new THREE.Matrix4(),
  init() {
    const tg = new THREE.TorusGeometry(1, .06, 6, 36); for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xfffaf0, transparent: true, opacity: .8, depthWrite: false })); m.visible = false; scene.add(m); this.pool.push({ m, t: 0, k: 0 }); }
    const mk = sd => { const N = 40, Q = 9, pos = [0, 0, .16], ix = [], rad = a => .72 + .12 * Math.sin(a * 3 + sd) + .3 * Math.pow(Math.abs(Math.sin(a * (2.5 + sd % 2) + sd * 2)), 5) + .06 * Math.sin(a * 9 + sd); for (let q = 1; q <= Q; q++) for (let i = 0; i < N; i++) { const a = i / N * 6.2832, k = q / Q, r = rad(a) * k; pos.push(Math.cos(a) * r, Math.sin(a) * r, q === Q ? 0 : .16 * Math.pow(1 - k * k, .55) * (1 + .3 * Math.sin(r * 14 + a * 2 + sd))); } for (let i = 0; i < N; i++) { ix.push(0, 1 + i, 1 + (i + 1) % N); for (let q = 0; q < Q - 1; q++) { const a = 1 + q * N + i, b = 1 + q * N + (i + 1) % N; ix.push(a, a + N, b, b, a + N, b + N); } } for (let s = 0; s < 4; s++) { const a = s * 1.7 + sd, d = .95 + .16 * s, r = .05 + .02 * (s % 3), o = pos.length / 3; pos.push(Math.cos(a) * d, Math.sin(a) * d, r * .8); for (let i = 0; i < 8; i++) pos.push(Math.cos(a) * d + Math.cos(i * .785) * r, Math.sin(a) * d + Math.sin(i * .785) * r, 0); for (let i = 0; i < 8; i++) ix.push(o, o + 1 + i, o + 1 + (i + 1) % 8); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 3 < 2), 2)); g.setIndex(ix); g.computeVertexNormals(); return g; };
    const white = mat('ice', 0xffffff, { roughness: .42 }); this.im = [1, 2, 3].map(s => { const m = new THREE.InstancedMesh(mk(s), white, CFG.splats + 10); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.setColorAt(0, new THREE.Color()); scene.add(m); return m; }); { const m = new THREE.InstancedMesh(chunk(), new THREE.MeshStandardMaterial({ roughness: .4, vertexColors: true }), CFG.splats + 10); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.setColorAt(0, new THREE.Color()); scene.add(m); this.im.push(m); } this.dm = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), white, DROPS + 4); this.dm.count = 0; this.dm.frustumCulled = false; this.dm.setColorAt(0, new THREE.Color()); scene.add(this.dm);
  },
  /** 在表面黏一片；parent 有給就跟著它動 */
  splat(p, n, r, color, o = {}) {
    if (this.sp.filter(s => !s.fade).length >= CFG.splats) { const a = this.sp.find(s => !s.fade && !s.paint) || this.sp.find(s => !s.fade); if (a) a.fade = 1; } if (this.sp.length > CFG.splats + 8) this.sp.splice(Math.max(0, this.sp.findIndex(s => !s.paint)), 1); /* 油漆有自己的上限（props.js），先淡掉別的 */
    const wall = Math.abs(n.y) < .6, y = wall ? UP.clone().addScaledVector(n, -n.y).normalize() : V(Math.sin(rnd() * 6), 0, Math.cos(rnd() * 6)).addScaledVector(n, 0).normalize(); if (!wall) y.addScaledVector(n, -y.dot(n)).normalize(); const x = y.clone().cross(n), mx = new THREE.Matrix4().makeBasis(x, y, n), s = { g: o.star ? 3 : Math.floor(rnd() * 3), p: p.clone().addScaledVector(n, .003), q: new THREE.Quaternion().setFromRotationMatrix(mx), r, c: new THREE.Color(color), t: 0, wall, slide: wall ? (o.slide ?? .085) * rr(.7, 1.3) : 0, len: 1, roll: wall ? 0 : 1, parent: o.parent, npc: o.npc, thick: o.thick ?? 1 };
    if (s.parent) { s.parent.updateWorldMatrix(true, false); const inv = s.parent.matrixWorld.clone().invert(); s.p.applyMatrix4(inv); s.lq = new THREE.Quaternion().setFromRotationMatrix(inv).multiply(s.q); s.sc = inv.getMaxScaleOnAxis(); } this.sp.push(s); if (this.log) this.log.push(s); return s;
  },
  /** big：打中人時噴得更遠、顆粒更大 */
  burst(p, n, color, k, count, big = 1) { for (let i = 0; i < count && this.drops.length < DROPS; i++) { const v = V(rr(-1, 1), rr(-.6, 1), rr(-1, 1)).addScaledVector(n, 1.1).normalize().multiplyScalar(rr(1, 3.4) * (.6 + k) * (1 + (big - 1) * .5)); this.drops.push({ p: p.clone().addScaledVector(n, .02), v, r: rr(.006, .02) * (.7 + k * .7) * big, c: new THREE.Color(color), t: 0 }); } },
  /** 衝擊環：固定 6 個輪流用，不夠就重用最舊的 */
  /** 全部拿掉 */
  wipe() { this.sp = []; this.drops = []; for (const r of this.rings.splice(0)) { r.m.visible = false; this.pool.push(r); } },
  ring(p, n, k) { let r = this.pool.pop(); if (!r) r = this.rings.shift(); r.t = 0; r.k = k; r.m.position.copy(p).addScaledVector(n, .03); r.m.quaternion.setFromUnitVectors(FWD, n); r.m.visible = true; this.rings.push(r); },
  update(dt) {
    const cnt = [0, 0, 0, 0], Q = new THREE.Quaternion(), S = V(), P = V(), M = this.M, dn = V();
    this.sp = this.sp.filter(s => {
      if (s.npc && s.npc.gone) return false; s.t += dt; if (s.fade) { s.fade -= dt * .7; if (s.fade <= 0) return false; } const k = Math.min(1, .35 + s.t * 9) * (1 + .12 * Math.sin(Math.min(s.t * 14, 3.14))) * (s.fade ? ease(s.fade) : 1);
      if (s.slide > .001) { const d = s.slide * dt; s.len = Math.min(2.6, s.len + d / s.r * .55); if (s.parent) { dn.set(0, -1, 0).applyQuaternion(s.parent.getWorldQuaternion(Q).invert()); s.p.addScaledVector(dn, d * s.sc * .8); } else { s.p.y -= d; if (s.p.y < .02) s.slide = 0; } s.slide *= Math.exp(-.33 * dt); }
      S.set(s.r * k * (s.len > 1.2 ? .94 : 1), s.r * k * s.len, s.r * k * (.9 / Math.sqrt(s.len)) * s.thick); if (s.parent) { P.copy(s.p).applyMatrix4(s.parent.matrixWorld); s.parent.getWorldQuaternion(Q).multiply(s.lq); } else { P.copy(s.p); Q.copy(s.q); } M.compose(P, Q, S); const im = this.im[s.g], i = cnt[s.g]++; if (i < im.instanceMatrix.count) { im.setMatrixAt(i, M); im.setColorAt(i, s.c); } return true;
    }); this.im.forEach((m, i) => { m.count = Math.min(cnt[i], m.instanceMatrix.count); m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
    let n = 0; this.drops = this.drops.filter(d => { d.t += dt; d.v.y -= 9 * dt; d.p.addScaledVector(d.v, dt); const desk = W.onDesk(d.p.x, d.p.z) && d.p.y < TOP && d.p.y > TOP - .12 && d.v.y < 0; if (d.p.y < .004 || desk) { if (rnd() < .22) this.splat(V(d.p.x, desk ? TOP + .002 : .003, d.p.z), UP, d.r * 2.2, d.c); return false; } if (d.t > 2.5) return false; M.compose(d.p, Q.identity(), S.setScalar(d.r * Math.min(1, d.t * 20 + .3) * clamp((d.p.distanceTo(cam.position) - .3) * 2, .001, 1))); this.dm.setMatrixAt(n, M); this.dm.setColorAt(n++, d.c); return true; }); this.dm.count = n; this.dm.instanceMatrix.needsUpdate = true; this.dm.instanceColor.needsUpdate = true;
    this.rings = this.rings.filter(r => { r.t += dt * 3.2; r.m.scale.setScalar(.05 + ease(r.t) * (.25 + r.k * .5)); r.m.material.opacity = .75 * (1 - r.t); if (r.t < 1) return true; r.m.visible = false; this.pool.push(r); return false; });
  },
};

/* ================= 遊戲狀態 ================= */
const game = {
  scene, customers: [], player: V(0, 0, -.35), yaw: 0, pitch: -.2, world: null, hold: null, purse: null, cash: 0, shown: 0, till: [0, 1].map(() => ({ v: 0, g: new THREE.Group() })), get tray() { return this.till[0].v; }, set tray(v) { this.till[0].v = v; }, get trayG() { return this.till[0].g; }, all: false, tut: true, open: k => game.all || !game.locks || game.locks.has(k), spawnT: 1.5, spawnI: 1.5, spawning: true, time: 0, act: null, held: false, drag: V(), charge: -1, flying: [], loose: [], tweens: [], shk: 0, stop: 0, stats: { splats: 0 }, bob: 0, sp: -.2, sy: 0,
  tmp: [], mates: new Map(), guest: false, halt: false, folks: () => [P], crowd: () => STAY.crowd, co: null, /** 解鎖和售價看的總額：單人是自己的，多人是大家加起來、這一局出現過的最高值 */ rich() { return this.co ? this.co.top : this.cash; },
  /** 玩家被打到：id 是玩家編號（單人是 1）；o＝{dist 公尺, colors 沾色, dark 邊緣變黑}。只由單人或房主呼叫 */
  knock(id, dir, o = {}) { if (this.co) { this.co.knock(id, dir, o); return; } hurt(this, { dir, ...o }); if (o.src) this.bonk.hit({ src: o.src, str: .7, colors: [].concat(o.colors ?? []) }); }, stain, darken,
  /** 離 p 最近的玩家：{id, pos} */
  nearest(p) { let b = { id: this.co ? this.co.id : 1, pos: P }, d = Math.hypot(P.x - p.x, P.z - p.z); for (const m of this.mates.values()) { const e = Math.hypot(m.pos.x - p.x, m.pos.z - p.z); if (m.state && e < d) { d = e; b = { id: m.id, pos: m.pos }; } } return b; },
  /** 編號是 id 的玩家；不在了就用離 p 最近的 */
  who(id, p) { if (id && id === (this.co ? this.co.id : 1)) return { id, pos: P }; const m = this.mates.get(id); return m && m.state ? { id, pos: m.pos } : this.nearest(p); },
  shake(a) { this.shk = Math.min(.05, this.shk + a); },
  putMoney(v, from, n = 0) { this.till[n].v += v; this.redoTray(from, n); sfx.coin(); if (this.co) this.co.paid(n, from); },
  /** 托盤上的錢被整疊拿走；回傳多少 */
  takeTill(n) { const v = this.till[n].v; if (!v) return 0; this.till[n].v = 0; this.redoTray(null, n); if (this.co) this.co.money(); return v; },
  redoTray(from, n = 0) { const g = this.till[n].g; layTray(g, this.till[n].v); if (from) g.children.forEach((m, i) => { m.userData.to = m.position.clone(); m.userData.fr = g.worldToLocal(from.clone()); m.userData.t = (i + 1) * -.05; }); },
  dropCarry(c) { const s = c.carry; c.carry = null; if (this.co) this.co.dropped(c, s); this.shatter(s, c.pos.clone().setY(s.root.position.y + .1), V(0, 1, 0), V(rr(-1, 1), 1.5, rr(-1, 1)), .2, true); },
};
let crumbs; const P = game.player, look = V(), arm = {}, tip = { t: 0 };
function hint(s, d = 1.5) { $('tip').textContent = s; $('tip').classList.add('on'); tip.t = d; game.lastHint = s; }

/* ---------- 目前可以做什麼 ---------- */
const need = r => ({ no: r }), LEFTBUSY = '先把錢放進收銀機';
const gt = () => game.hold.base ? game.hold.hand : 'shake';
const isStack = () => game.hold instanceof Stack, isShake = () => game.hold instanceof Shake, bare = () => isStack() && game.hold.items.length === 1 && TYPES[game.hold.base.type];
const roof = () => isStack() && game.hold.top > ROOM.h - .55 - .3;
/** 亂點餐的客人站在櫃檯時：對準他就能趕走，手上拿什麼都可以 */
const shoos = add => { for (const c of game.customers) if (c.shoo && c.state === 'wait' && !c.dead) add('npc', c.pos, .26, .05, '趕走', () => shooAway(c), { npc: c, tall: c.h, reach: CFG.give }); };
function options() { // 每個目標：位置、大小、輔助瞄準範圍、可用距離、名稱、動作
  const h = game.hold, m = game.purse, L = [], add = (id, pos, r, as, label, run, o = {}) => L.push({ id, pos, r, as, reach: CFG.reach, label, run, ...o }), N = () => m && h ? need(LEFTBUSY) : null;
  const shut = k => game.open(k) ? null : need(`還差 $${Math.max(1, LOCKS[k].at - Math.floor(game.rich()))} 才能解鎖`), nm0 = (k, s) => game.open(k) ? s : '未解鎖', two = game.open('ice'), I = shut('ice');
  shoos(add); if (game.prop) { game.props.busy(add, need); return L; } game.props.options(add, need); game.mopper.options(add, need); // 拿著休息室的道具時，只能放回架子或丟掉
  for (const t of W.tubs) add('tub_' + t.f, V(t.pos.x, t.pos.y + .1, t.pos.z), .25, .02, nm0(t.f, '挖' + FLAVOR[t.f].name), shut(t.f) || N() || (isShake() && h.full ? need('杯子滿了') : roof() ? need('快碰到天花板了') : () => (!h || (h.base && h.base.type === 'spoon' && h.items.length === 1)) ? scoopRight(t) : scoopLeft(t)), { tub: t });
  for (const t of W.tops) { if (Math.abs(t.pos.x - P.x) > 3) continue; const tl = t.shop === 'ice' && !two ? 'ice' : t.lock, nm = TOPS[t.k].name, own = h && h.base && h.base.type === 'topping' && h.items.length === 1 && h.tops[t.k]; add('top_' + t.k, t.pos, .1, .03, nm0(tl, !h ? '抓' + nm : own ? '再抓一把' : '加' + nm), shut(tl) || N() || (roof() ? need('快碰到天花板了') : !h || own ? () => grab(t) : () => addTop(t))); }
  for (const [id, w, make, nm] of [['cones', W.cones, 'cone', '甜筒'], ['cups', W.cups, 'cup', '紙杯'], ['bowls', W.bowls, 'bowl', '紙碗'], ['shakes', W.shakes, 'shake', '奶昔杯']]) add(id, w.pos, id === 'shakes' ? .25 : .17, .07, (id === 'bowls' && !two) || (id === 'shakes' && !game.open('shake')) ? '未解鎖' : id === 'shakes' && isShake() && h.empty ? '放回奶昔杯' : !h ? '拿' + nm : isShake() ? `放${nm}進杯子` : '疊' + nm, (id === 'bowls' && I) || (id === 'shakes' && shut('shake')) || N() || (id === 'shakes' && isShake() && h.empty ? putShakeBack : null) || (roof() ? need('快碰到天花板了') : !h ? id === 'shakes' ? takeShake : () => takeBase(make, w) : () => addLeft(make, w)));
  add('spoons', W.spoons.pos, .07, .09, !h ? '拿湯匙' : isShake() ? '放湯匙進杯子' : bare() && h.base.type === 'spoon' ? '放回湯匙' : '加湯匙', N() || (!h ? () => takeBase('spoon', W.spoons) : bare() && h.base.type === 'spoon' ? putSpoonBack : roof() ? need('快碰到天花板了') : () => addLeft('spoon', W.spoons)));
  add('machine', W.machine.nozzle.clone(), .2, .05, nm0('soft', '擠霜淇淋'), shut('soft') || (!h ? need('先拿甜筒或紙杯') : isShake() && h.full ? need('杯子滿了') : squeeze), { tall: W.machine.nozzle.y + .3, lo: TOP + .02 });
  add('shake', W.shake.cup.clone().add(V(0, .16, 0)), .17, .05, !game.open('shake') ? '未解鎖' : '打奶昔', shut('shake') || (!isShake() ? need(h ? '要用專用的奶昔杯才能打' : '先拿旁邊的奶昔杯裝冰') : h.empty ? need('杯子是空的，先裝冰淇淋') : h.blended ? need('打好了，拿給客人吧') : blendIt));
  for (const n of [0, 1]) if (game.till[n].v) { const T = n ? W.tray2 : W.tray; add(n ? 'tray2' : 'tray', T.pos.clone().add(V(0, .03, 0)), .13, .09, h ? '加錢' : '拿錢', h && m ? need(LEFTBUSY) : roof() ? need('快碰到天花板了') : h ? () => addLeft('money', T, n) : () => takeMoney(n)); }
  add('shaver', W.shaver.cup.clone().add(V(0, .17, 0)), .2, .05, !two ? '未解鎖' : h ? '刨冰' : '捧刨冰', I || N() || (isShake() && h.full ? need('杯子滿了') : roof() ? need('快碰到天花板了') : isStack() && h.items.at(-1).type === 'ice' && h.items.at(-1).u >= 1 ? need('冰滿了，可以加料或再疊東西') : shaveIt));
  for (const c of coins) if (!c.pick && !c.to && !c.got) add('coin', c.g.position, .08, .05, '撿錢', h ? need('先空出手') : () => pickUp(c));
  add('register', W.register.pos, .27, .03, m ? '放進收銀機' : '收銀機', m ? () => bank(W.register) : need('先拿托盤上的錢'));
  add('register2', W.register2.pos, .27, .03, !two ? '未解鎖' : m ? '放進收銀機' : '收銀機', I || (m ? () => bank(W.register2) : need('先拿托盤上的錢')));
  { const s = game.shelf && game.shelf.aim(cam.position, look, need, place, unplace); if (s) L.push(s); }
  if (!game.open('left')) add('left', V(ROOM.x0 + .3, 1, clamp(P.z, ...W.shelfZ)), .7, .05, '未解鎖', shut('left'));
  add('trash', W.trash.pos, .26, .06, '丟掉', h || m ? trash : need('手上沒有東西'));
  add('sink', W.sink.pos, .3, .06, h ? '沖洗' : W.sink.money ? '拿錢' : '洗手', m && !h && !W.sink.money ? need(LEFTBUSY) : wash);
  for (const c of game.customers) { if (c.loot > 0) add('npc', c.pos, .3, .06, '搶回錢', h ? need('先空出手') : () => snatch(c), { npc: c, tall: c.h, reach: CFG.give }); else if (c.carry && ['taste', 'topay', 'line', 'pay', 'toseat', 'sit', 'eat', 'stand', 'leave'].includes(c.state)) add('npc', c.pos, .26, .05, '搶回來', h ? need('先空出手') : () => rob(c), { npc: c, tall: c.h }); else if (c.state === 'wait' && !c.shoo) add('npc', c.pos, .26, .05, '給客人', !h ? need('先做一份冰淇淋') : !h.edible ? need('裡面還沒有冰淇淋') : () => give(c), { npc: c, tall: c.h, reach: CFG.give }); }
  for (const o of game.mates.values()) { const his = o.item || o.purse || o.tool || game.furn.with(o.id), my = h || m; if (his || my) add('mate', o.pos, .26, .05, !my ? '搶過來' : his ? '玩家 ' + o.id : '遞給玩家 ' + o.id, my && his ? need('兩個人手上都有東西') : () => my ? pass(o) : steal(o), { mate: o, tall: 1.6 }); }
  return L;
}
/** 準心在檯面上，還是越過檯面看著後面的人。zone：在配料盒或冰桶上（含旁邊一點點）；far：視線打到檯面的地方有多遠，沒打到就是無限遠。
    上一格選到人，範圍就縮一點；沒選到人就放一點，手抖才不會兩邊跳 */
const gaze = { key: '', npc: false, zone: false, far: Infinity };
function onDesk(o, d) {
  const e = gaze.npc ? -.015 : .015, at = y => { const k = (y - o.y) / d.y; return k > 0 && k < 3 ? k : 0; }; gaze.zone = false; gaze.far = Infinity; if (d.y > -.05) return;
  for (const t of W.tops) { let a = at(t.pos.y), b = at(TOP); if (!a) continue; for (const [p, v, q, r] of [[o.x, d.x, t.pos.x, .165 + e], [o.z, d.z, t.pos.z, .172 + e]]) if (Math.abs(v) < 1e-4) { if (Math.abs(p - q) > r) b = -1; } else { const m = (q - p) / v, w = r / Math.abs(v); a = Math.max(a, m - w); b = Math.min(b, m + w); } if (a <= b) { gaze.zone = true; return; } } // 盒子從盒口到檯面，前面那一側也算
  for (const t of W.tubs) { const k = at(t.rim); if (k && Math.hypot(o.x + d.x * k - t.pos.x, o.z + d.z * k - t.pos.z) < .235 + e) { gaze.zone = true; return; } }
  const k = at(TOP + (gaze.npc ? 0 : .04)), x = o.x + d.x * k, z = o.z + d.z * k; if (k && W.onDesk(x, z)) gaze.far = k * Math.hypot(d.x, d.z);
}
function pick() { const b = choose(); gaze.key = b ? b.id + (b.npc ? b.npc.id : '') : ''; gaze.npc = !!(b && (b.npc || b.mate)); return b; }
function choose() {
  const o = cam.position, d = look, busy = game.lug || game.mop, L = [], v = V(); let best = null, bs = 1, near = null, ns = 2, who = null, ws = 1; if (busy) shoos((id, pos, r, as, label, run, x) => L.push({ id, pos, r, as, label, run, ...x }));
  const pour = game.act && game.held && gaze.key.startsWith('top_'); onDesk(o, d); // 按住灑配料時，目標不會被人搶走
  for (const t of busy ? L : options()) {
    let c = t.pos; if (t.tall) { v.set(t.pos.x - o.x, 0, t.pos.z - o.z); const q = v.length() / Math.max(.2, Math.hypot(d.x, d.z)); c = V(t.pos.x, clamp(o.y + d.y * q, t.lo ?? .3 + t.pos.y, t.tall + .05), t.pos.z); } v.copy(c).sub(o); const z = v.dot(d); if (z < .05) continue; const man = t.npc || t.mate, top = t.id.startsWith('top_'), same = gaze.key === t.id + (t.npc ? t.npc.id : ''); let s = Math.sqrt(Math.max(0, v.lengthSq() - z * z)) / (t.r + t.as * Math.min(z, 2)); if (same && (man || top)) s *= top && pour ? .55 : .9;
    const far = Math.hypot(t.pos.x - P.x, t.pos.z - P.z); if (man && (pour || gaze.zone)) continue; if (man && gaze.far < far) { if (s < ws && !(t.npc && t.npc.shoo)) { ws = s; who = t; } continue; } // 看著檯面：後面的人排最後，亂點餐的不能趕
    if (top && s < ns) { ns = s; near = t; } if (s < bs) { bs = s; best = t; }
  }
  const far = t => { if (t) t.d = Math.hypot(t.pos.x - P.x, t.pos.z - P.z); return t; }; best = far(best || ((gaze.zone || gaze.far < 9) && near) || who);
  if (busy) return best && best.d <= best.reach ? best : game.lug ? game.furn.target() : game.mopper.target(); // 搬著桌椅、拿著拖把
  if (!game.prop && (!best || best.d > best.reach)) best = game.furn.aim(o, d) || best; // 桌椅：沒有別的事可以做才輪到
  return best;
}

/* ---------- 手的位置 ---------- */
const O = { R: { on: false, p: V(), q: ORI.thumbUp, pose: POSE.empty, k: 14 }, L: { on: false, p: V(), q: ORI.thumbUp, pose: POSE.empty, k: 14 } };
const PALM = { cone: V(0, -.055, -.071), cup: V(0, -.0704, -.0655), spoon: V(0, -.03, -.07), ball: V(0, -.02, -.078), shake: V(0, -.074, -.066), bowl: V(.006, -.105, -.058) };
const holdOri = t => t === 'ball' ? ORI.palmUp : t === 'spoon' ? ORI.spoon : t === 'bowl' ? ORI.bowl : ORI.hold;
const yawQ = (y, q, s) => new THREE.Quaternion().setFromAxisAngle(UP, y).multiply(s < 0 ? mirrorQ(q) : q);
const faceTo = p => Math.atan2(-(p.x - P.x), -(p.z - P.z));
/** 沒有動作時手放的位置（身體座標） */
function restL(side) {
  const s = side === 'R' ? 1 : -1, h = side === 'R' ? game.hold : null, hf = Math.atan(Math.tan(cam.fov * D2R / 2) * cam.aspect), z = .5, x = Math.min(.23, Math.tan(hf) * z * .68), top = h ? h.top : 0, r = h && h.items[0].type === 'ball' ? h.items[0].r : 0, c = V(s * x, -.27, -z - r * .7); if (!h && !(side === 'L' && game.purse)) { c.y -= .045; c.z += .04; }
  if (side === 'R' && h && !game.act && game.target && game.target.spot) { c.y -= .1; c.x += .05; } /* 對著貨架時手放低一點，才看得到放置預覽 */ if (side === 'L' && !game.purse) { c.y -= .24; c.z += .12; } c.applyEuler(new THREE.Euler(game.sp * .72, 0, 0)); c.x += Math.sin(game.bob) * .0025 * game.sway; if (h) c.y = Math.max(.4 - eye.y, Math.min(c.y, ROOM.h - .3 - top - eye.y)); return c;
}
const rest = side => arm[side].root.localToWorld(restL(side));
const wristFor = (type, hold, q, s) => { const o = PALM[type].clone(); o.x *= s; return hold.clone().sub(o.applyQuaternion(q)); };
/** 讓右手拿的東西（握點）到 hold */
function moveHold(hold, yaw = game.yaw, k = 14) { const t = gt(), q = yawQ(yaw, holdOri(t), 1); Object.assign(O.R, { on: true, p: wristFor(t, hold, q, 1), q, pose: t === 'ball' ? POSE.cradle : t === 'shake' ? POSE.cup : POSE[t], k }); }
function lh(p, ori, pose, k = 16, yaw = faceTo(p)) { Object.assign(O.L, { on: true, p, q: yawQ(yaw, ori, -1), pose, k }); }
function rh(p, ori, pose, k = 16, yaw = faceTo(p)) { Object.assign(O.R, { on: true, p, q: yawQ(yaw, ori, 1), pose, k }); }
const gripPos = (side, type) => { const o = PALM[type].clone(); if (side === 'L') o.x *= -1; return arm[side].grip.localToWorld(o); };
/** 右手拿的東西跟著手 */
function carryHold(dt) { const h = game.hold; if (!h) return; const t = gt(), p = gripPos('R', t); h.root.quaternion.copy(rigQ); h.root.position.copy(p).add(V(0, -(h.grip || 0), t === 'spoon' ? -SPOON.back : 0).applyQuaternion(rigQ)); h.root.updateMatrixWorld(true); if (dt) h.update(dt, h instanceof Shake ? game.act && game.act.blend : { p: arm.R.root.worldToLocal(p).applyAxisAngle(UP, game.sy).add(CP), yaw: game.sy }); }
/** 手更新完才執行：手上的東西和手永遠是同一格 */
const late = f => { game.late = f; };

/* ---------- 多人的接點：單人時 game.co 是 null，全部照舊 ---------- */
/** 動作途中的暫時物件；動作被打斷時一起收掉 */
const tmp = o => { scene.add(o); game.tmp.push(o); return o; };
/** 等房主裁定（t 是類型，或已經送出去的那一次）。等的時候手停在原地；不行就說明原因並回傳 null */
function* ask(t, d) { const q = typeof t === 'string' ? game.co.ask(t, d) : t; let r = q.then ? null : q; if (!r) { q.then(x => { r = x; }); const K = ['R', 'L'].filter(s => O[s].on).map(s => [s, { ...O[s], p: O[s].p.clone(), q: O[s].q.clone() }]), l = game.late; while (!r) { yield; for (const [s, o] of K) Object.assign(O[s], o, { p: o.p.clone(), q: o.q.clone() }); game.late = l; } } if (r.no) { game.co.no(r.no); return null; } return r; }
/** 手上那疊加了一件：告訴其他人 */
const op = (h, k, o) => { if (game.co) game.co.op(h, k, o); };
/** 打斷正在做的動作，收掉暫時的東西、關掉機器 */
function abort() {
  if (game.act && game.co) { game.co.recheck = true; game.co.broke(); } if (game.act) try { game.act.g.return(); } catch (e) { console.warn(e); } for (const o of game.tmp) o.removeFromParent(); game.tmp = []; if (game.owe) { game.owe.back(); game.owe = null; } /* 錢正在半路上：放回原位 */ game.act = null; game.late = null; game.target = null; /* 目標是照舊的手上東西算的，下一格重算 */ O.R.on = O.L.on = false; game.robK = null; game.charge = -1; game.queued = false; next.clear();
  if (game.lspoon) { game.lspoon.removeFromParent(); game.lspoon = null; (lrack || W.spoons).out = false; } W.spoons.out = false; if (game.co) game.co.release(); W.sink.on = false; W.trash.want = 0; if (game.hold) game.hold.root.visible = true;
}

/* ---------- 動作（每一幀執行到下一個 yield，傳回經過的時間） ---------- */
function* wait(t, f) { let e = 0; while (e < t) { const dt = yield; e += dt; f && f(Math.min(1, e / t), dt); } }
/** 視線打在桶內冰面上的位置 */
function aimIce(t) { const k = look.y < -.05 ? (t.pos.y - cam.position.y) / look.y : 1, p = cam.position.clone().addScaledVector(look, k).sub(t.pos).setY(0); if (!Number.isFinite(p.x) || p.length() > .14) p.setLength(.14); return p; }
/** 湯匙座標換成手掌座標（手擺成 ORI.spoon 時，湯匙剛好是拿正的） */
const spoonQ = side => yawQ(0, ORI.spoon, side === 'L' ? -1 : 1).invert(), inPalm = (side, y) => V(0, y - .07, -SPOON.back).applyQuaternion(spoonQ(side)).add(PALM.spoon);
const spoonTool = (side, k) => { const g = makeSpoon(k); g.quaternion.copy(spoonQ(side)); g.position.copy(inPalm(side, 0)); arm[side].grip.add(g); return g; };
const DIG = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.05, 0, 0)).multiply(ORI.spoon);
/** 要讓匙面到 p，手腕該在哪裡 */
const wristForBowl = (side, p, q, up = 0) => p.clone().sub(inPalm(side, SPOON.h + up).applyQuaternion(q));
/** 用湯匙把匙面移到 p；dip 0＝握直、1＝插進去挖，pour＝傾倒 */
function bowlTo(side, p, dip, k = 18, pour = 0, yaw = faceTo(p)) { const s = side === 'L' ? -1 : 1, q = yawQ(yaw, ORI.spoon, s).slerp(yawQ(yaw, DIG, s), dip * .95); if (pour) q.premultiply(dq.setFromAxisAngle(V(0, 0, -1).applyAxisAngle(UP, yaw), -s * pour * 1.25)); /* 倒：轉前臂，不是折手腕 */ Object.assign(O[side], { on: true, q, pose: POSE.spoon, k, p: wristForBowl(side, p, q) }); }
/** 左手湯匙到右手那疊東西上方時，柄從左邊伸過去，手臂才不會擋住畫面 */
const sideYaw = () => game.yaw - 1;
/** 連續挖冰時工具尖端的路徑：c 是第幾下（小數為進度）；繞一圈的平滑曲線，頭尾相接不會跳 */
function digPath(t, a, c, up) { const f = c % 1, y = t.height(a.x, a.z), w = f * Math.PI * 2, d = V(0, 0, 1).applyAxisAngle(UP, faceTo(t.pos)), s = .05 * Math.cos(w); return V(t.pos.x + a.x + d.x * s, y + up + .005 - Math.sin(w) * .032, t.pos.z + a.z + d.z * s); }
/** 挖冰的共同流程：place(點, 插入程度) 擺手，at() 更新冰球位置；回傳大小 */
function* digBall(t, b, max, place, at) {
  let r = 0, c = 0, n = 0; const a = aimIce(t); yield* wait(.2, () => { place(digPath(t, a, 0, .08), 1, 0); });
  while (n < 1 || (game.held && r < max)) { const dt = yield; const o = c; c += dt * 2.1; a.lerp(aimIce(t), 1 - Math.exp(-3.7 * dt)); place(digPath(t, a, c, 0), .775 - .225 * Math.cos(c * Math.PI * 2), r); const f = c % 1; if (n < 1 && f > .3) r = Math.max(r, CFG.ballMin * ease((f - .3) / .5)); if (n >= 1) r = Math.min(max, r + CFG.grow * dt); if (Math.floor(o + .55) !== Math.floor(c + .55)) { sfx.scoop(); buzz(12); t.dent(a.x, a.z, .075 + r * .2, .03); } if (c >= 1) n = 1; b.scale.setScalar(Math.max(.001, r)); const q = r; late(() => at(q)); }
  return Math.max(r, CFG.ballMin);
}
function* scoopRight(t) { // 空手徒手挖，或用右手的空湯匙挖
  const st = game.hold, sp = !!st, max = sp ? CFG.ballSpoon : CFG.ballHand, b = makeBall(t.f); b.scale.setScalar(.001); tmp(b); let tool; if (sp) { st.root.visible = false; tool = spoonTool('R'); game.tmp.push(tool); }
  const at = r => { sp ? tool.localToWorld(b.position.set(0, SPOON.h + r * .7, 0)) : arm.R.grip.localToWorld(b.position.set(0, -(r * .95 + .02), -.085)); };
  const place = (p, k, r) => { if (sp) bowlTo('R', p, k, 18, 0, faceTo(t.pos)); else Object.assign(O.R, { on: true, q: yawQ(faceTo(t.pos), ORI.dig, 1).slerp(yawQ(faceTo(t.pos), ORI.palmUp, 1), 1 - k), pose: r > .09 ? POSE.cradle : POSE.scoop, k: 18, p: p.clone().add(V(0, .13 + r * .5, 0)) }); };
  const r = yield* digBall(t, b, max, place, at); if (r >= max - .001) hint(sp ? '湯匙裝滿了' : '最大球了'); const p0 = sp ? b.position.clone() : arm.R.root.localToWorld(arm.R.pos.clone());
  yield* wait(.28, k => { if (sp) { const g = rest('R').add(V(0, SPOON.h - .02, 0)), q = p0.clone().lerp(g, ease(k)); bowlTo('R', q, 1 - ease(k), 18, 0, game.yaw); } else { const q = p0.clone().lerp(rest('R'), ease(k) * .8); q.y += Math.sin(k * 3.1) * .05; rh(q, ORI.palmUp, POSE.cradle, 16, game.yaw); } late(() => at(r)); });
  let id = 0; if (game.co && !sp) { const q = yield* ask('new', { k: 'ball', f: t.f, v: r }); if (!q) { scene.remove(b); return; } id = q.id; }
  scene.remove(b); if (sp) { tool.removeFromParent(); st.root.visible = true; carryHold(0); op(st, 'ball', { f: t.f, v: r }); st.push({ type: 'ball', f: t.f, r }, b.position); } else { const s = new Stack(); s.push({ type: 'ball', f: t.f, r }); mine(s, id); carryHold(0); } sfx.put();
}
/** 新做出來的東西到右手 */
function mine(s, id) { game.hold = s; if (game.co) game.co.bind(s, id); }
/** 湯匙架離太遠時，手只伸到手臂構得到的地方，不會拉長 */
const inReach = p => { const x = p.x - eye.x, z = p.z - eye.z, l = Math.hypot(x, z), k = Math.min(1, .8 / l); p.x = eye.x + x * k; p.z = eye.z + z * k; return p; };
/** 左手用哪一支：在刨冰店用配料小湯勺，其他地方用湯匙架上的湯匙 */
let lrack = null; const nearRack = () => game.open('ice') && Math.hypot(P.x - W.ladle.pos.x, P.z - W.ladle.pos.z) < Math.hypot(P.x - W.spoons.pos.x, P.z - W.spoons.pos.z) ? W.ladle : W.spoons;
/** 左手自動去拿湯匙（已經拿著就直接用） */
function* leftSpoon() { if (game.lspoon) return; const K = lrack = nearRack(); yield* wait(.27, () => lh(inReach(K.pos.clone().add(V(0, .03, .05))), ORI.hold, POSE.open, 20)); game.lspoon = spoonTool('L', K === W.ladle ? 'ladle_small' : 'spoon'); K.out = true; sfx.clack(.4); }
/** 匙面移到右手那疊東西的上方 */
function* overTop(h, p0, gap, sec, f) { yield* wait(sec, k => { const e = topPoint(h).add(V(-.012, gap, 0)), q = p0.clone().lerp(e, ease(k)); q.y += Math.sin(k * 3.1) * .05; bowlTo('L', q, (1 - ease(k)) * .6, 18, 0, sideYaw()); f && f(k); }); }
function* scoopLeft(t) { // 左手自動拿湯匙挖一球，加到右手的東西上，再把湯匙放回架上
  const h = game.hold; if (!h) return; yield* leftSpoon(); const tool = game.lspoon, b = makeBall(t.f); b.scale.setScalar(.001); tmp(b); const at = r => tool.localToWorld(b.position.set(0, SPOON.h + r * .7, 0)), max = CFG.ballSpoon;
  const r = yield* digBall(t, b, max, (p, k) => bowlTo('L', p, k, 18, 0, faceTo(t.pos)), at); if (r >= max - .001) hint('湯匙裝滿了'); yield* overTop(h, tool.localToWorld(V(0, SPOON.h, 0)), .035, .36, () => late(() => at(r))); yield* wait(.16, k => { const e = topPoint(h).add(V(-.012, .035, 0)); bowlTo('L', e, 0, 22, k, sideYaw()); late(() => at(r)); });
  scene.remove(b); op(h, 'ball', { f: t.f, v: h instanceof Shake ? r / .065 : r }); if (h instanceof Shake) { h.add(t.f, r / .065, b.position); sfx.plop(); } else { h.push({ type: 'ball', f: t.f, r }, b.position); sfx.put(); } game.act.soft = true; // 之後可被下一個動作接手
  yield* wait(.12, () => bowlTo('L', topPoint(h).add(V(-.05, .06, .02)), 0, 14, 0, sideYaw())); yield* returnSpoon();
}
/** 匙子裡的一小撮配料 */
function spoonful(k) { const u = new Heap({ r: .026 }, { shadow: false }); u.add(k, TOPS[k].liquid ? 1.5 : Math.min(TOPS[k].pinch, 46)); return u; }
/** 左手拿湯匙挖一點配料，灑在右手的東西上；連按（或按住）可以一直加 */
function* addTop(t) {
  const h = game.hold, T = TOPS[t.k]; game.queued = false; if (!h) return; yield* leftSpoon();
  do {
    game.queued = false; const tool = game.lspoon, u = spoonful(t.k); u.g.position.y = SPOON.h - .012; u.g.visible = false; tool.add(u.g); const a = tool.localToWorld(V(0, SPOON.h, 0)); yield* wait(.2, k => { const q = a.clone().lerp(t.pos.clone().add(V(0, .03 - .035 * k, .03 - .03 * k)), ease(k)); bowlTo('L', q, .75, 22, 0, faceTo(t.pos)); }); u.g.visible = true; T.liquid ? sfx.glug() : sfx.scoop(); buzz(8); const f = tool.localToWorld(V(0, SPOON.h, 0)); yield* overTop(h, f, .085, .27);
    const src = V(), n = Math.round(T.pinch * rr(.85, 1.15)); let sent = 0, got = 0; yield* wait(.3, (k) => { const e = topPoint(h).add(V(-.012 + Math.sin(k * Math.PI * 2) * .012, .085, 0)); bowlTo('L', e, 0, 24, .4 + k * .6, sideYaw()); u.g.scale.setScalar(Math.max(.01, 1 - k)); tool.localToWorld(src.set(0, SPOON.h + .01, 0)); const w = T.liquid ? (k > .4 && !sent ? 1 : 0) : Math.round(n * ease(k)) - sent; if (w > 0) { sent += w; let ok = w; if (!T.liquid && !(h instanceof Shake)) for (let i = 0; i < w; i++) if (rnd() < MISS) { ok--; crumbs.toss(t.k, src, V(rr(-.4, .4), rr(0, .3), rr(-.4, .4))); } got += ok; if (ok > 0) h instanceof Shake ? h.addTop(t.k, ok, src) : h.sprinkle(t.k, ok, src); if (!T.liquid && rnd() < .5) sfx.clack(.12); } });
    if (got > 0) op(h, 'top', { f: t.k, v: got }); tool.remove(u.g); u.dispose(); game.stats.pinch = (game.stats.pinch || 0) + 1;
  } while ((game.held || game.queued) && game.target && game.target.id === 'top_' + t.k && !roof());
  game.act.soft = true; yield* wait(.1, () => bowlTo('L', topPoint(h).add(V(-.05, .08, .02)), 0, 14, 0, sideYaw())); yield* returnSpoon();
}
/** 空手抓一把（已經抓著同一種就抓更多） */
function* grab(t) {
  const h = game.hold, T = TOPS[t.k], n = T.liquid ? 4 : T.pinch * 3, q = game.co && !h && game.co.ask('new', { k: 'top', f: t.k, v: n }); yield* wait(.26, () => { rh(t.pos.clone().add(V(0, .1, .06)), h ? ORI.palmUp : ORI.dig, h ? POSE.cradle : POSE.scoop, 20); }); if (h) { yield* wait(.16, () => lh(t.pos.clone().add(V(-.03, .09, .07)), ORI.dig, POSE.scoop, 22)); }
  let s = h; if (!s) { let id = 0; if (q) { const e = yield* ask(q); if (!e) return; id = e.id; } s = new Stack(); mine(s, id); } else op(s, 'top', { f: t.k, v: n }); T.liquid ? sfx.glug() : sfx.scoop(); buzz(14); s.sprinkle(t.k, n); carryHold(0); yield* wait(.18, () => rh(rest('R'), ORI.palmUp, POSE.cradle, 12, game.yaw));
}
function* returnSpoon() { const K = lrack || W.spoons; yield* wait(.3, () => lh(inReach(K.pos.clone().add(V(0, .04, .05))), ORI.hold, POSE.spoon, 18)); dropTool(); }
function dropTool() { if (!game.lspoon) return; game.lspoon.removeFromParent(); game.lspoon = null; (lrack || W.spoons).out = false; sfx.clack(.4); }
const topPoint = h => { const b = h.bend ? h.bend.value : { x: 0, y: 0 }; return h.root.localToWorld(V(b.x, h.top, b.y)); };
function* takeBase(type, w) {
  const q = game.co && game.co.ask('new', { k: type }); yield* wait(.24, () => rh(w.pos.clone().add(V(.05, .02, .06)), ORI.hold, POSE.open, 20)); let id = 0; if (q) { const e = yield* ask(q); if (!e) return; id = e.id; } const s = new Stack(); s.push({ type }); if (type === 'spoon') { W.spoons.out = true; game.rspoon = true; } else w.take(); mine(s, id); carryHold(0); sfx.take(); if (type === 'spoon') W.spoons.out = false; yield* wait(.12, () => moveHold(w.pos.clone().add(V(0, .08, 0)), game.yaw, 12));
}
function* putSpoonBack() { yield* wait(.3, () => moveHold(W.spoons.pos.clone().add(V(0, .02, 0)), game.yaw, 18)); if (game.co && !(yield* ask('back', { id: game.hold.id }))) return; game.hold.dispose(); game.hold = null; sfx.clack(.5); }
/** 左手拿一件（甜筒、紙杯、湯匙、整份錢）加到最上面 */
function* addLeft(type, w, n = 0) {
  if (game.lspoon) yield* returnSpoon(); const h = game.hold, y = game.yaw; yield* wait(.27, () => lh(w.pos.clone().add(V(-.05, .03, .06)), type === 'money' ? ORI.reach : ORI.hold, POSE.open, 20)); let v = 0, m;
  if (type === 'money') { if (game.co) { const e = yield* ask('cash', { n, id: h.id }); if (!e) return; v = e.v; } else if (!(v = game.till[n].v)) return; /* 伸手時被劫匪拿走了 */ game.till[n].v = 0; game.redoTray(null, n); if (!game.co) game.owe = { v, back() { game.till[n].v += v; game.redoTray(null, n); } }; m = moneyPile(v); sfx.coin(); } else { m = MAKE[type](); type === 'spoon' ? W.spoons.out = true : w.take(); sfx.take(); } const g = { cone: .118, cup: .08, bowl: .06, spoon: .07, shake: SHAKE.h * .5 }[type] || 0; tmp(m); const turn = () => type === 'spoon' ? sideYaw() : game.yaw, follow = () => { const p = gripPos('L', type === 'money' ? 'ball' : type); m.position.set(p.x, p.y - g + (type === 'money' ? .01 : 0), p.z); m.rotation.y = turn(); if (type === 'spoon') m.position.add(V(0, 0, -SPOON.back).applyAxisAngle(UP, turn())); }; follow();
  const p0 = arm.L.root.localToWorld(arm.L.pos.clone()), q = type === 'money' ? ORI.palmUp : holdOri(type), ps = type === 'money' ? POSE.cradle : type === 'shake' ? POSE.cup : POSE[type]; yield* wait(.36, k => { const e = topPoint(h).add(V(0, g + .03, type === 'spoon' ? SPOON.back : 0).applyAxisAngle(UP, turn())), qq = yawQ(turn(), q, -1), wr = wristFor(type === 'money' ? 'ball' : type, e, qq, -1), p = p0.clone().lerp(wr, ease(k)); p.y += Math.sin(k * 3.1) * .08; Object.assign(O.L, { on: true, p, q: qq, pose: ps, k: 18 }); late(follow); });
  scene.remove(m); game.owe = null; if (type === 'spoon') W.spoons.out = false; if (type !== 'money') op(h, type); else if (game.co) game.co.debt = null; if (h instanceof Shake) { h.addJunk(type, v, m.position); sfx.clack(.6); } else { h.push(type === 'money' ? { type, value: v } : { type: type === 'spoon' ? 'layspoon' : type }, m.position); sfx.put(); if (type === 'money') sfx.coin(); }
  yield* wait(.1, () => { O.L.pose = POSE.open; });
}
function* squeeze() { // 按住擠霜淇淋；同一根手指滑動就移動手
  if (game.lspoon) dropTool(); const h = game.hold, M = W.machine, n = M.nozzle, sh = h instanceof Shake, off = V(), root = V(); game.drag.set(0, 0, 0); const u = game.co && game.co.ask('use', { m: 'soft', on: true }); let clock = 0, s = null, beat = 0; const minY = TOP + .045;
  const goal = (_, dt = 1 / 60) => { const top = h.top, f = V(game.drag.x, 0, game.drag.y).applyAxisAngle(UP, game.yaw); if (f.length() > .1) { f.setLength(.1); const g = f.clone().applyAxisAngle(UP, -game.yaw); game.drag.set(g.x, g.z, 0); } off.lerp(f, 1 - Math.exp(-21 * dt)); const y = Math.max(minY, TOP + .4 - .075 - top); M.want = Math.max(0, y + top + .075 - (TOP + .4)); root.set(n.x + off.x, y, n.z + off.z); const spb = h.base && h.base.type === 'spoon' ? V(0, 0, SPOON.back).applyAxisAngle(UP, game.yaw) : V(); moveHold(root.clone().add(V(0, h.grip, 0)).add(spb), game.yaw, 18); };
  yield* wait(.3, goal); if (u) { if (!(yield* ask(u))) { M.want = 0; return; } game.co.using = 'soft'; if (!sh) op(h, 'soft'); } if (!sh) { s = h.startSoft(); } M.on = true; let stream = null; if (sh) { stream = mesh(starGeo(), iceMat('soft')); tmp(stream); }
  while (game.held) {
    const dt = yield; goal(0, dt); clock += dt; if ((beat -= dt) < 0) { beat = .13; sfx.soft(); }
    if (sh) { if (game.co) game.co.acc(h, 'ball', 'soft', dt * .75); h.add('soft', dt * .75); const y0 = h.root.position.y + SHAKE.y0 + (SHAKE.y1 - SHAKE.y0) * clamp(h.units / 4, .05, .9), l = Math.max(.02, (n.y - y0) * Math.min(1, clock * 5)); stream.scale.set(1, l, 1); stream.position.set(h.root.position.x, n.y - l / 2, h.root.position.z); if (h.full) { hint('杯子滿了'); break; } }
    else { if (M.want > M.max + .001) { hint('機器升到最高了'); break; } s.pen = n.y - .02 > h.root.position.y + s.top; feedSoft(s, h, dt); }
  }
  if (s) { s.stop(); h.trimSoft(); } M.on = false; M.want = 0; if (stream) scene.remove(stream); if (game.co) game.co.release();
}
let starG; const starGeo = () => { if (!starG) { starG = new THREE.CylinderGeometry(.0175, .0195, 1, 60, 1, true); const p = starG.attributes.position; for (let i = 0; i < p.count; i++) { const k = starR(Math.atan2(p.getZ(i), p.getX(i))); p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); } starG.computeVertexNormals(); } return starG; };
function feedSoft(s, h, dt) { const r = h.root, l = r.worldToLocal(W.machine.nozzle.clone()); s.update(dt, l.x, l.y, l.z); game.lostN ??= 0; for (const p of s.lost.splice(0)) if (game.lostN++ % 7 === 0) { const w = r.localToWorld(V(...p)); fx.splat(V(w.x, TOP + .036, w.z), UP, rr(.024, .04), FLAVOR.soft.color, { star: true }); } }
/* 奶昔機 */
const cupAt = (h = 0) => W.shake.cup.clone().add(V(0, h, 0));
function* takeShake() { const w = W.shakes, q = game.co && game.co.ask('new', { k: 'shake' }); yield* wait(.26, () => rh(w.pos.clone().add(V(.05, 0, .07).applyAxisAngle(UP, game.yaw)), ORI.hold, POSE.open, 20)); let id = 0; if (q) { const e = yield* ask(q); if (!e) return; id = e.id; } w.take(); mine(new Shake(), id); carryHold(0); sfx.take(); yield* wait(.16, () => moveHold(w.pos.clone().add(V(0, .06, .1).applyAxisAngle(UP, faceTo(w.pos))), game.yaw, 14)); }
function* putShakeBack() { yield* wait(.3, () => moveHold(W.shakes.pos.clone().add(V(0, .02, 0)), game.yaw, 18)); if (game.co && !(yield* ask('back', { id: game.hold.id }))) return; game.hold.dispose(); game.hold = null; sfx.clack(.6); }
function* blendIt() { const h = game.hold, u = game.co && game.co.ask('use', { m: 'shake', on: true }); yield* wait(.3, () => moveHold(cupAt(SHAKE.h * .5), game.yaw, 18)); if (u) { if (!(yield* ask(u))) return; game.co.using = 'shake'; } let b = 0; game.act.blend = true; W.shake.on = true; while (game.held) { const dt = yield; moveHold(cupAt(SHAKE.h * .5), game.yaw, 18); if ((b -= dt) < 0) { b = .11; sfx.blend(); buzz(9); } if (game.co) game.co.acc(h, 'blend', '', dt); if (h.blend(dt)) { if (game.co) game.co.acc(h, 'blend', '', .03); hint('打好了！'); sfx.happy(); break; } } W.shake.on = false; game.act.blend = false; if (game.co) game.co.release(); yield* wait(.16); }
/* 錢 */
function setPurse(v, side = 'L') { if (game.purse) { v += game.purse.value; clearPurse(); } const m = moneyPile(v); m.position.set(0, -.04, -.088); m.rotation.x = Math.PI; arm[side].grip.add(m); game.purse = { value: v, mesh: m, side }; }
function clearPurse() { game.purse && game.purse.mesh.removeFromParent(); game.purse = null; }
function* takeMoney(n = 0) { const T = n ? W.tray2 : W.tray, q = game.co && game.co.ask('cash', { n }); if (game.lspoon) dropTool(); yield* wait(.28, () => lh(T.pos.clone().add(V(0, .075, .07)), ORI.reach, POSE.open, 20)); let v = game.till[n].v; if (q) { const e = yield* ask(q); if (!e) return; v = e.v; setPurse(v); game.co.bindPurse(e.id, e.sum); } else { if (!v) return; game.till[n].v = 0; game.redoTray(null, n); setPurse(v); } sfx.coin(); game.act.soft = true; /* 錢到手了：馬上按收銀機也算 */ yield* wait(.12); }
function* bank(G = W.register) { const m = game.purse; if (!m) return; if (game.co && !(yield* ask('bank', { n: G === W.register2 ? 1 : 0, id: m.id }))) return; G.want = 1; sfx.register(); yield* wait(.34, () => { const p = G.front.clone().add(V(0, .16, 0)); (m.side === 'L' ? lh : rh)(p, ORI.reach, POSE.money, 15); }); const l = m.mesh.children.slice(); for (const c of l) { const p = c.getWorldPosition(V()); scene.add(c); c.position.copy(p); game.tweens.push({ m: c, a: p, b: G.front.clone().add(V(rr(-.1, .1), -.05, 0)).addScaledVector(V(0, 0, 1).applyAxisAngle(UP, faceTo(G.pos)), -.12), t: -rnd() * .12, s: c.scale.clone() }); } clearPurse(); game.spark.till(G.front); if (!game.co) { if (Number.isSafeInteger(m.value) && m.value > 0) game.cash += m.value; game.tut = true; if (!game.all) game.locks.total(game.cash); keep(); } $('cash').classList.remove('up'); void $('cash').offsetWidth; $('cash').classList.add('up'); game.teach.banked(); yield* wait(.3); setTimeout(() => { G.want = 0; }, 250); }
/* 刨冰：放到機器下面按住；放開暫停。空手就捧在手上 */
let flk; const FL = []; function initFlakes() { flk = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xf4fbff, roughness: .4, emissive: 0x2c3c44 }), 90); flk.count = 0; flk.frustumCulled = false; scene.add(flk); }
/** 冰屑從出冰口飛到那疊東西的頂端 */
function flakes(dt) {
  const S = W.shaver, h = game.co ? game.co.shaved() : game.hold; if (S.on && !S.fresh && h) for (let i = Math.min(6, Math.round(dt * 190)); i > 0 && FL.length < 90; i--) FL.push({ t: rnd() * .3, a: rnd() * 6.3, r: Math.sqrt(rnd()), s: rr(.5, 1.2), v: rr(2.6, 4) });
  if (!FL.length && !flk.count) return; const to = h ? topPoint(h) : null; let n = 0; for (let i = FL.length - 1; i >= 0; i--) { const f = FL[i]; f.t += dt * f.v; if (f.t >= 1 || !to) { FL.splice(i, 1); continue; } }
  for (const f of FL) { const k = f.t, w = .012 + .03 * k; FP.set(S.out.x + (to.x - S.out.x) * k + Math.cos(f.a) * f.r * w, S.out.y + (to.y - S.out.y) * (S.out.y > to.y ? k * k : k) + (to.y >= S.out.y ? Math.sin(k * 3.14) * .1 : 0), S.out.z + (to.z - S.out.z) * k + Math.sin(f.a) * f.r * w); FQ.setFromAxisAngle(UP, f.a + k * 9); flk.setMatrixAt(n++, FM.compose(FP, FQ, FS.set(.008, .003, .006).multiplyScalar(f.s))); } flk.count = n; flk.instanceMatrix.needsUpdate = true;
}
const FP = V(), FS = V(), FQ = new THREE.Quaternion(), FM = new THREE.Matrix4();
function* shaveIt() {
  if (game.lspoon) dropTool(); const S = W.shaver, side = V(1, 0, 0); let h = game.hold, beat = 0; const u = game.co && game.co.ask('use', { m: 'ice', on: true }); if (h && h.soft) h.soft.soft.freeze();
  /** 疊得比出冰口高時，拿到機器前面，冰屑飛過去 */
  const at = () => { const t = h ? h.top : 0, room = S.out.y - S.cup.y, over = ease(clamp((t - room + .1) / .08, 0, 1)), y = Math.max(.34, Math.min(S.cup.y, S.out.y - .035 - t)), gx = h && gt() === 'spoon' ? V(0, 0, SPOON.back).applyAxisAngle(UP, game.yaw) : V(); return V(S.cup.x, h && gt() === 'ball' ? Math.min(S.cup.y + .06, S.out.y - .06 - t) : y, S.cup.z).addScaledVector(side, over * .42).add(V(0, h ? h.grip || 0 : .05, 0)).add(gx); };
  yield* wait(.32, () => h ? moveHold(at(), game.yaw, 18) : rh(at().add(V(.06, 0, 0)), ORI.palmUp, POSE.cradle, 18)); if (u) { if (!(yield* ask(u))) return; game.co.using = 'ice'; } if (!h) { let id = 0; if (game.co) { const e = yield* ask('new', { k: 'ice' }); if (!e) { game.co.release(); return; } id = e.id; } h = new Stack(); h.startIce(); mine(h, id); carryHold(0); } else if (h instanceof Stack) { op(h, 'ice', { v: 0 }); h.startIce(); } S.on = true; let e = 0;
  while (game.held || e < .3) { // 輕點一下也會有一小撮
    const dt = yield; e += dt; moveHold(at(), game.yaw, 18); if ((beat -= dt) < 0) { beat = .1; sfx.shave(); buzz(7); } if (S.fresh) continue; const du = CFG.shave * dt; if (game.co) game.co.acc(h, 'ice', '', h instanceof Shake ? du * 2 : du); S.left = Math.max(.1, S.left - du / CFG.block * .9);
    if (h instanceof Shake) { h.add('ice', du * 2, S.out); if (h.full) { hint('杯子滿了'); break; } } else if (!h.growIce(du)) { hint('冰滿了，可以加料或再疊東西'); break; }
  }
  S.on = false; if (game.co) game.co.release(); yield* wait(.12);
}
/* 給客人、搶回來 */
function* give(c) { const h = game.hold; yield* wait(.36, () => { const d = V(c.pos.x - P.x, 0, c.pos.z - P.z).normalize(); moveHold(V(c.pos.x, Math.min(1.12, ROOM.h - .3 - h.top + h.grip), c.pos.z).addScaledVector(d, -.42), faceTo(c.pos), 15); }); if (c.state !== 'wait') return; if (h.soft) h.soft.soft.freeze(); if (game.co) { yield* ask('give', { npc: c.id, id: h.id }); yield* wait(.16); return; } if (c.refuse) { c.refuse(); return; } game.hold = null; const a = score(c.order, h.made()), v = price(c.order, h.made(), a, game.all ? 1e9 : game.rich()); c.receive(h, a, v); game.lastSale = { acc: a, pay: v, order: c.order, made: h.made(), verdict: verdict(a) }; yield* wait(.16); }
/** 趕走亂點餐的客人：左手揮兩下，手上的東西照樣拿著 */
function* shooAway(c) { game.shooed = c; if (game.co) { if (!(yield* ask('shoo', { npc: c.id }))) return; } else if (!c.shoo()) return; buzz(15); if (game.act) game.act.soft = true; if (game.lug || game.mop || game.purse) return; const d = V(c.pos.x - P.x, 0, c.pos.z - P.z).normalize(); yield* wait(.45, k => lh(eye.clone().addScaledVector(d, .48).add(V(-d.z, 0, d.x).multiplyScalar(-.08 + Math.sin(k * 12.6) * .07)).add(V(0, -.2, 0)), ORI.reach, POSE.open, 18)); }
/** 放到貨架上、從貨架拿回來（shelf.js） */
function* place(s) { const h = game.hold; yield* wait(.3, () => moveHold(s.p.clone().add(V(.12, h.grip + .03, 0)), faceTo(s.p), 16)); if (s.it || game.hold !== h || game.shelf.count >= SHELF.max) return; if (game.co) { if (!(yield* ask('shelf', { i: s.i, id: h.id }))) return; } else { game.hold = null; game.shelf.put(s, h, h.root.position); game.shelf.stocked(); } sfx.clack(.5); yield* wait(.14, () => rh(s.p.clone().add(V(.2, .1, 0)), ORI.hold, POSE.open, 16)); }
function* unplace(s) { const it = s.it; yield* wait(.28, () => rh(s.p.clone().add(V(.08, it.h.grip, 0)), ORI.hold, POSE.open, 20)); if (s.it !== it || game.hold) return; if (game.co) { if (!(yield* ask('unshelf', { i: s.i, id: it.h.id }))) return; } else { game.robFrom = it.h.root.position.clone(); game.hold = game.shelf.take(s); keep(); } sfx.take(); yield* wait(.22, k => { game.robK = k; }); game.robK = null; }
function* rob(c) { const y = faceTo(c.pos); yield* wait(.28, () => { if (c.carry && !c.gone) rh(c.carry.root.position.clone().add(V(0, c.carry.grip, 0)).add(V(.04, 0, .06).applyAxisAngle(UP, y)), ORI.hold, POSE.open, 20); }); if (!c.carry || c.gone || c.dead) return; if (game.co) { if (!(yield* ask('rob', { npc: c.id, id: c.carry.id }))) return; } else { const s = c.robbed(); game.robFrom = s.root.position.clone(); game.hold = s; s.rob = 1; } yield* wait(.25, k => { game.robK = k; }); game.robK = null; }
/** 把劫匪手上的錢搶回來 */
function* snatch(c) { yield* wait(.2, () => { if (c.wad) lh(c.wad.position.clone(), ORI.reach, POSE.open, 22); }); if (!(c.loot > 0) || c.gone || c.dead) return; if (game.co) { const e = yield* ask('loot', { npc: c.id }); if (!e) return; setPurse(e.v); game.co.bindPurse(e.id, e.sum); } else setPurse(c.snatched(P)); sfx.coin(); buzz(20); yield* wait(.12); }
/** 其他玩家：我空手就搶，對方空手就遞過去。帶的編號是按下去那一刻看到的那一件 */
function* steal(m) { const y = faceTo(m.pos), it = m.item || m.purse; if (!it && m.tool) { yield* wait(.28, () => rh(m.tool ? m.tool.m.position.clone() : m.hand('R'), ORI.hold, POSE.open, 20)); /* 伸手時他可能剛好丟掉、放回去 */ const e = yield* ask(game.co.tools.ask({ a: 'rob', to: m.id })); if (e) { game.props.hold(e.k, e.n); sfx.take(); yield* wait(.12); } return; } const F = !it && game.furn.with(m.id); if (F) { yield* wait(.28, () => rh(F.g.position.clone(), ORI.hold, POSE.open, 20)); if (yield* ask('furn', { a: 'rob', to: m.id })) { sfx.take(); yield* wait(.12); } return; } if (!it) return; yield* wait(.28, () => { const v = m.item; rh(v ? v.root.position.clone().add(V(0, v.grip, 0)).add(V(.04, 0, .06).applyAxisAngle(UP, y)) : m.hand('L'), ORI.hold, POSE.open, 20); }); if (!(yield* ask('steal', { to: m.id, id: it.id }))) return; sfx.take(); yield* wait(.25, k => { game.robK = k; }); game.robK = null; }
function* pass(m) { const h = game.hold, b = game.purse; if (!h && !b) return; yield* wait(.34, () => { const d = V(m.pos.x - P.x, 0, m.pos.z - P.z).normalize(), p = V(m.pos.x, 1.12, m.pos.z).addScaledVector(d, -.42); if (h) { p.y = Math.min(1.12, ROOM.h - .3 - h.top + h.grip); moveHold(p, faceTo(m.pos), 15); } else (b.side === 'L' ? lh : rh)(p, ORI.palmUp, POSE.money, 15); }); if (yield* ask('pass', { to: m.id, id: (h || b).id })) sfx.put(); yield* wait(.14); }
/* 丟掉、沖洗 */
function* trash() { const T = W.trash; T.want = 1; const h = game.hold; if (h) { yield* wait(.36, () => moveHold(T.pos.clone().add(V(0, .3 + h.grip, -.08)), game.yaw, 14)); const o = h.root, p = o.position.clone(); if (h.soft) h.soft.soft.freeze(); if (game.hold !== h || (game.co && !(yield* ask('trash', { id: h.id })))) { T.want = 0; return; } game.tmp.push(o); game.hold = null; const e = V(rr(-.4, .4), rr(-1, 1), rr(-.4, .4)); yield* wait(.36, k => { o.position.set(p.x + (T.pos.x - p.x) * k, p.y - (p.y - .1) * k * k, p.z + (T.pos.z - p.z) * k); o.rotation.set(e.x * k, o.rotation.y, e.z * k); o.scale.setScalar(1 - .75 * k * k); O.R.on = false; }); h.dispose(); } else { yield* wait(.34, () => lh(T.pos.clone().add(V(0, .25, -.06)), ORI.reach, POSE.money, 15)); const b = game.purse; if (!b || (game.co && !(yield* ask('trash', { id: b.id })))) { T.want = 0; return; } const m = b.mesh; const p = m.getWorldPosition(V()); tmp(m); m.position.copy(p); game.purse = null; yield* wait(.3, k => { m.position.y = p.y - (p.y - .15) * k * k; m.scale.setScalar(1 - k * .6); }); scene.remove(m); sfx.coin(); } sfx.thud(.6); setTimeout(() => { T.want = 0; }, 200); yield* wait(.1); }
function* wash() {
  const S = W.sink, h = game.hold, y = faceTo(S.pos); if (!h && S.money) { yield* wait(.3, () => lh(S.items.getWorldPosition(V()).add(V(-.02, .1, -.06)), ORI.reach, POSE.open, 17)); let v = S.money, e = null; if (game.co) { e = yield* ask('cash', { n: 2 }); if (!e) return; v = e.v; } S.money = 0; S.items.clear(); setPurse(v); if (e) game.co.bindPurse(e.id, e.sum); sfx.coin(); return; }
  S.on = true; const at = V(S.tap.x, S.bowl.y + .13, S.tap.z); let gl = 0; const beat = dt => { if ((gl -= dt) < 0) { gl = .11; sfx.glug(); } };
  if (!h) { yield* wait(1, (k, dt) => { beat(dt); rh(at.clone().add(V(.035 + Math.sin(k * 19) * .014, 0, .06).applyAxisAngle(UP, y)), ORI.thumbUp, POSE.open, 14, y); lh(at.clone().add(V(-.035 - Math.sin(k * 19) * .014, 0, .06).applyAxisAngle(UP, y)), ORI.thumbUp, POSE.open, 14, y); }); S.on = false; return; }
  if (h.soft) h.soft.soft.freeze(); const money = h.money, ball = h.base && !TYPES[h.base.type], dirt = h instanceof Shake ? [...h.raw, ...h.mix].map(e => FLAVOR[e[0]].color) : h.items.filter(i => i.f).map(i => FLAVOR[i.f].color), o = h.items.slice(ball ? 0 : 1).map(i => ({ i, s: i.mesh && i.mesh.scale.clone(), y: i.y })), top0 = h.top, b0 = h.base ? (TYPES[h.base.type] || { h: 0 }).h : 0; yield* wait(.3, () => moveHold(at.clone().add(V(0, h.grip * .6, 0)), y, 15)); let dr = 0;
  yield* wait(CFG.wash, (k, dt) => { beat(dt); const e = ease(k); moveHold(at.clone().add(V(Math.sin(k * 24) * .012, h.grip * .6, 0)), y, 15); if ((dr -= dt) < 0 && dirt.length && k < .85) { dr = .07; fx.drops.push({ p: S.bowl.clone().add(V(rr(-.07, .07), .16, rr(-.05, .05))), v: V(rr(-.2, .2), .2, rr(-.2, .2)), r: rr(.008, .016), c: new THREE.Color(dirt[Math.floor(rnd() * dirt.length)]), t: 1.9 }); } // 融化流走
    if (h instanceof Shake) h.consume(k * 1.05); else { for (const q of o) if (q.s) { const f = Math.max(.02, 1 - e); if (q.i.type === 'soft') { q.i.mesh.scale.set(.4 + .6 * f, f, .4 + .6 * f); q.i.mesh.position.y = q.i.base * (1 - f); } else { q.i.mesh.scale.copy(q.s).multiplyScalar(f); q.i.y = b0 + (q.y - b0) * f; } } h.top = b0 + (top0 - b0) * (1 - e); } });
  let e = null; if (game.co) { e = yield* ask('wash', { id: h.id }); if (!e) { S.on = false; game.co.recheck = true; /* 沒洗成：照房主的還原 */ return; } } S.on = false; game.props.clean(h); if (h instanceof Shake) { h.k0 = null; h.clear(); } else if (ball) { h.dispose(); game.hold = null; } else h.removeAbove(1);
  if (money) { if (game.hold) { if (!game.co) { S.money += money; S.items.clear(); S.items.add(moneyPile(S.money)); } hint('錢留在洗手台裡'); } else { setPurse(money, game.purse ? game.purse.side : 'R'); if (e) game.co.bindPurse(e.id, e.sum); } sfx.coin(); } else hint('洗乾淨了');
}

/* ---------- 砸出去的錢：散落在地上，可以撿回來，不會消失 ---------- */
const coins = [];
/** 把一筆錢散開；同一次砸出去的算同一筆 */
function spill(v, p, vel, o) {
  const id = o ? o.id : game.spillId = (game.spillId || 0) + 1; let u = o ? o.u : (game.coinId || 0) + 1; const u0 = u; for (const e of pieces(v)) { const m = makePiece(e), g = new THREE.Group(), { h, r } = m.userData.coin, q = MONEY[e.k]; m.position.y = -h / 2; g.add(m); scene.add(g); const b = new CANNON.Body({ mass: .1, linearDamping: .3, angularDamping: .45, allowSleep: true, sleepSpeedLimit: .12, sleepTimeLimit: .4, collisionFilterGroup: 2, collisionFilterMask: 1 }); b.addShape(q.r ? new CANNON.Cylinder(r, r, h, 10) : new CANNON.Box(new CANNON.Vec3(r, h / 2, q.d / 2))); b.position.set(clamp(p.x + rr(-.04, .04), ROOM.x0 + .1, ROOM.x1 - .1), Math.max(.06, p.y), clamp(p.z + rr(-.04, .04), ROOM.z0 + .1, ROOM.z1 - .1)); b.velocity.set(vel.x + rr(-.9, .9), vel.y + rr(.3, 1.3), vel.z + rr(-.9, .9)); b.angularVelocity.set(rr(-8, 8), rr(-4, 4), rr(-8, 8)); W.phys.addBody(b); coins.push({ id, u, v: e.v, g, b, r, t: 0 }); u++; } if (!o) game.coinId = u - 1; if (!o || !o.quiet) sfx.coin(); if (game.co && !o) game.co.spilled({ id, u: u0, v, p, d: vel });
}
/** 玩家撿得到的地方：地板或櫃檯面；不在櫃檯、牆、貨架裡面 */
function canReach(p) {
  if (p.x < ROOM.x0 + .08 || p.x > ROOM.x1 - .08 || p.z < ROOM.z0 + .08 || p.z > ROOM.z1 - .08 || p.y < -.02) return false; const top = Math.abs(p.y - TOP) < .09;
  if (W.onBar(p.x, p.z)) return top && !W.tubs.some(t => Math.hypot(t.pos.x - p.x, t.pos.z - p.z) < .29); if (W.walls.some(([a, b, c, d]) => p.x > a + .03 && p.x < b - .03 && p.z > c + .03 && p.z < d - .03)) return top && p.x > 5; return !W.obst.some(o => Math.hypot(o[0] - p.x, o[1] - p.z) < o[2] - .03);
}
function safeSpot(p) { const q = V(p.x, .012, p.z); for (let i = 0; i < 12; i++) { W.push(q, .12); for (const o of W.obst) { const dx = q.x - o[0], dz = q.z - o[1], d = Math.hypot(dx, dz) || 1e-3, r = o[2] + .08; if (d < r) { q.x = o[0] + dx / d * r; q.z = o[1] + dz / d * r; } } q.x = clamp(q.x, ROOM.x0 + .3, ROOM.x1 - .3); q.z = clamp(q.z, ROOM.z0 + .3, ROOM.z1 - .3); } return q; }
function updateCoins(dt) {
  if (game.guest) { for (const c of coins) if (c.to) { c.k = Math.min(1, c.k + dt * (c.pick ? 2 : 5)); c.g.position.lerpVectors(c.from, c.to, ease(c.k)); if (c.q) c.g.quaternion.slerp(c.q, 1 - Math.exp(-14 * dt)); if (c.k >= 1 && !c.pick) { c.to = null; c.still = true; } } else if (!c.still) { c.g.position.copy(c.b.position); c.g.quaternion.copy(c.b.quaternion); } return; } // 訪客：先照物理滾，停在哪裡以房主為準
  for (const c of coins) { c.t += dt; if (c.to) { c.k = Math.min(1, c.k + dt * 2); c.g.position.lerpVectors(c.from, c.to, ease(c.k)); c.g.position.y += Math.sin(c.k * Math.PI) * (c.pick ? .05 : .25); c.g.quaternion.slerp(FLAT, 1 - Math.exp(-8 * dt)); if (c.k >= 1 && !c.pick) { c.b.position.copy(c.to); c.b.quaternion.copy(c.g.quaternion); c.b.velocity.setZero(); c.b.angularVelocity.setZero(); c.b.wakeUp(); c.to = null; c.t = 0; W.phys.addBody(c.b); } continue; }
    if (c.t < 3 && c.b.position.y < .09) for (const o of coins) { const dx = c.b.position.x - o.b.position.x, dz = c.b.position.z - o.b.position.z, d = Math.hypot(dx, dz), m = (c.r + o.r) * .92; if (o === c || o.to || d > m || o.b.position.y > .12) continue; const f = dt * 16 / Math.max(d, .02); c.b.wakeUp(); c.b.velocity.x += dx * f; c.b.velocity.z += dz * f; } // 落在同一處的會慢慢分開，不會疊在一起看不清楚
    if (c.t > .6 && c.t < 8 && c.b.position.y > .04 && c.b.position.y < .09 && c.b.velocity.length() < .12) { const q = c.b.quaternion; if (Math.abs(1 - 2 * (q.x * q.x + q.z * q.z)) < .5) { c.b.wakeUp(); c.b.velocity.y = .7; c.b.angularVelocity.set(rr(3, 7) * (rnd() < .5 ? 1 : -1), 0, rr(3, 7) * (rnd() < .5 ? 1 : -1)); } } // 立著的錢推倒，平放才看得出是錢
    c.g.position.copy(c.b.position); c.g.quaternion.copy(c.b.quaternion); const p = c.b.position, out = p.y < -.05 || Math.abs(p.x) > 10.3 || p.z < ROOM.z0 - .3 || p.z > ROOM.z1 + .3; if (out || ((c.b.sleepState === 2 || c.t > 3) && !canReach(p))) { c.from = c.g.position.clone(); c.to = safeSpot(p); c.k = 0; W.phys.removeBody(c.b); } else if (c.b.sleepState === 2 && p.y > .1 && !W.onBar(p.x, p.z) && W.furniture.some(f => f.b.sleepState !== 2 && f.g.position.distanceTo(c.g.position) < 1)) c.b.wakeUp(); }
}
const FLAT = new THREE.Quaternion(), FWD = V(0, 0, 1);
/** 撿起附近同一筆錢 */
function* pickUp(c) {
  const q = game.co && game.co.ask('coin', { u: c.u }); let L = coins.filter(o => o.id === c.id && !o.pick && Math.hypot(o.g.position.x - c.g.position.x, o.g.position.z - c.g.position.z) < 2.2), at = () => { const d = c.p0.clone().sub(cam.position).normalize(); return cam.position.clone().addScaledVector(d, .62).add(V(-.04, -.05, 0).applyAxisAngle(UP, game.yaw)); }; c.p0 = c.g.position.clone(); yield* wait(.22, () => lh(at(), ORI.reach, POSE.open, 18)); let e = null; if (q) { e = yield* ask(q); if (!e) return; L = coins.filter(o => e.us.includes(o.u)); } for (const o of L) { if (!o.to) W.phys.removeBody(o.b); o.pick = true; o.k = 0; o.from = o.g.position.clone(); o.to = gripPos('L', 'ball'); } if (!q) game.owe = { v: 0, back() { for (const o of L) { o.pick = false; o.to = o.from; o.from = o.g.position.clone(); o.k = 0; } } }; sfx.take();
  yield* wait(.5, () => { lh(at(), ORI.palmUp, POSE.cradle, 14); const e = gripPos('L', 'ball').add(V(0, .015, 0)); for (const o of L) o.to.copy(e); }); let v = 0; game.owe = null; for (const o of L) { v += o.v; scene.remove(o.g); coins.splice(coins.indexOf(o), 1); } setPurse(v, game.purse ? game.purse.side : 'L'); if (e) game.co.bindPurse(e.id, e.sum); sfx.coin();
}
function* throwMoney(power) {
  const m = game.purse; if (!m) return; const start = m.mesh.getWorldPosition(V()), root = moneyPile(m.value), h = { root, cash: m.value, dispose() { scene.remove(root); } };
  if (!release(h, start, V(), paceOf('money', power), power, m.id, () => clearPurse())) return; buzz(12); yield* follows(m.side, .08 * (m.side === 'L' ? -1 : 1));
}
/* ---------- 砸 ---------- */
const ray = new THREE.Raycaster(); ray.layers.enable(1); // 合併繪製的東西在第 1 層，照樣打得到
const me = () => game.co ? game.co.id : 1;
/** by：誰丟的（打不到自己） */
function targets(by = me()) { const l = W.solids.slice(); for (const f of W.furniture) l.push(...f.proxies); for (const c of game.customers) l.push(c.head, c.torso); if (game.co) l.push(...game.co.bodies(by)); return l; }
/** 會動的目標：客人、桌椅、其他玩家。固定的（牆、櫃檯…）放手時算一次就好 */
function movers(by) { const l = []; for (const f of W.furniture) l.push(...f.proxies); for (const c of game.customers) l.push(c.head, c.torso); if (game.co) l.push(...game.co.bodies(by)); return l; }
function* smash(power) {
  const h = game.hold; if (!h) return; if (h.soft) h.soft.soft.freeze(); const c = V(0, h.top * .5, 0);
  if (!release(h, h.root.position.clone().add(c), c, paceOf('item', power), power, h.id, () => { game.hold = null; })) return; buzz(15); yield* follows('R', .08);
}
/** 放手：東西馬上離手、手馬上算空的（可以立刻再拿）。多人的訪客先丟出去，房主說不行才收回 */
function release(h, start, c, sp, power, id, empty) {
  const v = look.clone().multiplyScalar(sp), o = cam.position.clone(), r = game.co ? game.co.ask('toss', { id, p: start.toArray(), o: o.toArray(), v: v.toArray(), power }) : null; if (r && r.no) { game.co.no(r.no); return false; } empty(); game.target = null; game.act.soft = game.act.thrown = true; game.threw = game.time;
  launch(h, start, v, power, c, id, me(), game.yaw, o); if (r && r.then) game.co.threw(id, r); sfx.whoosh(power); return true;
}
/** 丟完手往前送再收回來；隨時可以被下一個動作接手 */
function* follows(side, x) { const set = side === 'L' ? lh : rh; yield* wait(.17, k => set(cam.position.clone().addScaledVector(look, .62).add(V(x, -.12 - k * .06, 0).applyAxisAngle(UP, game.yaw)), ORI.reach, POSE.open, 26, game.yaw)); }
/** 飛出去。p 手上的位置、v 方向和速度、o 眼睛（沒給就從 p 直直飛） */
function launch(h, p, v, power, c, id = 0, by = 1, yaw = game.yaw, o = p) {
  const sp = v.length() || 1, d = v.clone().divideScalar(sp); ray.set(o, d); ray.far = 30; const wall = ray.intersectObjects(W.solids, false)[0] || null, g = new THREE.Group(); g.position.copy(p); h.root.position.copy(c).negate(); h.root.rotation.set(0, yaw, 0); g.add(h.root); scene.add(g);
  game.flying.push({ h, g, line: new Line(o, d, p, sp, wall ? wall.distance : 30), wall, s: 0, w: V(rr(-5, 5), rr(-2, 2), rr(-5, 5)), power, t: 0, id, by });
}
function fly(f, dt) {
  f.t += dt; if (f.gone) return false; if (f.stuck) { if (f.t < f.stuck + 2) return true; f.h.dispose(); scene.remove(f.g); return false; } const L = f.line, to = L.s += L.sp * dt; if (to - f.s < 1e-5) return true;
  ray.set(L.o, L.d); ray.near = f.s; ray.far = Math.min(to, f.wall ? f.wall.distance : to); let hit = ray.far > ray.near ? ray.intersectObjects(movers(f.by), false)[0] || null : null; ray.near = 0; if (!hit && f.wall && f.wall.distance <= to) hit = f.wall; f.s = to;
  L.at(hit ? hit.distance : to, f.g.position); const w = f.w; dq.set(w.x * dt / 2, w.y * dt / 2, w.z * dt / 2, 1).normalize(); f.g.quaternion.premultiply(dq); f.g.updateMatrixWorld(true); if (!hit && to < 30) return true;
  if (game.guest) { f.stuck = f.t; return true; } /* 訪客：停在打到的地方，等房主說結果 */ scene.remove(f.g); scene.add(f.h.root); if (hit) impact(f, hit, L.d.clone()); else { if (game.co) game.co.missed(f); if (f.h.cash) spill(f.h.cash, f.g.position, V()); f.h.dispose(); } return false;
}
/** 拆解這包東西：冰的部分與容器 */
function parts(h) { const ice = [], box = []; if (h.cash) return { ice, box, tops: {} }; if (h instanceof Shake) { const u = h.units; if (u > .05) { if (h.blended) ice.push({ c: mixColor(h.mix), r: .075 * Math.cbrt(u), liquid: true }); else for (const e of [...h.raw, ...h.mix]) ice.push({ c: FLAVOR[e[0]].color, r: .06 * Math.cbrt(e[1]), star: e[0] === 'soft' }); } box.push(['shake']); for (const j of h.junk) if (!j.gone) box.push([j.type, j.value]); } else for (const i of h.items) { if (i.type === 'ball') ice.push({ c: FLAVOR[i.f].color, r: i.r }); else if (i.type === 'ice') { if (i.u > .03) for (let j = 0; j < 3; j++) ice.push({ c: FLAVOR.ice.color, r: .06 * Math.cbrt(i.u * (i.eaten ? .5 : 1)) / (1 + j * .3) }); } else if (i.type === 'soft') { const r = (i.eaten ? Math.cbrt((i.count || 1) / i.soft.count) : 1) * i.soft.equivR; if (r > .01) ice.push({ c: FLAVOR.soft.color, r: Math.max(.03, r), top: true, star: true }); } else if (i.type !== 'topping') box.push([i.type === 'layspoon' ? 'spoon' : i.type, i.value]); }   const tops = h.tops || {}; if (tops.jam) ice.push({ c: TOPS.jam.colors[0], r: Math.min(.11, .034 * Math.cbrt(tops.jam)), liquid: true }); return { ice, box, tops }; }
function toss(type, value, p, v) {
  const l = type === 'money' ? pieces(value).map(e => { const m = makePiece(e); return [m, m.userData.coin.h, MONEY[e.k].r || .06]; }) : [[type === 'shake' ? makeShakeCup() : type === 'spoon' ? layingSpoon() : MAKE[type](), { cone: CONE.h, cup: CUP.h, bowl: BOWL.h, shake: SHAKE.h, spoon: .036 }[type], { cone: CONE.r, cup: CUP.r, bowl: BOWL.r, shake: SHAKE.r, spoon: .03 }[type]]];
  for (const [m, h, r] of l) { const b = new CANNON.Body({ mass: .15, linearDamping: .15, angularDamping: .3, allowSleep: true, sleepSpeedLimit: .15, sleepTimeLimit: .5, collisionFilterGroup: 2, collisionFilterMask: 1 }); b.addShape(type === 'cone' ? new CANNON.Cylinder(r, .014, h, 9) : type === 'cup' || type === 'bowl' || type === 'shake' ? new CANNON.Cylinder(r, r * .75, h, 9) : new CANNON.Box(new CANNON.Vec3(type === 'spoon' ? .034 : r, h / 2, type === 'spoon' ? .13 : r))); b.position.set(p.x + rr(-.03, .03), Math.max(.08, p.y + rr(-.02, .03)), p.z + rr(-.03, .03)); b.velocity.set(v.x + rr(-1, 1), v.y + rr(.4, 1.6), v.z + rr(-1, 1)); type === 'spoon' ? b.angularVelocity.set(rr(-2, 2), rr(-7, 7), rr(-2, 2)) : b.angularVelocity.set(rr(-9, 9), rr(-4, 4), rr(-9, 9)); W.phys.addBody(b); const g = new THREE.Group(); m.position.y = -h / 2; g.add(m); scene.add(g); game.loose.push({ g, b, type, key: type === 'money' ? '' : game.slip.key() }); }
  let n = game.loose.filter(o => !o.fade).length; for (const o of game.loose) if (n > CFG.loose && !o.fade) { o.fade = 1; n--; }
}
/** 配料顆粒：一部分黏在打到的地方，其他噴開掉滿地 */
function scatter(tops, p, n, parent, npc, k) { for (const t in tops) if (!TOPS[t].liquid) { const N = Math.min(130, tops[t]); for (let i = 0; i < N; i++) { const u = V(rr(-1, 1), rr(-1, 1), rr(-1, 1)); if (parent !== null || n !== UP) if (i % 3 === 0) { u.addScaledVector(n, -u.dot(n)).setLength(rnd() * (npc ? .11 : .24)); crumbs.stick(t, p.clone().add(u).addScaledVector(n, .012), parent, npc); continue; } crumbs.toss(t, p.clone().addScaledVector(n, .03), u.addScaledVector(n, .9).normalize().multiplyScalar(rr(.6, 2.6) * (.6 + k))); } } }
/** 東西散開：冰黏在表面，容器彈開滾落 */
function shatter(h, p, n, v, k, drop) { const { ice, box, tops } = parts(h); fx.log = []; scatter(tops, p, UP, null, null, .3); ice.forEach((q, i) => { if (drop) { fx.burst(p, UP, q.c, k, 10); fx.splat(V(p.x + rr(-.12, .12), .004, p.z + rr(-.12, .12)), UP, q.r * 1.4, q.c); if (q.star) for (let j = 0; j < 3; j++) fx.splat(V(p.x + rr(-.09, .09), .008, p.z + rr(-.09, .09)), UP, q.r * .5, q.c, { star: true }); } }); wet(drop ? p : null, ice); box.forEach(([t, m]) => toss(t, m, p, v)); game.slip.from = 0; h.dispose(); return ice; }
/** 剛才那些冰如果落在地上，就是一攤會滑的冰（slip.js） */
function wet(p, ice) { if (p && ice.length) for (const s of fx.log) { s.r *= 1.3; s.thick *= 1.5; } /* 地上的冰大一點、厚一點，才看得到 */ if (p && ice.length) game.slip.add(p, Math.max(...ice.map(q => q.r)) * 1.5, ice[0].c, fx.log); fx.log = null; }
game.shatter = (h, p, n, v, k, d) => { shatter(h, p, n, v, k, d); sfx.splat(.3); };
/** 打中了什麼（房主或單人判定），再播外觀、處理後果 */
function impact(f, hit, dir) {
  if (f.h.prop) { game.props.landed(f, hit, dir); return; }
  const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld); if (n.dot(dir) > 0) n.negate(); const o = hit.object.userData, I = { p: hit.point.clone(), n, dir: dir.clone(), power: f.power, npc: o.npc || null, fu: o.furn || null, mate: o.mate || 0, tag: o.tag }, co = game.co; if (co) co.landed(f, I); const h = f.h, cash = h.cash, { p, has, str, back } = splash(h, I); if (cash) spill(cash, p.clone().addScaledVector(n, .08), back.multiplyScalar(.7));
  const { npc, fu } = I; if (fu) { const k = (fu.kind === 'table' ? 26 : 13) * (.3 + str) * (has ? 1 : .5); fu.b.wakeUp(); fu.b.applyImpulse(new CANNON.Vec3(dir.x * k, Math.max(0, dir.y * k) + k * .14, dir.z * k), new CANNON.Vec3(p.x - fu.b.position.x, p.y - fu.b.position.y, p.z - fu.b.position.z)); if (fu.used && ['eat', 'sit', 'stand'].includes(fu.used.state)) fu.used.hit(dir, .4, true); }
  if (npc) npc.foe = f.by; /* 誰丟的：西裝客會丟回去給他 */ if (npc && has) npc.hit(dir, str, str > .72, !!f.h.edible);
}
/** 砸中的外觀：噴濺、碎粒、彈開的容器、聲音。每個人自己播，不必一樣 */
function splash(h, { p: at, n, dir, power, npc, fu, mate, tag }) {
  const { ice, box, tops } = parts(h), grains = Object.keys(tops).some(k => !TOPS[k].liquid), p = at.clone(), size = Math.cbrt(ice.reduce((a, q) => a + q.r ** 3, 0)), str = clamp((ice.length ? .3 : .08) + power * (ice.length ? .55 : .3) + size * 2.2 * (ice.length ? 1 : 0) + (grains ? .12 : 0), 0, 1.4), has = ice.length > 0 || grains, who = npc || (mate && game.mates.get(mate)) || null;
  let parent = null, on = n; if (who) { const q = new THREE.Raycaster(p.clone().addScaledVector(dir, -.5), dir, 0, 1.3); who.skins.forEach(s => { if (s.isSkinnedMesh) { s.boundingSphere = s.boundingBox = null; } }); const e = q.intersectObjects(who.skins, false)[0]; if (e) { p.copy(e.point); on = e.face.normal.clone(); if (on.dot(dir) > -.2) on.copy(dir).negate(); on.lerp(dir.clone().negate(), .5).normalize(); } parent = who.boneNear(p); } else if (fu) parent = fu.g;
  fx.log = []; const self = mate && !who; if (!self) ice.slice(0, 7).forEach((q, i) => { const r = Math.min(who ? .2 : fu ? .26 : .55, q.r * (q.liquid ? 3 : 1.55) * (1 + power * .2)), u = i ? V(rr(-1, 1), rr(-1, 1), rr(-1, 1)).multiplyScalar(size * .9) : V(); u.addScaledVector(on, -u.dot(on)); if (who) u.multiplyScalar(.75); fx.splat(p.clone().add(u), on, r, q.c, { parent, npc: who, slide: who ? .05 : q.liquid ? .2 : .085, thick: q.liquid ? .35 : 1 }); if (q.star) for (let j = 0; j < 5; j++) { const w = V(rr(-1, 1), rr(-1, 1), rr(-1, 1)); w.addScaledVector(on, -w.dot(on)).setLength(r * (j ? rr(.35, .8) : .1)); fx.splat(p.clone().add(u).add(w).addScaledVector(on, .006), on, r * rr(.3, .42), q.c, { parent, npc: who, slide: who ? .05 : .085, star: true }); } if (q.liquid && !who) for (let j = 0; j < 7; j++) { const w = V(rr(-1, 1), rr(-1, 1), rr(-1, 1)); w.addScaledVector(on, -w.dot(on)).setLength(r * rr(.7, 1.5)); fx.splat(p.clone().add(w), on, r * rr(.15, .38), q.c, { parent, slide: .16, thick: .4 }); } if (who && i < 2) for (let j = 0; j < 5; j++) { const w = V(rr(-1, 1), rr(-1, 1), rr(-1, 1)); w.addScaledVector(on, -w.dot(on)).setLength(rr(.09, .19)); fx.splat(p.clone().add(w).addScaledVector(on, .004), on, r * rr(.2, .42), q.c, { parent, npc: who, slide: .05 }); } /* 身上多沾幾小坨 */ fx.burst(p, on, q.c, str, Math.round((q.liquid ? 34 : 16) * (.5 + str) * (who ? 1.7 : 1)), who ? 1.7 : 1); });
  wet(tag === 'floor' && !who && !fu && n.y > .5 && p.y < .06 ? p : null, ice); if (!self) scatter(tops, p, on, parent, who, str); const back = dir.clone().reflect(n).multiplyScalar(1.2 + power * 1.4); box.forEach(([t, m]) => toss(t, m, p.clone().addScaledVector(n, .1), back)); game.slip.from = 0; h.dispose(); if (!self) fx.ring(p, on, who ? str * 1.9 + .3 : str); has ? sfx.splat(clamp(str, 0, 1), mate || npc ? .6 : 1) : sfx.clack(mate || npc ? .5 : 1); if (npc || mate) game.bonk.hit({ who, src: h.cash ? 'money' : has ? 'ice' : 'item', p: who ? p : null, dir, str, colors: ice.map(q => q.c) }); /* 打中人才「咚」 */ if (!game.co) game.stop = .02 + .075 * Math.min(1, str); if (!self) game.shake((.006 + .024 * str) * (game.co ? clamp(1.4 - p.distanceTo(cam.position) / 4, 0, 1) : 1)); buzz(Math.round(15 + 55 * str)); game.stats.splats++; game.lastHit = { kind: npc ? 'npc' : mate ? 'mate' : fu ? fu.kind : tag, str, has };
  if (fu) sfx.thud(str); if (npc && !has) npc.annoy(); for (const c of game.customers) if (c !== npc) { const q = Math.hypot(c.pos.x - p.x, c.pos.z - p.z); if (q < 2.4) c.dodge(1 - q / 2.6); } return { p, has, str, back, ice, on };
}

/* ================= 操作 ================= */
/** 電腦的按鍵：等於按畫面上的按鈕（後面是假的手指編號） */ const KEYS = { KeyE: ['act', 9001], Space: ['act', 9002], KeyF: ['smash', 9003], ShiftLeft: ['dash', 9004], ShiftRight: ['dash', 9005] };
const ptr = {}, keys = {}; let sens = '中'; try { const s = localStorage.getItem('iceSens'); if (CFG.sens[s]) sens = s; } catch { }
/** 搖桿：follow 底盤最多跟著移幾 px、edge 離螢幕邊緣、full 推到底盤半徑的幾成就是全速（底盤變大，手指要推的距離和以前一樣）、up 往正上方（衝刺鍵）最多跟幾 px、far 手指至少移動多遠才算推到衝刺鍵 */ const STICK = { follow: 60, edge: 4, full: .8, up: 22, far: 24 };
const move = { x: 0, y: 0 }, stick = $('stick'), nub = $('nub'), setSens = () => { $('sens').textContent = '靈敏度 ' + sens; };
const busy = () => !!(game.act && !game.act.soft), next = new Next();
/** 按「互動」：目標剛被拿走或丟掉就重算，不會照舊的做 */
function doAct() { const t = game.target ||= pick(); if (!t) return; if (t.d > t.reach) { hint('太遠了，走近一點'); return; } press(t.run); }
/** 按下「砸」；c 是已經按了多久 */
function doSmash(c = 0) { if (game.prop) { game.props.down(); if (game.charge >= 0) game.charge = c; return; } if (!game.hold && !game.purse && !game.lug && !game.mop) return hint('手上沒有東西'); game.act = null; if (game.lspoon) dropTool(); game.charge = c; }
/** 放開「砸」 */
function letGo() { if (game.prop) { game.props.up(); return; } if (game.charge < 0) return; const c = Math.min(1, game.charge); game.charge = -1; if (game.hold || game.purse || game.lug || game.mop) press(() => game.mop ? game.mopper.hurl(c) : game.lug ? game.furn.throwing(c) : game.hold ? smash(c) : throwMoney(c)); }
/** 剛才記下來的那一下，空下來就做 */
function catchUp() { if (busy() || game.halt) return; const e = next.take(ticks); if (!e) return; if (e.k === 'act') { doAct(); return; } if (!game.prop && !game.hold && !game.purse && !game.lug && !game.mop) return; doSmash(e.up ? e.c : ticks - e.t); if (e.up) letGo(); }
function press(run) { if (!run) return; if (run.no) { hint(run.no); return; } if (game.halt) return; const tidy = game.lspoon && game.target && !/^(tub|top)_/.test(game.target.id); game.act = { g: tidy ? (function* () { yield* returnSpoon(); yield* run(); })() : run(), held: true }; game.act.g.next(); }
/** 手機偶爾會漏送「放開」，舊手指的紀錄清不掉，之後怎麼按都沒反應。這裡用 e.touches（真的還在螢幕上的手指）核對：
 *  不在的就呼叫 lost(指標編號, 是不是剛剛正常放開)。位子被佔住時用 again(e, f) 先記著，核對後發現舊的早就不在，就把這次按下補做一次。
 *  手指按著不動、兩指同時按都還在 e.touches 裡，不會被誤放。 */
function watchFingers(lost) {
  const held = new Map(); let fresh = [], retry = [];
  const gone = (p, now) => { if (held.delete(p)) lost(p, now); }, has = (l, t) => [...l].some(q => q.identifier === t);
  const away = e => [...held].filter(([, t]) => t === null ? !e.touches.length : !has(e.touches, t)).map(([p]) => p);
  addEventListener('pointerdown', e => { if (!e.isTrusted) return; lost(e.pointerId, false); /* 同一個編號又按下，舊的一定放開了 */ if (e.pointerType !== 'mouse') { held.set(e.pointerId, null); fresh.push(e); } }, true);
  addEventListener('touchstart', e => {
    for (const p of away(e)) gone(p, false);
    for (const t of e.changedTouches) {
      for (const [p, i] of [...held]) if (i === t.identifier) gone(p, false); // 觸控編號會重複使用
      let k = -1, m = 40; fresh.forEach((q, i) => { const d = Math.hypot(q.clientX - t.clientX, q.clientY - t.clientY); if (d < m) { m = d; k = i; } }); if (k >= 0) held.set(fresh.splice(k, 1)[0].pointerId, t.identifier);
    }
    const l = retry; retry = []; for (const f of l) f(); retry = []; if (e.touches.length === e.changedTouches.length) fresh = [];
  }, { capture: true, passive: true });
  /* 等一下再放：讓正常的 pointerup 先處理 */ for (const n of ['touchend', 'touchcancel']) addEventListener(n, e => { const l = away(e), now = n === 'touchend'; if (l.length) setTimeout(() => l.forEach(p => gone(p, now)), 60); }, { capture: true, passive: true });
  return (e, f) => { if (e.isTrusted && e.pointerType !== 'mouse') retry.push(f); };
}
function bind() {
  bindMenu(); setSens(); $('invite').tabIndex = -1; $('invite').addEventListener('click', () => { audioOn(); invite(); }); bindMusic(); $('sens').addEventListener('click', () => { const k = Object.keys(CFG.sens); sens = k[(k.indexOf(sens) + 1) % 3]; try { localStorage.setItem('iceSens', sens); } catch { } setSens(); });
  /* 舊手指早就不在了：安靜地放開，蓄力中的不丟出去 */ const again = watchFingers((p, now) => { if (!now && p === ptr.smash) { game.charge = -1; next.l = next.l.filter(e => e.k !== 'smash' || e.up); if (game.prop) game.props.stop(); } up({ pointerId: p }); });
  const down = (el, f) => el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); audioOn(); try { el.setPointerCapture(e.pointerId); } catch { } f(e); });
  /* 搖桿：手指超出底盤多遠，底盤就跟過去多少（最多 STICK.follow），不超出螢幕；放開後回原位。位置只在按下時量一次，拖曳中不重新排版 */
  const base = { x: 0, y: 0, r: 1, dx: 0, dy: 0, d: 1, top: 0, sx: 0, sy: 0, hot: false }, heat = v => { if (base.hot === v) return; base.hot = v; $('dash').classList.toggle('hot', v); if (v) buzz(8); }, shift = (x, y) => { base.dx = x; base.dy = y; stick.style.translate = $('dash').style.translate = x || y ? `${x.toFixed(1)}px ${y.toFixed(1)}px` : ''; };
  const setNub = e => {
    const b = base, m = STICK.edge + b.r; let dx = e.clientX - b.x - b.dx, dy = e.clientY - b.y - b.dy, l = Math.hypot(dx, dy); if (l > b.r) { const k = (l - b.r) / l; let x = b.dx + dx * k, y = b.dy + dy * k; const o = Math.max(1, Math.hypot(x, y) / STICK.follow); x = clamp(b.x + x / o, Math.min(m, b.x), innerWidth - m) - b.x; y = Math.max(y / o, -STICK.up - (STICK.follow - STICK.up) * clamp((Math.abs(e.clientX - b.x) - b.d) / 50, 0, 1)) * o; /* 往衝刺鍵推時少跟一點，手指才碰得到它 */ y = clamp(b.y + y / o, m, Math.max(innerHeight - m, b.y)) - b.y; shift(x, y); dx = e.clientX - b.x - x; dy = e.clientY - b.y - y; l = Math.hypot(dx, dy); }
    const f = b.r * STICK.full, q = Math.max(1, l / f); move.x = dx / f / q; move.y = dy / f / q; nub.style.transform = `translate(${move.x * b.r * .6}px,${move.y * b.r * .6}px)`; heat(Math.hypot(e.clientX - b.x - b.dx, e.clientY - b.top - b.dy) < b.d + (b.hot ? 8 : 0) && Math.hypot(e.clientX - b.sx, e.clientY - b.sy) > STICK.far);
  }, grab = e => { if (ptr.stick != null) return again(e, () => grab(e)); ptr.stick = e.pointerId; base.r = stick.offsetWidth / 2; base.x = stick.offsetLeft + base.r; base.y = stick.offsetTop + base.r; base.d = $('dash').offsetWidth / 2; base.top = $('dash').offsetTop + base.d; base.sx = e.clientX; base.sy = e.clientY; stick.classList.add('on'); $('dash').classList.add('on'); shift(0, 0); setNub(e); }, see = e => { if (ptr.look != null) again(e, () => see(e)); else { ptr.look = e.pointerId; swipe.down(e.timeStamp, e.clientX, e.clientY); } };
  down(stick, grab); down($('pad'), e => e.pointerType === 'mouse' ? see(e) : grab(e)); down(renderer.domElement, see); // 滑鼠在搖桿附近拖曳仍是轉視角，走路用鍵盤
  const act = e => { if (ptr.act != null) return again(e, () => act(e)); ptr.act = e.pointerId; ptr.ax = e.clientX; ptr.ay = e.clientY; $('act').classList.add('down'); game.held = true; game.queued = true; if (busy()) { if (next.last === 'smash') next.add('act', ticks); return; } doAct(); }, hit = e => { if (ptr.smash != null) return again(e, () => hit(e)); ptr.smash = e.pointerId; $('smash').classList.add('down'); if (busy()) next.add('smash', ticks); else doSmash(); }; down($('act'), act); down($('smash'), hit);
  down($('dash'), e => { ptr.dash = e.pointerId; $('dash').classList.add('down'); game.dashQ = game.time + DASH.keep; });
  addEventListener('pointermove', e => { const i = e.pointerId; if (i === ptr.stick) setNub(e); else if (i === ptr.look) { const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const q of l.length ? l : [e]) swipe.move(q.timeStamp || e.timeStamp, q.clientX, q.clientY); } else if (i === ptr.act) { game.drag.x += (e.clientX - ptr.ax) * .0007; game.drag.y += (e.clientY - ptr.ay) * .0007; ptr.ax = e.clientX; ptr.ay = e.clientY; } });
  const up = e => { const i = e.pointerId; if (i === ptr.stick) { if (base.hot && e.type === 'pointerup') { game.dashQ = game.time + DASH.keep; game.flick = true; } heat(false); ptr.stick = null; move.x = move.y = 0; nub.style.transform = ''; stick.classList.remove('on'); $('dash').classList.remove('on'); shift(0, 0); } if (i === ptr.dash) { ptr.dash = null; $('dash').classList.remove('down'); } if (i === ptr.look) { ptr.look = null; swipe.up(); } if (i === ptr.act) { ptr.act = null; game.held = false; $('act').classList.remove('down'); } if (i === ptr.smash) { ptr.smash = null; $('smash').classList.remove('down'); if (next.up(ticks)) { if (game.prop) game.props.stop(); } else if (busy() && game.charge >= 0 && !game.prop) { const t = ticks, c = game.charge; game.charge = -1; next.add('smash', t, true, c); } else letGo(); } }; for (const n of ['pointerup', 'pointercancel']) addEventListener(n, up);
  const reset = () => { for (const k in keys) keys[k] = false; for (const k of ['stick', 'look', 'act', 'smash', 'dash']) if (ptr[k] != null) up({ pointerId: ptr[k] }); }; game.letgo = () => { game.charge = -1; game.queued = false; if (game.prop) game.props.stop(); reset(); }; /* 打開面板：全部放開，蓄力中的也不丟出去 */ addEventListener('blur', reset); document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); }); addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape') { if (!e.repeat) invite(); return; } if (game.shade && game.shade()) return; keys[e.code] = true; if (/^Arrow|Space/.test(e.code)) e.preventDefault(); const k = KEYS[e.code]; if (k && !e.repeat && !game.menu) { const r = $(k[0]).getBoundingClientRect(); $(k[0]).dispatchEvent(new PointerEvent('pointerdown', { pointerId: k[1], clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true, cancelable: true })); } }); addEventListener('keyup', e => { keys[e.code] = false; const k = KEYS[e.code]; if (k) up({ pointerId: k[1] }); }); addEventListener('mousemove', e => { if (ptr.act === KEYS.KeyE[1] || ptr.act === KEYS.Space[1]) { game.drag.x += e.movementX * .0007; game.drag.y += e.movementY * .0007; } }); for (const n of ['resize', 'orientationchange']) addEventListener(n, () => { size(); setTimeout(size, 350); }); for (const b of [$('act'), $('smash'), $('dash'), $('sens')]) b.tabIndex = -1;
}
/** 遊戲中按 Esc 或「邀請」：跳出房號；單人會直接開房變成房主。連線的程式這時才下載 */
let inviting = false; async function invite() {
  if (inviting || game.menu || !teamOn() || !$('load').classList.contains('off')) return; inviting = true; if (!party) hint('正在開房間…', 2.4);
  try { (await multi()).esc(); } catch (e) { console.warn(e); hint('多人功能下載失敗，請確認網路後再試一次', 2.6); } inviting = false;
}
function turn(dx, dy) { const s = CFG.sens[sens] * D2R; game.yaw -= dx * s; game.pitch = clamp(game.pitch - dy * s * CFG.pitchK, CFG.down * D2R, CFG.up * D2R); }
let ratio = 1, redraw = true, fov0 = 62; function size() { redraw = true; const w = innerWidth, h = innerHeight; cam.aspect = w / h; cam.fov = fov0 = w < h ? 76 : 62; cam.updateProjectionMatrix(); renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); }

/* ================= 解鎖、教學、存檔、開始畫面 ================= */
/** 存檔；測試用的全解鎖模式不存。店還沒照存檔擺好（fitted）之前不能存，不然離開畫面會把還沒讀到的 $0 寫進去 */
let fitted = false; function keep() { if (!fitted) return; const s = game.stash; /* 多人時店裡是預設擺設，存檔照樣寫自己的 */ if (!game.guest && !game.all && !game.menu) save(game.cash, game.tut, s ? s.shelf : game.shelf.data(), s ? s.furn : game.furn.save()); }
/** 重新開始：上一局留下的全部清掉，地上、手上、檯面都不留東西和錢 */
function clean() {
  abort(); for (const c of game.customers) { c.gone = true; c.dispose(); } game.customers = []; if (game.hold) { game.hold.dispose(); game.hold = null; } clearPurse();
  for (const f of game.flying) { f.h.dispose(); scene.remove(f.g); } game.flying = []; for (const o of game.loose) { scene.remove(o.g); W.phys.removeBody(o.b); } game.loose = []; for (const c of coins) { scene.remove(c.g); if (!c.to) W.phys.removeBody(c.b); } coins.length = 0; for (const w of game.tweens) scene.remove(w.m); game.tweens = [];
  game.till.forEach((t, i) => { t.v = 0; game.redoTray(null, i); }); W.sink.money = 0; W.sink.items.clear(); fx.wipe(); crumbs.wipe(); FL.length = 0; game.slip.pools = []; game.slip.fading = []; W.shaver.left = 1; W.shaver.fresh = false; W.trash.want = W.machine.want = W.machine.lift = 0; unstain();
  P.set(0, 0, -.35); CP.copy(P); game.yaw = game.sy = 0; game.pitch = game.sp = -.2; game.vx = game.vz = game.pace = game.shk = game.stop = game.dashQ = game.dashT = 0; game.kick = game.dash = null; game.dashAt = -9; game.spawnT = game.spawnI = 1.5; tip.t = 0; $('tip').classList.remove('on');
}
/** 用存檔（或空的）開始：設定總額、解鎖和教學 */
function start(s, total) { fitted = false; if (!s && !game.co) clean(); game.rough.reset(); game.furn.load(s && s.furn); game.cash = game.shown = s ? s.cash : 0; game.tut = s ? s.tut : false; $('cash').textContent = '$' + game.cash; game.locks.reset(total ?? game.cash, game.all); game.props.reset(); game.bonk.reset(); game.spark.reset(); game.mopper.reset(); game.shelf.load(s && s.shelf); game.teach.load(); for (const l of Object.values(game.locks.L)) if (l.sign) renderer.initTexture(l.sign.t); fitted = true; }
/** 某樣東西剛解鎖 */
function opened(id, pos, size) { hint(LOCKS[id].name + ' 解鎖了！', 2); sfx.unlock(); buzz(40); for (const c of [0xffd23e, 0xff8fb0, 0x9fe0c8]) fx.burst(pos.clone(), UP, c, .5 * Math.min(2, size), 12); game.spark.unlock(pos, size); if (id === 'ice') game.spawnI = 2; }
/** 教學：每一格都從目前的狀態決定下一步，做錯或丟掉都會回到正確的步驟 */
const lesson = () => game.teach.show; // 內容都在 guide.js
/** 音樂：觸控之後才開始，切到背景會暫停；開關存在這台裝置，和遊戲進度分開 */
function bindMusic() { const b = $('bgm'), M = game.music, show = () => { b.classList.toggle('off', !M.on); b.setAttribute('aria-label', M.on ? '關掉音樂' : '打開音樂'); }; show(); b.tabIndex = -1; b.addEventListener('click', () => { audioOn(); M.toggle(); show(); }); for (const n of ['pointerup', 'click']) addEventListener(n, () => M.sync()); document.addEventListener('visibilitychange', () => M.hush(document.hidden)); }
/** 開始畫面：背後是店裡的樣子；「重新開始」要按第二次確認 */
let note = ''; const NOTE = { back: '紀錄壞了，已用備份還原', bad: '上次的紀錄讀不出來', lost: '找不到之前的紀錄' }, IOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
function menu() { game.menu = true; const s = load(); $('saved').textContent = [s && s.cash && healthy() ? `已存 $${s.cash}` : '', !healthy() ? '這裡存不了進度，可能是無痕模式或空間滿了' : NOTE[note], !s && IOS && '主畫面圖示和 Safari 的紀錄是分開的'].filter(Boolean).join('，'); $('menu').classList.remove('off', 'ask'); }
/** 開場動畫（intro.js）：第一次玩和重新開始才播。播放時遊戲還停在開始畫面，播完或略過都接到 then，狀態一樣 */
let ready = null; const intro = () => ready ||= (async () => { try { const { Intro } = await import('./intro.js'), i = new Intro({ renderer, scene, arm, W }); await i.warm(); if (!game.intro) { i.prime(); redraw = false; render(); render(); } return i; } catch (e) { console.warn(e); return null; } })();
async function opening(then) { if (opening.on) return; opening.on = true; const p = intro(), i = await Promise.race([p, new Promise(r => setTimeout(r, 4000))]); opening.on = false; ready = null; if (!i || !game.menu) { p.then(o => o && o.dispose()); if (game.menu) then(); return; } game.rough.load(); game.props.load(); $('menu').classList.add('off'); (game.intro = i).play(() => { game.intro = null; last = performance.now(); then(); }); }
function play() { game.rough.on = true; game.rough.load(); game.props.load(); game.menu = false; $('menu').classList.add('off'); $('invite').hidden = !teamOn() || !!game.co; }
function bindMenu() {
  const on = (id, f) => $(id).addEventListener('click', () => { audioOn(); f(); }); const team = async auto => { $('team').disabled = true; $('saved').textContent = '正在準備多人模式…'; try { (await multi()).open(auto === true); $('saved').textContent = ''; } catch (e) { console.warn(e); $('saved').textContent = '多人模式下載失敗，請確認網路後再按一次'; } $('team').disabled = false; }; on('team', () => team()); game.team = team; on('go', () => { persist(); const f = () => { play(); keep(); }; load() ? f() : opening(f); }); let asked = 0; on('again', () => { intro(); asked = performance.now(); $('menu').classList.add('ask'); }); on('no', () => $('menu').classList.remove('ask'));
  on('yes', () => { if (!$('menu').classList.contains('ask') || performance.now() - asked < 600) return; /* 連點兩下不算確認 */ wipe(); game.teach.forget(); start(null); opening(() => { play(); keep(); }); }); addEventListener('pagehide', keep); addEventListener('pageshow', e => { if (e.persisted && stale()) location.reload(); }); /* 從瀏覽紀錄回到舊畫面：重新讀 */ let told = -1e9; watch.on = k => { if (k === 'found' && game.menu && !game.co && !game.intro) { note = ''; start(adopt().save); menu(); return; } if (game.menu) { if (k === 'full') menu(); return; } if (performance.now() - told < 15000) return; told = performance.now(); hint({ full: '進度存不進去！請檢查手機空間，先不要關掉', value: '這次沒有存檔，已保留上一份', old: '另一個視窗重新開始了，這裡不再存檔', found: '找到之前的紀錄，重新打開遊戲就會恢復' }[k], 3.5); }; document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });
}

/* ================= 每一幀 ================= */
const between = (b, g) => { const i = b.interpolatedPosition, far = i.distanceTo(b.position) > .5; g.position.copy(far ? b.position : i); g.quaternion.copy(far ? b.quaternion : b.interpolatedQuaternion); }; // 物理每秒固定 90 步，畫面取兩步之間的位置
const eye = V(), CP = V(), bq = new THREE.Quaternion(), dq = new THREE.Quaternion();
const NOOK = [-.12, 1.3, .24]; // 垃圾桶和洗手台中間的凹槽比人窄，被擊退進去會動不了，所以補起來
/* ---------- 衝刺：dist 公尺、t 秒；wait 是衝完到能再衝；提早按記住 keep 秒；push 是剛放開搖桿還算那個方向的秒數 ---------- */
const DASH = { dist: 2.5, t: .25, wait: .6, keep: .9, push: .3, fov: 6 }; Object.assign(game, { dash: null, dashQ: 0, dashT: 0, dashAt: -9, wide: 0 });
/** 衝到第幾成：很快加速、後半平順收住（和幀率無關） */
const rushed = u => { if (u >= 1) return 1; const s = (u - .55) / .45; return (u < .12 ? u * u / .24 : u < .55 ? u - .06 : .49 + .45 * (s - s ** 3 + s ** 4 / 2)) / .715; };
const pushed = { x: 0, y: 0, t: -9 };
function rush(dt, x, y, tx, tz) {
  const l = Math.hypot(x, y), t = game.time; if (l >= .3) { pushed.x = x / l; pushed.y = y / l; pushed.t = t; } const hurtNow = game.kick || game.props.still || game.props.pushes.length || game.menu; if (hurtNow) game.dash = null; // 被擊退、滑倒時停下
  if (!game.dash && game.dashQ > t && t >= game.dashT && !hurtNow) {
    const go = l >= .12 ? { x: x / l, y: y / l } : t - pushed.t < DASH.push ? pushed : { x: 0, y: -1 }, c = Math.cos(game.yaw), n = Math.sin(game.yaw); game.dash = { x: go.x * c + go.y * n, z: -go.x * n + go.y * c, t: 0, L: DASH.dist - Math.hypot(tx, tz) * DASH.t }; game.dashQ = 0; game.dashAt = t; game.dashT = t + DASH.t + DASH.wait; sfx.whoosh(.25);
  }
  const d = game.dash; if (!d) return; const a = rushed(d.t / DASH.t); d.t += dt; const m = d.L * (rushed(d.t / DASH.t) - a), n = Math.max(1, Math.ceil(m / .08)); let got = 0; for (let i = 0; i < n; i++) { const ox = P.x, oz = P.z; P.x += d.x * m / n; P.z += d.z * m / n; solve(ox, oz, dt / n); got += Math.hypot(P.x - ox, P.z - oz); } // 每 8 公分就算一次碰撞，再慢的畫面也穿不過去
  if (d.t >= DASH.t || (m > .02 && got < m * .08)) game.dash = null;
}
/** 從 (ox, oz) 走到現在的位置，推開所有擋住的東西 */
function solve(ox, oz, dt) {
  const rad = .25, out = (cx, cz, r) => { const dx = P.x - cx, dz = P.z - cz, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { P.x = cx + dx / d * r; P.z = cz + dz / d * r; } };
  for (let i = 0; i < 3; i++) { W.push(P, rad); for (const f of W.furniture) if (Math.abs(f.g.position.x - P.x) < 1 && Math.abs(f.g.position.z - P.z) < 1) out(f.g.position.x, f.g.position.z, f.r + rad - .05); for (const c of game.customers) if (!c.wasHit) out(c.pos.x, c.pos.z, .22 + rad); for (const o of W.obst) if (Math.abs(o[0] - P.x) < 1 && Math.abs(o[1] - P.z) < 1) out(o[0], o[1], o[2] + rad); out(NOOK[0], NOOK[1], NOOK[2] + rad); for (const m of game.mates.values()) { const dx = P.x - m.pos.x, dz = P.z - m.pos.z, d = Math.hypot(dx, dz), R = .42; if (d < R && d > 1e-4) { const k = Math.min(R - d, 1.6 * dt / 3) / d; P.x += dx * k; P.z += dz * k; } } stand(P, ox, oz, !!game.lug); } W.push(P, rad); /* 牆和櫃檯最後算，被黑道擠到也不會陷進去 */
}
function walk(dt) {
  let x = move.x, y = move.y; if (keys.KeyA || keys.ArrowLeft) x -= 1; if (keys.KeyD || keys.ArrowRight) x += 1; if (keys.KeyW || keys.ArrowUp) y -= 1; if (keys.KeyS || keys.ArrowDown) y += 1; const l = Math.hypot(x, y), K = 12, a = Math.exp(-K * dt), g = (1 - a) / K; let tx = 0, tz = 0;
  if (l >= .12) { const s = CFG.walk * (game.lug ? FURN.slow[game.lug.kind] : 1) * Math.min(1, l) / l, c = Math.cos(game.yaw), n = Math.sin(game.yaw); tx = (x * c + y * n) * s; tz = (-x * n + y * c) * s; } if (game.props.still) tx = tz = 0; const ox = P.x, oz = P.z, vx = game.vx || 0, vz = game.vz || 0; P.x += tx * dt + (vx - tx) * g; P.z += tz * dt + (vz - tz) * g; if (game.kick) { const k = game.kick, q = .07 * (1 - Math.exp(-dt / .07)), e = Math.exp(-dt / .07); P.x += k.x * q; P.z += k.z * q; k.multiplyScalar(e); if (k.lengthSq() < .001) game.kick = null; } /* 被砸到往後退一小步，照樣會被牆和櫃檯擋住 */ game.props.slide(dt); game.vx = tx + (vx - tx) * a; game.vz = tz + (vz - tz) * a; // 起步、煞車和幀率無關
  if (dt > 0) rush(dt, x, y, tx, tz); const wx = P.x, wz = P.z; solve(ox, oz, dt);
  if (!(dt > 0)) return; { const nx = P.x - wx, nz = P.z - wz, n = Math.hypot(nx, nz); if (n > 1e-6) { const d = Math.min(0, (game.vx * nx + game.vz * nz) / n); game.vx -= d * nx / n; game.vz -= d * nz / n; } } // 撞到東西：只留下沿著表面的速度
  const mx = (P.x - ox) / dt, mz = (P.z - oz) / dt, E = 22, e = Math.exp(-E * dt); if (Math.hypot(CP.x - ox, CP.z - oz) > (game.time - game.dashAt < .8 ? 1.6 : .6)) CP.set(ox, 0, oz); /* 衝刺時鏡頭會落後多一點 */ CP.x = P.x - mx / E + (CP.x - ox + mx / E) * e; CP.z = P.z - mz / E + (CP.z - oz + mz / E) * e; // 鏡頭位置跟上腳步，碰撞的尖角被磨平（只有位置，視角不平滑）
  game.pace = damp(game.pace || 0, Math.min(3, Math.hypot(mx, mz)), 7, dt); game.bob += game.pace * dt * 2.6; game.sway = Math.min(1, game.pace / 1.6);
}
const rigQ = new THREE.Quaternion(), rigP = V(), rigD = V(), RX = V(1, 0, 0);
/** 手臂整組掛在鏡頭上：鏡頭怎麼動（走路、轉視角、震動、手指抖動）手都跟著，不會差一格。
 *  低頭抬頭時手只跟 72%，剩下的差用平滑過的俯仰角算，所以手指的抖動到不了手上 */
function rig(dt) {
  const w = 14, x = game.sp - game.pitch, t = ((game.spv || 0) + w * x) * dt, e = Math.exp(-w * dt); game.spv = ((game.spv || 0) - w * t) * e; const o = game.sp; game.sp = game.pitch + (x + t) * e; game.dsp = game.sp - o; { const s = 16, x = game.sy - game.yaw, t = ((game.syv || 0) + s * x) * dt, e = Math.exp(-s * dt), o = game.sy; game.syv = ((game.syv || 0) - s * t) * e; game.sy = game.yaw + (x + t) * e; game.dsy = game.sy - o; }
  rigD.copy(cam.position).sub(rigP); rigQ.copy(cam.quaternion).multiply(dq.setFromAxisAngle(RX, -game.sp)); rigP.copy(cam.position); for (const s of ['R', 'L']) { arm[s].root.position.copy(rigP); arm[s].root.quaternion.copy(rigQ); arm[s].root.updateMatrixWorld(true); } game.late = null; if (game.hold) carryHold(0);
}
/** 目標換成身體座標。目標是店裡的東西時，手留在店裡的那個位置；兩種情況慢慢切換，不會來回跳 */
function follow(dt) {
  const dy = game.dsy, inv = bq.copy(rigQ).invert(), mv = rigD.applyAxisAngle(UP, -game.sy);
  for (const s of ['R', 'L']) {
    const a = arm[s], o = O[s], on = o.on; let own = 1; if (on) { const w = o.p, l = a.root.worldToLocal(w.clone()); if (a.aimW) own = l.distanceToSquared(a.aimL) <= l.distanceToSquared(a.root.worldToLocal(a.aimW.clone())) ? 1 : 0; a.aimW = w.clone(); a.aimL = l.clone(); o.p = l; o.q = inv.clone().multiply(o.q); const r = reachable(o.p, s === 'L' ? -1 : 1); if (r) o.q.premultiply(dq.setFromAxisAngle(UP, r)); } else a.aimW = null;
    a.own = damp(a.own ?? 1, own, 14, dt); const f = 1 - a.own; a.pos.applyAxisAngle(RX, game.dsp * (game.lug ? 1 : .72) * a.own); if (f > .001) { a.pos.applyAxisAngle(UP, -dy * f).addScaledVector(mv, -f); dq.setFromAxisAngle(UP, -dy * f); a.quat.premultiply(dq); a.goal.premultiply(dq); a.vel.applyQuaternion(dq); a.spin.applyQuaternion(dq); }
  }
}
/** 手和手上的東西不收也不投影：陰影圖一格約 1 公分，還是隔格更新，移動時會閃 */
const held = new Set(); function shade() { const now = new Set(); for (const r of [arm.R.root, arm.L.root, game.hold && game.hold.root]) if (r) r.traverse(m => { if (!m.isMesh) return; now.add(m); if (!held.has(m)) { held.add(m); m.userData.sh = [m.castShadow, m.receiveShadow]; m.castShadow = m.receiveShadow = false; } }); for (const m of held) if (!now.has(m)) { held.delete(m); [m.castShadow, m.receiveShadow] = m.userData.sh; } }
/** 轉開視角時手不會折到背後：目標最多偏到身體兩側約 70 度 */
function reachable(p, side) { const lx = p.x, lz = p.z, a0 = Math.atan2(lx, -lz), a = a0 * side < -2 ? a0 + side * Math.PI * 2 : a0, M = 1.2; if (Math.abs(a) <= .7) return 0; const L = Math.hypot(lx, lz), l = L + (Math.min(.6, L) - L) * Math.min(1, (Math.abs(a) - .7) / .5), t = Math.sign(a) * Math.min(M, Math.abs(a)), f = ease(clamp((L - .12) / .2, 0, 1)); p.x = lx + (Math.sin(t) * l - lx) * f; p.z = lz + (-Math.cos(t) * l - lz) * f; return (a - t) * f; }
const SZ = V(-3.2, 7.5, -3.6).normalize(), SX = V(0, 1, 0).cross(SZ).normalize(), SY = SZ.clone().cross(SX); let sh = false; const fr = new THREE.Frustum(), fm = new THREE.Matrix4(), bs = new THREE.Sphere(V(), 1.25), sun = new THREE.DirectionalLight(0xfff0d8, 2.1);
let ticks = 0;
function step(real) {
  ticks += real;
  let dt = real; if (game.stop > 0) { game.stop -= real; dt *= .06; } game.time += dt; // 命中的頓格只停店裡的世界；自己的手、腳步、鏡頭用 real 照常動，不然手會甩到一半卡住再彈走
  if (game.charge >= 0) { game.charge += real; } $('dash').classList.toggle('wait', !game.dash && game.time < game.dashT); $('smash').firstElementChild.style.setProperty('--p', game.charge > .08 ? Math.min(100, game.charge * 100) + '%' : '0%'); if (tip.t > 0 && (tip.t -= dt) <= 0) $('tip').classList.remove('on');
  walk(real); game.shk = damp(game.shk, 0, 9, real); const t = game.time * 60; eye.set(CP.x, CFG.eye + (1 - Math.cos(game.bob * 2)) * CFG.bob * .5 * game.sway - game.props.dip, CP.z); cam.position.set(eye.x + Math.sin(t * 1.3) * game.shk, eye.y + Math.sin(t * 1.7) * game.shk, eye.z + Math.cos(t * 1.1) * game.shk); cam.rotation.set(game.pitch, game.yaw, Math.sin(t * .9) * game.shk * .5, 'YXZ'); { const w = game.dash ? 1 : 0, f = game.wide = Math.abs(w - game.wide) < .004 ? w : damp(game.wide, w, w ? 16 : 7, dt); if (cam.fov !== fov0 + f * DASH.fov) { cam.fov = fov0 + f * DASH.fov; cam.updateProjectionMatrix(); } } cam.updateMatrixWorld(true); cam.getWorldDirection(look); rig(real);
  O.R.on = O.L.on = false; if (game.act) { const A = game.act, r = A.g.next(real); if (r.done && game.act === A) { game.act = null; game.tmp.length = 0; } } if (!game.act && game.lspoon) { game.act = { g: returnSpoon(), soft: true }; game.act.g.next(); } // 湯匙沒放回去就中斷時，自己放回架上
  follow(real); for (const s of ['R', 'L']) { const o = O[s], g = s === 'R' ? 1 : -1; if (!o.on) { const h = s === 'R' && game.hold; o.p = restL(s); const ty = h ? gt() : 0; if (game.purse && game.purse.side === s && !h) { o.q = yawQ(0, ORI.palmUp, g); o.pose = POSE.money; o.p.y += .06 - game.purse.mesh.userData.pile.h * .5; /* 疊越高手就放越低，不擋準心 */ } else if (h) { o.q = yawQ(0, holdOri(ty), g); o.pose = ty === 'ball' ? POSE.cradle : ty === 'shake' ? POSE.cup : POSE[ty]; if (ty === 'ball') o.p.y -= .02; } else { o.q = yawQ(0, ORI.thumbUp, g); o.pose = POSE.empty; } o.k = 13; if (s === 'R' && game.prop) game.props.rest(o); if (game.charge > .08 && (h || (!game.hold && game.purse && game.purse.side === s))) { const c = Math.min(1, game.charge); o.p.add(V(.05 * c, .05 * c, .17 * c)); } if (game.lug) game.furn.hands(s, o); } if (game.mop && !(o.on && !game.mopper.act)) game.mopper.hands(s, o); const sd = V(g * .2, -.32, .17); if (o.k < 30 && !game.warm) { arm[s].pos.copy(o.p); arm[s].quat.copy(o.q); arm[s].goal.copy(o.q); arm[s].vel.set(0, 0, 0); arm[s].spin.set(0, 0, 0); } arm[s].update(real, sd, o.p, o.q, o.pose, o.k); arm[s].root.updateMatrixWorld(true); } game.warm = true; if (game.late) game.late(); game.mopper.place(real);
  game.furn.update(dt); game.mopper.update(dt);
  if (game.hold) { carryHold(real); if (game.robK != null) { game.hold.root.position.lerpVectors(game.robFrom, game.hold.root.position.clone(), ease(game.robK)); } const s = game.hold.soft; if (s && !(W.machine.on && (!game.co || game.co.using === 'soft'))) feedSoft(s.soft, game.hold, dt); }
  if (game.co) game.co.tick(dt);
  W.door.want = game.folks().some(q => q.z < ROOM.z0 + 1.1 && Math.abs(q.x) < 1) || game.customers.some(c => Math.hypot(c.pos.x, c.pos.z - ROOM.z0) < 1.6) ? 1 : 0; W.update(dt);
  W.phys.step(1 / 90, dt, 10); if (!game.guest) for (const f of W.furniture) if (f.b.sleepState !== 2) f.sync(true); game.flying = game.flying.filter(f => fly(f, dt)); game.loose = game.loose.filter(o => { if (o.b.sleepState !== 2) between(o.b, o.g); if (o.fade) { o.fade -= dt * .8; o.g.scale.setScalar(Math.max(.001, o.fade)); if (o.fade <= 0) { scene.remove(o.g); W.phys.removeBody(o.b); return false; } } return true; });
  const boss = !game.guest; game.rough.update(dt); if (boss && game.spawning && (game.spawnT -= dt) <= 0) { game.spawnT = rr(...CFG.spawn); spawn(); } if (boss && game.spawning && game.open('ice') && (game.spawnI -= dt) <= 0) { game.spawnI = rr(...CFG.spawn); spawn(null, 1); } for (const c of game.customers) { const d = c.w.hit > .3 ? dt : real; /* 頓格只停被打中的人，其他人照常走 */ boss ? c.update(d, eye) : c.show(d, eye); } game.slip.update(dt); game.customers = game.customers.filter(c => { if (!c.dead) return true; c.gone = true; if (game.co) game.co.gone(c); fx.sp = fx.sp.filter(s => s.npc !== c); c.dispose(); return false; });
  game.shelf.update(dt); game.props.update(dt); game.locks.update(dt, cam.position, game.time, opened); game.teach.update(dt); game.guide.update(dt, lesson(), cam, game.time); flakes(dt);
  for (const m of game.till.flatMap(t => t.g.children)) if (m.userData.to) { const u = m.userData; u.t += dt * 3.2; m.position.lerpVectors(u.fr, u.to, ease(u.t)); m.position.y += Math.sin(clamp(u.t, 0, 1) * Math.PI) * .06; m.visible = u.t > 0; } game.tweens = game.tweens.filter(w => { w.t += dt * 3; w.m.position.lerpVectors(w.a, w.b, ease(w.t)); w.m.position.y += Math.sin(clamp(w.t, 0, 1) * 3.14) * .05; if (w.s) w.m.scale.copy(w.s).multiplyScalar(1 - .6 * clamp(w.t, 0, 1)); if (w.t < 1) return true; scene.remove(w.m); return false; });
  game.guard.update(dt); crumbs.update(dt); updateCoins(dt); fx.update(dt); game.bonk.update(dt); game.spark.update(dt); game.shine.update(money$(), cam, game.time); game.shown = Math.abs(game.cash - game.shown) < 1 ? game.cash : damp(game.shown, game.cash, 7, dt); const c$ = '$' + Math.round(game.shown); if ($('cash').textContent !== c$) $('cash').textContent = c$;
  game.target = pick(); if (next.l.length) catchUp(); const tg = game.target ||= pick(), ok = tg && tg.d <= tg.reach && !tg.run.no; $('cross').classList.toggle('on', !!(tg && tg.d <= tg.reach)); $('act').classList.toggle('on', !!ok); const lb = tg ? tg.label : '互動'; if ($('act').textContent !== lb) $('act').textContent = lb;
}
/** 畫面上有錢的地方：星光畫在這些東西上 */
function* money$() { for (const t of game.till) yield t.g; yield game.purse && game.purse.mesh; for (const c of coins) yield c.g; yield W.sink.items; for (const w of game.tweens) yield w.m; for (const f of game.flying) if (f.h.cash) yield f.g; for (const w of game.rough.wads) yield w.g; for (const c of game.customers) if (c.wad) yield c.wad; for (const m of game.mates.values()) if (m.purse) yield m.purse.mesh; if (game.hold && game.hold.money) for (const i of game.hold.junk || game.hold.items) if (i.type === 'money' && !i.gone) yield i.mesh; }
/** 叫一位客人來。shop：0 冰淇淋、1 刨冰；兩隊各最多 3 位、全店最多 8 位。快客滿時，讓排隊比較少的那一店先進客人 */
function spawn(order, shop = order && order.type === 'bowl' ? 1 : 0) {
  if (!order && !game.tut && !game.co && game.customers.length) return null; /* 第一次教學只有一位客人 */ const A = game.customers.filter(c => c.shop === shop), q = A.filter(c => c.queued), sl = [0, 1, 2].filter(s => !A.some(c => c.slot === s && (c.queued || c.state === 'taste'))); if (q.length >= CFG.queue || !sl.length || game.customers.length >= game.crowd()) return null;
  if (!order && game.open('ice') && game.customers.length >= game.crowd() - 2 && q.length > game.customers.filter(c => c.shop !== shop && c.queued).length) return null; const sn = sl[Math.floor(rnd() * sl.length)], no = { id: npcId() }, c = (!order && game.rough.make(sn, shop, no)) || new Customer(game, sn, order || game.teach.wish(shop), shop, no); game.customers.push(c); game.shelf.tempt(c); if (game.co) game.co.came(c); return c; }
let npcN = 0; function npcId() { do npcN = npcN % 255 + 1; while (game.customers.some(c => c.id === npcN)); return npcN; }
function render() { // 看不到的客人不畫；遠的不投影
  fr.setFromProjectionMatrix(fm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const c of game.customers) { bs.center.copy(c.pos).y = .9; c.g.visible = fr.intersectsSphere(bs); farSwap(c, c.pos.distanceTo(cam.position)); const near = c.pos.distanceTo(P) < (c.near ? 6.6 : 6); if (near !== c.near) { c.near = near; c.skins.forEach(s => { s.castShadow = near; }); } }
  if (game.co) for (const m of game.mates.values()) { bs.center.copy(m.pos).y = .9; m.g.visible = fr.intersectsSphere(bs); farSwap(m, m.pos.distanceTo(cam.position)); const near = m.pos.distanceTo(P) < (m.near ? 6.6 : 6); if (near !== m.near) { m.near = near; for (const s of m.skins) s.castShadow = near; } }
  { const T = sun.target.position.set(P.x, 0, P.z), px = 13 / 1024; for (const a of [SX, SY]) { const d = T.dot(a); T.addScaledVector(a, Math.round(d / px) * px - d); } } shade(); /* 範圍以玩家為中心，轉頭時影子不動；對齊陰影的格子，走路時影子邊緣才不會爬動 */ sun.position.copy(sun.target.position).add(V(-3.2, 7.5, -3.6)); sun.target.updateMatrixWorld(); sh = !sh; if (sh) renderer.shadowMap.needsUpdate = true; game.batch.update(); renderer.render(scene, cam);
}
let last = 0, slow = 0, fast = 0; const ft = [];
let per = 0, owe = 0, seen = 0;
/** 每格經過的時間：貼齊螢幕更新的倍數，計時的小誤差不會變成忽快忽慢；差額慢慢補回，總時間不變 */
function tick(raw) {
  if (!(raw > 0) || raw > 400) return .016; if (++seen % 30 === 0 && ft.length > 40) { const l = ft.slice(-120).sort((a, b) => a - b), m = l[l.length >> 1], k = l.filter(x => Math.abs(x - m) < m * .25); per = k.reduce((a, x) => a + x, 0) / k.length; }
  let d = raw; if (per) { const n = Math.max(1, Math.round(raw / per)), q = n * per; if (Math.abs(raw - q) < per * .3) { owe += raw - q; const b = owe * .05; owe -= b; d = q + b; } } return Math.min(.1, d / 1000);
}
/** 太慢才降解析度，而且要真的有變快才留著；省電模式本來就鎖 30 格，降了也沒用，就還原並不再試。改尺寸和重畫在同一格，不會閃一下空白 */
const mid = () => ft.slice(-50).sort((a, b) => a - b)[25] || 0; let trial = null, noDrop = false;
function quality(raw) {
  if (raw > 26 && raw < 400) { slow++; fast = 0; } else if (++fast > 20) slow = Math.max(0, slow - 1);
  if (trial) { if (++trial.n < 60) return; const ok = mid() < trial.ms * .9; if (!ok) { ratio = trial.from; noDrop = true; size(); } trial = null; slow = 0; }
  else if (slow > 60 && !noDrop && ratio > 1.25 && ft.length > 60) { trial = { from: ratio, ms: mid(), n: 0 }; ratio = Math.max(1.25, ratio - .5); slow = 0; size(); }
}
let clock = 0; // 畫面時間：和 tick 一樣去掉計時誤差，長期和真正的時間一致
function loop(t) { requestAnimationFrame(loop); const raw = t - last, d = tick(raw), c0 = clock; last = t; clock += d * 1000; if (Math.abs(clock - t) > 12) clock = t; swipe.now = clock; if (ps || game.halt) return; if (game.intro) { game.intro.frame(raw / 1000); return; } if (game.menu) { if (redraw) { redraw = false; render(); render(); } return; } quality(raw); const t0 = performance.now(), w = swipe.frame(clock, Math.max(.1, clock - c0)); if (w.x || w.y) turn(w.x, w.y); step(d); render(); game.ms = game.ms ? game.ms * .97 + (performance.now() - t0) * .03 : 0.01; ft.push(raw); if (ft.length > 240) ft.shift(); if (window.DBG) DBG(raw, d); }

/** 牆、地板、天花板和吊燈不投影：影子只畫在玩家附近的方框裡，轉頭時牆的影子邊界會掃過地板；隔格重畫也太重 */
function quietShadows() { const b = new THREE.Box3(), c = new THREE.Box3(), m4 = new THREE.Matrix4(); scene.updateMatrixWorld(true); scene.traverse(m => { if (!m.isMesh || !m.castShadow || m.isSkinnedMesh) return; m.geometry.computeBoundingBox(); if (m.isInstancedMesh) { b.makeEmpty(); for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, m4); b.union(c.copy(m.geometry.boundingBox).applyMatrix4(m4)); } b.applyMatrix4(m.matrixWorld); } else b.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld); if (b.min.y > 2 || b.max.x - b.min.x > 15 && b.min.y < .1 && b.max.y < .1 || b.max.x - b.min.x > 15 && b.max.z - b.min.z > 10) m.castShadow = false; }); }
/** 趁載入畫面還蓋著：剪影和解鎖後的樣子各轉一圈，連同道具、客人的著色器、貼圖、形狀都先送進顯示卡 */
async function warmUp(extra) {
  const all = [], y = game.yaw, p = game.pitch; extra.traverse(m => { if (m.isMesh && m.frustumCulled) { m.frustumCulled = false; all.push(m); } }); const draw = () => { renderer.shadowMap.needsUpdate = true; renderer.render(scene, cam); /* 直接畫到螢幕（載入畫面蓋著）：畫到暫存畫布的色彩輸出不同，會多編譯一整套用不到的著色器 */ };
  for (const open of [true, false]) { game.locks.reset(0, open); renderer.compile(scene, cam); scene.traverse(m => { for (const t of [].concat(m.material || [])) for (const k in t) if (t[k] && t[k].isTexture && !t[k].isRenderTargetTexture) { if (open && t[k].anisotropy < 8) { t[k].anisotropy = 8; t[k].needsUpdate = true; } /* 斜看的木紋、磁磚轉動時才不會閃 */ renderer.initTexture(t[k]); } }); for (let i = 0; i < 6; i++) { cam.rotation.set(-.25, i * Math.PI / 3, 0, 'YXZ'); cam.updateMatrixWorld(true); draw(); if (!i) extra.visible = false; await new Promise(r => setTimeout(r)); } extra.visible = true; } for (const m of all) m.frustumCulled = true; cam.rotation.set(p, y, 0, 'YXZ'); cam.updateMatrixWorld(true);
}

/** 多人模式（coop.js）要用的東西 */
const kit = () => ({ THREE, PALM, parts, game, W, scene, cam, P, eye, arm, O, CFG, POSE, fx, coins, Stack, Shake, Customer: summon, TYPES, LOCKS, abort, setPurse, clearPurse, moneyPile, hint, start, keep, play, launch, splash, shatter, toss, spill, score, price, verdict, topPoint, move, renderer, sounds: { renderSound, knockSound, sfx } });
/** 按下「多人模式」才下載連線、店員和大廳 */
const TEAM = true; // 多人模式的總開關：改成 false 就沒有按鈕、也不能用 ?room= 進入
const teamOn = () => TEAM || !!window.TEAMTEST;
let party = null; const multi = () => !teamOn() ? Promise.reject(new Error('多人模式還沒開放')) : party ||= import('./lobby.js').then(m => m.lobby(kit())).catch(e => { party = null; throw e; });

/** 之後才下載的模型：分次編譯、上傳貼圖 */
let spare = 6000; const still = async (ms = 30) => { do { await new Promise(r => setTimeout(r, ms)); if (ptr.look == null || game.menu) return; spare -= ms; } while (spare > 0); }; /* 背景準備工作：正在轉視角就先等（總共最多等 6 秒），不和畫面搶時間 */
async function warmLate(list, tex) { const nap = () => still(); for (const s of list) { await renderer.compileAsync(s, cam, scene); const t = new Set(); s.traverse(m => { for (const k of ['map', 'normalMap']) if (m.material && m.material[k]) t.add(m.material[k]); }); for (const x of t) { renderer.initTexture(x); await nap(); } } for (const t of tex) { for (let i = 0; i < 100 && !(t.image && t.image.width); i++) await nap(); if (t.image) { renderer.initTexture(t); await nap(); } } }

async function main() {
  readSaves(); // 備份和下載同時讀
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); renderer.debug.checkShaderErrors = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02; document.body.prepend(renderer.domElement); ratio = Math.min(2, devicePixelRatio || 1); size();
  scene.background = new THREE.Color(0xd9e4e4); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .42; scene.add(new THREE.HemisphereLight(0xfff6e8, 0xb79c80, 1.15)); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 1, far: 18 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; sun.shadow.intensity = .75; scene.add(sun, sun.target); setMood(renderer, scene, sun);
  const bar = $('bar').firstElementChild; await loadModels(k => { bar.style.width = 5 + k * 80 + '%'; }); $('msg').textContent = '正在開店…'; await new Promise(r => setTimeout(r, 30));
  W = game.world = buildWorld(scene); quietShadows(); twoPass(scene); arm.R = new Arm(1, scene); arm.L = new Arm(-1, scene); fx.init(); game.bonk = new Bonk(game, { scene, cam }); game.spark = new Sparks(game, { scene, cam, coins, W: () => W }); initFlakes(); game.locks = new Locks(W, scene); scene.updateMatrixWorld(true); game.batch = new Batch(scene, W.furniture.map(f => f.g)); game.guide = new Guide(scene, () => game.teach.pass()); game.shine = new Twinkle(scene); game.teach = new Teach(game, { coins, roof, hint, happy: () => sfx.happy(), keep, reach: CFG.reach, give: CFG.give, aim: () => ({ eye: cam.position, look }), alone: () => !$('invite').hidden, sees: p => { const v = p.clone().project(cam); return v.z < 1 && Math.abs(v.x) < .85 && Math.abs(v.y) < .85; } }); game.rough = new RoughSquad(game, { spill, targets, id: npcId, warm: warmLate, still }); game.music = new Music(audio); game.slip = new Slips(game, { fx }); game.furn = new Furniture(game, { scene, cam, look, P, arm, rigQ, rigP, ORI, POSE, PALM, yawQ, rh, lh, wait, ask, abort, ray, targets, fx, hint, keep }); game.shelf = new Shelf(game, { Stack, Shake, saved: keep }); game.props = new Props(game, { wait, ask, follows, rh, press, hint, tmp, launch, targets, canReach, ray, cam, look, arm, O, ORI, POSE, PALM, fx }); game.mopper = new Mop(game, { scene, cam, look, P, arm, ORI, POSE, PALM, yawQ, rh, lh, wait, ask, ray, targets, fx, crumbs: () => crumbs }); crumbs = new Crumbs(scene, p => p.y > TOP - .1 && W.onDesk(p.x, p.z) ? TOP : 0); game.guard = new Tubs(game, { fx, coins, crumbs }); [W.tray, W.tray2].forEach((T, n) => { const g = game.till[n].g; g.position.copy(T.pos); g.rotation.y = T.ry; scene.add(g); g.updateMatrixWorld(true); }); bind(); step(.016); primeHurt(); game.props.veil.prime(); softTone(); scene.traverse(shadowKind); const warm = new THREE.Group(); for (const k in models) warm.add(models[k].scene); for (const t of ['cone', 'cup', 'bowl', 'shake']) warm.add(MAKE[t]()); warm.add(makeSnow(), makeSwirl(), moneyPile(165)); warm.traverse(shadowKind); scene.add(warm); renderer.compile(scene, cam); warm.position.copy(cam.position); await warmUp(warm); scene.remove(warm); await readSaves(); { const o = adopt(); note = o.note; start(o.save); } render(); render(); // 先編好、先上傳，第一次看到才不會頓
   clearTimeout(window.loadTimer); menu(); let back = false; if (teamOn()) $('team').hidden = false; try { back = teamOn() && ( /[?&]room=/.test(location.search) || !!sessionStorage.getItem('iceRoom')); } catch { } if (back) await game.team(true); /* 掃 QR Code 進來，或房主重新整理：直接接回去 */ $('load').classList.add('off'); if (!back && !load()) setTimeout(intro, 60); sewAll(() => still(16)); game.music.prepare(() => !game.menu); requestAnimationFrame(loop); if (/[?&]debug=1/.test(location.search)) import('./debug.js');
}
// 只供測試：讀狀態、固定亂數、快轉時間
window.__game = { swipe, multi, abort, get co() { return game.co; },
  game, CFG, arms: arm, W: () => W, fx, coins, canReach, PROPS, PROP, MOP, DOOR, LOUNGE, price: (o, m, a, t) => price(o, m, a, t), rate, charge, LOCKS, RATE, ROUGH, makeIce, cam,
  /** 略過開始畫面。all：全部解鎖、原價、不存檔（測玩法用）；或指定 cash、tut */
  begin(o = {}) { if (game.intro) game.intro.finish(); game.all = !!o.all; start(o.all ? { cash: 0, tut: true } : { cash: o.cash || 0, tut: o.tut ?? true }); if (o.all) { game.locks.reset(0, true); } if (!o.teach) game.teach.skip(); play(); game.rough.on = !!o.rough; },
  start, menu, renderer: () => renderer, setSeed, spawn, makeOrder, makeEasy, score, pay, ORDER, STAY, hint: () => game.lastHint, sens: () => sens, frames: () => ft.slice(), tick, ratio: () => ratio,
  kit, fast(s, dt = 1 / 60) { if (game.intro) game.intro.finish(); const w = swipe.flush(); if (w.x || w.y) turn(w.x, w.y); for (let i = 0; i < s / dt; i++) step(dt); }, pause(v) { ps = v; }, render() { render(); render(); }, at(x, z, tx, ty, tz) { game.dash = null; game.dashQ = game.dashT = 0; P.set(x, 0, z); CP.copy(P); game.vx = game.vz = game.pace = 0; if (tx != null) { const d = V(tx - x, ty - CFG.eye, tz - z); game.yaw = Math.atan2(-d.x, -d.z); game.pitch = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), CFG.down * D2R, CFG.up * D2R); } game.sp = game.pitch; game.spv = 0; game.sy = game.yaw; game.syv = 0; rigP.set(x, CFG.eye, z); for (const a of [arm.R, arm.L]) a.aimW = null; if (isStack()) game.hold.last = null; },
  state: () => ({ hold: game.hold ? game.hold instanceof Shake ? { type: 'shake', units: game.hold.units, blended: game.hold.blended, prog: game.hold.prog, junk: game.hold.junk.map(j => j.type) } : { items: game.hold.items.map(i => i.type === 'ball' ? `${i.f}:${i.r.toFixed(3)}` : i.type === 'soft' ? 'soft:' + (i.count ?? i.soft.count) : i.type === 'ice' ? 'ice:' + i.u.toFixed(3) : i.type), top: game.hold.top, bend: Math.hypot(game.hold.bend.value.x, game.hold.bend.value.y) } : null, prop: game.prop && game.prop.k, mop: !!game.mop, purse: game.purse && { v: game.purse.value, side: game.purse.side }, holdId: game.hold && game.hold.id || 0, purseId: game.purse && game.purse.id || 0, tray: game.tray, tray2: game.till[1].v, cash: game.cash, rich: game.rich(), open: Object.keys(LOCKS).filter(k => game.open(k)), tut: game.tut, step: (lesson() || {}).id || null, teach: game.teach.cur && game.teach.cur.id, learned: [...game.teach.done], ice: { left: W.shaver.left, on: W.shaver.on }, menu: !!game.menu, sink: W.sink.money, tops: game.hold && game.hold.tops, crumbs: crumbs.count, target: game.target && { id: game.target.id, label: game.target.label, d: game.target.d }, act: !!game.act, busy: !!(game.act && !game.act.soft), lspoon: !!game.lspoon, customers: game.customers.map(c => ({ state: c.state, order: c.order, x: c.pos.x, z: c.pos.z, slot: c.slot, shop: c.shop, carry: !!c.carry })), yaw: game.yaw, pitch: game.pitch, x: P.x, z: P.z, lift: W.machine.lift, splats: fx.sp.length, loose: game.loose.length, wrist: [arm.R.wristBend, arm.L.wristBend] }),
};
main().catch(e => { console.error(e); window.loadFail(window.WebGL2RenderingContext ? '開店失敗了，請重新載入一次。' : '這個瀏覽器不支援 3D 畫面（WebGL 2），請換新版的瀏覽器。'); });
