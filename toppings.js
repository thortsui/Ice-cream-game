// 配料：顆粒（instancing）、越加越厚的外殼、會往下流的果醬、散落的碎粒
import * as THREE from 'three';
import { V, rnd, rr, clamp, damp, ease, mat, mesh, models } from './kit.js';

/* 可調整：名稱、一匙的顆數 pinch、一顆的體積 vol（決定堆多快）、佔面積 foot、同時畫的上限 cap；per 是幾份才畫一片（脆片比較大片，份數沿用以前的 60，存檔、連線、算分都不用改） */
export const TOPS = {
  rainbow: { name: '彩虹米', colors: [0xff4f6d, 0xffb02e, 0xffe24a, 0x49c96b, 0x3fa9ff, 0xb06bff, 0xffffff], pinch: 46, vol: 3.4e-7, foot: 6e-5, cap: 1400 },
  choco: { name: '巧克力豆', colors: [0x4a2412, 0x5b2d15, 0x3b1c0e], pinch: 20, vol: 9e-7, foot: 1.2e-4, cap: 420 },
  cookie: { name: '餅乾碎', colors: [0xb87a3a, 0xc98d4a, 0x9c632c], pinch: 22, vol: 9e-7, foot: 1.3e-4, cap: 420 },
  nut: { name: '堅果碎', colors: [0xf2dcae, 0xe8c98e, 0xf6e6c4, 0xa8683a], pinch: 24, vol: 7e-7, foot: 1.1e-4, cap: 420 },
  marsh: { name: '棉花糖', colors: [0xffb9cf, 0xffffff, 0xffd9e4], pinch: 9, vol: 4.2e-6, foot: 3.2e-4, cap: 240 },
  sugar: { name: '脆片', colors: [0xffcf3a, 0xffc024, 0xffdb5c, 0xfbb52a], pinch: 60, per: 6, vol: 3.2e-7, foot: 5e-5, cap: 260, lift: .0014 },
  jam: { name: '草莓果醬', colors: [0xd1122f], pinch: 1, vol: 1.6e-5, liquid: true },
  /* 刨冰店的配料：顆粒用模型 bit_*，size 是放大倍率，lift 是離表面多高，tint 是模型上再染的顏色 */
  taro: { shop: 'ice', name: '芋頭', colors: [0xa98bc0, 0xb79acb], pinch: 9, vol: 4e-6, foot: 3.4e-4, cap: 240, size: 1.25, lift: .005 },
  longan: { shop: 'ice', name: '桂圓', colors: [0x8a5a30, 0x764823], pinch: 9, vol: 2.6e-6, foot: 3e-4, cap: 240, size: 1.2, lift: .003 },
  nata: { shop: 'ice', name: '椰果', colors: [0xf4f4ea, 0xe9efe4], pinch: 12, vol: 2.4e-6, foot: 2.2e-4, cap: 280, size: 1.25, lift: .004 },
  redbean: { shop: 'ice', name: '紅豆', colors: [0x7a2323, 0x8c2f2c], pinch: 22, vol: 9e-7, foot: 1.1e-4, cap: 420, size: 1.3, lift: .003 },
  mungbean: { shop: 'ice', name: '綠豆', colors: [0x7f9440, 0x93a650], pinch: 34, vol: 4e-7, foot: 6e-5, cap: 520, size: 1.4, lift: .002 },
  boba: { shop: 'ice', name: '粉圓', colors: [0x2c1a14, 0x3a231a], pinch: 20, vol: 1.1e-6, foot: 1.2e-4, cap: 400, size: 1.3, lift: .004 },
  grassjelly: { shop: 'ice', name: '仙草', colors: [0x1f1c1c, 0x2b2726], pinch: 9, vol: 3e-6, foot: 3.2e-4, cap: 240, size: 1.2, lift: .003 },
  tangyuan: { shop: 'ice', name: '湯圓', colors: [0xfaf6f0, 0xfaf6f0, 0xf6b4c4], tint: [0xffffff, 0xffffff, 0xffa9c0], pinch: 8, vol: 4.4e-6, foot: 3.4e-4, cap: 220, size: 1.2, lift: .006 },
};
/** 冰淇淋的配料、刨冰的配料（客人各點各的，玩家可以混著加） */
export const TOP_KEYS = Object.keys(TOPS).filter(k => !TOPS[k].shop), ICE_KEYS = Object.keys(TOPS).filter(k => TOPS[k].shop), ALL_KEYS = Object.keys(TOPS), MISS = .07;
const geo = {}, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(1, 1, 1), P = V(), C = new THREE.Color(), UP = V(0, 1, 0);
function chunk(sx, sy, sz, k, seed) { const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + k * Math.sin(x * 5.1 + seed) * Math.cos(y * 4.3 + z * 6.7 + seed); p.setXYZ(i, x * f * sx, y * f * sy, z * f * sz); } g.computeVertexNormals(); return g; }
/** 刨冰配料：把模型換成一般座標的單一幾何，顏色在頂點上；沒有模型就用小碎塊 */
function bitGeo(k) {
  const T = TOPS[k], md = models['bit_' + k], s = T.size; if (!md) { const g = k === 'taro' || k === 'nata' || k === 'grassjelly' ? new THREE.BoxGeometry(.014 * s, .011 * s, .013 * s) : new THREE.IcosahedronGeometry(({ redbean: .0045, mungbean: .003, boba: .0045 }[k] || .008) * s, 1); return g; }
  md.scene.updateMatrixWorld(true); const pa = [], na = [], ca = [], ix = [], v = V(), nm = new THREE.Matrix3(); md.scene.traverse(o => { if (!o.isMesh) return; const A = o.geometry.attributes, b = pa.length / 3; nm.getNormalMatrix(o.matrixWorld); for (let i = 0; i < A.position.count; i++) { v.fromBufferAttribute(A.position, i).applyMatrix4(o.matrixWorld).multiplyScalar(s); pa.push(v.x, v.y, v.z); v.fromBufferAttribute(A.normal, i).applyMatrix3(nm).normalize(); na.push(v.x, v.y, v.z); if (A.color) ca.push(A.color.getX(i), A.color.getY(i), A.color.getZ(i)); else ca.push(1, 1, 1); } const I = o.geometry.index; for (let i = 0; i < (I ? I.count : A.position.count); i++) ix.push(b + (I ? I.getX(i) : i)); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pa, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(na, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(ca, 3)); g.setIndex(ix); g.userData.tinted = true; return g;
}
/** 脆片：不規則的薄片，邊緣往上捲、有點波浪；邊緣烤得深一點（顏色在頂點上） */
function flakeGeo() {
  const N = 12, p = [], c = [], ix = [], H = .0011, at = (q, a) => { const r = q * (1 + .13 * Math.sin(a * 2 + .7) + .09 * Math.sin(a * 3 + 2) + .05 * Math.sin(a * 5)), x = Math.cos(a) * r, z = Math.sin(a) * r; return [x * .0135, .004 * x * x + .0014 * z * z * z + .0011 * Math.sin(x * 4 + z * 3) * q, z * .0102]; };
  for (const s of [1, -1]) for (const q of [0, .55, 1]) for (let i = 0; i < (q ? N : 1); i++) { const [x, y, z] = at(q, i / N * 6.2832), k = q === 1 ? .8 : q ? 1 : .94; p.push(x * (s < 0 && q === 1 ? .95 : 1), y + s * H * (q === 1 ? .55 : 1), z * (s < 0 && q === 1 ? .95 : 1)); c.push(k, k * (q === 1 ? .9 : 1), k * (q === 1 ? .75 : 1)); }
  const B = 1 + N * 2, tri = (a, b, d, s) => s > 0 ? ix.push(a, d, b) : ix.push(a, b, d); for (const s of [1, -1]) { const o = s > 0 ? 0 : B; for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = o + 1 + i, b = o + 1 + j; tri(o, a, b, s); tri(a, a + N, b, s); tri(b, a + N, b + N, s); } } for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = 1 + N + i, b = 1 + N + j; ix.push(a, b, a + B, b, b + B, a + B); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
/** 每種顆粒的外形（細長條、水滴、碎塊、薄片、圓柱、捲捲的脆片） */
export function grainGeo(k) {
  return geo[k] ||= TOPS[k].shop ? bitGeo(k) : k === 'rainbow' ? new THREE.CapsuleGeometry(.0023, .0105, 2, 6).rotateX(Math.PI / 2) : k === 'choco' ? new THREE.LatheGeometry([[.0001, -.0035], [.0052, -.003], [.0062, -.0008], [.0045, .0025], [.0014, .0052], [.0001, .0062]].map(a => new THREE.Vector2(...a)), 9) : k === 'cookie' ? chunk(.0074, .0052, .0064, .5, 1) : k === 'nut' ? chunk(.0036, .0026, .0088, .28, 4) : k === 'marsh' ? new THREE.CapsuleGeometry(.0078, .0065, 3, 10) : flakeGeo();
}
const bitMat = {};
export const gmat = k => k === 'sugar' ? bitMat[k] ||= new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .6, vertexColors: true }) : TOPS[k].shop ? bitMat[k] ||= new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: ['boba', 'grassjelly', 'nata', 'tangyuan'].includes(k) ? .25 : .6, vertexColors: !!grainGeo(k).userData.tinted }) : mat(k === 'cookie' ? 'stone' : 'clay', 0xffffff, { roughness: k === 'choco' ? .32 : .7, normalMap: null, map: null });
const inst = (k, n) => { const m = new THREE.InstancedMesh(grainGeo(k), gmat(k), n); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.setColorAt(0, C.set(0xffffff)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; };
export const color = k => TOPS[k].colors[Math.floor(rnd() * TOPS[k].colors.length)];
/** 躺平的角度：脆片不會直直插著；up 是表面朝哪 */
const lay = (q, up) => q.setFromUnitVectors(UP, up).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - .5) * .5, rnd() * 6.3, (rnd() - .5) * .5, 'YXZ')));
/** 顆粒上要染的顏色：模型本身有顏色時只染少許 */
export const tint = k => { const T = TOPS[k]; if (!T.shop || !grainGeo(k).userData.tinted) return color(k); const l = T.tint || [0xffffff, 0xf2ece6, 0xe6ded8]; return l[Math.floor(rnd() * l.length)]; };
const jamMat = () => mat('clay', TOPS.jam.colors[0], { roughness: .14, map: null, normalMap: null, side: THREE.DoubleSide });
const NA = 40, NR = 14;

