// 霜淇淋：星形紋路的滑順粗條，一圈一圈往上鋪。手不動會自己繞圈堆高，手移動就跟著手走；
// 每一小段落下時就找好支撐（容器、冰球或下面那一圈），所以不會懸空、抖動，也沒有高度上限。放開時收成小尖角。
import * as THREE from 'three';
import { softMat } from './kit.js';
export const RAD = .0235, GAP = .0105;
/** 五角星形花嘴：RIB 是凹溝深度（0＝圓條、.6＝很深）；TWIST 是稜線的扭轉（1＝花嘴不轉、條子每繞一圈自然轉一圈） */
export const RIB = .5, TWIST = 1, LOBE = 5;
const ridge = a => Math.sqrt(Math.cos(a * LOBE / 2) ** 2 + .03) / 1.0149; // 1＝稜的頂端，圓潤；接近 0＝凹溝
export const starR = a => 1.1 - RIB * (1 - ridge(a));
const RING = 35, LAY = .0285, FLAT = .88, SEG = 240, CELL = .03, SETTLE = .4, FREE = 14, TAIL = 14, TAU = Math.PI * 2;
const cl = (v, a, b) => Math.min(b, Math.max(a, v)), sm = t => { t = cl(t, 0, 1); return t * t * (3 - 2 * t); };
const CW = [], SW = []; for (let k = 0; k < RING; k++) { CW.push(Math.cos(k / RING * TAU)); SW.push(Math.sin(k / RING * TAU)); }
let IDX; const index = () => { if (!IDX) { IDX = new Uint16Array(SEG * RING * 6); let c = 0; for (let i = 0; i < SEG; i++) for (let k = 0; k < RING; k++) { const e = (k + 1) % RING, a = i * RING + k, b = i * RING + e; IDX[c++] = a; IDX[c++] = a + RING; IDX[c++] = b; IDX[c++] = b; IDX[c++] = a + RING; IDX[c++] = b + RING; } } return IDX; };

