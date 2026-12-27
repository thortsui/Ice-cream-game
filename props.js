// 員工休息室的搞怪道具：番茄、香蕉皮、奶油派、逼逼槌、水槍、滅火器、油漆槍
// 判斷分兩步，多人時只有房主執行（誰拿著、告訴誰在 tools.js，this.team；單人時是 null）：
//   judge({ k, by, p, d })　誰用了什麼、從哪裡、朝哪裡 → 打到誰　　landed()　飛出去的東西打到哪裡
//   客人的反應用 strike()；玩家的反應用 feel(e)，e 是純資料 { k, dir: [x, z], c }，對任何一位玩家都一樣
import * as THREE from 'three';
import { Vec3 } from 'cannon-es';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, rnd, rr, clamp, damp, ease, mat, mesh, lathe, lumpy, models, loadExtra, sfx, buzz } from './kit.js';
import { ROOM, bake } from './world.js';
import { DONE } from './guide.js';
import { Locks } from './locks.js';
import { stain } from './hurt.js';
import { scare } from './rough.js';
import { Line, FAST, paceOf } from './throw.js';
import { buildLounge, hold, inside, RACK, LOUNGE, DOOR } from './lounge.js';

/* ---------- 可調整的數值 ---------- */
/** at：收銀機總額到多少解鎖；verb：「砸」鍵上的字；once：用一次就沒了；at0：架上的位置（低排、高排） */
export const PROPS = {
  tomato: { name: '番茄', at: 1000, verb: '丟番茄', once: true }, peel: { name: '香蕉皮', at: 2000, verb: '放香蕉皮', once: true }, pie: { name: '奶油派', at: 3000, verb: '丟派', once: true },
  bat: { name: '逼逼槌', at: 4500, verb: '敲一下' }, gun: { name: '水槍', at: 6000, verb: '噴水' }, ext: { name: '滅火器', at: 8000, verb: '噴白煙' }, paint: { name: '油漆槍', at: 10000, verb: '射油漆' },
};
export const PROP = {
  bat: { reach: 1.8, cos: .62, fly: 2.3, time: .55, high: .5, wait: .55 }, // 打得到多遠、多寬（夾角的餘弦）；客人飛多遠、多久、多高；敲完隔多久
  gun: { far: 5, wide: .34, grow: .04, push: 1.35 }, ext: { far: 3.3, wide: .42, grow: .12, push: 2.1 }, // 噴的距離、寬度、推人的速度（公尺／秒）
  tick: .12, soak: 2.6, bite: [.3, .95], back: .6, // 噴：每隔幾秒判定；客人被噴多久才嚇跑；黑道第一下、之後每隔幾秒扣一格；停噴後幾秒走回原位
  paint: { wait: .35, max: 80, size: .25, colors: [0xff3b5c, 0xff8a1f, 0xffd21f, 0x35c94a, 0x18c5c9, 0x2f7bff, 0x9a4dff, 0xff5fc4] },
  peels: 8, // 地上最多幾片
  me: { tomato: .35, pie: .35, bat: 1.7, peel: .7, paint: .12, down: 1.5, safe: 1.5, veil: 3, rest: 1.5, pie_s: 2.6, smoke_s: .9 }, // 玩家：被推幾公尺；倒下幾秒、之後幾秒不會再倒；視線最多連續被擋幾秒、之後至少清楚幾秒；派、白煙一次擋幾秒
};
const P = PROP, UP = V(0, 1, 0), KEYS = Object.keys(PROPS), TQ = new THREE.Quaternion(), CREAM = 0xfff6e4;
const WALK = ['enter', 'toshelf', 'topay', 'line', 'toseat', 'leave', 'storm', 'prowl', 'hunt', 'raid', 'flee'], SEAT = ['sit', 'eat', 'stand'], GONE = ['storm', 'leave', 'angry', 'stagger', 'fall', 'slip', 'aim'];

/* ================= 造型：每一樣合成一個網格、共用一種材質 ================= */
let PM; const propMat = () => PM ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 });
const tint = (g, c, f) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(c); for (let i = 0; i < n; i++) { if (f) k.set(f(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i))); k.toArray(a, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const q of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(q)) g.deleteAttribute(q); return g; };
const geos = {};
const SHAPE = {
  tomato() { const b = new THREE.SphereGeometry(.062, 26, 18), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), t = Math.max(0, y / .062), k = 1 + .035 * Math.cos(a * 5) * (1 - Math.abs(y) / .062 * .4); p.setXYZ(i, x * k, y * .84 - .018 * Math.pow(t, 6), z * k); } b.computeVertexNormals(); const l = [tint(b, 0xdf3527)]; for (let i = 0; i < 5; i++) l.push(tint(new THREE.ConeGeometry(.012, .046, 6).scale(1, 1, .35).rotateX(1.35).translate(0, 0, .022).rotateY(i * 1.257).translate(0, .043, 0), 0x3f8f3a)); l.push(tint(new THREE.CylinderGeometry(.005, .007, .024, 8).translate(0, .053, 0), 0x3f8f3a)); return mergeGeometries(l); },
  peel() { // 四瓣攤開：外黃內白，中間是蒂頭
    const l = []; for (let q = 0; q < 4; q++) { const N = 12, M = 6, pos = [], col = [], ix = [], y = new THREE.Color(0xf7cf2b), c = new THREE.Color(0xfff3cf), br = new THREE.Color(0x6b4a22), k = new THREE.Color(); for (const s of [0, 1]) for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const u = i / N, v = j / M * 2 - 1, w = .005 + .031 * Math.pow(Math.sin(Math.PI * Math.min(1, .12 + u * .86)), .8), r = .012 + .142 * u, h = .062 * Math.pow(1 - u, 1.7) + .012 + .018 * Math.pow(u, 4) - .01 * v * v - s * .006; pos.push(v * w, Math.max(.001, h), r); (s ? k.copy(c) : k.copy(y)).lerp(br, u > .93 ? .8 : u > .85 ? .25 : 0).toArray(col, col.length); } const W = M + 1, S = (N + 1) * W; for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * W + j; ix.push(a, a + W, a + 1, a + 1, a + W, a + W + 1, S + a, S + a + 1, S + a + W, S + a + 1, S + a + W + 1, S + a + W); } for (let i = 0; i < N; i++) for (const j of [0, M]) { const a = i * W + j, b = a + W; j ? ix.push(a, b, S + a, S + a, b, S + b) : ix.push(a, S + a, b, b, S + a, S + b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); l.push(g.rotateY(q * 1.571 + (q % 2) * .16).toNonIndexed()); }
    l.push(tint(new THREE.CylinderGeometry(.009, .017, .042, 8).rotateX(.25).translate(0, .084, .004), 0xd8a81d), tint(new THREE.SphereGeometry(.0095, 8, 6).translate(0, .106, .01), 0x6b4a22)); return mergeGeometries(l);
  },
  pie() { const l = [tint(lathe([[.001, 0], [.082, 0], [.112, .03], [.12, .031], [.118, .035], [.08, .006], [.001, .006]], 32), 0xb9c4cc), tint(new THREE.TorusGeometry(.106, .013, 10, 36).rotateX(Math.PI / 2).translate(0, .036, 0), 0xd59a4e), tint(lumpy(lathe([[.106, .03], [.1, .052], [.07, .07], [.001, .078]], 34), .003, 60), CREAM)]; for (let i = 0; i < 9; i++) { const a = i * .698; l.push(tint(lathe([[.024, 0], [.022, .012], [.013, .02], [.012, .026], [.001, .036]], 12).translate(Math.cos(a) * .074, .055, Math.sin(a) * .074), CREAM)); } l.push(tint(lathe([[.034, 0], [.03, .018], [.019, .028], [.016, .038], [.001, .052]], 16).translate(0, .07, 0), CREAM), tint(new THREE.SphereGeometry(.02, 14, 10).translate(0, .13, 0), 0xe0263c)); return mergeGeometries(l); },
  bat() { // 逼逼槌：橫的槌頭（兩邊是一圈圈皺褶的軟塑膠，兩端是圓蓋）、直的握柄
    const R = 0xf0453a, D = 0xc92f2b, Y = 0xffc928, B = 0x2f78bd, H = .455, l = [tint(lathe([[.0001, 0], [.026, .001], [.03, .012], [.026, .024], [.022, .034], [.022, .2], [.0245, .21], [.0185, .22], [.0185, H], [.0001, H]], 20), 0, (x, y) => y < .206 ? B : Y)]; for (let i = 0; i < 5; i++) l.push(tint(new THREE.TorusGeometry(.0218, .0028, 6, 20).rotateX(Math.PI / 2).translate(0, .055 + i * .03, 0), 0x245f98));
    l.push(tint(lumpy(lathe([[.001, -.034], [.07, -.034], [.078, -.026], [.079, 0], [.078, .026], [.07, .034], [.001, .034]], 32), .0015, 40).rotateX(Math.PI / 2).translate(0, H, 0), B)); for (const s of [1, -1]) { const N = 4, w = .021, p = [[.062, 0]]; for (let i = 0; i < N; i++) p.push([.066, i * w + .003], [.089, i * w + w * .38], [.089, i * w + w * .62], [.066, i * w + w - .003]); p.push([.062, N * w]);
      l.push(tint(lathe(p, 32), 0, (x, y, z) => Math.hypot(x, z) > .08 ? R : D).rotateX(s * Math.PI / 2).translate(0, H, s * .032), tint(lathe([[.0001, 0], [.08, 0], [.092, .008], [.094, .017], [.088, .028], [.066, .034], [.0001, .036]], 32), Y).rotateX(s * Math.PI / 2).translate(0, H, s * (.032 + N * w))); } return mergeGeometries(l);
  },
  gun: () => squirt(false), paint: () => squirt(true),
  ext() { const m = models.prop_ext; if (m) return flat(m, null, V(0, 0, 0)); return mergeGeometries([tint(lathe([[.001, 0], [.085, 0], [.088, .03], [.086, .38], [.05, .44], [.025, .46], [.001, .46]], 26), 0xc9302a), tint(new THREE.CylinderGeometry(.09, .092, .03, 26).translate(0, .015, 0), 0x2b2b33), tint(new THREE.CylinderGeometry(.02, .02, .04, 12).translate(0, .475, 0), 0xe0b040), tint(new THREE.BoxGeometry(.11, .014, .02).translate(.04, .5, 0), 0xaab2b8), tint(new THREE.TorusGeometry(.09, .011, 8, 20, 2.6).rotateZ(1.2).translate(-.02, .36, 0), 0x2b2b33)]); },
};
/** 水槍；油漆槍是同一把換色，水箱變成八種顏色的條紋 */
function squirt(paint) {
  const band = z => P.paint.colors[clamp(Math.floor((z + .2) / .4 * 8), 0, 7)], m = models.prop_gun, h = {}, k = new THREE.Color();
  if (m) return flat(m, (c, name, x, y, z) => { if (!paint) return c; if (name === 'jelly') return k.set(band(z * 1.35 + .02)); c.getHSL(h); return h.s > .25 ? k.setHSL((h.h + .72) % 1, h.s * .9, h.l) : c; });
  const t = new THREE.CapsuleGeometry(.05, .15, 6, 16).rotateX(Math.PI / 2).translate(0, .22, -.01).toNonIndexed(); return mergeGeometries([tint(new THREE.BoxGeometry(.05, .07, .5, 1, 1, 6).translate(0, .14, 0), paint ? 0x5a3d9a : 0xf08a3c), tint(new THREE.CylinderGeometry(.03, .03, .1, 16).rotateX(Math.PI / 2).translate(0, .14, .29), 0xffd23e), tint(new THREE.BoxGeometry(.04, .12, .05).rotateX(-.25).translate(0, .06, -.12), 0x3f9a5a), tint(t, 0x7cc4ee, paint && ((x, y, z) => band(z)))]);
}
/** 下載的模型攤平成一個網格，顏色全部存進頂點 */
function flat(M, f) { const l = [], v = V(), n = V(), c = new THREE.Color(); M.scene.updateMatrixWorld(true); M.scene.traverse(o => { if (!o.isMesh) return; const G = o.geometry, A = G.attributes, N = A.position.count, p = new Float32Array(N * 3), q = new Float32Array(N * 3), r = new Float32Array(N * 3), nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld); if (o.isSkinnedMesh) o.skeleton.update(); for (let i = 0; i < N; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).toArray(p, i * 3); n.fromBufferAttribute(A.normal, i).applyMatrix3(nm).normalize().toArray(q, i * 3); c.copy(o.material.color); if (A.color) c.multiply(new THREE.Color(A.color.getX(i), A.color.getY(i), A.color.getZ(i))); (f ? f(c, o.material.name, v.x, v.y, v.z) : c).toArray(r, i * 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setAttribute('color', new THREE.BufferAttribute(r, 3)); if (G.index) g.setIndex(G.index); l.push(g.index ? g.toNonIndexed() : g); }); return mergeGeometries(l); }
const make = k => mesh(geos[k] ||= SHAPE[k](), propMat());