/** 黏在一個表面上的一堆配料。surf：{ball:true,r}（原點在球心；另給 k 就是上下拉長 k 倍的半球，刨冰用）或 {r}（原點在平面中央，可另給 pts＝霜淇淋表面的點） */
export class Heap {
  constructor(surf, o = {}) { Object.assign(this, { surf, g: new THREE.Group(), im: {}, n: {}, tot: {}, t: 0, F: 0, H: 0, R: surf.r, jam: 0, flow: 0, jb: 0, fall: [], size: o.size || 1, maxH: o.maxH || 1e9 }); this.seed = rnd() * 9; this.shadow = o.shadow ?? true; }
  /** 最高點距離原點多高 */
  get rise() { return this.surf.ball ? this.surf.r * (this.surf.k || 1) + this.t + this.jamT : Math.max(this.H + this.jamT, .004); }
  get jamT() { return this.flow ? .003 + .0026 * Math.pow(this.flow, .8) : 0; }
  get area() { const r = this.surf.r + this.t * .4; return this.surf.ball ? 7.6 * r * r : this.surf.pts ? .018 + this.R * this.H * 3 : Math.PI * this.R * this.R * 1.2 + this.R * this.H * 3; }
  spot(pp, nn, inner = 0) { // 在目前的表面上隨機取一點
    const s = this.surf, a = rnd() * 6.2832; if (s.ball) { const y = 1 - Math.pow(rnd(), 1 + Math.min(.8, this.t * 14)) * (s.k ? .88 : 1.12), q = Math.sqrt(Math.max(0, 1 - y * y)); nn.set(Math.cos(a) * q, y, Math.sin(a) * q); pp.copy(nn).multiplyScalar(this.rho(y) - inner); if (s.k) { pp.y *= s.k; nn.y /= s.k; nn.normalize(); } return; }
    if (s.pts && s.pts.length && rnd() > this.H / .03) { const e = s.pts[Math.floor(rnd() * s.pts.length)]; pp.set(e[0], e[1], e[2]); nn.set(e[3], e[4], e[5]); return; }
    const q = Math.sqrt(rnd()), y = this.dome(q); pp.set(Math.cos(a) * q * this.R, y - inner, Math.sin(a) * q * this.R); nn.set(Math.cos(a) * q * this.H, this.R * .6, Math.sin(a) * q * this.H).normalize();
  }
  rho(y) { const k = Math.max(0, y); return this.surf.r * 1.01 + (this.t + this.jamT * (this.jb <= this.t ? 1 : 0)) * (.3 + .7 * k * k); }
  dome(q) { return this.H * Math.pow(Math.max(0, 1 - q * q), .7); }
  /** 加 n 顆；from 是落下的起點（區域座標） */
  add(k, n, from) {
    const T = TOPS[k], n0 = this.tot[k] || 0; this.tot[k] = n0 + n; if (T.liquid) { this.jam += n; this.jb = this.t; if (!from) this.flow = this.jam; if (!this.jm) this.makeJam(); return; }
    const im = this.im[k] ||= (() => { const m = inst(k, T.cap); m.castShadow = this.shadow; this.g.add(m); this.n[k] = 0; return m; })(), a = this.area; this.F += n * T.foot / a; const nn = V(), v = n * T.vol; if (this.F > .75) { const w = Math.min(1, (this.F - .75) * 3); if (this.surf.ball) this.t += v * w / a * 1.6; else { this.H = Math.min(this.maxH, this.H + v * w / (1.7 * this.R * this.R)); this.R = this.surf.r + this.H * .22; } } else if (!this.surf.ball && !this.surf.pts) this.H = Math.min(this.maxH, this.H + v / (1.7 * this.R * this.R));
    if (T.per) n = Math.ceil((n0 + n) / T.per) - Math.ceil(n0 / T.per);
    const over = Math.max(0, this.n[k] + n - T.cap); if (over || this.F > .9) this.speck(k, Math.max(over, this.F > .9 ? n : 0));
    for (let i = 0; i < n; i++) { const id = this.n[k]++ % T.cap; this.spot(P, nn); Q.setFromUnitVectors(k === 'rainbow' || k === 'nut' ? V(0, 1, 0) : UP, nn).multiply(new THREE.Quaternion().setFromAxisAngle(UP, rnd() * 6.3)); if (k === 'marsh' || k === 'cookie' || T.shop) Q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 3, 0, rnd() * 3))); if (T.per) lay(Q, nn); const s = this.size * rr(.82, 1.18), to = P.clone().addScaledVector(nn, T.lift ?? (k === 'marsh' ? .004 : .0012)), e = { im, id, to, q: Q.clone(), s, t: 0 }; im.count = Math.min(T.cap, this.n[k]); im.setColorAt(id, C.set(tint(k))); if (from) { e.from = from.clone().add(V(rr(-.03, .03), rr(-.02, .02), rr(-.03, .03))); e.t = -rnd() * .22; this.fall = this.fall.filter(f => f.im !== im || f.id !== id); this.fall.push(e); im.setMatrixAt(id, M.compose(e.from, e.q, S.setScalar(.0001))); } else im.setMatrixAt(id, M.compose(to, e.q, S.setScalar(s))); }
    im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true; this.fit();
  }
  /** 被蓋住的顆粒畫成外殼上的花紋，所以可以一直加 */
  speck(k, n) {
    if (!this.shell) { const c = this.cv = document.createElement('canvas'); c.width = c.height = 512; this.tx = new THREE.CanvasTexture(c); this.tx.colorSpace = THREE.SRGBColorSpace; const g = new THREE.SphereGeometry(1, 36, 18, 0, 6.2832, 0, this.surf.ball ? 1.75 : Math.PI / 2), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.acos(clamp(y, -1, 1)) / 1.8 * .5, l = Math.hypot(p.getX(i), p.getZ(i)) || 1; u.setXY(i, .5 + p.getX(i) / l * a, .5 + p.getZ(i) / l * a); } this.dir = p.array.slice(); this.shell = mesh(g, new THREE.MeshStandardMaterial({ map: this.tx, bumpMap: this.tx, bumpScale: 1.5, roughness: .6, alphaTest: .5, side: THREE.DoubleSide })); this.g.add(this.shell); }
    const c = this.cv.getContext('2d'), px = 512 / ((Math.max(this.surf.r, .03) + this.t) * 3.6), L = ({ rainbow: .013, choco: .011, cookie: .013, nut: .015, marsh: .018, sugar: .022 }[k] || .013) * px * this.size; if (this.F > .9 && !this.base) { this.base = true; c.fillStyle = '#' + C.set(color(k)).multiplyScalar(.7).getHexString(); c.fillRect(0, 0, 512, 512); }
    for (let i = 0; i < Math.min(n * 5, 300); i++) { const x = rnd() * 512, y = rnd() * 512, a = rnd() * 6; c.strokeStyle = c.fillStyle = '#' + C.set(color(k)).multiplyScalar(rr(.55, 1)).getHexString(); c.beginPath(); if (k === 'rainbow' || k === 'nut') { c.lineCap = 'round'; c.lineWidth = L * .36; c.moveTo(x, y); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke(); } else if (k === 'sugar') { c.ellipse(x, y, L * .56, L * .4, a, 0, 7); c.fill(); c.lineWidth = L * .08; c.strokeStyle = '#a8650f'; c.stroke(); } else { c.arc(x, y, L * .5, 0, 7); c.fill(); } } this.tx.needsUpdate = true;
  }
  fit() { if (!this.shell) return; const p = this.shell.geometry.attributes.position, d = this.dir; for (let i = 0; i < p.count; i++) { const x = d[i * 3], y = this.surf.k ? Math.max(.05, d[i * 3 + 1]) : d[i * 3 + 1], z = d[i * 3 + 2]; /* 刨冰上的外殼只蓋到碗口，不會垂到碗外面 */ if (this.surf.ball) { const r = this.rho(y) + .0004 + .0016 * Math.min(1, this.t / .004) * Math.sin(x * 31 + this.seed) * Math.sin(z * 29 + y * 23); p.setXYZ(i, x * r, y * r * (this.surf.k || 1), z * r); } else { const q = Math.hypot(x, z); p.setXYZ(i, x * this.R, this.dome(q) - .001 + .0015 * Math.sin(x * 23) * Math.sin(z * 27), z * this.R); } } p.needsUpdate = true; this.shell.geometry.computeVertexNormals(); }
  makeJam() { const n = (NA + 1) * (NR + 1), g = new THREE.BufferGeometry(), ix = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); for (let a = 0; a < NA; a++) for (let r = 0; r < NR; r++) { const i = a * (NR + 1) + r, j = i + NR + 1; ix.push(i, i + 1, j, j, i + 1, j + 1); } g.setIndex(ix); this.jm = mesh(g, jamMat()); this.jm.frustumCulled = false; this.g.add(this.jm); this.drawJam(); }
  /** 果醬：中間厚、邊緣圓，一條一條往下流；量越多流越遠也越厚 */
  drawJam() {
    const A = this.flow, p = this.jm.geometry.attributes.position, s = this.surf, sq = Math.pow(A, .5), th = this.jamT, sd = this.seed; let i = 0;
    for (let a = 0; a <= NA; a++) { const w = a / NA * 6.2832, dr = Math.max(0, Math.sin(w * 3 + sd)) ** 2 * .5 + Math.max(0, Math.sin(w * 5 + sd * 2.3)) ** 3 * .6 + .12 * Math.sin(w * 2 + sd), end = Math.min(s.k ? 1.5 : s.ball ? 2.45 : 1.45 + Math.min(1.9, .4 * sq * (.3 + dr * 1.6)), Math.min(1.5, .55 + .2 * sq) + dr * Math.min(1.5, .3 * sq)); for (let r = 0; r <= NR; r++) { const k = r / NR, o = k * end, e = Math.sqrt(Math.max(0, 1 - Math.pow(k, 7))), bead = 1 + .9 * Math.exp(-Math.pow((k - .86) / .1, 2)) * dr, h = (th * (.45 + .55 * Math.max(0, Math.cos(o))) * bead + .0015) * e - .001; let x, y; if (s.ball) { const R = s.r + this.jb * (.3 + .7 * Math.max(0, Math.cos(o)) ** 2) + h; x = Math.sin(o) * R; y = Math.cos(o) * R * (s.k || 1); } else if (o < 1.45) { const q = o / 1.45; x = q * (this.R + .001); y = this.dome(q) + h + .002; } else { x = this.R + .002 + h; y = -(o - 1.45) * .075; } p.setXYZ(i++, Math.cos(w) * x, y, Math.sin(w) * x); } } p.needsUpdate = true; this.jm.geometry.computeVertexNormals();
  }
  update(dt) {
    if (this.jm && this.jam - this.flow > .01) { this.flow = damp(this.flow, this.jam, 1.6, dt); this.drawJam(); } if (!this.fall.length) return; const ch = new Set();
    this.fall = this.fall.filter(f => { f.t += dt * 3.6; if (f.t <= 0) return true; const k = Math.min(1, f.t); P.lerpVectors(f.from, f.to, k); P.y = f.from.y + (f.to.y - f.from.y) * k * k; f.im.setMatrixAt(f.id, M.compose(P, f.q, S.setScalar(f.s))); ch.add(f.im); return k < 1; }); ch.forEach(m => { m.instanceMatrix.needsUpdate = true; });
  }
  dispose() { for (const m of Object.values(this.im)) m.dispose(); if (this.shell) { this.shell.geometry.dispose(); this.shell.material.dispose(); this.tx.dispose(); } if (this.jm) this.jm.geometry.dispose(); }
}