export class Soft {
  /** sup：{kind:'bowl',y,r}（y 為開口高度）或 {kind:'ball',y,r}（y 為球心高度）；座標都相對於整疊的底部 */
  constructor(sup, bend) {
    Object.assign(this, { sup, n: 0, x: [], y: [], z: [], r: [], age: [], tw: [], sx: [], sy: [], sz: [], chunks: [], map: new Map(), lost: [], pen: false, on: false, emit: 0, fall: 0, cut: 0, tail: -1, tailAt: -1, done: 0, tx: 0, tz: 0, cx: 0, cz: 0, vc: 0, dx: 1, dz: 0, off: false, N: [0, 0, 0] }); this.top = sup.y + (sup.kind === 'ball' ? sup.r : 0);
    const m = this.mat = softMat().clone(); m.onBeforeCompile = s => { s.uniforms.uBend = bend; s.vertexShader = 'uniform vec3 uBend;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat bq=max(0.,transformed.y)/uBend.z;transformed.xz+=uBend.xy*bq*bq;'); }; m.customProgramCacheKey = () => 'soft'; // bend：整疊搖晃時的彎曲（x、z 偏移與總高）
    this.mesh = new THREE.Group(); this.free = this.add(FREE + 1); this.free.o.visible = false;
  }
  add(rows) { const g = new THREE.BufferGeometry(), mk = () => { const b = new THREE.BufferAttribute(new Float32Array(rows * RING * 3), 3); b.setUsage(THREE.DynamicDrawUsage); return b; }, p = mk(), n = mk(), c = mk(); g.setAttribute('position', p); g.setAttribute('normal', n); g.setAttribute('color', c); g.setIndex(new THREE.BufferAttribute(index(), 1)); g.setDrawRange(0, 0); const o = new THREE.Mesh(g, this.mat); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; this.mesh.add(o); return { o, g, p, n, c }; }
  get count() { return this.n; }
  get equivR() { return Math.cbrt(this.n * GAP * RAD * RAD * .75); }
  /** 開始擠；接在上次的尾端，剛才收的尖角會被壓進去 */
  start() { if (this.tail >= 0) this.finish(); this.on = this.pen = this.wait = true; this.fall = 0; this.cut = 1; }
  /** 放開：把還在空中的那段收成尖角 */
  stop() { if (this.on && this.n > 5 && this.tailAt < 0) { this.tail = 0; this.tailAt = this.n; } this.on = this.pen = false; }
  finish() { while (this.tail >= 0) this.tip(); }
  key(x, z) { return Math.floor(x / CELL) * 4096 + Math.floor(z / CELL); }
  /** 這個位置下面撐得住的高度；skip 是最近幾段（自己這一圈）不算 */
  support(x, z, skip) {
    const s = this.sup, h = Math.hypot(x, z), end = this.n - skip; let y = s.kind === 'ball' ? (h < s.r * .92 ? s.y + Math.sqrt(s.r * s.r - h * h) + RAD * .5 : -9) : h < s.r - .004 ? s.y - .013 + RAD * .55 : h < s.r + .012 ? s.y + RAD * .5 : -9;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = this.map.get(this.key(x + a * CELL, z + b * CELL)); if (l) for (let q = l.length - 1, c = 0; q >= 0 && c < 40; q--) { const i = l[q]; if (i >= end) continue; c++; const d = Math.hypot(this.x[i] - x, this.z[i] - z); if (d < RAD * 1.32) y = Math.max(y, this.y[i] + LAY * Math.sqrt(1 - (d / RAD / 1.76) ** 2)); } } return y;
  }
  put(x, y, z, r) { const i = this.n++; this.x[i] = x; this.y[i] = y; this.z[i] = z; this.r[i] = r; this.age[i] = 0; { const p = this.tw[i - 1] ?? 0, a = Math.atan2(this.dz, this.dx); this.tw[i] = i ? p + Math.atan2(Math.sin(a - p), Math.cos(a - p)) : a; } if (this.tail < 0) { const k = this.key(x, z), l = this.map.get(k); l ? l.push(i) : this.map.set(k, [i]); } const t = y + RAD * FLAT * Math.min(1, r); if (t > this.top) { this.top = t; this.tx = x; this.tz = z; } }
  /** 收尾的尖角被壓掉 */
  untip() { this.n = this.tailAt; this.tailAt = -1; this.sent = Math.min(this.sent || 0, this.n); this.done = Math.min(this.done, this.n - 1); this.top = -9; for (let i = Math.max(0, this.n - 60); i < this.n; i++) if (this.y[i] + RAD * FLAT > this.top) { this.top = this.y[i] + RAD * FLAT; this.tx = this.x[i]; this.tz = this.z[i]; } }
  /** 目前高度該繞多大圈：底下寬、越高越窄 */
  coil() { const s = this.sup, ball = s.kind === 'ball', c0 = ball ? cl(s.r * .5, .014, .036) : cl(s.r - RAD * .8, .013, .04), h = this.n ? this.y[this.n - 1] - (ball ? s.y + s.r : s.y) : 0, g = this.n * GAP; return (c0 + (Math.min(c0, .0145) - c0) * sm(h / .125)) * Math.min(1, .7 + g / .08) * (1 - .6 * cl(this.vc / .12, 0, 1)) + .0016 * Math.sin(g * 9) * sm(h / .2); }
  /** 往前鋪一小段 */
  step(nx, nz, mx, mz) {
    if (this.tailAt >= 0) this.untip(); const i = this.n - 1; if (i < 0) { let y = this.support(nx, nz, 0); if (y < -8) { this.off = true; this.lost.push([nx, this.sup.y - .11, nz]); return; } this.off = false; this.put(nx, y, nz, .45); return; }
    if (this.support(nx, nz, 0) < -8 && Math.hypot(nx - this.x[i], nz - this.z[i]) > .05) { this.off = true; this.lost.push([nx, this.sup.y - .11, nz]); return; } this.off = false; // 手移到外面：掉到檯面
    const c = this.coil(), px = this.x[i], pz = this.z[i], rx = px - nx, rz = pz - nz, d = Math.hypot(rx, rz), ux = d > 1e-4 ? rx / d : this.dz, uz = d > 1e-4 ? rz / d : -this.dx, k = cl((c - d) / Math.max(.008, c * .6), -1.6, 1.6); let hx = -uz + ux * k + mx / GAP, hz = ux + uz * k + mz / GAP, l = Math.hypot(hx, hz) || 1; const w = i < 3 ? 1 : .55; hx = this.dx * (1 - w) + hx / l * w; hz = this.dz * (1 - w) + hz / l * w; l = Math.hypot(hx, hz) || 1; hx /= l; hz /= l;
    const skip = Math.max(4, Math.round(TAU * Math.max(c, .012) / GAP * .7)), py = this.y[i]; let x = px + hx * GAP * .96, z = pz + hz * GAP * .96, y = this.support(x, z, skip); if (y < py - LAY * 1.3) { const ax = nx * .5 + this.tx * .5, az = nz * .5 + this.tz * .5; for (let q = .15; q <= 1.01 && y < py - LAY * 1.3; q += .17) { const e = Math.hypot(ax - x, az - z) || 1, s = Math.min(e, GAP * 1.4); x += (ax - x) / e * s * q; z += (az - z) / e * s * q; y = this.support(x, z, skip); } } // 邊緣外沒有支撐：往裡面靠
    const dy = y < py - LAY * 1.3 ? 0 : cl(y - py, -GAP * .5, GAP * .5); this.dx = hx; this.dz = hz; this.put(x, py + dy, z, i < 5 ? .5 + i * .12 : 1);
  }
  /** 收尾：圈縮小、變細、往上翹 */
  tip() {
    const u = (this.tail + 1) / TAIL, i = this.n - 1, h = Math.atan2(this.dz, this.dx), w = Math.atan2(this.cz - this.z[i], this.cx - this.x[i]), d = Math.hypot(this.cx - this.x[i], this.cz - this.z[i]), e = Math.atan2(Math.sin(w - h), Math.cos(w - h)), t = h + cl(e, -.36, .36) * Math.min(1, d / .006) * (.5 + .5 * u); this.dx = Math.cos(t); this.dz = Math.sin(t);
    const s = GAP * (.8 - .62 * u), y = this.y[i] + GAP * (.08 + .68 * u); this.put(this.x[i] + this.dx * s, y, this.z[i] + this.dz * s, Math.max(.05, Math.pow(1 - u * .985, .85))); if (++this.tail >= TAIL) this.tail = -1;
  }
  /** nx、ny、nz：出料口（整疊的座標） */
  update(dt, nx, ny, nz, speed = .33) {
    if (!(dt > 0) || (!this.on && this.tail < 0 && this.done >= this.n && this.cut <= 0)) return; const N = this.N;
    if (this.on) {
      N[0] = nx; N[1] = ny; N[2] = nz; /* 手差一點點沒對準時，還是繞著容器正中央 */ if (this.wait) { const d = Math.hypot(nx, nz), k = d > 1e-5 ? Math.max(0, d - .016) / d : 0; this.cx = nx * k; this.cz = nz * k; this.vc = 0; } { const d = Math.hypot(nx, nz), k = d > 1e-5 ? Math.max(0, d - .016) / d : 0; nx *= k; nz *= k; } const ox = this.cx, oz = this.cz, f = 1 - Math.exp(-14 * dt); this.cx += (nx - ox) * f; this.cz += (nz - oz) * f; const mv = Math.hypot(this.cx - ox, this.cz - oz); this.vc += (mv / dt - this.vc) * (1 - Math.exp(-8 * dt)); 
      const i = this.n - 1, low = this.off ? this.sup.y - .11 : i < 0 ? Math.max(this.support(nx, nz, 0), this.sup.y - .11) : this.y[this.tailAt >= 0 ? this.tailAt - 1 : i], gap = ny - low; if (this.fall < gap) this.fall += .6 * dt; if (this.fall >= gap && this.pen) { this.fall = gap; this.wait = false; this.emit += speed * dt; const c = Math.floor(this.emit / GAP); for (let q = 0; q < c; q++) { this.emit -= GAP; this.step(this.cx, this.cz, (this.cx - ox) / c, (this.cz - oz) / c); } }
    } else { if (this.cut > 0) this.cut = Math.max(0, this.cut - dt / .16); if (this.tail >= 0) { this.emit += .7 * dt; while (this.emit >= GAP && this.tail >= 0) { this.emit -= GAP; this.tip(); } } }
    for (let i = this.done; i < this.n; i++) this.age[i] += dt; this.draw(); this.stream();
  }
  /** 畫一圈截面：P 位置、T 方向；sd 是側向 */
  ring(m, row, px, py, pz, tx, ty, tz, sd, rad, flat, tw, ao = 1, kx = 0, kz = 0) {
    let l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; let d = sd[0] * tx + sd[1] * ty + sd[2] * tz, ax = sd[0] - tx * d, ay = sd[1] - ty * d, az = sd[2] - tz * d; const h = Math.hypot(tx, tz); if (h > .25) { const w = Math.min(1, (h - .25) * 2), ex = -tz / h, ez = tx / h, s = ax * ex + az * ez < 0 ? -1 : 1; ax += (ex * s - ax) * w; ay *= 1 - w; az += (ez * s - az) * w; d = ax * tx + ay * ty + az * tz; ax -= tx * d; ay -= ty * d; az -= tz * d; } l = Math.hypot(ax, ay, az); if (l < 1e-4) { ax = 1; ay = 0; az = 0; l = 1; } ax /= l; ay /= l; az /= l; sd[0] = ax; sd[1] = ay; sd[2] = az; const bx = ay * tz - az * ty, by = az * tx - ax * tz, bz = ax * ty - ay * tx, kap = ax * kx + az * kz, lim = .95 / Math.max(1e-3, Math.abs(kap)), fill = sm((RAD * 2.6 - lim) / RAD) * Math.min(1, rad / RAD), up = by < 0 ? -1 : 1, P = m.p.array, Q = m.n.array, C = m.c.array;
    for (let k = 0; k < RING; k++) { const c = CW[k], s = SW[k], a = k / RING * TAU + tw, w0 = ridge(a), f = 1.1 - RIB * (1 - w0), g = (starR(a - .02) - starR(a + .02)) / .04 / f, X0 = c * f * rad * 1.05, X = X0 * kap <= 0 ? X0 : Math.sign(X0) * (Math.min(Math.abs(X0), lim) + (lim - Math.min(Math.abs(X0), lim)) * c * c * fill), /* 小圈的內側往圓心填滿，不留洞也不互相穿過 */ Y = s * f * rad * flat, v = (row * RING + k) * 3; P[v] = px + ax * X + bx * Y; P[v + 1] = py + ay * X + by * Y; P[v + 2] = pz + az * X + bz * Y; let n1 = (c - s * g) / 1.05, n2 = (s + c * g) / flat; const e = Math.hypot(n1, n2); n1 /= e; n2 /= e; Q[v] = ax * n1 + bx * n2; Q[v + 1] = ay * n1 + by * n2; Q[v + 2] = az * n1 + bz * n2;
      const w = s * up, o = Math.min(1, .95 * (1 - w0) ** 1.3 + ao * (w < 0 ? .95 * sm((-w - .05) / .6) : .3 * sm((w - .5) / .5))) * Math.min(1, .35 + .65 * rad / RAD); C[v] = 1 - .4 * o; C[v + 1] = 1 - .47 * o; C[v + 2] = 1 - .57 * o; }
  }
  draw() {
    const { x, y, z, r, age, n } = this; if (!n) return; const a = Math.max(0, Math.min(this.done, n) - 3), sd = a ? [this.sx[a - 1], this.sy[a - 1], this.sz[a - 1]] : [0, 0, 1], yy = i => y[i] + .0035 * (1 - sm(age[i] / SETTLE)); let c0 = 1e9;
    for (let i = a; i < n; i++) {
      const p = Math.max(0, i - 1), q = Math.min(n - 1, i + 1), P = Math.max(0, i - 2), R = Math.min(n - 1, i + 2), l1 = Math.hypot(x[i] - x[P], z[i] - z[P]) || 1, l2 = Math.hypot(x[R] - x[i], z[R] - z[i]) || 1, KX = ((x[R] - x[i]) / l2 - (x[i] - x[P]) / l1) * 2 / (l1 + l2), KZ = ((z[R] - z[i]) / l2 - (z[i] - z[P]) / l1) * 2 / (l1 + l2), b = (x[p] + 2 * x[i] + x[q]) / 4, c = (yy(p) + 2 * yy(i) + yy(q)) / 4, d = (z[p] + 2 * z[i] + z[q]) / 4, fl = 1 - (1 - FLAT) * sm(age[i] / SETTLE); for (const k of i % SEG === 0 && i ? [i / SEG - 1, i / SEG] : [Math.floor(i / SEG)]) { while (this.chunks.length <= k) this.chunks.push(this.add(SEG + 1)); const e = sd.slice(); this.ring(this.chunks[k], i - k * SEG, b, c, d, x[q] - x[p], yy(q) - yy(p), z[q] - z[p], e, RAD * r[i] * (i ? 1 : .3), fl, this.tw[i] * TWIST, 1, KX, KZ); if (k === Math.floor(i / SEG)) { sd[0] = e[0]; sd[1] = e[1]; sd[2] = e[2]; } c0 = Math.min(c0, k); } this.sx[i] = sd[0]; this.sy[i] = sd[1]; this.sz[i] = sd[2];
    }
    for (let k = c0; k < this.chunks.length; k++) { const m = this.chunks[k], rows = cl(n - k * SEG, 0, SEG + 1), s = Math.max(0, a - k * SEG); m.g.setDrawRange(0, Math.max(0, rows - 1) * RING * 6); if (rows > s) for (const t of [m.p, m.n, m.c]) { const o = t.updateRanges[0], lo = o ? Math.min(o.start, s * RING * 3) : s * RING * 3; t.clearUpdateRanges(); t.addUpdateRange(lo, rows * RING * 3 - lo); t.needsUpdate = true; } }
    while (this.done < n && age[this.done] > SETTLE) this.done++;
  }
  /** 出料口到落點之間、還在空中的那段 */
  stream() {
    const m = this.free, [X, Y, Z] = this.N, live = this.on || this.cut > 0; m.o.visible = live; if (!live) return; const i = this.n - 1, end = this.on || i < 0 ? 1 : this.r[i], land = i >= 0 && !this.off && (this.fall >= Y - this.y[i] - .002 || !this.on), H = land ? [this.x[i], this.y[i], this.z[i]] : [X, Y - Math.max(.004, this.fall), Z], a = land ? .014 : 0, sd = [this.sx[i] ?? 0, this.sy[i] ?? 0, this.sz[i] ?? 1], A = [H[0] + this.dx * a, H[1] + (land ? .008 : (Y - H[1]) * .3), H[2] + this.dz * a], B = [X, Y - (Y - H[1]) * .45, Z], top = this.on ? 1 : this.cut;
    for (let q = 0; q <= FREE; q++) { const t = q / FREE * top, u = 1 - t, f = j => u * u * u * H[j] + 3 * u * u * t * A[j] + 3 * u * t * t * B[j] + t * t * t * [X, Y, Z][j], g = j => u * u * (A[j] - H[j]) + 2 * u * t * (B[j] - A[j]) + t * t * ([X, Y, Z][j] - B[j]); let r = (.96 - .06 * t) * (end + (1 - end) * t * .5); if (!land) r *= Math.min(1, .25 + q * .3); if (!this.on) r *= Math.pow(1 - q / FREE, .7) * (.35 + .65 * this.cut) + .02; this.ring(m, q, f(0), f(1), f(2), g(0), g(1), g(2), sd, RAD * r, 1 - .1 * u, (this.tw[i] ?? 0) * TWIST, .25 * u); }
    m.g.setDrawRange(0, FREE * RING * 6); m.p.needsUpdate = m.n.needsUpdate = m.c.needsUpdate = true;
  }
  /** 上面要放東西：把收尾的尖角壓平，東西才會坐在寬的地方 */
  press() { this.freeze(); if (this.tailAt >= 0) { this.untip(); this.draw(); } return this.top; }
  /** 不含尖角的頂端高度（配料灑在這裡） */
  get body() { if (this.tailAt < 0) return this.top; let t = -9; for (let i = Math.max(0, this.tailAt - 60); i < this.tailAt; i++) t = Math.max(t, this.y[i] + RAD * FLAT); return t; }
  /** 立刻定型（疊上別的東西、交給客人或砸出前） */
  freeze() { if (this.on) this.stop(); this.finish(); this.cut = 0; this.free.o.visible = false; if (this.done < this.n) { for (let i = this.done; i < this.n; i++) this.age[i] = 9; this.draw(); } }
  /** 頂端附近露在外面的表面點（給配料黏） */
  surface(down = .09) {
    const o = [], L = [], N0 = this.tailAt >= 0 ? this.tailAt : this.n, top = this.body; for (let i = 0; i < N0; i++) if (this.y[i] > top - down - RAD) L.push(i);
    for (const i of L) { const m = this.chunks[Math.floor(i / SEG)], P = m.p.array, N = m.n.array; for (let k = 0; k < RING; k++) { const v = ((i % SEG) * RING + k) * 3, y = P[v + 1], ny = N[v + 1]; if (y < top - down || ny < -.1) continue; const x = P[v] + N[v] * .004, h = y + ny * .004, z = P[v + 2] + N[v + 2] * .004; if (!L.some(j => Math.abs(j - i) > 3 && (this.x[j] - x) ** 2 + ((this.y[j] - h) / FLAT) ** 2 + (this.z[j] - z) ** 2 < (RAD * this.r[j]) ** 2)) o.push([P[v], y, P[v + 2], N[v], ny, N[v + 2]]); } } return o;
  }
  /* ---- 多人：把算好的點傳給別人，別人照著鋪，不重算 ---- */
  /** 目前可以送到第幾點：收尾的尖角還沒收完時先不送 */
  get ready() { return this.tail >= 0 ? this.tailAt : this.n; }
  /** 從第 from 點打包到 to；每點 8 位元組，base64 */
  dump(from, to = this.ready) {
    const v = new DataView(new ArrayBuffer((to - from) * 8)); for (let i = from, o = 0; i < to; i++, o += 8) { v.setInt16(o, cl(Math.round(this.x[i] * 2e4), -32767, 32767)); v.setInt16(o + 2, cl(Math.round(this.z[i] * 2e4), -32767, 32767)); v.setUint16(o + 4, cl(Math.round(this.y[i] * 1e4) + 2000, 0, 65535)); v.setUint8(o + 6, cl(Math.round(this.r[i] * 200), 0, 255)); v.setUint8(o + 7, Math.round(this.tw[i] / TAU * 256) & 255); }
    let s = ''; const b = new Uint8Array(v.buffer); for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s);
  }
  /** 從第 from 點接上收到的點；from 比現在少＝從那裡覆蓋。格式不對回傳 false */
  feed(from, str, tail = -1, old = false) {
    let b; try { b = atob(str); } catch { return false; } const N = b.length / 8; if (!Number.isInteger(N) || !Number.isInteger(from) || from > this.n || from < Math.max(0, this.n - TAIL * 2)) return false; if (tail !== -1 && (!Number.isInteger(tail) || tail < 1 || tail > from + N)) return false;
    if (from < this.n) { this.tailAt = from; this.untip(); } const v = new DataView(new Uint8Array([...b].map(c => c.charCodeAt(0))).buffer); this.tail = -1; this.tailAt = -1;
    for (let i = 0, o = 0; i < N; i++, o += 8) { const x = v.getInt16(o) / 2e4, z = v.getInt16(o + 2) / 2e4, y = (v.getUint16(o + 4) - 2000) / 1e4, k = this.n; if (k) { const dx = x - this.x[k - 1], dz = z - this.z[k - 1], l = Math.hypot(dx, dz); if (l > 1e-5) { this.dx = dx / l; this.dz = dz / l; } } if (tail >= 0 && k >= tail) this.tail = 0; this.put(x, y, z, v.getUint8(o + 6) / 200); this.tw[k] = v.getUint8(o + 7) / 256 * TAU; if (old) this.age[k] = 9; }
    this.tail = -1; this.tailAt = tail; this.sent = this.n; if (this.n) { this.cx = this.x[this.n - 1]; this.cz = this.z[this.n - 1]; } this.draw(); return true;
  }
  /** 別人擠的：只有新鋪的那段慢慢壓平 */
  settle(dt) { if (this.done >= this.n) return; for (let i = this.done; i < this.n; i++) this.age[i] += dt; this.draw(); }
  dispose() { this.mesh.children.forEach(o => o.geometry.dispose()); this.mat.dispose(); }
}
/** 做好的一小份（點單圖、奶昔杯裡用）：回傳外形與高度 */
export function swirl(sec = 2.5, r = .05) { const s = new Soft({ kind: 'bowl', y: 0, r }, { value: new THREE.Vector3(0, 0, 1) }), N = Math.round(sec * 60); s.start(); for (let i = 0; i < N; i++) s.update(1 / 60, 0, s.top + .05, 0); s.freeze(); const g = s.chunks[0].g; s.free.g.dispose(); s.mat.dispose(); return { g, h: s.top }; }
/** 砸散後的一小截（半徑約 1、躺在 z＝0 的面上） */
export function chunk() {
  const s = new Soft({ kind: 'bowl', y: 0, r: 1 }, { value: new THREE.Vector3(0, 0, 1) }), N = 13; for (let i = 0; i < N; i++) { const a = i / (N - 1) * 2.4 - 1.2; s.put(Math.cos(a) * .055 - .035, .006 + .003 * Math.sin(i), Math.sin(a) * .055, i ? (i < N - 1 ? Math.min(1, .75 + i * .1, .75 + (N - 1 - i) * .12) : .1) : .4); } s.age.fill(9); s.draw();
  const m = s.chunks[0], g = m.g.clone().scale(16, 16, 16).rotateX(Math.PI / 2); s.free.g.dispose(); s.mat.dispose(); return g;
}
/** 花嘴：金屬圈中間是五角星形的孔 */
export function nozzleTip() {
  const s = new THREE.Shape().absarc(0, 0, .036, 0, TAU), h = new THREE.Path(), pts = []; for (let i = 0; i < 60; i++) { const a = -i / 60 * TAU, r = RAD * .9 * starR(a); pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)); } h.setFromPoints(pts); h.closePath(); s.holes.push(h);
  const g = new THREE.ExtrudeGeometry(s, { depth: .02, bevelEnabled: true, bevelSize: .002, bevelThickness: .002, bevelSegments: 2, curveSegments: 40 }).rotateX(Math.PI / 2), hole = new THREE.ShapeGeometry(new THREE.Shape(pts.slice().reverse())).rotateX(Math.PI / 2); hole.translate(0, -.003, 0); return { g, hole };
}
