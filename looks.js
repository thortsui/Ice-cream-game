// 一般客人的打扮：同一位客人換髮型、髮色、衣服顏色、眼鏡、帽子和體型
// 只換網格（頂點色、頭上的形狀），材質和骨架照舊，所以不增加繪圖次數、不用下載、不用重新編譯；同一種打扮大家共用一份
// 穿哪一套由客人編號算出來，編號本來就會同步，所以多人時每個人看到的都一樣
import * as THREE from 'three';
import { models } from './kit.js';
import { Pile } from './hair.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), D = Math.PI / 180, TAU = Math.PI * 2, up = V(0, 1, 0);

/* ---------- 頭的方向：素材的頭各有一點歪。[左右轉, 上下, 側傾（度）, 中心 x, 頭髮半寬, 頭頂高] ---------- */
const HEAD = [[-7.6, -4.8, -5.9, -.018, .207, .372], [13.3, -1.4, -5.5, -.019, .205, .35], [9, .1, 10, .03, .221, .368], [-9.6, -.1, 9, .027, .213, .379], [-16.3, -5.1, -8.2, -.026, .226, .387], [32.4, 18, .2, 0, .197, .335], [12.3, 7.4, 9.2, 0, .192, .36], [-1.3, 7.4, -6.2, 0, .203, .32]];
/** 頭的座標（x 左右、y 上、z 臉的前方，眼睛在 y＝.11）→ 頭骨座標 */
const frame = i => { const [a, b, c, x] = HEAD[i], m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(b * D, a * D, c * D, 'YXZ')); return m.multiply(new THREE.Matrix4().makeTranslation(x, 0, 0)); };

/* ---------- 原本的顏色分區：名稱 → [原色（可以好幾個）, 最低, 最高（頭骨座標的高度）]；沒寫在打扮裡的就保留原色 ---------- */
const ZONE = [
  { den: ['8eb6d7', -1, 0], top: ['f5ecd7', -.6, 0], boot: ['ded2be', -1.3, -.93], trim: ['c46000', -1.3, 0], belt: ['65402a', -.6, -.3] },
  { shirt: ['fffbeb', -.62, 0], scarf: ['82bace', -.36, 0], shorts: ['5a8db0', -.9, -.4], shoe: ['c74f40', -1.2, -.85] },
  { coat: ['e6a800', -1.1, 0], top: ['f3e6c8', -.7, 0], bag: ['865673', -.7, 0], jeans: ['7082a1', -1.05, -.4], shoe: ['f0e6d0', -1.2, -.88] },
  { coat: ['a4bd90 97a588 7d8a6c', -.75, 0], top: ['fffbee', -.7, 0], pants: ['8a5a32', -1.05, -.45], shoe: ['f6f2e8', -1.2, -.95], lace: ['e68878', -1.2, -.95] },
  { teal: ['00a4a4', -1.05, 0], coral: ['f06a50', -.95, 0], gold: ['fbba00', -.95, 0], plum: ['9253a5', -1.05, 0], ink: ['221c22', -1.05, 0], shoe: ['edb93b', -1.2, -.96] },
  { shirt: ['faf5e5', -.55, 0], pants: ['5c6983', -1.05, -.36], strap: ['a8493d', -.5, 0] },
  { shirt: ['fffbeb', -.7, 0], trim: ['e07818', -.75, 0], pants: ['3b4d72', -1.1, -.4], shoe: ['f5f1e5', -1.3, -1.02] },
  { vest: ['89ce9a', -.45, .1], shirt: ['fffcec', -.45, .1], pants: ['c89a30', -.82, -.38] },
];

