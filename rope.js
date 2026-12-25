// 霜淇淋物理：粒子鏈（重力、黏性、堆疊），接觸約 2.2 秒後定型。
// 同時模擬最多 1,000 個粒子；較低且已定型的部分會轉成靜態網格，所以可以一直往上擠。
import * as THREE from 'three';
import { rnd, iceMat } from './kit.js';
export const MAXP = 1000, RAD = .0205, GAP = .0105, SET = 2.2;
const RING = 12, IPP = RING * 6, MIND = RAD * 1.5, CELL = MIND, G = -7, DT = 1 / 100, BAKE = 600;
const key = (x, y, z) => (Math.floor(x / CELL) + 512) * 1048576 + (Math.floor(y / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512;

export class Soft {
  /** sup：{kind:'bowl',y,r} 或 {kind:'ball',y,r}（y 為球心高度）；座標都相對於整疊的底部 */
  constructor(sup, bend) {
    const cap = MAXP; Object.assign(this, { sup, n: 0, first: 0, total: 0, serial: 0, acc: 0, emit: 0, t: 0, tx: 0, tz: 0, lost: [], pen: false, newSeg: true, dropped: 0 }); this.top = sup.y + (sup.kind === 'ball' ? sup.r : 0);
    this.x = new Float32Array(cap * 3); this.o = new Float32Array(cap * 3); this.nr = new Float32Array(cap * 3); this.age = new Float32Array(cap); this.brk = new Uint8Array(cap); this.on = new Uint8Array(cap); this.sm = new Float32Array(cap * 3); this.life = new Float32Array(cap); this.id = new Int32Array(cap); this.hash = new Map();
    const g = new THREE.BufferGeometry(), dyn = (a, n) => { const b = new THREE.BufferAttribute(a, n); b.setUsage(THREE.DynamicDrawUsage); return b; };
    this.P = new Float32Array(cap * RING * 3); this.N = new Float32Array(cap * RING * 3); this.I = new Uint16Array(cap * IPP); this.U = new Float32Array(cap * RING * 2);
    for (let i = 0; i < cap; i++) for (let k = 0; k < RING; k++) { this.U[(i * RING + k) * 2] = k / RING * 1.5; this.U[(i * RING + k) * 2 + 1] = i * .07; }
    g.setAttribute('position', dyn(this.P, 3)); g.setAttribute('normal', dyn(this.N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(this.U, 2)); g.setIndex(dyn(this.I, 1)); g.setDrawRange(0, 0);
    const m = this.mat = iceMat('soft').clone(); m.side = THREE.DoubleSide; // bend：整疊搖晃時的彎曲（x、z 偏移與總高）
    m.onBeforeCompile = s => { s.uniforms.uBend = bend; s.vertexShader = 'uniform vec3 uBend;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat bq=max(0.,transformed.y)/uBend.z;transformed.xz+=uBend.xy*bq*bq;'); }; m.customProgramCacheKey = () => 'soft';
    this.mesh = new THREE.Group(); this.live = this.add(g);
  }
  add(g) { const o = new THREE.Mesh(g, this.mat); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; this.mesh.add(o); return o; }
  get count() { return this.total + this.n; }
  get volume() { return this.count * GAP * Math.PI * RAD * RAD; }
  get equivR() { return Math.cbrt(this.volume * .75 / Math.PI); }
  start() { this.pen = true; this.newSeg = true; }
  stop() { this.pen = false; }
  /** 容器移動時，還在空中的料留在原來的世界位置 */
  shift(dx, dy, dz) { for (let i = this.first; i < this.n; i++) if (this.age[i] < 0) for (const a of [this.x, this.o]) { a[i * 3] -= dx; a[i * 3 + 1] -= dy; a[i * 3 + 2] -= dz; } }
  update(dt, nx, ny, nz, speed = .33) {
    if (!this.pen && this.first >= this.n) return; this.acc = Math.min(this.acc + dt, .06);
    while (this.acc >= DT) { this.acc -= DT; this.step(nx, ny, nz, speed); }
    if (this.n > MAXP - 40 && this.first > BAKE) this.bake(BAKE);
    this.draw();
  }
  step(nx, ny, nz, speed) {
    const { x, o, age, brk } = this; this.t += DT;
    if (this.pen) { this.emit += speed * DT; while (this.emit >= GAP && this.n < MAXP) { this.emit -= GAP; const i = this.n++, w = this.t * 7, j = i * 3; x[j] = nx + Math.cos(w) * .004; x[j + 1] = ny - this.emit; x[j + 2] = nz + Math.sin(w) * .004; o[j] = x[j]; o[j + 1] = x[j + 1] + speed * DT; o[j + 2] = x[j + 2]; age[i] = -1; this.life[i] = 0; this.id[i] = this.serial++; brk[i] = this.newSeg ? 1 : 0; this.newSeg = false; } }
    for (let i = this.first; i < this.n; i++) {
      if (age[i] >= SET) continue; const j = i * 3, c = age[i] >= 0 && this.on[i], d = c ? .5 : .985, gy = c ? G * .35 : G; this.on[i] = 0;
      const vx = (x[j] - o[j]) * d, vy = (x[j + 1] - o[j + 1]) * d, vz = (x[j + 2] - o[j + 2]) * d; o[j] = x[j]; o[j + 1] = x[j + 1]; o[j + 2] = x[j + 2];
      x[j] += vx; x[j + 1] += vy + gy * DT * DT; x[j + 2] += vz; this.life[i] += DT; if (c) age[i] += DT; else if (this.life[i] > 1.6 && Math.hypot(vx, vy, vz) < 5e-4) age[i] = Math.max(0, age[i]) + DT; // 垂在邊緣、已經不動的也會定型
    }
    for (let it = 0; it < 3; it++) {
      for (let i = Math.max(1, this.first); i < this.n; i++) if (!brk[i]) { // 前後相連
        const a = i * 3, b = a - 3, wa = age[i] >= SET ? 0 : 1, wb = age[i - 1] >= SET ? 0 : 1; if (!wa && !wb) continue;
        let dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2]; const l = Math.hypot(dx, dy, dz) || 1e-6, k = (l - GAP) / l / (wa + wb) * .85; dx *= k; dy *= k; dz *= k;
        x[a] -= dx * wa; x[a + 1] -= dy * wa; x[a + 2] -= dz * wa; x[b] += dx * wb; x[b + 1] += dy * wb; x[b + 2] += dz * wb;
      }
      for (let i = this.first; i < this.n; i++) if (age[i] < SET) this.collide(i);
    }
    for (let i = this.first; i < this.n; i++) {
      const j = i * 3; if (age[i] < SET && x[j + 1] < this.sup.y - .11) { this.lost.push([x[j], x[j + 1], x[j + 2]]); this.dropped++; this.remove(i--); continue; }
      if (age[i] >= 0 && x[j + 1] + RAD > this.top) { this.top = x[j + 1] + RAD; this.tx = x[j]; this.tz = x[j + 2]; }
      if (age[i] >= SET && age[i] < 9) this.set(i);
    }
    while (this.first < this.n && age[this.first] >= 9) this.first++;
  }
  set(i) { this.age[i] = 9; const j = i * 3, e = [this.x[j], this.x[j + 1], this.x[j + 2], this.id[i]], k = key(e[0], e[1], e[2]), a = this.hash.get(k); a ? a.push(e) : this.hash.set(k, [e]); }
  remove(i) { const c = this.n - 1; for (let a = i; a < c; a++) { for (let k = 0; k < 3; k++) { this.x[a * 3 + k] = this.x[a * 3 + 3 + k]; this.o[a * 3 + k] = this.o[a * 3 + 3 + k]; } this.age[a] = this.age[a + 1]; this.on[a] = this.on[a + 1]; this.life[a] = this.life[a + 1]; this.brk[a] = this.brk[a + 1]; this.id[a] = this.id[a + 1]; } this.n--; if (i < this.n) this.brk[i] = 1; else this.newSeg = true; }
  collide(i) {
    const { x, age, sup: s } = this, j = i * 3, me = this.id[i]; let X = x[j], Y = x[j + 1], Z = x[j + 2]; const h = Math.hypot(X, Z), touch = () => { this.on[i] = 1; if (age[i] < 0) age[i] = 0; };
    if (s.kind === 'bowl') {
      const fl = h < s.r - .008 ? s.y - .018 + RAD * .7 : h < s.r + RAD * .55 ? s.y + RAD * .75 : -9;
      if (Y < fl && Y > fl - .07) { Y += (fl - Y) * .6; touch(); }
    } else { const dy = Y - s.y, d = Math.hypot(h, dy) || 1e-6, R = s.r + RAD * .7; if (d < R && dy > -s.r * .5) { X *= R / d; Z *= R / d; Y = s.y + dy * R / d; touch(); } }
    const hit = (qx, qy, qz, w, stick) => { const dx = X - qx, dy = Y - qy, dz = Z - qz, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= MIND * MIND) return; const d = Math.sqrt(d2) || 1e-5, k = (MIND - d) / d * w * .7; if (dy < d * .3 && !(stick && dy > -d * .5)) { X += dx * k * .6; Z += dz * k * .6; return; } X += dx * k + (rnd() - .5) * 1e-4; Y += dy * k; Z += dz * k + (rnd() - .5) * 1e-4; touch(); };
    const cx = X, cy = Y, cz = Z; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const l = this.hash.get(key(cx + a * CELL, cy + b * CELL, cz + c * CELL)); if (l) for (const e of l) if (Math.abs(e[3] - me) > 5) hit(e[0], e[1], e[2], 1, true); }
    for (let q = this.first; q < this.n; q++) if (age[q] >= 0 && age[q] < 9 && q < i - 5) hit(x[q * 3], x[q * 3 + 1], x[q * 3 + 2], .5);
    x[j] = X; x[j + 1] = Y; x[j + 2] = Z;
  }
  draw(all) {
    const { x: X0, sm: x, P, N, I, nr, brk, n } = this, s = all ? 0 : Math.max(0, this.first - 9); for (let i = Math.max(0, s - 1); i < n; i++) { let a = 0, b = 0, c = 0, w = 0; for (let q = -3; q <= 3; q++) { const m = i + q; if (m < 0 || m >= n) continue; let ok = true; for (let e = Math.min(i, m) + 1; e <= Math.max(i, m); e++) if (brk[e]) ok = false; if (!ok) continue; const g = 4 - Math.abs(q); a += X0[m * 3] * g; b += X0[m * 3 + 1] * g; c += X0[m * 3 + 2] * g; w += g; } x[i * 3] = a / w; x[i * 3 + 1] = b / w; x[i * 3 + 2] = c / w; } let px = 1, py = 0, pz = 0;
    if (s > 0) { px = nr[s * 3 - 3]; py = nr[s * 3 - 2]; pz = nr[s * 3 - 1]; }
    let end = -1;
    for (let i = s; i < n; i++) {
      if (i > end) { end = i; while (end + 1 < n && !brk[end + 1]) end++; }
      const j = i * 3, a = (!i || brk[i] ? i : i - 1) * 3, b = (i === end ? i : i + 1) * 3; let tx = x[b] - x[a], ty = x[b + 1] - x[a + 1], tz = x[b + 2] - x[a + 2], l = Math.hypot(tx, ty, tz); if (l < 1e-6) { tx = 0; ty = -1; tz = 0; l = 1; } tx /= l; ty /= l; tz /= l;
      const orth = () => { const d = px * tx + py * ty + pz * tz; px -= tx * d; py -= ty * d; pz -= tz * d; return Math.hypot(px, py, pz); };
      l = orth(); if (l < .05) { px = ty; py = -tx; pz = .01; l = orth(); if (l < .05) { px = 0; py = tz; pz = -ty; l = orth() || 1; } } px /= l; py /= l; pz /= l; nr[j] = px; nr[j + 1] = py; nr[j + 2] = pz;
      const bx = ty * pz - tz * py, by = tz * px - tx * pz, bz = tx * py - ty * px, r = RAD * (this.pen && end === n - 1 ? 1 : Math.min(1, .1 + (end - i) / 5)) * Math.min(1, this.life[i] * 7 + .55);
      for (let k = 0; k < RING; k++) { const w = k / RING * 6.2832 + this.id[i] * .03, f = r * (k % 2 ? 1.07 : .93), c = Math.cos(w), q = Math.sin(w), v = (i * RING + k) * 3, ax = px * c + bx * q, ay = py * c + by * q, az = pz * c + bz * q; P[v] = x[j] + ax * f; P[v + 1] = x[j + 1] + ay * f; P[v + 2] = x[j + 2] + az * f; N[v] = ax; N[v + 1] = ay; N[v + 2] = az; }
      for (let k = 0, c = i * IPP; k < RING; k++) { const e = (k + 1) % RING; if (!i || brk[i]) { for (let u = 0; u < 6; u++) I[c++] = 0; continue; } const A = (i - 1) * RING + k, B = (i - 1) * RING + e, D = i * RING + k, E = i * RING + e; I[c++] = A; I[c++] = B; I[c++] = D; I[c++] = B; I[c++] = E; I[c++] = D; }
    }
    const g = this.live.geometry; g.setDrawRange(0, n * IPP); if (n <= s) return; const u = (t, m) => { t.clearUpdateRanges(); t.addUpdateRange(s * m, (n - s) * m); t.needsUpdate = true; };
    u(g.attributes.position, RING * 3); u(g.attributes.normal, RING * 3); u(g.index, IPP);
  }
  /** 前 B 個粒子轉成靜態網格；碰撞點仍保留，太低的才清掉 */
  bake(B) {
    const g = new THREE.BufferGeometry(), c = B + 1; g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, c * RING * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.N.slice(0, c * RING * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(this.U.slice(0, c * RING * 2), 2)); g.setIndex(new THREE.BufferAttribute(this.I.slice(0, c * IPP), 1)); this.add(g);
    for (const [a, w] of [[this.x, 3], [this.o, 3], [this.nr, 3], [this.age, 1], [this.life, 1], [this.brk, 1], [this.on, 1], [this.sm, 3], [this.id, 1]]) a.copyWithin(0, B * w, this.n * w);
    this.n -= B; this.total += B; this.first -= B; for (const [k, l] of this.hash) if (l[0][1] < this.top - .5) this.hash.delete(k); this.draw(true);
  }
  /** 立刻定型（疊上別的東西、交給客人或砸出前） */
  freeze() { this.pen = false; for (let i = this.n - 1; i >= this.first; i--) if (this.age[i] < 0) this.remove(i); for (let i = this.first; i < this.n; i++) if (this.age[i] < 9) this.set(i); this.first = this.n; if (this.n) this.draw(true); }
  /** 頂端附近的表面點（給配料黏） */
  surface(down = .09) { const o = []; for (let i = 0; i < this.n * RING; i++) { const y = this.P[i * 3 + 1], ny = this.N[i * 3 + 1]; if (y > this.top - down && ny > -.1) o.push([this.P[i * 3], y, this.P[i * 3 + 2], this.N[i * 3], ny, this.N[i * 3 + 2]]); } return o; }
  dispose() { this.mesh.children.forEach(o => o.geometry.dispose()); this.mat.dispose(); }
}
