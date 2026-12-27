// 黑道的髮型：同一個身體和骨架，只換頭上的網格。新頭髮併進原本的網格，所以不增加材質也不增加繪圖次數
// 每種髮型只做一次，之後每位共用；形狀全部由程式產生
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z), INK = 0x1b1a22, SKULL = [0, .118, -.004, .187, .177, .172]; // 頭骨：中心 xyz、三軸半徑（頭骨座標，公尺）

/* ---------- 做形狀的小工具：c 顏色；lo＝遠景版，面數少 ---------- */
export class Pile {
  constructor(lo) { this.lo = lo; this.l = []; }
  add(g, c) { this.l.push([g, new THREE.Color(c)]); return g; }
  ball(x, y, z, rx, ry, rz, c, n = 14, tilt = 0) { const k = this.lo ? .5 : 1; return this.add(new THREE.SphereGeometry(1, Math.max(6, Math.round(n * 1.3 * k)), Math.max(4, Math.round(n * k))).scale(rx, ry, rz).rotateX(tilt).translate(x, y, z), c); }
  /** 貼著頭骨的一層：up 離頭皮多高，tilt 往後傾多少，cut 蓋到哪裡 */
  dome(up, tilt, cut, c) { const [x, y, z, rx, ry, rz] = SKULL; const n = this.lo ? 14 : 26, m = this.lo ? 7 : 13, g = new THREE.SphereGeometry(1, n, m, 0, 6.28319, 0, cut), q = g.attributes.position; for (let i = m * (n + 1); i < q.count; i++) q.setXYZ(i, q.getX(i) * .93, q.getY(i) * .93, q.getZ(i) * .93); /* 最外圈往內收，邊緣不留縫 */ return this.add(g.rotateX(-tilt).scale(rx + up, ry + up, rz + up).translate(x, y, z), c); }
  /** 沿著一串點的條子：粗細 r(0~1)，壓扁 flat */
  tube(pts, r, c, seg = 12, side = 8) {
    if (this.lo) { seg = Math.ceil(seg / 2.4); side = 5; } const C = new THREE.CatmullRomCurve3(pts), F = C.computeFrenetFrames(seg), pos = [], nor = [], ix = []; for (let i = 0; i <= seg; i++) { const t = i / seg, p = C.getPointAt(t), q = r(t); for (let j = 0; j <= side; j++) { const a = j / side * 6.28319, n = F.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(F.binormals[i], Math.sin(a)); pos.push(...p.clone().addScaledVector(n, q).toArray()); nor.push(...n.toArray()); if (i < seg && j < side) { const k = i * (side + 1) + j; ix.push(k, k + 1, k + side + 1, k + 1, k + side + 2, k + side + 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix); return this.add(g, c);
  }
}
/** 頭骨表面上的點：a 左右角（0＝正中），b 從額頭往後的角度，up 離頭皮多高 */
const on = (a, b, up = 0) => { const [x, y, z, rx, ry, rz] = SKULL; return V(x + Math.sin(a) * (rx + up), y + Math.cos(a) * Math.sin(b) * (ry + up), z + Math.cos(a) * Math.cos(b) * (rz + up)); };

/* ---------- 五種髮型；keep：原本頭上要留下的部分（band 頭帶、cap 貼著頭皮的短髮） ---------- */
export const HAIR = [
  { name: '爆炸頭', all: true },
  { name: '飛機頭', keep: ['cap'], make(p) { // 往前往上捲的大髮捲，兩側往後梳
    p.dome(.021, .75, 1.72, INK); p.ball(0, .315, -.03, .165, .075, .165, INK, 10); p.ball(0, .372, .085, .135, .082, .125, INK, 11, -.35); for (let i = -3; i <= 3; i++) { const x = i * .036, w = 1 - Math.abs(i) * .09; p.tube([V(x * .8, .27, .15), V(x, .345, .2 * w + .012), V(x * 1.05, .43, .15 * w), V(x, .44, .06), V(x * .85, .395, -.05), V(x * .8, .33, -.15)], t => .026 * Math.sin(Math.min(1, t * 1.5 + .35) * 1.5708) * (1 - t * .45), i % 2 ? 0x24232d : INK, 11); }
    for (const s of [-1, 1]) for (let j = 0; j < 3; j++) p.tube([V(s * .165, .24 - j * .045, .07 - j * .012), V(s * .194, .245 - j * .045, 0), V(s * .172, .235 - j * .045, -.09), V(s * .09, .21 - j * .04, -.165)], t => .023 * (1 - t * .4), j % 2 ? 0x24232d : INK, 9, 7); } },
  { name: '光頭刺青', bald: .95, make(p) { // 頭頂的火焰圖騰，加上山羊鬍
    const T = 0x2a5670, line = (l, r) => p.tube(l.map(([a, b]) => on(a, b, .006)), t => r * Math.sin(Math.min(1, .25 + t * 3) * 1.5708) * Math.sin(Math.min(1, .12 + (1 - t) * 2.2) * 1.5708), T, 14, 6);
    line([[0, .75], [.05, 1.05], [-.05, 1.4], [.04, 1.8], [0, 2.3]], .0085); for (const s of [-1, 1]) { line([[s * .1, .82], [s * .3, .95], [s * .33, 1.25], [s * .16, 1.42]], .0075); line([[s * .1, 1.2], [s * .42, 1.35], [s * .5, 1.7], [s * .22, 1.95]], .0075); line([[s * .5, .78], [s * .7, 1], [s * .72, 1.35], [s * .56, 1.6]], .007); line([[s * .8, .7], [s * .98, 1], [s * .95, 1.4]], .006); }
    p.ball(0, -.036, .098, .032, .034, .026, INK, 9); } },
  { name: '莫西干', bald: .7, make(p) { // 兩側剃光，中間一排尖刺
    for (let i = 0; i < 9; i++) { const b = .72 + i * .235, h = .15 - Math.abs(i - 3) * .011, a = on(0, b, -.012), n = a.clone().sub(V(...SKULL)).normalize(), e = a.clone().addScaledVector(n, h).add(V(0, .012, -.028)); p.tube([a, a.clone().lerp(e, .5).add(V(0, .004, .008)), e], t => .037 * (1 - t) ** .75 + .003, i % 2 ? 0xb3262e : 0xcf3a35, 7, 9); const o = p.l.at(-1)[0].attributes; for (const q of [o.position, o.normal]) for (let k = 0; k < q.count; k++) q.setX(k, q.getX(k) * (q === o.position ? .62 : 1.3)); }
    for (let i = 0; i < 7; i++) { const b = .8 + i * .3; p.ball(0, ...on(0, b, .004).toArray().slice(1), .034, .028, .034, 0x7d1a22, 8); } } },
  { name: '油頭後梳', keep: ['cap'], make(p) { // 一條一條往後梳平，後腦紮一小撮
    p.dome(.021, .75, 1.72, INK);
    for (let i = -5; i <= 5; i++) { const a = i * .2, up = .028; p.tube([on(a * .9, .74, .014), on(a, 1.0, up), on(a, 1.45, up + .004), on(a * .98, 1.95, up), on(a * .85, 2.5, .022), on(a * .55, 3.0, .024)], t => .0265 * Math.sin(Math.min(1, .45 + t * 4) * 1.5708) * (1 - t * .25), i % 2 ? 0x2b2a35 : INK, 12, 7); }
    p.ball(0, .13, -.205, .04, .036, .03, 0x7a1f26, 8); p.tube([V(0, .13, -.215), V(0, .115, -.262), V(0, .055, -.275), V(0, -.01, -.258)], t => .036 * Math.sin(Math.min(1, .5 + t) * 1.5708) * (1.02 - t) ** .5, INK, 9, 9); } },
];

/* ---------- 把頭上的部分換掉 ---------- */
/** 相連的三角形分成一塊一塊，回傳每一塊在頭骨座標的範圍 */
function pieces(geo, M, head) {
  const P = geo.attributes.position, J = geo.attributes.skinIndex, W = geo.attributes.skinWeight, I = geo.index, par = Int32Array.from({ length: P.count }, (_, i) => i), v = V(), f = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, key = new Map(), S = {};
  for (let i = 0; i < P.count; i++) { const k = P.getX(i) + ',' + P.getY(i) + ',' + P.getZ(i); if (key.has(k)) par[i] = key.get(k); else key.set(k, i); } for (let i = 0; i < I.count; i += 3) { par[f(I.getX(i))] = f(I.getX(i + 1)); par[f(I.getX(i + 1))] = f(I.getX(i + 2)); }
  for (let i = 0; i < P.count; i++) { const s = S[f(i)] ||= { n: 0, w: 0, box: new THREE.Box3() }; s.n++; for (let k = 0; k < 4; k++) if (J.getComponent(i, k) === head) s.w += W.getComponent(i, k); s.box.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(M)); }
  for (const k in S) { const s = S[k], d = s.box.getSize(V()); s.kind = s.w / s.n < .5 ? '' : s.box.min.y > .19 && d.y < .11 && d.x > .4 ? 'band' : d.x > .5 ? 'afro' : d.x > .35 ? 'cap' : 'curl'; } return i => S[f(i)].kind;
}
/** 留下 keep(頂點) 的三角形，接上新的形狀 add：[[形狀, 顏色]]；uv 給固定的貼圖位置 */
function graft(geo, M, head, keep, add, uv, fix) {
  const A = geo.attributes, I = geo.index, inv = M.clone().invert(), nm = new THREE.Matrix3().setFromMatrix4(inv), map = new Map(), ix = []; for (let i = 0; i < I.count; i += 3) { const t = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if (!keep(t[0])) continue; for (const j of t) { let n = map.get(j); if (n == null) map.set(j, n = map.size); ix.push(n); } }
  let n = map.size; const all = n + add.reduce((a, [g]) => a + g.attributes.position.count, 0), out = new THREE.BufferGeometry(), o = {}, v = V(); for (const k in A) { const s = A[k].itemSize, q = o[k] = k === 'skinIndex' ? new THREE.Uint16BufferAttribute(new Uint16Array(all * s), s) : new THREE.Float32BufferAttribute(new Float32Array(all * s), s); for (const [j, m] of map) for (let c = 0; c < s; c++) q.setComponent(m, c, A[k].getComponent(j, c)); out.setAttribute(k, q); }
  if (fix) for (const [j, m] of map) if (fix(v.fromBufferAttribute(A.position, j).applyMatrix4(M))) o.position.setXYZ(m, ...v.applyMatrix4(inv).toArray());
  for (const [g, c] of add) { const p = g.attributes.position, m = g.attributes.normal; for (let i = 0; i < p.count; i++) { const w = n + i; v.fromBufferAttribute(p, i); if (o.uv) o.uv.setXY(w, ...(uv || [v.x * 3 + v.z * 2, v.y * 3])); o.position.setXYZ(w, ...v.applyMatrix4(inv).toArray()); o.normal.setXYZ(w, ...v.fromBufferAttribute(m, i).applyMatrix3(nm).normalize().toArray()); if (o.color) { o.color.setXYZ(w, c.r, c.g, c.b); if (o.color.itemSize > 3) o.color.setW(w, 1); } o.skinIndex.setXYZW(w, head, 0, 0, 0); o.skinWeight.setXYZW(w, 1, 0, 0, 0); } for (let i = 0; i < g.index.count; i++) ix.push(n + g.index.getX(i)); n += p.count; g.dispose(); }
  out.setIndex(ix); return out;
}
/** 光頭：臉的邊緣原本藏在頭髮下，參差不齊；把那一圈縮進頭皮裡面，接縫才乾淨 */
const TILT = 1.1, CUT = 1.93, tuck = v => { const [x, y, z, rx, ry, rz] = SKULL, n = V((v.x - x) / rx, (v.y - y) / ry, (v.z - z) / rz), l = n.length(); if (v.y < -.05 || l < .97 || (n.y * Math.cos(TILT) - n.z * Math.sin(TILT)) / l < Math.cos(CUT) + .1) return false; n.multiplyScalar(.97 / l); v.set(x + n.x * rx, y + n.y * ry, z + n.z * rz); return true; };
const BOOK = []; // BOOK[髮型][材質名稱 + 遠近] = 換上去的網格
/** 開始玩之後在背景先做好；wait 讓每一種之間空一下，畫面才不會頓 */
export async function growHair(M, wait) {
  for (let h = 1; h < HAIR.length; h++) {
    const S = HAIR[h], B = {}; for (const [scene, lo] of [[M.scene, 0], [M.far, 1]]) if (scene) scene.traverse(s => {
      if (!s.isSkinnedMesh) return; const k = s.material.name, head = s.skeleton.bones.findIndex(b => b.name === 'head'), T = s.skeleton.boneInverses[head].clone().multiply(s.bindMatrix); if (k === (lo ? 'body' : 'clay')) { const kind = pieces(s.geometry, T, head), p = new Pile(lo); S.make(p); B[k + lo] = graft(s.geometry, T, head, i => { const q = kind(i); return !q || (S.keep || []).includes(q); }, p.l); }
      else if (k === 'skin' && S.bald) { const a = s.geometry.attributes, v = V(); let b = 0, d = 9; for (let i = 0; i < a.position.count; i++) { const q = v.fromBufferAttribute(a.position, i).applyMatrix4(T).distanceTo(V(0, .235, .13)); if (q < d) { d = q; b = i; } } const p = new Pile(lo); p.dome(.005, TILT, CUT, 0); p.l[0][1].fromBufferAttribute(a.color, b).multiplyScalar(S.bald); B[k + lo] = graft(s.geometry, T, head, () => true, p.l, [a.uv.getX(b), a.uv.getY(b)], tuck); }
    }); BOOK[h] = B; await wait();
  }
}
/** 替這位客人換上第 h 種髮型 */
export function wear(c, h) { const B = BOOK[h]; if (!B) return; for (const [l, lo] of [[c.skins, 0], [c.far, 1]]) for (const s of l) { const g = B[s.material.name + lo]; if (g) s.geometry = g; } }
/* ---------- 劫匪的黑色頭套：原本的頭髮拿掉，整顆頭包起來，只露出眼睛 ---------- */
const HOOD = {}; const EYES = { y: .1, w: .12, h: .038 }; // 露出眼睛的開口：中心高度、半寬、半高（頭骨座標）
export function growHood(M) {
  for (const [scene, lo] of [[M.scene, 0], [M.far, 1]]) if (scene) scene.traverse(s => {
    if (!s.isSkinnedMesh || s.material.name !== (lo ? 'body' : 'clay')) return; const head = s.skeleton.bones.findIndex(b => b.name === 'head'), T = s.skeleton.boneInverses[head].clone().multiply(s.bindMatrix), kind = pieces(s.geometry, T, head), p = new Pile(lo), [x, y, z, rx, ry, rz] = SKULL, up = .037, at = (a, k) => { const px = Math.cos(a) * EYES.w * k, py = EYES.y + Math.sin(a) * EYES.h * k, u = px / (rx + up), v = (py - y) / (ry + up); return V(px, py, z + (rz + up) * Math.sqrt(Math.max(0, 1 - u * u - v * v))); };
    const g = new THREE.SphereGeometry(1, lo ? 24 : 56, lo ? 16 : 40).scale(rx + up, ry + up, rz + up).translate(x, y, z), q = g.attributes.position, ix = [], hole = i => q.getZ(i) > z && (q.getX(i) / EYES.w) ** 2 + ((q.getY(i) - EYES.y) / EYES.h) ** 2 < 1.05; for (let i = 0; i < g.index.count; i += 3) { const t = [0, 1, 2].map(k => g.index.getX(i + k)); if (!t.some(hole)) ix.push(...t); } g.setIndex(ix); p.add(g, INK);
    p.tube(Array.from({ length: 17 }, (_, i) => at(i / 16 * 6.28319, 1.06)), () => lo ? .014 : .0115, 0x4b4a58, 40, 8); p.ball(0, y + ry + up + .006, z - .01, .03, .02, .03, 0x4b4a58, 8); p.ball(0, -.075, -.01, .105, .05, .1, INK, 12); HOOD[lo] = graft(s.geometry, T, head, i => !kind(i), p.l);
  });
}
export function hood(c) { for (const [l, lo] of [[c.skins, 0], [c.far, 1]]) for (const s of l) if (HOOD[lo] && s.material.name === (lo ? 'body' : 'clay')) s.geometry = HOOD[lo]; }