/** 拿在手上：ori 手的方向、pose 手勢、palm 掌心；grip 模型上被握住的點、rot 模型相對身體的角度、s 大小；at 手比平常多移多少；tip 噴口 */
const HOLD = {
  tomato: { ori: 'palmUp', pose: 'round', palm: 'ball', grip: [.0055, -.053, -.013], rot: [0, .3, 0], s: 1.12, at: [-0.018, -0.013, -0.016] }, peel: { ori: 'palmUp', pose: 'drape', palm: 'ball', grip: [.003, -.005, -.007], rot: [.25, .4, .1], s: 1, at: [-0.03, 0.017, -0.029] }, pie: { ori: 'palmUp', pose: 'plate', palm: 'ball', grip: [.0163, -.0183, -.0242], rot: [.18, 0, 0], s: 1, at: [-0.034, 0.006, -0.087] },
  bat: { ori: 'hold', pose: 'club', palm: 'spoon', grip: [0, .11, 0], rot: [-.08, 0, -.06], lean: .22, spin: .95, s: .68, at: [.03, -.01, -.04] },
  gun: { ori: 'hold', pose: 'grip', palm: 'spoon', grip: [-.021, .0255, -.125], rot: [-.16, Math.PI + .3, 0], s: .66, at: [0.044, -0.074, -0.051], tip: [0, .145, .345] }, paint: { ori: 'hold', pose: 'grip', palm: 'spoon', grip: [-.021, .0255, -.125], rot: [-.16, Math.PI + .3, 0], s: .66, at: [0.044, -0.074, -0.051], tip: [0, .145, .345] },
  ext: { ori: 'hold', pose: 'tank', palm: 'cup', grip: [.0158, .2588, .0573], rot: [-.62, Math.PI / 2 + .3, 0], s: .72, at: [0.02, 0.02, -0.112], tip: [-.08, .47, 0] },
};
/** 架上的樣子：位置（相對架子中心）、角度、數量 */
const SHOW = {
  tomato: { x: .84, row: 0, l: [[0, .05, 0], [.1, .05, .05], [-.09, .05, .06], [.01, .135, .04]], s: 1 }, peel: { x: .28, row: 0, l: [[0, 0, 0]], s: 1.35 }, pie: { x: -.28, row: 0, l: [[0, 0, 0]], s: 1.15 }, ext: { x: -.84, row: 0, l: [[0, 0, 0]], s: .86, ry: 2.2 },
  bat: { x: .74, row: 1, l: [[.2, .13, .12]], s: .92, rx: -Math.PI / 2, rz: 1.35 }, gun: { x: 0, row: 1, l: [[0, .02, .16]], s: .88, ry: Math.PI / 2 }, paint: { x: -.72, row: 1, l: [[0, .02, .16]], s: .88, ry: Math.PI / 2 },
};