/** 散落的碎粒：掉在檯面、地上，或黏在被打到的東西上（舊的先被取代） */
export class Crumbs {
  constructor(scene, surface) { this.surface = surface; this.k = {}; for (const k of ALL_KEYS) if (!TOPS[k].liquid) { const m = inst(k, 190); m.castShadow = false; scene.add(m); this.k[k] = { m, l: [], i: 0, skip: [0, 0] }; } }
  put(k, e) { const K = this.k[k]; if (!K) return; e.id = K.i++ % 190; e.q ||= new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)); K.l = K.l.filter(o => o.id !== e.id); K.l.push(e); K.m.count = Math.min(190, K.i); K.m.setColorAt(e.id, C.set(tint(k))); K.m.instanceColor.needsUpdate = true; }
  /** 大片的（per）隔幾份才放一片；w 分開算：0 飛出去、1 黏住 */
  thin(k, w) { const T = TOPS[k], K = this.k[k]; return !!T.per && !!K && K.skip[w]++ % T.per > 0; }
  toss(k, p, v) { if (this.thin(k, 0)) return; this.put(k, { p: p.clone(), v: v.clone(), q: TOPS[k].per ? lay(new THREE.Quaternion(), UP) : undefined }); }
  stick(k, p, parent, npc) { if (this.thin(k, 1)) return; const e = { p: p.clone(), parent, npc, still: false }; if (parent) { parent.updateWorldMatrix(true, false); e.p.applyMatrix4(parent.matrixWorld.clone().invert()); } this.put(k, e); }
  /** 離 p 不到 r 的碎粒（黏在客人身上的不算），逐一交給 f(碎粒, 位置)；drop 拿掉一粒 */
  near(p, r, f) { for (const K of Object.values(this.k)) for (const e of K.l) { if (e.npc || e.v) continue; P.copy(e.p); if (e.parent) P.applyMatrix4(e.parent.matrixWorld); if (P.distanceToSquared(p) < r * r) f(Object.assign(e, { K }), P); } }
  drop(e) { const K = e.K; K.l = K.l.filter(o => o !== e); K.m.setMatrixAt(e.id, M.makeScale(0, 0, 0)); K.m.instanceMatrix.needsUpdate = true; }
  /** 全部拿掉 */
  wipe() { for (const K of Object.values(this.k)) while (K.l.length) this.drop(Object.assign(K.l[0], { K })); }
  get count() { return Object.values(this.k).reduce((a, K) => a + K.l.length, 0); }
  update(dt) {
    for (const K of Object.values(this.k)) { let ch = false; K.l = K.l.filter(e => { if (e.still) return true; ch = true; if (e.npc && e.npc.gone) { K.m.setMatrixAt(e.id, M.makeScale(0, 0, 0)); return false; } if (e.v) { e.v.y -= 9 * dt; e.p.addScaledVector(e.v, dt); const y = this.surface(e.p); if (e.p.y < y + .003 && e.v.y < 0) { e.p.y = y + .003; e.v = null; e.still = true; } } else if (!e.parent) e.still = true; P.copy(e.p); if (e.parent) P.applyMatrix4(e.parent.matrixWorld); K.m.setMatrixAt(e.id, M.compose(P, e.q, S.setScalar(1))); return true; }); if (ch) K.m.instanceMatrix.needsUpdate = true; }
  }
}