/* ---------- 頭上的形狀：p 收集形狀；h＝{ rx, rz, top, cy } 頭髮外緣；c 顏色 ---------- */
const CY = .165, tip = (g, t) => g.translate(0, -CY, 0).rotateX(-t).translate(0, CY, 0);
/** 繞著頭一圈（或一段）的形狀：shape(a) 回傳封閉的斷面 [[離頭多遠, 高度]…]；a＝0 是正前方 */
function band(p, h, shape, c, a0 = 0, a1 = TAU, n = 32) {
  if (p.lo) n = Math.ceil(n / 2); const full = a1 - a0 > 6.28, P = [], I = [], m = shape(a0).length, N = full ? n : n + 1; for (let i = 0; i < N; i++) { const a = a0 + (a1 - a0) * i / n, s = Math.sin(a), k = Math.cos(a); for (const [o, y] of shape(a)) { const q = Math.sqrt(Math.max(.05, 1 - (Math.max(0, y - CY) / (h.top - CY)) ** 2)); P.push(s * (h.rx * q + o), y, k * (h.rz * q + o) - .008); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const A = i * m + j, B = i * m + (j + 1) % m, C = (i + 1) % N * m + j, E = (i + 1) % N * m + (j + 1) % m; I.push(A, C, B, B, C, E); } if (!full) for (let j = 1; j < m - 1; j++) { I.push(0, j, j + 1); const z = n * m; I.push(z, z + j + 1, z + j); }
  let vol = 0; const q = i => V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); for (let i = 0; i < I.length; i += 3) vol += q(I[i]).dot(q(I[i + 1]).cross(q(I[i + 2]))); if (vol < 0) I.reverse(); // 斷面不管哪個方向寫，面都朝外
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return p.add(g, c);
}
/** 帽身：蓋住頭頂，往下到 y＝e */
function crown(p, h, e, c, o = .012, t = .2, tall = 0) { const ry = h.top - CY + o + tall, cut = Math.acos(Math.max(-1, (e - CY) / ry)), n = p.lo ? 16 : 28, m = p.lo ? 7 : 12, g = new THREE.SphereGeometry(1, n, m, 0, TAU, 0, cut), q = g.attributes.position; for (let i = m * (n + 1); i < q.count; i++) q.setXYZ(i, q.getX(i) * .95, q.getY(i), q.getZ(i) * .95); return p.add(tip(g.scale(h.rx + o, ry, h.rz + o).translate(0, CY, -.008), t), c); }
const oval = (o, y, w, k, n = 8) => Array.from({ length: n }, (_, i) => { const a = -i / n * TAU; return [o + Math.cos(a) * w, y + Math.sin(a) * k]; }), sm = x => x * x * (3 - 2 * x), end = (t, a = .3) => Math.sin(Math.min(1, a + t * 3) * 1.5708) * Math.sin(Math.min(1, a + (1 - t) * 3) * 1.5708);
/** 帽子蓋住的頭髮壓進帽子裡：[往後傾, 帽緣高度] */
const HATS = { cap: [.2, .25], beanie: [.24, .24], bucket: [.24, .25], straw: [.27, .25], beret: [.26, .255], flat: [.16, .245] };
const K = {
  /** 棒球帽 */
  cap(p, h, c, c2 = c) { crown(p, h, .245, c); tip(band(p, h, a => { const w = Math.cos(a / 1.15 * 1.5708), e = .012 + .125 * Math.max(0, w) ** .55, y = .252 - a * a * .018; return [[-.012, y + .006], [e * .55, y - .001], [e, y - .021], [e, y - .031], [e * .55, y - .013], [-.012, y - .008]]; }, c2, -1.15, 1.15, 22), .2); p.ball(0, h.top + .012, -.048, .017, .011, .017, c2, 6); },
  /** 毛線帽：反摺的邊、毛球 */
  beanie(p, h, c, c2) { crown(p, h, .235, c, .016, .24, .012); tip(band(p, h, () => oval(.017, .25, .018, .031), c2), .24); p.ball(0, h.top + .052, -.06, .043, .041, .043, c2, 10); },
  /** 漁夫帽 */
  bucket(p, h, c, c2) { crown(p, h, .25, c, .014, .24); tip(band(p, h, () => [[-.01, .262], [.035, .238], [.072, .2], [.07, .192], [.032, .226], [-.01, .248]], c), .24); tip(band(p, h, () => oval(.013, .266, .007, .014), c2), .24); },
  /** 寬邊草帽 */
  straw(p, h, c, c2) { crown(p, h, .25, c, .014, .27); tip(band(p, h, a => { const y = Math.cos(a * 2) * .008; return [[-.01, .262], [.07, .256 + y], [.125, .242 + y], [.128, .234 + y], [.07, .245 + y], [-.01, .25]]; }, c), .27); tip(band(p, h, () => oval(.014, .278, .007, .018), c2), .27); },
  /** 貝雷帽 */
  beret(p, h, c, c2 = c) { p.add(tip(new THREE.SphereGeometry(1, p.lo ? 14 : 26, p.lo ? 8 : 14).scale(h.rx * 1.12, .078, h.rz * 1.1).rotateZ(-.12).translate(.018, h.top - .06, -.006), .26), c); tip(band(p, h, () => oval(.006, .272, .011, .02), c2), .26); p.ball(.02, h.top + .018, -.03, .01, .018, .01, c, 6); },
  /** 鴨舌帽（扁的） */
  flat(p, h, c) { p.add(tip(new THREE.SphereGeometry(1, p.lo ? 14 : 26, p.lo ? 8 : 14).scale(h.rx * 1.08, h.top - .222, h.rz * 1.14).translate(0, .252, .006), .16), c); tip(band(p, h, a => { const e = .02 + .062 * Math.max(0, Math.cos(a / 1.0 * 1.5708)) ** .6, y = .25 - a * a * .02; return [[-.02, y + .008], [e, y - .012], [e, y - .024], [-.02, y - .01]]; }, c, -1, 1, 18), .16); },
  /** 髮箍，w 是離頭多遠；bow 蝴蝶結 */
  hoop(p, h, c, bow, w = .004) { const r = h.rx + w, t = h.top + w - CY; p.tube(Array.from({ length: 9 }, (_, i) => { const a = (i / 8 - .5) * 3.3; return V(Math.sin(a) * r, CY + Math.cos(a) * t, .045 + Math.cos(a) * .015); }), () => .0135, c, 26, 8); if (bow) { const a = .55, x = Math.sin(a) * r, y = CY + Math.cos(a) * t + .014; for (const s of [-1, 1]) p.ball(x + s * .033, y - s * .018, .062, .034, .025, .016, bow, 9); p.ball(x, y, .068, .014, .014, .014, bow, 7); } },
  /** 頭上兩顆丸子 */
  buns(p, h, c, tie, r = .068, x = .125) { for (const s of [-1, 1]) { const y = CY + (h.top - CY) * Math.sqrt(1 - (x / h.rx) ** 2) + r * .55; p.ball(s * x * 1.12, y, -.02, r, r * .94, r, c, 12); p.ball(s * x, y - r * .72, -.02, r * .6, r * .22, r * .6, tie, 8); } },
  topbun(p, h, c, tie, r = .072) { p.ball(0, h.top + r * .62, -.055, r, r * .86, r, c, 12); p.ball(0, h.top + .002, -.05, r * .66, r * .24, r * .66, tie, 8); },
  /** 腦後的馬尾 */
  tail(p, h, c, tie, y = .27) { const z = -h.rz - .012; p.ball(0, y, z + .012, .034, .034, .026, tie, 8); p.tube([V(0, y, z), V(0, y + .012, z - .062), V(.008, y - .09, z - .092), V(.012, y - .21, z - .07), V(.004, y - .315, z - .03)], t => .058 * end(t, .42) * (1.05 - t * .45), c, 14, 9); },
  /** 兩邊的馬尾；long 多長 */
  pig(p, h, c, tie, y = .15, long = .22) { for (const s of [-1, 1]) { const x = h.rx + .004; p.ball(s * x, y, -.035, .026, .03, .03, tie, 8); p.tube([V(s * x, y, -.035), V(s * (x + .052), y + .006, -.035), V(s * (x + .074), y - long * .4, -.03), V(s * (x + .05), y - long, -.02)], t => .049 * end(t, .42) * (1.05 - t * .4), c, 12, 9); } },
  /** 兩條辮子，垂在前面 */
  braid(p, h, c, tie) { for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) p.ball(s * (h.rx - .002 + Math.sin(i * .5) * .014), .07 - i * .042, .045 + i * .008, .034 - i * .0012, .031, .034 - i * .0012, c, 8, i % 2 ? .4 : -.4); p.ball(s * (h.rx + .006), -.185, .092, .02, .013, .02, tie, 6); p.ball(s * (h.rx + .006), -.213, .094, .021, .024, .021, c, 7); } },
  /** 披在背後的長髮 */
  long(p, h, c, to = -.12) { band(p, h, a => { const e = Math.min(1, (1.75 - Math.abs(a - Math.PI)) / .8), w = .006 + .024 * sm(Math.max(0, e)), y = to + (1 - e) * .05; return [[-.02, .25], [w * .4, .2], [w * .75, .08], [w * .5, y + .07], [w - .024, y + .015], [-.03, y], [-.06, y + .02], [-.05, .05]]; }, c, Math.PI - 1.75, Math.PI + 1.75, 30); },
  /** 一顆一顆的捲髮；e 前面到多低 */
  curls(p, h, c, e = .27, r = .044) { const L = p.lo ? 26 : 46; for (let i = 0; i < L; i++) { const y = 1 - (i + .5) / L * 1.15, q = Math.sqrt(1 - y * y), a = i * 2.39996, x = Math.sin(a) * q, z = Math.cos(a) * q, Y = CY + y * (h.top - CY); if (z > .1 && Y < e || z > -.35 && Y < .15) continue; p.ball(x * h.rx, Y, z * h.rz - .008, r, r, r, c, p.lo ? 5 : 7); } },
  /** 往上抓的短髮 */
  spike(p, h, c) { for (let i = 0; i < 17; i++) { const r = Math.sqrt((i + .5) / 17) * .8, a = i * 2.39996, x = Math.sin(a) * r, z = Math.cos(a) * r, y = CY + (h.top - CY) * Math.sqrt(1 - r * r), b = V(x * h.rx, y - .012, z * h.rz), d = V(x * .8, 1, z * .55 + .42).normalize(); p.tube([b, b.clone().addScaledVector(d, .04), b.clone().addScaledVector(d, .085).add(V(0, .004, .008))], t => .036 * (1 - t) ** .7 + .003, c, 6, 7); } },
  /** 往旁邊梳的瀏海 */
  sweep(p, h, c) { for (let i = 0; i < 6; i++) { const z = .15 - i * .052, k = Math.sqrt(1 - (z / h.rz / 1.08) ** 2), t = CY + (h.top - CY) * k; p.tube([V(-.1 * k, t - .03, z), V(-.03, t + .012, z + .012), V(.08 * k, t - .006, z + .014), V(h.rx * k * .92, CY + .06 * k, z * .92)], q => .036 * end(q, .4), c, 10, 7); } },
  /** 禿頭補上的短髮 */
  crop(p, h, c) { crown(p, h, .262, c, .008, .3); },
  /** 眼鏡：k 0 圓的、1 方的 */
  specs(p, h, c, k = 0, r = .05) { const e = p.lo ? .5 : 1; for (const s of [-1, 1]) { const g = new THREE.TorusGeometry(r, .0062, p.lo ? 4 : 7, k ? 4 : Math.round(26 * e)); if (k) g.rotateZ(Math.PI / 4).scale(1.12, .86, 1); p.add(g.rotateY(s * .3).translate(s * .068, .108, .191), c); p.tube([V(s * .115, .116, .176), V(s * .165, .118, .128), V(s * .196, .12, .03)], () => .0055, c, 8, 5); } p.tube([V(-.02, .114, .204), V(0, .12, .209), V(.02, .114, .204)], () => .0055, c, 5, 5); },
  /** 八字鬍 */
  stache(p, h, c, z = .188) { for (const s of [-1, 1]) p.tube([V(s * .002, .05, z + .006), V(s * .03, .052, z), V(s * .062, .036, z - .016), V(s * .078, .044, z - .028)], t => .0145 * (1 - t) ** .5 + .002, c, 9, 7); },
};