/* ================= 視線被擋住：奶油、白煙（自己的畫面） ================= */
const CSS = `#veil{position:absolute;inset:0;pointer-events:none;overflow:hidden;display:none}#veil div{position:absolute;inset:0;display:none;will-change:transform,opacity}#veil i{position:absolute;border-radius:50%}#veil .pie i{background:radial-gradient(circle at 38% 30%,#fffdf6,#fff1d6 62%,#ead6b0);box-shadow:inset -.4vh -.8vh 1.6vh #c9a96a55,0 .4vh 1vh #0002}#veil .smoke i{background:radial-gradient(circle,#fffffff5 30%,#f6f9fbd8 62%,#eef3f600 100%)}`;
class Veil {
  constructor(game) { this.game = game; this.end = 0; this.start = 0; this.free = 0; this.k = null; this.v = 0; }
  layer() {
    if (this.el) return; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); const B = this.el = document.createElement('div'); B.id = 'veil'; const blob = (e, x, y, w) => { const i = document.createElement('i'); Object.assign(i.style, { left: x + '%', top: y + '%', width: w + 'vmin', height: w + 'vmin', margin: `${-w / 2}vmin` }); e.append(i); };
    const pie = this.pie = document.createElement('div'), smoke = this.smoke = document.createElement('div'); pie.className = 'pie'; smoke.className = 'smoke'; for (const q of [[50, 43, 74], [26, 34, 40], [76, 33, 42], [30, 56, 42], [72, 57, 44], [50, 26, 38], [48, 64, 34], [12, 45, 18], [89, 46, 20], [38, 73, 13], [66, 74, 10], [20, 22, 11], [84, 20, 9], [57, 80, 7], [44, 40, 36], [58, 47, 38], [43, 53, 30], [55, 36, 24], [50, 45, 20]]) blob(pie, ...q); for (const q of [[50, 45, 130], [18, 25, 90], [84, 28, 95], [20, 68, 90], [82, 70, 92], [50, 10, 80], [50, 88, 80]]) blob(smoke, ...q);
    B.append(smoke, pie); document.getElementById('cash').before(B); // 在按鈕和金額底下，不擋操作
  }
  /** 載入時先畫一次，第一次被派打到才不會停一下 */
  prime(ms = 500) { this.layer(); const l = [this.el, this.pie, this.smoke], o = l.map(e => [e.style.display, e.style.opacity]); for (const e of l) e.style.display = 'block'; this.el.style.opacity = .004; this.pie.style.opacity = this.smoke.style.opacity = 1; setTimeout(() => { if (this.on) { this.el.style.opacity = o[0][1]; return; } l.forEach((e, i) => { [e.style.display, e.style.opacity] = o[i]; }); this.el.style.display = 'none'; }, ms); }
  /** 擋住 sec 秒；連續被擋最多 PROP.me.veil 秒，之後一定有一段看得清楚 */
  show(k, sec) { const t = this.game.time; if (t < this.free) return false; this.layer(); if (t >= this.end) this.start = t; const max = this.start + P.me.veil; if (this.k !== 'pie' || t >= this.end || k === 'pie') this.k = k; this.end = Math.min(max, Math.max(this.end, t + sec)); this.free = 0; this.on = true; return true; }
  clear() { this.end = this.free = 0; this.on = false; this.v = 0; this.k = null; if (this.el) this.el.style.display = 'none'; }
  update(dt) {
    if (!this.on) return; const t = this.game.time, left = this.end - t; if (left <= 0) { this.on = false; this.v = 0; this.free = t + P.me.rest; this.el.style.display = 'none'; this.k = null; return; }
    const pie = this.k === 'pie'; this.v = damp(this.v, 1, pie ? 26 : 9, dt); const v = Math.min(this.v, ease(left / (pie ? .7 : .6))); this.el.style.display = 'block'; this.pie.style.display = pie ? 'block' : 'none'; this.smoke.style.display = pie ? 'none' : 'block'; const e = pie ? this.pie : this.smoke; e.style.opacity = v.toFixed(3); e.style.transform = pie ? `translateY(${((1 - clamp(left / 1.8, 0, 1)) * 26).toFixed(2)}%) scale(${(.7 + .3 * Math.min(1, this.v * 1.05)).toFixed(3)})` : `scale(${(1.15 - .15 * v).toFixed(3)})`;
  }
}

/* ================= 水珠與白煙：各一個 InstancedMesh，沒有在噴就不畫 ================= */
class Spray {
  constructor(scene) { const mk = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.count = 0; o.visible = false; o.frustumCulled = false; o.castShadow = o.receiveShadow = false; scene.add(o); return o; }; this.water = mk(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: 0x86cdf2, roughness: .12, emissive: 0x1d4c66 }), 90); this.smoke = mk(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0x9aa4aa, emissiveIntensity: .5 }), 80); this.l = []; this.M = new THREE.Matrix4(); this.S = V(); this.Q = new THREE.Quaternion(); }
  /** 從 a 噴向 b */
  emit(k, a, b) { const smoke = k === 'ext', L = a.distanceTo(b), sp = smoke ? 5.2 : 11, max = smoke ? 76 : 86; if (this.l.filter(d => d.smoke === smoke).length >= max) return; const j = smoke ? .16 : .035, v = b.clone().sub(a).divideScalar(L || 1).add(V(rr(-j, j), rr(-j, j) * .8, rr(-j, j))).normalize().multiplyScalar(sp * rr(.85, 1.1)); this.l.push({ smoke, p: a.clone(), v, t: 0, end: Math.max(.08, L / sp) * (smoke ? 1.5 : 1.05), r: smoke ? rr(.1, .2) : rr(.012, .026) }); }
  update(dt, warm) {
    let w = 0, s = 0; this.l = this.l.filter(d => { d.t += dt; if (d.t > d.end) return false; if (d.smoke) { d.v.multiplyScalar(Math.exp(-1.6 * dt)); } d.p.addScaledVector(d.v, dt); if (d.p.y < .01) return false; const k = d.t / d.end, r = d.smoke ? d.r * (.18 + 1.15 * ease(k * 1.5)) * (k > .7 ? ease((1 - k) / .3) : 1) : d.r * (k > .85 ? (1 - k) / .15 : 1); this.M.compose(d.p, this.Q, this.S.setScalar(Math.max(.001, r))); d.smoke ? this.smoke.setMatrixAt(s++, this.M) : this.water.setMatrixAt(w++, this.M); return true; });
    for (const [o, n] of [[this.water, w], [this.smoke, s]]) { if (!n && !o.count && !warm) { o.visible = false; continue; } if (!n && warm) { this.M.makeTranslation(0, -60, 0); o.setMatrixAt(0, this.M); } o.count = n || (warm ? 1 : 0); o.visible = o.count > 0; o.instanceMatrix.needsUpdate = true; }
  }
}

export class Props {
  /** X：主程式提供的手、鏡頭、噴濺（見 game.js 的 main） */
  constructor(game, X) {
    this.game = game; this.X = X; this.warm = true; this.peels = []; this.flung = []; this.paints = []; this.pn = 0; this.cool = 0; this.spraying = false; this.beat = 0; this.pushes = []; this.sq = []; this.pv = null; this.downAt = -99; this.dip = 0; this.stats = { hits: {}, slips: 0, me: {} };
    const cx = (LOUNGE.x0 + LOUNGE.x1) / 2, W = game.world, y0 = [RACK.row.low, RACK.row.high], names = KEYS.map(k => { const s = SHOW[k]; return [PROPS[k].name, cx + s.x, s.row ? RACK.row.high - .13 : .752, s.row ? LOUNGE.z1 - .062 : LOUNGE.z1 - .527]; });
    this.room = buildLounge(W, game.scene, bake, names); this.show = {}; const locks = {};
    for (const k of KEYS) { const s = SHOW[k], g = new THREE.Group(); g.position.set(cx + s.x, y0[s.row], s.row ? LOUNGE.z1 - .3 : RACK.z); this.room.g.add(g); this.show[k] = { g, k: 1, out: false }; this.fill(k); locks[k] = { g, sign: V(g.position.x, g.position.y + (s.row ? .4 : k === 'ext' ? .5 : .32), g.position.z - .1), size: .92 }; }
    this.locks = new Locks({ locks }, this.room.g, PROPS); this.veil = new Veil(game); this.spray = new Spray(game.scene); this.used = {}; for (const k of KEYS) if (game.teach) game.teach.add(this.lesson(k));
  }
  fill(k) { const s = SHOW[k], g = this.show[k].g, L = this.locks && this.locks.L[k], dark = L && L.dark; if (dark) this.locks.paint(L, false); g.clear(); for (const [x, y, z] of s.l) { const m = make(k); m.scale.setScalar(s.s); m.position.set(x, y, z); m.rotation.set(s.rx || 0, s.ry || 0, s.rz || 0); m.castShadow = false; g.add(m); } if (dark) { this.locks.paint(L, true); L.sign.set(this.sum); } }
  /** 每樣道具解鎖後的教學：手空著才教，忙著做冰就先收起來；loud：教學時黑道照常來 */
  lesson(k) { const D = PROPS[k]; let n = null; return { id: 'prop_' + k, lock: 'prop', name: D.name, fresh: true, loud: true, can: g => { const ok = this.open(k) && !g.hold && !g.purse && !g.lug && (g.prop ? g.prop.k === k : !(this.team && this.team.out(k))) || n != null && this.used[k] > n; if (!ok) n = null; return ok; }, step: (x, m) => { if (n == null) n = this.used[k] || 0; if ((this.used[k] || 0) > n) return DONE; const g = this.game, p = this.show[k].g.position, c = g.customers.find(c => c.state === 'wait'); if (g.prop) return inside(g.player) ? x.at('prop_out', { x: DOOR.x, y: 1.3, z: ROOM.z1 }, .2, `到外面按「${D.verb}」`) : c ? x.npc(c, `按「${D.verb}」用用看`) : x.at('prop_use', { x: g.player.x, y: 1.2, z: g.player.z - 3 }, .2, `按「${D.verb}」用用看`); return inside(g.player) ? x.at('prop_take', p, .28, '按「互動」拿' + D.name) : x.at('lounge', { x: DOOR.x, y: 1.5, z: ROOM.z1 - .1 }, .2, `去員工休息室拿${D.name}`); } }; }
  get team() { const c = this.game.co; return c ? c.tools : null; }
  /** 解鎖看的錢：單人是自己的總額，多人是全員合計這一局的最高值 */
  get sum() { const c = this.game.co; return c ? c.top : this.game.cash; }
  /** 開始玩之後才在背景下載水槍和滅火器；失敗就用內建造型 */
  load() { return this.loading ||= (async () => { for (const k of ['prop_gun', 'prop_ext']) try { await loadExtra(k); } catch { console.warn('模型載入失敗，改用內建造型：' + k); } for (const k of ['gun', 'paint', 'ext']) { if (!models[k === 'ext' ? 'prop_ext' : 'prop_gun']) continue; geos[k] = null; await new Promise(r => setTimeout(r, 40)); this.fill(k); if (this.game.prop && this.game.prop.k === k) this.mount(k); if (this.team) for (const [id, o] of this.team.own) if (o.k === k) this.team.hand(id, o); } this.ready = true; })(); }
  /** 開店、重新開始：手上、地上、牆上的都清乾淨，依總額決定解鎖了哪些 */
  reset() {
    this.warm = false; this.drop(); this.spray.l = []; this.veil.clear(); this.flung = []; this.sq = []; this.pushes = []; this.pv = null; this.dip = 0; this.downAt = this.safeAt = -99; for (const o of this.peels) o.m.removeFromParent(); this.peels = []; this.paints = []; this.X.fx.sp.length = 0; const G = this.game; G.flying = G.flying.filter(f => { if (!f.h.prop) return true; f.h.dispose(); f.g.removeFromParent(); return false; });
    for (const k of KEYS) this.show[k].k = 1; this.locks.reset(this.sum, G.all); this.room.open = 0; this.room.update(0, [], false);
  }
  get me() { return this.game.co ? this.game.co.id : 1; }
  open(k) { return this.game.all || this.locks.has(k); }

