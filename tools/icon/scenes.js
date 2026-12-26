// 主畫面圖示：三球甜筒。沿用遊戲的口味顏色與黏土材質，造型改用高解析，另外打光。window.shot(邊長, 放大倍率) 回傳 PNG
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { V, setSeed, rnd, rr, mesh, iceMat } from '../../kit.js';
import { TOPS } from '../../toppings.js';

const PX = 2048, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(PX, PX); r.shadowMap.enabled = true; r.shadowMap.type = THREE.VSMShadowMap; r.toneMapping = THREE.NeutralToneMapping; document.body.append(r.domElement);
const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), .05).texture, R = .06;
const BALLS = [['choc', -.05, .236, .006, 1], ['milk', .052, .233, .014, 2.4], ['straw', .001, .318, .012, 4]].map(([f, x, y, z, s]) => ({ f, s, p: V(x, y, z) }));

function stage() {
  const s = new THREE.Scene(), c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), q = g.createRadialGradient(470, 430, 40, 512, 512, 740); q.addColorStop(0, '#fff3d2'); q.addColorStop(.55, '#fcdc9c'); q.addColorStop(1, '#f0b45e'); g.fillStyle = q; g.fillRect(0, 0, 1024, 1024); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; s.background = t; s.environment = env; s.environmentIntensity = .7;
  const key = new THREE.DirectionalLight(0xfff8ee, 2.3); key.position.set(-1.5, 2.5, 3.4); key.target.position.set(0, .22, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 14; key.shadow.blurSamples = 25; key.shadow.normalBias = .003; key.shadow.bias = -.0006; const k = key.shadow.camera; k.left = k.bottom = -.34; k.right = k.top = .34; k.near = 3; k.far = 6; s.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xffe2b8, 1.7); rim.position.set(1.6, 1.3, -1.2); s.add(rim, new THREE.HemisphereLight(0xffffff, 0xf2c98a, .75)); const w = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ color: 0x9a5a17, opacity: .3 })); w.position.z = -.1; w.receiveShadow = true; s.add(w); return s;
}
/** 冰球表面：下緣有挖出來的裙邊，整體微微不平 */
const bump = (x, y, z, s) => { const a = Math.atan2(z, x), sk = Math.exp(-(((y + .55) / .2) ** 2)) * (.085 + .055 * Math.sin(a * 7 + s) + .03 * Math.sin(a * 13 + s * 2)); return 1 + sk + .02 * Math.sin(x * 9 + s) * Math.sin(y * 8 + s) * Math.sin(z * 9) + .009 * Math.sin(y * 24 + a * 2 + s); };
function ball(b) { const g = new THREE.SphereGeometry(1, 160, 110), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = bump(x, y, z, b.s) * R; p.setXYZ(i, x * k, y * k, z * k); } g.rotateY(0); g.computeVertexNormals(); const o = mesh(g, b.f === 'milk' ? Object.assign(iceMat('milk').clone(), { color: new THREE.Color(0xfff8e8) }) : iceMat(b.f)); o.position.copy(b.p); return o; }
/** 甜筒：立體的菱形格紋，凸線較亮、凹處較深 */
function cone() {
  const H = .172, NA = 420, NR = 300, P = [], C = [], ix = [], lo = new THREE.Color(0xb8722c), hi = new THREE.Color(0xf0b660), c = new THREE.Color();
  for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) { const v = j / NR, a = i / NA * Math.PI * 2, u = i / NA * 9, w = v * 4.6, line = t => { const d = Math.abs(t - Math.round(t)); return Math.exp(-((d / .085) ** 2)); }, l = Math.max(line(u + w), line(u - w)) * (v > .93 ? 0 : 1), rim = v > .9 ? Math.sin(Math.min(1, (v - .9) / .1) * Math.PI) ** .6 : 0, q = (.0075 + (.0575 - .0075) * v) * Math.min(1, Math.sqrt(v * 22 + .02)) + l * .0032 + rim * .0042; P.push(Math.cos(a) * q, v * H, Math.sin(a) * q); c.copy(lo).lerp(hi, Math.max(l, rim * .8)); C.push(c.r, c.g, c.b); }
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(ix); g.computeVertexNormals(); const o = mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: THREE.DoubleSide })); o.position.y = .036; return o;
}
/** 果醬：頂上厚厚一層，往前流下幾道圓頭 */
const DRIP = [[-1.22, .6, .3], [-.6, .3, .25], [.0, .78, .27], [.62, .42, .25], [1.22, .66, .29], [2.1, .5, .22], [3.0, .4, .2], [-2.2, .5, .22]];
const jamEnd = a => .98 + DRIP.reduce((s, [c, l, w]) => { const x = Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c))) / w; return s + l * (x < 1 ? (1 - x ** 3.2) ** .75 * .86 : 0) + l * .14 * Math.exp(-x * x * .9); }, 0);
function jam(b) {
  const NA = 1200, NR = 380, P = [], ix = [], rim = []; for (let i = 0; i < 3000; i++) { const a = i / 3000 * Math.PI * 2, e = jamEnd(a); rim.push(Math.sin(a) * e, Math.cos(a) * e); } /* 每一點到果醬邊緣的真實距離，決定厚度 */ for (let i = 0; i <= NA; i++) { const a = i / NA * Math.PI * 2, e = jamEnd(a); for (let j = 0; j <= NR; j++) { const k = j / NR, t = k * 2.1, n = V(Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t)), X = Math.sin(a) * t, Y = Math.cos(a) * t, d = (() => { let m = 9; for (let q = 0; q < rim.length; q += 2) m = Math.min(m, (rim[q] - X) ** 2 + (rim[q + 1] - Y) ** 2); return Math.sqrt(m) * R; })(), edge = Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - d / .0105) ** 2)), bead = 1 + .3 * Math.max(0, Math.min(1, (t - .9) * 2)); n.multiplyScalar(R * (1.0 + .02) + .0068 * edge * bead - .002 * (1 - edge)); if (t > e) n.setLength(R * 1.02 - .002 - d * 1.2); /* 邊緣外沉到冰球裡，輪廓才平滑 */ P.push(n.x, n.y, n.z); } }
  for (let i = 0; i < NA; i++) for (let j = 0; j < NR; j++) { const p = i * (NR + 1) + j, q = p + NR + 1; ix.push(p, p + 1, q, q, p + 1, q + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals(); const o = mesh(g, new THREE.MeshPhysicalMaterial({ color: 0xb30a1e, envMapIntensity: .75, roughness: .2, clearcoat: .8, clearcoatRoughness: .12, side: THREE.DoubleSide })); o.position.copy(b.p); o.receiveShadow = false; return o;
}
/** 彩虹米：只放在看得到的地方，彼此不重疊，相鄰的顏色不同 */
function sprinkles(group, eye) {
  const g = new THREE.CapsuleGeometry(.0031, .0105, 8, 16), cols = TOPS.rainbow.colors, put = [];
  for (const [b, n] of [[BALLS[0], 15], [BALLS[1], 15], [BALLS[2], 15]]) for (let i = 0, t = 0; i < n && t < 4000; t++) {
    const d = V(rr(-1, 1), rr(-.45, 1), rr(-.1, 1)).normalize(), p = b.p.clone().addScaledVector(d, R * bump(d.x, d.y, d.z, b.s) + .0012), top = b === BALLS[2]; if (d.dot(eye) < .12 || put.some(q => q.p.distanceTo(p) < .0205)) continue; if (BALLS.some(o => o !== b && o.p.distanceTo(p) < R * 1.16)) continue; const a = Math.atan2(d.x, d.z), th = Math.acos(d.y); if (top) { const e = jamEnd(a); if (Math.abs(th - e) < .2 || (th > e && jamEnd(a + .22) > th) || (th > e && jamEnd(a - .22) > th)) continue; if (th < e) p.addScaledVector(d, .0076); }
    const near = put.filter(q => q.p.distanceTo(p) < .036).map(q => q.c), l = cols.filter(c => { const k = new THREE.Color(c); return !near.includes(c) && !(top && k.r > .5 && k.g < .3); /* 草莓球上不放紅色 */ }), c = (l.length ? l : cols)[Math.floor(rnd() * (l.length || cols.length))], o = mesh(g, new THREE.MeshStandardMaterial({ color: c, roughness: .35 })); o.position.copy(p); o.quaternion.setFromUnitVectors(V(0, 1, 0), V(rr(-1, 1), rr(-1, 1), rr(-1, 1)).projectOnPlane(d).normalize()); group.add(o); put.push({ p, c }); i++;
  }
}
let full; window.shot = (size, zoom = 1) => {
  if (!full) draw(); let src = r.domElement; for (let w = PX / 2; ; w = Math.max(size, w / 2)) { const k = document.createElement('canvas'); k.width = k.height = w; const q = k.getContext('2d', { alpha: false }); q.imageSmoothingQuality = 'high'; const z = src === r.domElement ? PX / zoom : src.width, o = (src.width - z) / 2; q.drawImage(src, o, o, z, z, 0, 0, w, w); src = k; if (w <= size) break; } return src.toDataURL('image/png');
};
function draw() {
  full = true;   setSeed(21); const s = stage(), g = new THREE.Group(), c = new THREE.PerspectiveCamera(24.4, 1, .05, 30); c.position.set(0, .29, 1.02); c.lookAt(-.0225, .2125, 0); g.add(cone(), ...BALLS.map(ball), jam(BALLS[2])); sprinkles(g, V(0, .12, 1).normalize()); g.rotation.z = .1; g.position.y = -.002; s.add(g); s.updateMatrixWorld(true); r.render(s, c); r.render(s, c);
}
window.ready = true;