/* ---------- 每位客人另外四套打扮。c 衣服換成什麼、hair 髮色、s 高矮、w 胖瘦、cut 拿掉原本頭頂那些小撮、on 頭上加什麼（H＝髮色） ---------- */
const H = 'hair';
export const LOOKS = [
  [ // 丹寧裙女士
    { c: { den: 0xd98a86, top: 0xfff3e0, boot: 0x7a4a34 }, hair: 0x6e3d22, s: .97, on: [['hoop', 0xf3d9a0, 0xf3d9a0, .078]] },
    { c: { den: 0xe0a63a, top: 0x3f6f73, boot: 0xe9dcc4 }, hair: 0x2b1d1c, cut: true, s: 1.02, on: [['buns', H, 0xd9654e, .088, .118]] },
    { c: { den: 0x5c8a66, top: 0xf6e7c8, boot: 0x4a3a34 }, hair: 0x3a2420, cut: true, w: .1, s: .99, on: [['braid', H, 0xf0b840], ['hoop', 0xf0b840]] },
    { c: { den: 0x7b6aa6, top: 0xffe9d6, boot: 0xd8c7b0 }, hair: 0x33211f, cut: true, s: 1.03, on: [['curls', H], ['specs', 0xe8b64a]] },
  ],
  [ // 白汗衫大叔
    { c: { shirt: 0xd9694f, scarf: 0xf4e4c0, shorts: 0x6b5a48, shoe: 0x3f3a3a }, hair: 0x4a3a30, cut: true, w: .08, on: [['cap', 0x2f6fa8, 0xf4e8d0]] },
    { c: { shirt: 0x6fa08a, scarf: 0xf0c35a, shorts: 0x3f4d66, shoe: 0x7d5236 }, hair: 0x3a2d28, cut: true, s: 1.04, w: -.05, on: [['crop', H], ['sweep', H], ['stache', H]] },
    { c: { shirt: 0xe8bf58, scarf: 0xb9503f, shorts: 0x8a7550, shoe: 0x4c5a6e }, hair: 0x9b958e, cut: true, s: .97, w: .12, on: [['bucket', 0xe9dcbc, 0x5d8a6a]] },
    { c: { shirt: 0x7e93b8, scarf: 0xf2ece0, shorts: 0xb58a5a, shoe: 0x6a4030 }, hair: 0x5b5654, cut: true, on: [['flat', 0x6a5648], ['specs', 0x2f2b2e, 1]] },
  ],
  [ // 黃外套媽媽
    { c: { coat: 0xc9566a, top: 0xf7ecdc, bag: 0x4a5f8a, jeans: 0xd8c4a0, shoe: 0xf4ead8 }, hair: 0x2a2024, cut: true, s: .98, on: [['tail', H, 0xf2c14e]] },
    { c: { coat: 0x4f8f8c, top: 0xf9e3c4, bag: 0xb4553c, jeans: 0x5a4a44, shoe: 0xe9dcc4 }, hair: 0x9a5a32, cut: true, s: 1.03, w: -.05, on: [['long', H], ['specs', 0x4a332c]] },
    { c: { coat: 0x8f7bb5, top: 0xfff0e4, bag: 0xd9a03e, jeans: 0x4d5f86, shoe: 0xf2e6ea }, hair: 0x5a3426, cut: true, w: .1, on: [['beret', 0xb9483c]] },
    { c: { coat: 0xe6dcc6, top: 0x5d86ad, bag: 0x8a5a36, jeans: 0x3c4356, shoe: 0xd9785a }, hair: 0xb98548, cut: true, s: .96, on: [['pig', H, 0x5d86ad, .12, .17]] },
  ],
  [ // 綠外套青年
    { c: { coat: 0x3f6ea3, top: 0xf6edda, pants: 0xcbb48a, lace: 0x3f6ea3 }, hair: 0x2a2526, s: 1.05, on: [['beanie', 0xe0a53a, 0xf2e3c4]] },
    { c: { coat: 0xd8764a, top: 0xfff2dc, pants: 0x4a5670, lace: 0xf0c35a }, hair: 0xb0703a, on: [['curls', H, .285, .042]] },
    { c: { coat: 0xe7c25c, top: 0x6b4f8f, pants: 0x5e6b58, lace: 0x6b4f8f }, hair: 0x4b2f2a, s: .97, w: -.05, on: [['topbun', H, 0xd8564a], ['long', H, -.06]] },
    { c: { coat: 0x8c4a56, top: 0xeadfca, pants: 0x3f4450, lace: 0xe9b0a0 }, hair: 0xc99a56, s: 1.02, w: .09, on: [['cap', 0x5f8f6c, 0xf2ead6]] },
  ],
  [ // 銀髮奶奶
    { c: { teal: 0x4a78a8, coral: 0x86aacb, gold: 0xf0e2c2, plum: 0x3a5480, shoe: 0xc98a4a }, hair: 0xd9d6d8, s: .96, on: [['topbun', H, 0x3a5480, .064]] },
    { c: { teal: 0xe39a86, coral: 0xc9566a, gold: 0xf6dcc0, plum: 0x9a4660, ink: 0x4a3440, shoe: 0xe6b8a4 }, hair: 0xb98a5a, w: .1, on: [['straw', 0xe8c98a, 0xc9566a]] },
    { c: { teal: 0x6f9a6a, coral: 0xb7c98a, gold: 0xf2e6c4, plum: 0x4c7050, ink: 0x3c3a34, shoe: 0x8a5e3a }, hair: 0xefece6, s: .98, w: .06, on: [['curls', H, .28, .045]] },
    { c: { teal: 0xc9a04a, coral: 0xe2c072, gold: 0xf4e7cc, plum: 0x8c5a34, ink: 0x2e2a34, shoe: 0x6a4030 }, hair: 0x7a6a70, s: 1.03, on: [['beret', 0x7b5a96]] },
  ],
  [ // 吊帶褲爺爺
    { c: { shirt: 0x7fa6c9, pants: 0x8a6d4c, strap: 0x3b4a68 }, hair: 0xe6e2da, cut: true, w: .1, on: [['flat', 0x7a6448]] },
    { c: { shirt: 0xe3b95c, pants: 0x4f6a58, strap: 0x6a3f2e }, hair: 0xa39b94, cut: true, s: 1.03, on: [['crop', H], ['stache', H, .182]] },
    { c: { shirt: 0xd98274, pants: 0x4a4f63, strap: 0xf0e4cc }, hair: 0xf0ece4, cut: true, s: .97, w: .07, on: [['straw', 0xe6cf98, 0x3f6ea3], ['stache', H, .182]] },
    { c: { shirt: 0xa9c29a, pants: 0xb89a6c, strap: 0x5a4034 }, hair: 0x77706c, cut: true, s: .99, w: -.04, on: [['beanie', 0x9c4a42, 0xe9dcc4]] },
  ],
  [ // 白上衣男生
    { c: { shirt: 0x6fb0c9, trim: 0xf4ead2, pants: 0xc2a677, shoe: 0xf4efe2 }, hair: 0x6e4428, s: .95, on: [['curls', H, .29, .042]] },
    { c: { shirt: 0xe2b348, trim: 0x3c5f8c, pants: 0x4b4f5c, shoe: 0xe9e2d2 }, hair: 0x1f1c22, s: 1.02, on: [['spike', H], ['specs', 0x2b2b33]] },
    { c: { shirt: 0xc75a4c, trim: 0xf4e4c4, pants: 0x3f5578, shoe: 0xf2e8d6 }, hair: 0x33262a, w: .1, s: .98, on: [['cap', 0xf0e4c8, 0xc75a4c]] },
    { c: { shirt: 0x7fae7a, trim: 0xf6f0dc, pants: 0x6a4e3a, shoe: 0xd8cfc0 }, hair: 0xb5793c, s: .93, on: [['sweep', H]] },
  ],
  [ // 紅眼鏡女孩
    { c: { vest: 0xe58fa4, shirt: 0xfff4ea, pants: 0x6b7fb0 }, hair: 0x2e2226, on: [['buns', H, 0xe5607c, .06]] },
    { c: { vest: 0x5f93c4, shirt: 0xfff2d4, pants: 0xe2d2b0 }, hair: 0xd9a452, s: 1.06, on: [['pig', H, 0x5f93c4]] },
    { c: { vest: 0xf0bd4c, shirt: 0xf7efe2, pants: 0x5f8a72 }, hair: 0x4a2c22, s: .96, on: [['beanie', 0x5f8a72, 0xf7e3b0]] },
    { c: { vest: 0xa58acb, shirt: 0xffeede, pants: 0xb8655a }, hair: 0x9c4a2a, s: 1.02, w: .08, on: [['hoop', 0xf4dc9a, 0xf4dc9a]] },
  ],
];
export const STYLES = LOOKS[0].length + 1;
/** 這個編號的客人穿第幾套（0＝原本的樣子） */
export const styleOf = (id, kind) => id ? (Math.imul(id * 8 + kind + 1, 0x9E3779B1) >>> 11) % STYLES : 0;
export const sizeOf = (kind, st) => st ? LOOKS[kind][st - 1].s || 1 : 1;