  /* ---------- 架子：拿、放回 ---------- */
  options(add, need) {
    const G = this.game, h = G.prop, p = G.player; if (!inside(p)) return; const T = this.team; for (const k of KEYS) { const g = this.show[k].g.position, D = PROPS[k], open = this.open(k), own = h && h.k === k; if (h && !own) continue; add('prop_' + k, V(g.x, g.y + .1, g.z), .17, .05, !open ? '未解鎖' : own ? '放回' + D.name : '拿' + D.name, !open ? need(`還差 $${Math.max(1, D.at - Math.floor(this.sum)).toLocaleString('en-US')} 才能解鎖`) : !own && T && T.out(k) ? need(`玩家 ${T.user(k)} 正在用${D.name}`) : own ? () => this.back() : G.hold || G.purse ? need('先空出手，才能拿道具') : () => this.take(k)); }
  }
  /** 拿著道具時只能放回架子或丟掉，不能做冰、收錢 */
  busy(add, need) { this.options(add, need); add('trash', this.game.world.trash.pos, .26, .06, '丟掉', () => this.bin()); }
  *take(k) { const { X } = this, g = this.show[k].g.position, T = this.team, q = T && T.ask({ a: 'take', k }); let n = 0; yield* X.wait(.24, () => X.rh(V(g.x + .02, g.y + .1, g.z - .1), X.ORI.hold, X.POSE.open, 20)); if (q) { const e = yield* X.ask(q); if (!e) return; n = e.n; } if (this.game.prop || this.game.hold || this.game.purse) return; this.hold(k, n); this.show[k].k = PROPS[k].once ? .3 : 0; /* 用完就沒的，架上馬上補一個 */ sfx.take(); yield* X.wait(.12); }
  hold(k, n = 0) { this.game.prop = { k, n }; this.mount(k); }
  /** 掛在右手上，跟手一起動 */
  mount(k) { const h = this.game.prop; if (h.m) h.m.removeFromParent(); const f = this.fit(k); h.q = f.q; this.X.arm.R.grip.add(h.m = f.m); h.m.frustumCulled = false; }
  /** 做一個拿在手上的：p、q 是相對手掌的位置和角度（別的玩家的手也用同一組） */
  fit(k) { const H = HOLD[k], q = this.X.ORI[H.ori].clone().invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...H.rot, 'YXZ'))).multiply(new THREE.Quaternion().setFromAxisAngle(UP, H.spin || 0)), m = make(k); m.castShadow = m.receiveShadow = false; m.scale.setScalar(H.s); m.quaternion.copy(q); const p = this.X.PALM[H.palm].clone().sub(V(...H.grip).multiplyScalar(H.s).applyQuaternion(q)); m.position.copy(p); return { m, p, q }; }
  /** 手上的道具直接消失（被打斷、重新開始） */
  drop() { const h = this.game.prop; this.stop(); if (h) { h.m.removeFromParent(); this.game.prop = null; } }
  *back() { const { X } = this, k = this.game.prop.k, g = this.show[k].g.position; yield* X.wait(.26, () => X.rh(V(g.x, g.y + .12, g.z - .12), X.ORI[HOLD[k].ori], X.POSE[HOLD[k].pose], 18)); if (this.team && !(yield* X.ask(this.team.ask({ a: 'back' })))) return; this.drop(); this.show[k].k = .4; sfx.clack(.5); yield* X.wait(.12); }
  *bin() { const { X } = this, T = this.game.world.trash; T.want = 1; const k = this.game.prop.k; yield* X.wait(.34, () => X.rh(T.pos.clone().add(V(0, .34, -.08)), X.ORI[HOLD[k].ori], X.POSE[HOLD[k].pose], 14)); if (this.team && !(yield* X.ask(this.team.ask({ a: 'bin' })))) { T.want = 0; return; } const m = this.game.prop.m, w = make(k); m.updateWorldMatrix(true, false); m.matrixWorld.decompose(w.position, w.quaternion, w.scale); this.drop(); X.tmp(w); const p = w.position.clone(), s = w.scale.x; yield* X.wait(.34, e => { w.position.lerpVectors(p, V(T.pos.x, .15, T.pos.z), e * e); w.scale.setScalar(s * (1 - .75 * e * e)); }); w.removeFromParent(); sfx.thud(.6); setTimeout(() => { T.want = 0; }, 200); yield* X.wait(.08); }
  /** 沒有動作時手的樣子 */
  rest(o) { const G = this.game, H = HOLD[G.prop.k], X = this.X; if (H.spin && G.prop.m) G.prop.m.quaternion.copy(G.prop.q); /* 敲到一半被打斷也會轉回來 */ o.q = X.ORI[H.ori].clone(); if (H.lean) o.q.premultiply(TQ.setFromAxisAngle(V(1, 0, 0), -H.lean)); /* 手腕跟著握柄前傾，柄才會端正地橫過掌心 */ o.pose = X.POSE[H.pose]; o.p.add(V(...H.at)); o.p.y += .045; if (this.spraying) o.p.add(V(-.03, .02, -.03)); if (G.charge > .08) { const c = Math.min(1, G.charge); o.p.add(V(.05 * c, .05 * c, .15 * c)); } o.p.z += this.kick || 0; }

  /* ---------- 「砸」鍵：按下、放開 ---------- */
  down() { const G = this.game, k = G.prop.k; if (G.act && !G.act.soft) return; if (this.still) return; if (k === 'gun' || k === 'ext') { this.spraying = true; this.beat = 0; this.note(k); } else if (k === 'tomato' || k === 'pie') G.charge = 0; else if (this.cool <= 0) this.X.press(() => k === 'bat' ? this.swing() : k === 'peel' ? this.place() : this.shoot()); }
  up() { const G = this.game, k = G.prop.k, c = G.charge; this.stop(); if (c >= 0) { G.charge = -1; if ((!G.act || G.act.soft) && (k === 'tomato' || k === 'pie')) this.X.press(() => this.lob(Math.min(1, c))); } }
  stop() { this.spraying = false; }
  /** 視線打到哪裡 */
  aim(far = 30) { const { X } = this; X.ray.set(X.cam.position, X.look); X.ray.far = far; const h = X.ray.intersectObjects(X.targets(this.me), false)[0]; return h ? h.point : X.cam.position.clone().addScaledVector(X.look, Math.min(far, 12)); }
  tip() { const h = this.game.prop; return this.nozzle(h.m, h.k); }
  nozzle(m, k) { m.updateWorldMatrix(true, false); return m.localToWorld(V(...HOLD[k].tip)); }
  /** 丟番茄、丟派 */
  note(k) { this.game.threw = this.game.time; this.used[k] = (this.used[k] || 0) + 1; }
  *lob(power) {
    const { X, game: G } = this, h = G.prop; if (!h) return; const k = h.k; h.m.updateWorldMatrix(true, false); const a = h.m.getWorldPosition(V()); this.drop(); this.note(k); this.launch(h, a, paceOf('prop', power), power); G.target = null; G.act.soft = G.act.thrown = true; sfx.whoosh(power); buzz(15); yield* X.follows('R', .08);
  }
  /** 飛出去的東西；c 是油漆的顏色 */
  launch(h, a, sp, power, c) { const { X } = this, v = X.look.clone().multiplyScalar(sp), T = this.team, id = T ? T.toss(h.k === 'paint' ? 'paint' : 'lob', h, a, v, X.cam.position, power, c) : 0; if (id != null) this.fly(h.k, a, v, power, c, this.me, this.game.yaw, X.cam.position, id); }
  /** 從 a 沿著 v 飛；o 是丟的人的眼睛 */
  fly(k, a, v, power, c, by, yaw, o, id = 0) { let root; if (k === 'paint') { root = mesh(this.ballG ||= new THREE.SphereGeometry(.035, 12, 8), mat('clay', c, { map: null, normalMap: null, roughness: .3 })); } else { root = new THREE.Group(); const m = make(k); m.scale.setScalar(HOLD[k].s); root.add(m); } this.game.scene.add(root); this.X.launch({ root, prop: k, c, items: [], edible: true, dispose() { root.removeFromParent(); } }, a, v, power, V(), id, by, yaw, o); }
  *shoot() { this.note('paint'); const { X } = this, c = P.paint.colors[Math.floor(rnd() * P.paint.colors.length)]; this.cool = P.paint.wait; this.launch(this.game.prop, this.tip(), FAST.paint, .4, c); this.kick = .05; sfx.plop(); sfx.whoosh(.2); buzz(12); yield* X.wait(.05); }
  /** 敲：先舉高，再從上往下敲 */
  *swing() {
    const { X, game: G } = this, m = G.prop.m, q0 = G.prop.q, y = () => G.yaw, pose = (a, x, h, r, k) => { X.rh(X.cam.position.clone().add(V(x, h, -r).applyAxisAngle(UP, y())), X.ORI.hold, X.POSE.club, 34, y()); X.O.R.q.premultiply(TQ.setFromAxisAngle(V(1, 0, 0).applyAxisAngle(UP, y()), -a - HOLD.bat.lean)); m.quaternion.copy(q0).multiply(TQ.setFromAxisAngle(UP, -HOLD.bat.spin * k)); /* 槌頭轉成正對前方 */ }; this.cool = P.bat.wait; let hit = false;
    yield* X.wait(.09, e => pose(-.4 * e, .17, -.2 + .08 * e, .42, e)); sfx.whoosh(.8); yield* X.wait(.19, e => { const k = Math.min(1, e / .6); pose(-.4 + 2.05 * k, .17 - .12 * k, -.12 - .02 * k, .42 + .12 * k, 1); if (!hit && e > .56) { hit = true; this.note('bat'); const c = X.cam.position; this.team && G.guest ? this.team.ask({ a: 'bat', d: X.look.toArray() }) : this.judge({ k: 'bat', by: this.me, p: [c.x, 1.25, c.z], d: X.look.toArray() }); } }); yield* X.wait(.2, e => { const k = Math.max(0, e - .45) / .55; pose(1.65 - 1.2 * k, .05 + .1 * k, -.14 - .06 * k, .54 - .08 * k, 1 - k); }); /* 停在底下一下，看得到壓扁 */
  }
  /** 槌頭壓扁再彈回來；m 是手上的（自己或朋友的） */
  squash(m) { if (!m) return; this.sq = this.sq.filter(o => o.m !== m); this.sq.push({ m, t: -.04 }); }
  spring(dt) { if (!this.sq.length) return; const S = HOLD.bat.s; this.sq = this.sq.filter(o => { o.t += dt; const e = o.t >= .46, a = e || o.t < 0 ? 0 : o.t < .05 ? o.t / .05 : Math.exp(-(o.t - .05) * 8) * Math.cos((o.t - .05) * 20); o.m.scale.set(S * (1 + .28 * a), S * (1 + .03 * a), S * (1 - .56 * a)); return !e; }); }
  /** 朋友敲中了：找離被打的地方最近、拿著逼逼槌的人 */
  struck(p, by) { let b = null, d = 2.6; const G = this.game; if (by === this.me || by == null && G.prop && G.prop.k === 'bat' && G.time - G.threw < 1.2) { if (G.prop && G.prop.k === 'bat') this.squash(G.prop.m); return; } for (const m of G.mates.values()) if (m.tool && m.tool.k === 'bat' && (by == null || m.id === by)) { const L = Math.hypot(m.pos.x - p.x, m.pos.z - p.z); if (L < d) { d = L; b = m; } } if (b) this.squash(b.tool.m); }
  /** 香蕉皮：丟到看著的地板上，可以越過櫃檯；看高的地方、太遠的地方就放在同方向最遠處 */
  *place() {
    const { X, game: G } = this, c = X.cam.position, l = X.look, f = V(l.x, 0, l.z).normalize(), D = clamp(l.y < -.12 ? c.y / -l.y * Math.hypot(l.x, l.z) : 4.2, .7, 4.2), ok = d => { const q = V(c.x + f.x * d, 0, c.z + f.z * d); return (inside(q) ? this.floor(q) : X.canReach(q) && !G.world.onBar(q.x, q.z, .12) && !G.world.furniture.some(o => Math.hypot(o.g.position.x - q.x, o.g.position.z - q.z) < o.r + .08)) && this.clear(c, q) ? q : null; }; let to = null; for (let e = 0; e < 4 && !to; e += .1) to = (D + e < 4.6 && ok(D + e)) || (D - e > .45 && ok(D - e)) || null; if (!to) { X.hint('這裡放不下香蕉皮'); return; }
    const h = G.prop, a = h.m.getWorldPosition(V()); this.drop(); this.note('peel'); const o = this.lay(to, this.me, a, c); if (this.team) this.team.laid(o, h, c); G.target = null; G.act.soft = G.act.thrown = true; sfx.whoosh(.2); yield* X.follows('R', .08);
  }
  floor(q) { const w = LOUNGE.walk; return q.x > w[0] - .15 && q.x < w[1] + .15 && q.z > w[2] - .2 && q.z < w[3] + .1; }
  /** 兩點之間沒有牆 */
  clear(a, b) { const r = this.X.ray, d = V(b.x - a.x, 0, b.z - a.z), L = d.length(); r.set(V(a.x, 2.1, a.z), d.divideScalar(L || 1)); r.far = L; return (inside(a) === inside(b) || Math.abs(a.x + (b.x - a.x) * (ROOM.z1 + .1 - a.z) / (b.z - a.z) - DOOR.x) < DOOR.w) && !r.intersectObjects(this.game.world.solids.filter(o => o.userData.tag === 'wall' && !(inside(a) !== inside(b))), false).length; }
  /** 地上多一片；from 有給就從那裡飛過去 */
  lay(p, by, from, eye = from) { const m = make('peel'); m.rotation.y = rnd() * 6; m.scale.setScalar(1.15); this.game.scene.add(m); const o = { m, p: V(p.x, 0, p.z), by, t: from ? 0 : 1 }; if (from) { const d = o.p.clone().sub(eye), L = o.far = d.length(); o.line = new Line(eye, d.divideScalar(L), from, 12, L); } m.position.copy(from || o.p); this.peels.push(o); const L = this.peels.filter(q => !q.end); if (L.length > P.peels && !this.game.guest) this.trip(L[0], null); return o; }
  /** 踩到了（往 dir 飛走）或太多片（直接收掉） */
  trip(o, dir) { o.end = dir ? .35 : .4; o.kick = dir; if (this.team) this.team.trip(o); }

  /* ---------- 判定（單人或房主） ---------- */
  folk(by) { const l = [{ id: this.me, pos: this.game.player }]; for (const m of this.game.mates.values()) if (m.state) l.push({ id: m.id, pos: m.pos }); return l.filter(o => o.id !== by); }
  /** 對某位玩家產生效果；別人的就交給連線送過去 */
  send(id, e) { if (id === this.me) this.feel(e); else if (this.team && !this.game.guest) this.team.feel(id, e); }
  judge({ k, by, p, d }) {
    if (this.game.guest) return []; const o = V(...p), dir = V(...d).normalize(), G = this.game, out = [], f = V(dir.x, 0, dir.z).normalize(), all = [...G.customers.filter(c => !c.dead && !c.out).map(c => ({ c, pos: c.pos, h: c.h })), ...this.folk(by).map(q => ({ ...q, h: 1.6 }))];
    if (k === 'bat') {
      const at = q => { const x = q.x - o.x, z = q.z - o.z, L = Math.hypot(x, z); return { L, ok: L < P.bat.reach && (L < .3 || (x * f.x + z * f.z) / L > P.bat.cos) && this.see(o, q) }; }, l = all.map(t => ({ ...t, ...at(t.pos) })).filter(t => t.ok).sort((a, b) => a.L - b.L)[0]; if (l) { const e = V(l.pos.x - o.x, 0, l.pos.z - o.z).normalize().lerp(f, .5).normalize(); buzz(45); this.struck(l.pos, by); if (l.c || l.id !== this.me) { const w = l.c || G.mates.get(l.id), q = V(l.pos.x, 1.2, l.pos.z).addScaledVector(e, -.2); G.bonk.hit({ who: w, src: 'bat', p: q, dir: e, str: .9 }); this.X.fx.ring(q, e.clone().negate(), 1.6); } if (this.team) this.team.swat(l.c ? { npc: l.c.id } : { mate: l.id }, V(l.pos.x, 1.2, l.pos.z).addScaledVector(e, -.2), e); l.c ? this.strike(l.c, 'bat', e, by) : this.send(l.id, { k: 'bat', dir: [e.x, e.z] }); out.push(l.c || l.id); return out; }
      const F = G.world.furniture.filter(q => !q.held && q.r > 0).map(F => ({ F, ...at(F.g.position) })).filter(t => t.L < 1.5 && t.ok).sort((a, b) => a.L - b.L)[0]; if (F) { const b = F.F.b, m = F.F.kind === 'table' ? 24 : 14; b.wakeUp(); b.applyImpulse(new Vec3(f.x * m, m * .25, f.z * m), new Vec3(0, .1, 0)); sfx.thud(.6); sfx.squeak(.8); this.struck(F.F.g.position, by); } return out;
    }
    const S = P[k], L = this.reach(o, dir, S.far); for (const t of all) { const y = clamp(o.y + dir.y * Math.hypot(t.pos.x - o.x, t.pos.z - o.z), .15, t.h), v = V(t.pos.x, t.c || t.pos.y ? t.pos.y + y : y, t.pos.z).sub(o), z = v.dot(dir); if (z < .1 || z > L + .35 || Math.sqrt(Math.max(0, v.lengthSq() - z * z)) > S.wide + S.grow * z) continue; if (this.team) this.team.wet(t.c ? { npc: t.c.id } : { mate: t.id }, k, f); if (t.c) this.soak(t.c, k, f, by); else this.send(t.id, { k, dir: [f.x, f.z] }); out.push(t.c || t.id); } return out;
  }
  /** 牆擋不擋得住：回傳噴得到多遠 */
  reach(o, dir, far) { const r = this.X.ray; r.set(o, dir); r.far = far; const h = r.intersectObjects(this.game.world.solids, false)[0]; return h ? h.distance : far; }
  see(a, b) { const d = V(b.x - a.x, 0, b.z - a.z), L = d.length(); return L < .3 || this.reach(V(a.x, 1.25, a.z), d.divideScalar(L), L) >= L - .3; }
  /** 客人被打中：一般客人嚇跑、西裝客反擊、亂點餐的也會走、黑道扣一格 */
  strike(c, k, dir, by = this.me) {
    if (this.game.guest || c.dead) return; c.foe = by; /* 誰打的：西裝客、黑道會去找他 */ this.stats.hits[k] = (this.stats.hits[k] || 0) + 1; const gone = c.fleeing; c.hit(dir, k === 'bat' ? .15 : k === 'paint' ? .25 : .5, k === 'bat', true); if (k === 'bat' && !gone) { c.pushed.set(0, 0, 0); this.flung = this.flung.filter(f => f.c !== c); this.flung.push({ c, d: dir.clone().setY(0).normalize(), t: 0, k: c.rough === 'thug' ? .6 : 1, seen: new Set() }); }
  }
  /** 客人被噴：往後推；噴太久才嚇跑（黑道是每隔一下扣一格） */
  soak(c, k, f, by = this.me) {
    c.foe = by;     this.game.bonk.hit({ who: c, src: k, dir: f, str: .3 }); const t = this.game.time, s = c.soak && t - c.soak.last < 1.2 ? c.soak : (c.soak = { t: 0, n: 0, from: c.pos.clone() }); s.t += P.tick; s.last = t; s.d = f.clone(); s.v = P[k].push; s.till = t + P.tick * 1.6; s.back = true; if (Math.floor(s.t / .36) !== Math.floor((s.t - P.tick) / .36) && c.rough !== 'thug') c.dodge(.9);
    if (c.rough === 'thug') { if (!c.fleeing && s.t >= P.bite[0] + P.bite[1] * s.n) { s.n++; this.strike(c, k, f, by); } return; } if (c.rough === 'suit' && !s.n && s.t > .3) { s.n = 1; this.stats.hits[k] = (this.stats.hits[k] || 0) + 1; c.annoy(); return; }
    if (c.rough === 'robber') { if (s.t > .3 && !c.over) this.strike(c, k, f, by); return; } if (s.t < P.soak || GONE.includes(c.state) || c.fear) return; this.stats.hits[k] = (this.stats.hits[k] || 0) + 1; c.rough === 'odd' ? c.hit(f, .2, false, true) : scare(c);
  }
  /** 沿著 d 推一段，分小步算牆和櫃檯；r 是身體半徑 */
  shift(p, d, L, r) { const W = this.game.world, low = Math.min(p.z, ROOM.z0 + .34), n = Math.max(1, Math.ceil(L / .1)); for (let i = 0; i < n; i++) { p.x = clamp(p.x + d.x * L / n, ROOM.x0 + r, ROOM.x1 - r); p.z = clamp(p.z + d.z * L / n, low, ROOM.z1 - r); W.push(p, r); for (const o of W.obst) { const x = p.x - o[0], z = p.z - o[1], q = Math.hypot(x, z), R = o[2] + r - .06; if (q < R && q > 1e-4) { p.x = o[0] + x / q * R; p.z = o[1] + z / q * R; } } } }
  /** 停止噴之後，被推開的客人回去做原本的事 */
  resume(c) {
    const W = this.game.world, S = c.state; if (S === 'wait') { const [x, z] = c.S.wait[c.slot] || []; if (x != null && Math.hypot(c.pos.x - x, c.pos.z - z) > .2) c.go(W.path(c.pos, V(x, 0, z)), 'enter', 1.5); } else if (S === 'pay' && !c.paid && Math.hypot(c.pos.x - c.S.pay[c.spot][0], c.pos.z - c.S.pay[c.spot][1]) > .4) c.toPay(); else if (S === 'pick') this.game.shelf.walk(c); else if (['leave', 'storm', 'flee'].includes(S)) { if (!c.out) c.path = c.exit(); } else if (WALK.includes(S) && c.path.length && !(c.rough === 'thug' && c.mad)) c.path = W.path(c.pos, c.path.at(-1));
  }
  /** 走路踩到香蕉皮 */
  slip(c, o) {
    this.trip(o, V(Math.sin(c.yaw), 0, Math.cos(c.yaw))); this.stats.slips++; const S = this.game.slip; if (S && S.fall) { S.fall(c, { p: o.p, r: .1, c: 0xf7cf2b, sp: [] }); return; } // slip.js：地上的東西共用同一套滑倒
    c.lie = { state: c.state, path: c.path, sp: c.maxSpeed, t: c.t }; c.hitYaw = c.yaw; c.pushed.copy(o.kick).multiplyScalar(1.1); c.state = 'fall'; c.t = 0; c.boom = false; c.w.hit = .5; sfx.whoosh(.35); sfx.oof();
  }
  /** 沒有 slip.js 時的後備：爬起來照原本的路繼續走 */
  rise(c) { const a = c.lie; c.lie = null; c.noSlip = 1.5; if (c.dead || c.state !== 'fall') return; c.state = a.state; c.t = a.t; c.maxSpeed = a.sp; c.path = a.path; if (a.state === 'enter' && this.game.customers.some(o => o !== c && o.shop === c.shop && o.slot === c.slot && (o.queued || o.state === 'taste'))) this.game.shelf.redo(c); }

  /* ---------- 飛出去的東西打到了（主程式的 impact 轉過來） ---------- */
  landed(f, hit, dir) {
    const G = this.game, { fx } = this.X, k = f.h.prop, o = hit.object.userData, npc = o.npc || null, fu = o.furn || null, mate = o.mate || 0, who = npc || (mate && G.mates.get(mate)) || null, n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld), p = hit.point.clone(), c = k === 'paint' ? f.h.c : k === 'pie' ? CREAM : 0xd8301f; if (n.dot(dir) > 0) n.negate(); if (this.team && !G.guest) this.team.hit(f, p, n, dir, o); let parent = fu ? fu.g : null, on = n, r = k === 'paint' ? P.paint.size : k === 'pie' ? .2 : .17;
    if (who) { const e = this.skin(who, p, dir); if (e) { p.copy(e.p); on = e.n; } parent = who.boneNear(p); r = k === 'pie' ? .15 : .12; } else { const s = this.surface(p, dir); if (fu) r *= .8; if (s) { p.copy(s.p); on = s.n; parent = fu ? fu.g : s.o; r = this.fits(s, p, on, Math.min(r, s.r)); } }
    if (!(mate && !who)) { if (k === 'paint') { const s = this.blob(p, on, r, c, parent, who); if (fu) { s.fu = fu; s.r0 = s.r; } } else { const sp = [fx.splat(p, on, r, c, { parent, npc: who, slide: who ? .02 : .05, thick: k === 'pie' ? 1.4 : .7 })]; for (let i = 0; i < (k === 'pie' ? 5 : 4); i++) { const u = V(rr(-1, 1), rr(-1, 1), rr(-1, 1)); u.addScaledVector(on, -u.dot(on)).setLength(r * rr(.5, 1)); sp.push(fx.splat(p.clone().add(u).addScaledVector(on, .004 + i * .0015), on, r * rr(.18, .4), k === 'pie' ? CREAM : i % 2 ? 0xf6a04a : c, { parent, npc: who, slide: .02 })); } if (o.tag === 'floor') { if (this.team) G.slip.tag('t' + f.id); G.slip.add(p, r, c, sp); G.slip.from = 0; } } fx.burst(p, on, c, .45, (k === 'paint' ? 5 : 16) * (who ? 2 : 1), who ? 1.7 : 1); } // 地上的番茄、奶油也會滑（slip.js）
    f.h.dispose(); k === 'paint' ? sfx.plop() : sfx.splat(.5, who || mate ? .7 : 1); if (who) { G.bonk.hit({ who, src: k, p, dir, str: .55, colors: [c] }); if (k !== 'paint') fx.ring(p, on, 1.3); } buzz(25); G.stats.splats++; G.lastHit = { kind: npc ? 'npc' : mate ? 'mate' : fu ? fu.kind : o.tag, prop: k };
    if (fu && k !== 'paint') { const m = (fu.kind === 'table' ? 26 : 13) * .35; fu.b.wakeUp(); fu.b.applyImpulse(new Vec3(dir.x * m, m * .14, dir.z * m), new Vec3(p.x - fu.b.position.x, p.y - fu.b.position.y, p.z - fu.b.position.z)); } if (npc) this.strike(npc, k, dir, f.by); if (mate) this.send(mate, { k, dir: [dir.x, dir.z], c }); if (k !== 'paint') for (const q of G.customers) if (q !== npc && Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < 1.8) q.dodge(.5);
  }
  skin(who, p, dir) { const q = new THREE.Raycaster(p.clone().addScaledVector(dir, -.5), dir, 0, 1.3); who.skins.forEach(s => { if (s.isSkinnedMesh) s.boundingSphere = s.boundingBox = null; }); const e = q.intersectObjects(who.skins, false)[0]; if (!e) return null; const n = e.face.normal.clone(); if (n.dot(dir) > -.2) n.copy(dir).negate(); return { p: e.point, n: n.lerp(dir.clone().negate(), .5).normalize() }; }
  /** 撞擊用的外形比實物粗，所以再對看得到的模型打一次，油漆才會貼在表面；不貼在對話框、數字牌、透明的東西上 */
  surface(p, dir) {
    const G = this.game, no = new Set([G.spark.m, ...G.bonk.meshes, ...this.X.fx.im, this.X.fx.dm, this.spray.water, this.spray.smoke, G.guide.g, this.X.arm.R.root, this.X.arm.L.root, ...G.flying.map(f => f.g), ...G.flying.map(f => f.h.root)]); for (const c of G.customers) { no.add(c.g); no.add(c.head); no.add(c.torso); no.add(c.anger); no.add(c.bubble.g); if (c.carry) no.add(c.carry.root); } for (const m of G.mates.values()) no.add(m.g);
    const l = []; G.scene.traverseVisible(o => { if (!o.isMesh || o.isSkinnedMesh || o.material.isMeshBasicMaterial || o.material.transparent || o.userData.label) return; for (let q = o; q; q = q.parent) if (no.has(q)) return; l.push(o); }); const r = new THREE.Raycaster(p.clone().addScaledVector(dir, -.35), dir, 0, 1.2), h = r.intersectObjects(l, false)[0]; if (!h) return null;
    const n = h.face.normal.clone(); if (h.instanceId != null) { const m = new THREE.Matrix4(); h.object.getMatrixAt(h.instanceId, m); n.transformDirection(m); } n.transformDirection(h.object.matrixWorld); if (n.dot(dir) > 0) n.negate(); const g = h.object.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); return { p: h.point.clone(), n, o: h.object, r: h.object.isInstancedMesh ? 9 : g.boundingSphere.radius * h.object.matrixWorld.getMaxScaleOnAxis() * .75 };
  }
  /** 太靠近邊緣就縮小，油漆才不會懸在半空中 */
  fits(s, p, n, r) { const a = Math.abs(n.y) > .9 ? V(1, 0, 0) : V(0, 1, 0), u = a.cross(n).normalize(), w = u.clone().cross(n), q = new THREE.Raycaster(), d = n.clone().negate(), on = k => [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([x, y]) => { q.set(p.clone().addScaledVector(u, x * k).addScaledVector(w, y * k).addScaledVector(n, .05), d); q.far = .09; return q.intersectObject(s.o, false).length > 0; }); return on(r * .85) ? r : on(r * .5) ? r * .58 : r * .36; }
  /** 一塊油漆：用噴濺的同一批 InstancedMesh；每塊離表面的距離差一點點，疊在一起也不會閃 */
  blob(p, n, r, c, parent, who) { const s = this.X.fx.splat(p.clone().addScaledVector(n, .001 + .0011 * (this.pn++ % 12)), n, r, c, { parent, npc: who, slide: 0, thick: .28 }); s.paint = true; this.paints.push(s); const L = this.paints.filter(q => !q.fade); if (L.length > P.paint.max) L[0].fade = 1; return s; }
  /** 洗掉手上那件的油漆 */
  clean(h) { for (const s of this.paints) for (let q = s.parent; q; q = q.parent) if (h && q === h.root) { s.fade ||= .4; break; } }

  /* ---------- 玩家自己的感覺：被推、滑倒、視線被擋（鏡頭不抖） ---------- */
  feel(e) {
    const { k, dir = [0, 1], c } = e, M = P.me, t = this.game.time, d = V(dir[0], 0, dir[1]); if (d.lengthSq() < 1e-6) d.set(0, 0, 1); d.normalize(); this.stats.me[k] = (this.stats.me[k] || 0) + 1; this.game.struck = (this.game.struck || 0) + 1;
    if (k !== 'peel') this.game.bonk.hit({ src: k === 'water' ? 'gun' : k === 'smoke' ? 'ext' : k, str: .7, colors: k === 'pie' ? [CREAM] : k === 'tomato' ? [0xd8301f, 0xf6a04a] : k === 'paint' ? [c] : k === 'gun' || k === 'water' ? [0x9bd6f3] : [] }); if (k === 'gun' || k === 'ext' || k === 'water' || k === 'smoke') { const g = k === 'gun' || k === 'water'; this.pv = { d, v: P[g ? 'gun' : 'ext'].push, till: t + P.tick * 1.6 }; if (!g) this.veil.show('smoke', M.smoke_s); else if (t - (this.wetAt || -9) > .9) { this.wetAt = t; stain([0x9bd6f3, 0xd6f0fb]); } return; }
    if (k === 'bat' || k === 'peel') { if (t < this.downAt + M.down + M.safe) { this.shove(d, .3); return; } this.downAt = t; this.stop(); if (this.game.prop) this.game.charge = -1; } this.shove(d, M[k] ?? .3); if (k === 'pie') { this.veil.show('pie', M.pie_s); stain([CREAM]); } else if (k === 'tomato') stain([0xd8301f, 0xf6a04a]); else if (k === 'paint') stain([c]); sfx.ow(); buzz(35);
  }
  shove(d, L) { this.pushes = [...this.pushes, { d, L, t: 0 }].slice(-3); }
  /** 倒在地上：不能走、不能用道具 */
  get still() { return this.game.time < this.downAt + P.me.down; }
  /** 由 walk() 呼叫：把推力加到玩家位置，分小步算牆，最後的碰撞照舊 */
  slide(dt) {
    const p = this.game.player, T = .4, go = (d, L) => { const W = this.game.world, n = Math.max(1, Math.ceil(L / .1)); for (let i = 0; i < n; i++) { const x = p.x, z = p.z; p.x += d.x * L / n; p.z += d.z * L / n; W.push(p, .25); hold(p, x, z); } }; this.pushes = this.pushes.filter(q => { const a = 1 - (1 - Math.min(1, q.t / T)) ** 2; q.t += dt; go(q.d, q.L * (1 - (1 - Math.min(1, q.t / T)) ** 2 - a)); return q.t < T; }); if (this.pv && this.game.time < this.pv.till) go(this.pv.d, this.pv.v * dt);
  }

  /* ---------- 每一格 ---------- */
  update(dt) {
    const G = this.game, { X } = this, t = G.time; this.room.update(dt, G.lug || this.team ? [...(G.lug ? [] : [G.player]), ...[...G.mates.values()].filter(m => m.state && !G.furn.with(m.id)).map(m => m.pos)] : G.folks(), this.warm); if (G.lug && Math.abs(G.player.x - DOOR.x) < DOOR.w + .15 && G.player.z > ROOM.z1 - .5 && t > (this.toldAt || -9) + 3) { this.toldAt = t; X.hint('先放下桌椅，才能進休息室', 2); } /* 搬著桌椅進不去，要說原因 */ this.cool -= dt; this.kick = damp(this.kick || 0, 0, 14, dt); const D = t - this.downAt; this.dip = D < P.me.down ? .92 * (D < .32 ? ease(D / .32) : D < .8 ? 1 : 1 - ease((D - .8) / (P.me.down - .8))) : 0; this.veil.update(dt);
    if (!this.warm && !G.locks.now && !G.locks.wait.length) { if (!G.all) this.locks.total(this.sum); this.locks.update(dt, X.cam.position, t, (k, p) => { X.hint('休息室多了' + PROPS[k].name + '！', 2.2); sfx.unlock(); buzz(40); if (this.room.g.visible) for (const c of [0xffd23e, 0x7cc4ee]) X.fx.burst(p.clone(), UP, c, .5, 10); G.spark.unlock(p, .6); }); }
    for (const k of KEYS) { const s = this.show[k], held = (G.prop && G.prop.k === k && !PROPS[k].once) || (this.team && this.team.out(k)); if (held) s.k = 0; else if (s.k < 1) s.k = Math.min(1, s.k + dt * (s.k < .3 ? .8 : 3)); s.g.scale.setScalar(Math.max(.001, s.k < .3 ? .001 : ease(s.k))); }
    const lb = G.prop ? PROPS[G.prop.k].verb : '砸', n = this.key ||= document.getElementById('smash').lastChild; if (n.textContent !== lb) n.textContent = lb;
    if (this.spraying) { if (!G.prop || this.still || G.act && !G.act.soft) this.stop(); else { const k = G.prop.k, a = this.tip(), S = P[k], o = X.cam.position, b = this.aim(S.far); /* 噴到準心指的地方 */ if (b.distanceTo(o) < .6) b.copy(o).addScaledVector(X.look, .6); for (let i = 0; i < 2; i++) if (k === 'gun' || rnd() < .55) this.spray.emit(k, a, b); if ((this.beat -= dt) <= 0) { this.beat = P.tick; sfx[k === 'gun' ? 'glug' : 'shave'](); this.judge({ k, by: this.me, p: o.toArray(), d: X.look.toArray() }); } } }
    this.spring(dt); this.spray.update(dt, this.warm); for (const s of this.paints) if (s.fu) s.r = s.fu.held || s.fu.big < 1 ? 1e-4 : s.r0; /* 搬在手上的桌椅會畫小一點，油漆先收起來 */ if (this.paints.length && (this.look = (this.look || 0) - dt) <= 0) { this.look = .25; const live = new Set(X.fx.sp); this.paints = this.paints.filter(s => { if (!live.has(s)) return false; if (s.parent && !s.fade) { let q = s.parent; while (q.parent) q = q.parent; if (q !== G.scene) { X.fx.sp.splice(X.fx.sp.indexOf(s), 1); return false; } } return true; }); } // 東西被移除，上面的油漆一起移除
    if (!G.guest) this.crowd(dt, t); this.peels = this.peels.filter(o => { if (o.t < 1) { const L = o.line; L.s = Math.min(o.far, L.s + L.sp * dt); o.t = L.s >= o.far - 1e-6 ? 1 : (L.s - L.s0) / (o.far - L.s0) * .99; L.at(L.s, o.m.position); o.m.rotation.x = (1 - o.t) * 5; if (o.t >= 1) sfx.plop(); } if (!o.end) return true; o.end -= dt; if (o.kick) { o.m.position.addScaledVector(o.kick, dt * 2.4); o.m.position.y += dt * 1.1; o.m.rotation.y += dt * 14; } o.m.scale.setScalar(Math.max(.001, Math.min(1, o.end / .3) * 1.15)); if (o.end > 0) return true; o.m.removeFromParent(); return false; });
  }
  crowd(dt, t) {
    const G = this.game, W = G.world; this.flung = this.flung.filter(f => { const c = f.c; if (c.dead || c.gone) return false; const a = Math.min(1, f.t / P.bat.time), b = Math.min(1, (f.t += dt) / P.bat.time), L = P.bat.fly * f.k * ((1 - (1 - b) ** 2) - (1 - (1 - a) ** 2)); this.shift(c.pos, f.d, L, .34); c.pos.y = P.bat.high * f.k * Math.sin(b * Math.PI); for (const F of W.furniture) if (!f.seen.has(F) && !F.held && Math.hypot(F.g.position.x - c.pos.x, F.g.position.z - c.pos.z) < F.r + .28) { f.seen.add(F); const m = F.kind === 'table' ? 26 : 15; F.b.wakeUp(); F.b.applyImpulse(new Vec3(f.d.x * m, m * .3, f.d.z * m), new Vec3(0, .12, 0)); sfx.thud(.7); } if (b < 1) return true; c.pos.y = 0; return false; }); // 飛一小段，撞倒路上的桌椅，再落地
    for (const c of G.customers) { const s = c.soak; if (s) { if (t < s.till && !SEAT.includes(c.state) && !c.out) this.shift(c.pos, s.d, s.v * (c.rough === 'thug' ? .7 : 1) * dt, .34); else if (s.back && t - s.last > P.back) { s.back = false; this.resume(c); } } if (c.lie && (c.state !== 'fall' || c.t > 2.15)) this.rise(c); }
    if (!this.peels.length) return; const step = (o, a, b, r) => { const dx = b.x - a.x, dz = b.z - a.z, q = dx * dx + dz * dz, k = q > 1e-9 ? clamp(((o.p.x - a.x) * dx + (o.p.z - a.z) * dz) / q, 0, 1) : 0; return q < 1 && Math.hypot(a.x + dx * k - o.p.x, a.z + dz * k - o.p.z) < r; };
    for (const c of G.customers) { const a = c.trod || c.pos; c.trod = c.pos.clone(); if (c.noSlip > 0) { if (!G.slip) c.noSlip -= dt; continue; } if (!WALK.includes(c.state) || c.speed < .2 || c.out) continue; const o = this.peels.find(o => o.t >= 1 && !o.end && step(o, a, c.pos, .2)); if (o) this.slip(c, o); }
    this.trod ||= new Map(); for (const q of this.folk(0)) { const a = this.trod.get(q.id) || q.pos.clone(); this.trod.set(q.id, q.pos.clone()); if (a.distanceTo(q.pos) < .3 * dt) continue; const o = this.peels.find(o => o.t >= 1 && !o.end && o.by !== q.id && step(o, a, q.pos, .2)); if (o) { const d = q.pos.clone().sub(a).normalize(); this.trip(o, d.clone()); this.stats.slips++; this.send(q.id, { k: 'peel', dir: [d.x, d.z] }); } }
  }
}