/* ---------- 做出來 ---------- */
const lum = c => .2126 * c.r + .7152 * c.g + .0722 * c.b, col = new THREE.Color(), v = V(), FATTY = { hips: 1, spine: 1, chest: .5, upperLegL: .45, upperLegR: .45 }, name = b => b.name.replace(/\./g, '');
const bone = (s, n) => s.skeleton.bones.findIndex(b => name(b) === n), headM = (s, h) => s.skeleton.boneInverses[h].clone().multiply(s.bindMatrix);
/** 每個頂點屬於哪一區，還有它比那一區的亮處暗多少（只看原本的模型，做一次） */
const MAPS = new WeakMap();
function zones(s, i, lo) {
  const old = MAPS.get(s.geometry); if (old) return old; const A = s.geometry.attributes, P = A.position, C = A.color, n = P.count, m = s.material.name, h = bone(s, 'head'), T = headM(s, h), key = [H, ...Object.keys(ZONE[i])], Z = Object.entries(ZONE[i]).flatMap(([k, [x, a, b]]) => x.split(' ').map(x => { const c = new THREE.Color('#' + x), t = c.r + c.g + c.b; return { n: key.indexOf(k) + 1, a, b, r: c.r / t, g: c.g / t, l: lum(c) }; })), id = new Uint8Array(n), f = new Float32Array(n), all = key.map(() => []), W = A.skinWeight, J = A.skinIndex, fur = m === 'fur';
  for (let q = 0; q < n; q++) {
    let w = 0; for (let k = 0; k < 4; k++) if (J.getComponent(q, k) === h) w += W.getComponent(q, k); col.setRGB(C.getX(q), C.getY(q), C.getZ(q)); const t = col.r + col.g + col.b + 1e-6, l = lum(col), y = v.fromBufferAttribute(P, q).applyMatrix4(T).y; let b = 0;
    if (fur || lo && w > .5 && hairy(i, col, t, l)) b = 1; else if (w <= .5 || i === 7 && y < .05 && !fur && w < .8) { let d = .16; for (const z of Z) { if (y < z.a || y > z.b) continue; const e = Math.hypot(col.r / t - z.r, col.g / t - z.g) + Math.max(0, l / z.l - 1.15) * .4; if (e < d) { d = e; b = z.n; } } }
    id[q] = b; f[q] = l; if (b) all[b - 1].push(l);
  }
  const top = all.map(a => { a.sort((x, y) => x - y); return a[Math.floor(a.length * .82)] || 1; }); const r = { id, f, top, key }; MAPS.set(s.geometry, r); return r;
}
/** 遠景版頭髮和耳環、眼鏡、髮夾在同一個網格，用原本的髮色分 */
const HAIRS = ['2e1c1c', '453832', '4b352e', '705140', 'e8e8ea', 'dfdcd6', '2a2222', '945c35'].map(x => { const c = new THREE.Color('#' + x), t = c.r + c.g + c.b; return [c.r / t, c.g / t, lum(c)]; });
const hairy = (i, c, t, l) => l < .004 || Math.hypot(c.r / t - HAIRS[i][0], c.g / t - HAIRS[i][1]) < .13 && l < HAIRS[i][2] * 4;
/** 相連的三角形分成一塊一塊，留下最大的那塊頭髮（貼著頭皮的），其他小撮拿掉 */
function mainHair(g, z) {
  const P = g.attributes.position, I = g.index, n = P.count, par = Int32Array.from({ length: n }, (_, i) => i), at = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, key = new Map(), N = {}; for (let i = 0; i < n; i++) { const k = P.getX(i) + ',' + P.getY(i) + ',' + P.getZ(i); if (key.has(k)) par[at(i)] = at(key.get(k)); else key.set(k, i); } for (let i = 0; i < I.count; i += 3) { par[at(I.getX(i))] = at(I.getX(i + 1)); par[at(I.getX(i + 1))] = at(I.getX(i + 2)); }
  const box = {}; for (let i = 0; i < n; i++) if (z.id[i] === 1) { const b = box[at(i)] ||= [new THREE.Box3(), 0]; b[0].expandByPoint(v.fromBufferAttribute(P, i)); b[1]++; } let best = null, m = 0; for (const k in box) { const q = box[k][0].getSize(v), a = q.x * q.y * q.z; if (a > m) { m = a; best = +k; } } return i => z.id[i] !== 1 || at(i) === best;
}
/** 每個 yield 是可以讓出畫面的地方。做一個網格：換色，需要時加上頭上的形狀、改胖瘦 */
function* tailor(s, i, L, lo, scene) {
  const G = s.geometry, m = s.material.name, A = G.attributes, hairMesh = m === (lo ? 'body' : 'fur'), skin = m === 'skin', out = new THREE.BufferGeometry(), pin = skin && i === 2 && L.cut; /* 媽媽的髮簪和臉同一個網格，拿掉髮髻時一起收進頭裡 */ if (skin && !L.w && !pin) return null; let z = null, color = A.color;
  if (!skin && A.color) { if (!MAPS.has(G)) { zones(s, i, lo); yield; } z = zones(s, i, lo); const n = A.color.count, k = A.color.itemSize, q = new Uint8Array(n * k), to = z.key.map(x => x === H ? L.hair != null && new THREE.Color(L.hair) : L.c[x] != null && new THREE.Color(L.c[x])); let hit = false; for (let j = 0; j < n; j++) { const b = z.id[j], t = b && to[b - 1]; if (t) { hit = true; const f = Math.min(1.25, Math.max(.2, z.f[j] / z.top[b - 1])); col.copy(t).multiplyScalar(f); } else col.setRGB(A.color.getX(j), A.color.getY(j), A.color.getZ(j)); q[j * k] = Math.min(255, col.r * 255 + .5); q[j * k + 1] = Math.min(255, col.g * 255 + .5); q[j * k + 2] = Math.min(255, col.b * 255 + .5); if (k > 3) q[j * k + 3] = 255; } if (hit) color = new THREE.BufferAttribute(q, k, true); else if (!L.w && !hairMesh) return null; yield; }
  for (const k in A) out.setAttribute(k, k === 'color' ? color : A[k]); out.setIndex(G.index);
  if (pin || L.w && !hairMesh || L.w && lo) { const P = A.position, R = new Float32Array(P.count * 3), hb = bone(s, 'hips'), B = s.skeleton.bones[hb], M = B.matrixWorld.clone().multiply(headM(s, hb)), I = M.clone().invert(), c = V().setFromMatrixPosition(B.matrixWorld), F = s.skeleton.bones.map(b => FATTY[name(b)] || 0), J = A.skinIndex, W = A.skinWeight, T = pin && headM(s, bone(s, 'head')), U = pin && T.clone().invert(); for (let j = 0; j < P.count; j++) { let k = 0; for (let q = 0; q < 4; q++) k += F[J.getComponent(j, q)] * W.getComponent(j, q); v.fromBufferAttribute(P, j); if (pin) { v.applyMatrix4(T); if (v.y > .24 && v.z < -.09) v.set(v.x * .75, .14 + (v.y - .14) * .7, v.z * .7); v.applyMatrix4(U); } if (L.w && k > .01) { v.applyMatrix4(M); v.x = c.x + (v.x - c.x) * (1 + k * L.w); v.z = c.z + (v.z - c.z) * (1 + k * L.w * 1.2); v.applyMatrix4(I); } v.toArray(R, j * 3); } out.setAttribute('position', new THREE.BufferAttribute(R, 3)); }
  if (!hairMesh || !L.on && !L.cut) return out; yield;
  const p = new Pile(lo), [, , , , rx, top] = HEAD[i], h = { rx, rz: rx * .97, top }; if (lo && !i && L.cut) crown(p, { rx: .193, rz: .189, top: .35 }, .135, L.hair, 0, .62); /* 遠景版的爆炸頭裡面沒有貼頭皮的那層，補上 */ for (const [k, ...a] of L.on || []) { const n = p.l.length; K[k](p, h, ...a.map(x => x === H ? L.hair : x)); for (let q = n; q < p.l.length; q++) p.l[q][2] = a[0] === H && !p.l[q][1].equals(col.set(a[1] ?? -1)); yield; } const keep = L.cut ? mainHair(G, z) : null; yield; return yield* stitch(out, keep, squash(L, h, z), p.l, headM(s, bone(s, 'head')).invert().multiply(frame(i)), bone(s, 'head'));
}
/** 帽子裡的頭髮不能穿出來：超過帽身的往裡縮 */
function squash(L, h, z) {
  const k = (L.on || []).map(q => HATS[q[0]]).find(Boolean); if (!k) return null; const [t, e] = k, c = Math.cos(t), s = Math.sin(t);
  return (i, p) => { if (z.id[i] !== 1) return false; let y = p.y - CY, w = p.z; const Y = y * c - w * s, Z = y * s + w * c; if (Y + CY < e) return false; const l = Math.hypot(p.x / h.rx, Y / (h.top - CY), (Z + .008) / h.rz), m = .94 / l; if (m >= 1) return false; const a = Y * m, b = (Z + .008) * m - .008; p.set(p.x * m, a * c + b * s + CY, -a * s + b * c); return true; };
}
/** 接上新的形狀；keep 是要留下的頂點，fix 改原本頂點的位置 */
function* stitch(g, keep, fix, add, M, head) {
  const A = g.attributes, I = g.index, ix = [], map = new Map(); for (let i = 0; i < I.count; i += 3) { const t = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if (keep && !keep(t[0])) continue; for (const j of t) { let n = map.get(j); if (n == null) map.set(j, n = map.size); ix.push(n); } }
  let n = map.size; const all = n + add.reduce((a, [q]) => a + q.attributes.position.count, 0), out = new THREE.BufferGeometry(), o = {}, N = new THREE.Matrix3().getNormalMatrix(M); for (const k in A) { const s = A[k].itemSize, raw = k === 'skinIndex' || k === 'skinWeight' || k === 'color', q = o[k] = raw ? new THREE.BufferAttribute(new A[k].array.constructor(all * s), s, A[k].normalized) : new THREE.BufferAttribute(new Float32Array(all * s), s); for (const [j, m] of map) for (let c = 0; c < s; c++) q.setComponent(m, c, A[k].getComponent(j, c)); out.setAttribute(k, q); }
  yield; if (fix) { const inv = M.clone().invert(); for (const [j, m] of map) if (fix(j, v.fromBufferAttribute(A.position, j).applyMatrix4(inv))) o.position.setXYZ(m, ...v.applyMatrix4(M).toArray()); }
  yield; for (const [q, c, hair] of add) { const P = q.attributes.position, R = q.attributes.normal; for (let i = 0; i < P.count; i++) { const w = n + i; v.fromBufferAttribute(P, i); if (o.uv) o.uv.setXY(w, ...(hair ? [v.x * 3 + v.z * 2, v.y * 3] : [.5, .5])); o.position.setXYZ(w, ...v.applyMatrix4(M).toArray()); o.normal.setXYZ(w, ...v.fromBufferAttribute(R, i).applyMatrix3(N).normalize().toArray()); o.color.setXYZ(w, c.r, c.g, c.b); if (o.color.itemSize > 3) o.color.setW(w, 1); o.skinIndex.setXYZW(w, head, 0, 0, 0); o.skinWeight.setXYZW(w, 1, 0, 0, 0); } for (let i = 0; i < q.index.count; i++) ix.push(n + q.index.getX(i)); n += P.count; q.dispose(); yield; }
  out.setIndex(ix); return out;
}
const BOOK = {}; // BOOK[客人 * 10 + 第幾套] = { 材質名＋遠近: 網格 }
function* sew(i, st, M) {
  const B = {}, L = LOOKS[i][st - 1]; for (const [scene, lo] of [[M.scene, 0], [M.far, 1]]) if (scene) { scene.updateMatrixWorld(true); const l = []; scene.traverse(s => { if (s.isSkinnedMesh) l.push(s); }); for (const s of l) { const g = yield* tailor(s, i, L, lo, scene); if (g) B[s.material.name + lo] = g; yield; } } BOOK[i * 10 + st] ||= B;
}
/** 背景先做好全部打扮，每做一小塊就讓一下畫面 */
export async function sewAll(wait) { let t = performance.now(); for (let st = 1; st < STYLES; st++) for (let i = 0; i < LOOKS.length; i++) { const M = models['cust_0' + (i + 1)]; if (!M || BOOK[i * 10 + st]) continue; for (const _ of sew(i, st, M)) if (performance.now() - t > 3) { await wait(); t = performance.now(); } } }
/** 替這位客人換上；背景還沒做到這一套就現在做 */
export function dressUp(c, i, st, M) { if (!st || !LOOKS[i]) return; if (!BOOK[i * 10 + st]) for (const _ of sew(i, st, M)); const B = BOOK[i * 10 + st]; for (const [l, lo] of [[c.skins, 0], [c.far, 1]]) for (const s of l) { const g = B[s.material.name + lo]; if (g) s.geometry = g; } }
export const ready = () => Object.keys(BOOK).length;
