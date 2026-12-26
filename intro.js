// 開場動畫：打開錢包發現一毛錢都沒有 → 看到店門口的「徵人」→ 推門進去打工。第一次玩和「重新開始」才播，隨時可以略過
// 有自己的小場景，只借用遊戲的兩隻手（播完原樣還回去）；播放時遊戲本身還停在開始畫面，所以略過和播完的狀態一定一樣
import * as THREE from 'three';
import { clone as skin } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, clamp, ease, mat, mesh, rbox, models, sfx } from './kit.js';
import { C } from './world.js';

/* ---------- 時間表（秒）：[開始, 結束] ---------- */
export const INTRO = {
  raise: [.15, 1], open: [1.05, 1.75], lean: [1.6, 2.4], tip: [2.55, 3.2], shakes: [3.3, 3.95], shake: .42, moth: [3.55, 6.6], // 拿起錢包、打開、湊近看、倒過來、抖兩下、小飛蛾
  say1: [4.5, 6.5], down: [5.7, 6.5], up: [5.9, 7.1], say2: [7.2, 9.2], // 「一毛錢都沒有…」、收起錢包、抬頭、「去打工吧！」
  walk: [7.5, 9.7], push: [9.1, 9.65], door: [9.65, 10.8], enter: [10, 11.3], light: [10.35, 11.15], end: 11.3, // 走過去、伸手、門打開、走進去、變亮
  pitch: -.7, from: 3.3, near: 1.08, // 低頭的角度（弧度）、一開始離門多遠、走到多近（公尺）
};
const UP = V(0, 1, 0), A = INTRO, q1 = new THREE.Quaternion(), M4 = new THREE.Matrix4(), DW = .62, DH = 1.72;
const at = (t, [a, b]) => ease(clamp((t - a) / (b - a), 0, 1)), text = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }, FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
const tint = (g, c) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(c); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const q of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(q)) g.deleteAttribute(q); return g; };
/** 手掌方向：f 手指朝哪、n 掌心朝哪 */
const palm = (f, n) => { const z = f.clone().negate().normalize(), y = n.clone().negate(); y.addScaledVector(z, -y.dot(z)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(M4.makeBasis(y.clone().cross(z), y, z)); };
const f4 = (a, b, c) => [0, 1, 2, 3].map(() => [a, b, c]), HOLD = { f: f4(.2, .32, .22), t: [.42, .4, .25] }, REST = { f: f4(.2, .25, .2), t: [0, .1, .1] }, FLAT = { f: f4(.04, .06, .05), t: [-.1, .05, .05] };

export class Intro {
  /** x：{ renderer, W, arm, size() } */
  constructor(x) { this.x = x; this.own = []; this.t = 0; this.build(); }
  keep(o) { this.own.push(o); return o; }
  build() {
    const S = this.scene = new THREE.Scene(), g = this.x.scene, cream = mat('clay', C.white, { roughness: .55 }), navy = mat('clay', C.navy, { roughness: .5 }), blue = mat('clay', C.blue, { roughness: .5 }), wood = mat('clay', C.wood, { roughness: .55 }), wall = mat('clay', C.wall), add = (geo, m, X = 0, y = 0, z = 0, p = S) => { const o = mesh(this.keep(geo), m, X, y, z); p.add(o); return o; };
    S.background = new THREE.Color(0xbfe0ee); S.environment = g.environment; S.environmentIntensity = g.environmentIntensity; S.add(new THREE.HemisphereLight(0xffffff, 0xd9cfc4, 1.1)); const sun = this.sun = new THREE.DirectionalLight(0xfff3e4, 1.75); sun.position.set(-3.4, 6.5, 5.5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -3.5, near: 1, far: 16 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; sun.shadow.intensity = .8; sun.target.position.set(0, 1, 0); S.add(sun, sun.target);
    // 店面
    const arch = (w, h, r) => { const s = new THREE.Shape(); s.moveTo(-w, 0); s.lineTo(-w, h); s.absarc(0, h, w, Math.PI, 0, true); s.lineTo(w, 0); if (r) { s.lineTo(r, 0); s.lineTo(r, h); s.absarc(0, h, r, 0, Math.PI, false); s.lineTo(-r, 0); } return s; }, ex = (s, d) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .008, bevelThickness: .01, bevelSegments: 2, curveSegments: 14 });
    { const s = new THREE.Shape(); s.moveTo(-8, 0); s.lineTo(-DW, 0); s.lineTo(-DW, DH); s.absarc(0, DH, DW, Math.PI, 0, true); s.lineTo(DW, 0); s.lineTo(8, 0); s.lineTo(8, 5); s.lineTo(-8, 5); add(new THREE.ExtrudeGeometry(s, { depth: .2, bevelEnabled: false, curveSegments: 14 }), wall, 0, 0, -.2); add(ex(arch(DW + .1, DH, DW - .02), .26), cream, 0, 0, -.2); }
    for (const s of [-1, 1]) { add(rbox(7.2, .84, .05, .01), navy, s * 4.33, .5, .02); add(rbox(7.2, .09, .1, .03), cream, s * 4.33, .96, .03); const w = add(ex(arch(.5, .8), .03), cream, s * 1.75, 1.3, .01), l = add(ex(arch(.42, .8), .01), this.keep(new THREE.MeshStandardMaterial({ color: 0xffe2a4, emissive: 0xffc870, emissiveIntensity: .35, roughness: .25 })), s * 1.75, 1.36, .045); add(rbox(.03, 1.2, .02), cream, s * 1.75, 1.95, .07); add(rbox(.84, .03, .02), cream, s * 1.75, 1.95, .07); add(rbox(1.16, .07, .14), navy, s * 1.75, 1.27, .07); }
    { const L = .5, sc = new THREE.Shape(); sc.moveTo(-L / 2, .5); sc.lineTo(-L / 2, .16); sc.absarc(0, .16, L / 2, Math.PI, Math.PI * 2, false); sc.lineTo(L / 2, .5); const e = this.keep(new THREE.ExtrudeGeometry(sc, { depth: .05, bevelEnabled: false, curveSegments: 8 })); for (let i = 0; i < 25; i++) S.add(mesh(e, i % 2 ? cream : navy, (i - 12) * L, 3.72, .3)); const top = add(new THREE.BoxGeometry(12.5, .05, .4), navy, 0, 4.22, .16); top.castShadow = false; }
    { const oval = (a, b, d) => { const s = new THREE.Shape(); s.absellipse(0, 0, a, b, 0, Math.PI * 2); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2, curveSegments: 20 }); }; add(oval(1.02, .34, .05), navy, 0, 2.98, .03); add(oval(.93, .26, .03), cream, 0, 2.98, .09); this.plate(1.5, .5, 768, 256, c => { c.fillStyle = '#23446a'; c.font = '900 118px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('黏土冰淇淋', 384, 134); }, S, 0, 2.98, .145); }
    { const t = this.keep(text(512, 512, c => { c.fillStyle = '#b9a88f'; c.fillRect(0, 0, 512, 512); for (let j = 0; j < 4; j++) for (let i = -1; i < 3; i++) { c.fillStyle = ['#dccbb2', '#d3c0a6', '#e2d3bb', '#cfbda5'][(i * 3 + j * 5 + 8) % 4]; c.beginPath(); c.roundRect ? c.roundRect(i * 256 + (j % 2) * 128 + 4, j * 128 + 4, 248, 120, 16) : c.rect(i * 256 + (j % 2) * 128 + 4, j * 128 + 4, 248, 120); c.fill(); } })); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(16, 7); add(new THREE.PlaneGeometry(16, 7).rotateX(-Math.PI / 2), this.keep(new THREE.MeshStandardMaterial({ map: t, roughness: .85 })), 0, 0, 3.5); } for (const s of [-1, 1]) { const p = models.deco_plant; if (!p) continue; const o = skin(p.scene); o.traverse(m => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; if (m.isSkinnedMesh) this.keep(m.skeleton); }); o.position.set(s * 1.1, 0, .42); o.rotation.y = s; o.scale.multiplyScalar(.85); S.add(o); }
    // 店門（和店裡的同一扇）、徵人的牌子、門裡面的光
    const leaf = this.leaf = this.x.W.door.leaf.clone(true); leaf.position.set(-DW + .03, 0, -.08); leaf.rotation.y = 0; S.add(leaf); const sg = this.sign = new THREE.Group(); sg.position.set(DW - .03, 1.17, .085); leaf.add(sg); add(rbox(.6, .33, .03, .02), wood, 0, -.1, 0, sg); add(rbox(.53, .26, .012, .012), cream, 0, -.1, .016, sg); for (const s of [-1, 1]) { const r = add(new THREE.CylinderGeometry(.006, .006, .2, 6), wood, s * .1, .12, 0, sg); r.rotation.z = s * .72; } this.plate(.5, .25, 512, 256, c => { c.fillStyle = '#ad4e3b'; c.font = '900 172px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('徵人', 256, 138); }, sg, 0, -.1, .032);
    const glow = add(new THREE.PlaneGeometry(4, 4), this.keep(new THREE.MeshBasicMaterial({ color: 0xffedc4 })), 0, 1.6, -1.6); glow.castShadow = glow.receiveShadow = false; add(new THREE.BoxGeometry(3, .04, 1.6), mat('clay', 0xf6dfb4), 0, -.02, -.95);
    this.wallet(); this.moth(); S.updateMatrixWorld(true);
  }
  plate(w, h, W, H, f, p, x, y, z) { const m = this.keep(new THREE.MeshStandardMaterial({ map: this.keep(text(W, H, f)), roughness: .6, alphaTest: .4 })), o = mesh(this.keep(new THREE.PlaneGeometry(w, h)), m, x, y, z, false); p.add(o); return o; }
  /** 錢包：兩片皮像書一樣打開，裡面的夾層全是空的 */
  wallet() {
    const w = this.purse = new THREE.Group(), m = this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62 })), W = .118, H = .1; this.leafs = [-1, 1].map(s => {
      const l = [tint(rbox(W, H, .009, .012).translate(s * W / 2, 0, -.004), 0x7a4528), tint(rbox(W - .01, H - .004, .004, .008).translate(s * W / 2, -.004, .003), 0xc98f58)]; for (let i = 0; i < 3; i++) l.push(tint(rbox(W - .022, .003, .003, .001).translate(s * W / 2, .024 - i * .026, .0062), 0x7d4a2a), tint(rbox(W - .022, .021, .0025, .006).translate(s * W / 2, .011 - i * .026, .0052), i % 2 ? 0xd9a26a : 0xd39a61)); for (let i = 0; i < 11; i++) for (const y of [-1, 1]) l.push(tint(new THREE.BoxGeometry(.0055, .0014, .001).translate(s * (.012 + i * .0096), y * (H / 2 - .0045) - (y > 0 ? .003 : 0), .0056), 0xf3dcb0)); const o = mesh(this.keep(mergeGeometries(l)), m); w.add(o); return o; });
    w.add(mesh(this.keep(tint(new THREE.CylinderGeometry(.0065, .0065, H - .004, 10), 0x6d3d23)), m, 0, 0, -.005)); this.scene.add(w);
  }
  /** 小飛蛾和灰塵 */
  moth() {
    const b = this.bug = new THREE.Group(), m = this.keep(new THREE.MeshStandardMaterial({ color: 0xb0946c, roughness: .8, side: THREE.DoubleSide })), dark = this.keep(new THREE.MeshStandardMaterial({ color: 0x7b664c, roughness: .8 })), s = new THREE.Shape(); s.moveTo(0, .004); s.bezierCurveTo(.012, .022, .034, .024, .034, .01); s.bezierCurveTo(.034, 0, .02, -.004, .022, -.012); s.bezierCurveTo(.02, -.022, .006, -.02, 0, -.006); const g = this.keep(new THREE.ShapeGeometry(s, 6).rotateX(-Math.PI / 2)); this.wings = [1, -1].map(k => { const o = new THREE.Mesh(g, m); o.scale.x = k; b.add(o); return o; }); b.add(mesh(this.keep(new THREE.CapsuleGeometry(.0042, .014, 3, 8).rotateX(Math.PI / 2)), dark, 0, 0, 0, false)); for (const k of [-1, 1]) { const e = mesh(this.keep(new THREE.SphereGeometry(.0026, 8, 6)), dark, k * .003, .003, -.012, false); b.add(e); } this.scene.add(b);
    this.dust = new THREE.InstancedMesh(this.keep(new THREE.IcosahedronGeometry(1, 1)), this.keep(new THREE.MeshStandardMaterial({ color: 0xa8967a, roughness: 1, transparent: true, opacity: .8 })), 18); this.dust.frustumCulled = false; this.scene.add(this.dust);
  }
  /** 先把這個場景要用的著色器和貼圖準備好，開演時才不會卡 */
  async warm() { try { this.fit(); await this.x.renderer.compileAsync(this.scene, this.cam); } catch { } }
  /** 把每樣東西（包括還沒出場的飛蛾、灰塵、門裡的光）真的畫一次，貼圖、形狀、影子才會先送進顯示卡。呼叫後要馬上把店裡重畫回來 */
  prime() { const { renderer: r } = this.x, l = []; this.scene.traverse(o => { l.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; }); this.fit(); this.cam.position.set(0, 1.65, A.from); this.cam.updateMatrixWorld(true); r.shadowMap.needsUpdate = true; r.render(this.scene, this.cam); for (const [o, v, f] of l) { o.visible = v; o.frustumCulled = f; } }
  fit() { const c = this.cam ||= new THREE.PerspectiveCamera(70, 1, .03, 30), w = innerWidth, h = innerHeight; c.aspect = w / h; c.fov = w < h ? 76 : 62; c.updateProjectionMatrix(); }

  /* ================= 播放 ================= */
  play(done) {
    this.done = done; this.t = 0; this.beat = new Set(); const { arm } = this.x; this.saved = ['R', 'L'].map(s => { const a = arm[s], c = v => v.clone(); return { a, home: a.root.parent, v: ['pos', 'vel', 'spin', 'goal', 'fix', 'quat'].map(k => [k, c(a[k])]), cur: structuredClone(a.cur), fv: structuredClone(a.fv), bend: a.wristBend, parts: [a.grip, a.up, a.fo].map(o => [o, c(o.position), c(o.quaternion), c(o.scale)]), rp: c(a.root.position), rq: c(a.root.quaternion) }; });
    for (const s of ['R', 'L']) { const a = arm[s], k = s === 'R' ? 1 : -1; this.scene.add(a.root); a.pos.set(k * .2, -.7, -.2); a.vel.set(0, 0, 0); a.spin.set(0, 0, 0); a.fix.identity(); }
    const d = this.dom = document.createElement('div'); d.id = 'intro'; d.innerHTML = '<i></i><p></p><button class="clay">略過</button>'; document.body.append(d); document.body.classList.add('intro'); this.veil = d.children[0]; this.cap = d.children[1]; d.children[2].addEventListener('click', () => this.finish()); for (const n of ['pointerdown', 'pointermove', 'pointerup']) d.addEventListener(n, e => e.stopPropagation());
    this.key = e => { if (e.code !== 'Escape' && e.code !== 'Space') return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.finish(); }; addEventListener('keydown', this.key, true); this.fit(); this.size = () => this.fit(); addEventListener('resize', this.size); this.pose(0);
  }
  /** 每格呼叫一次 */
  frame(dt) { if (!this.dom) return; dt = Math.min(dt, .05); this.t += dt; if (this.t >= A.end) { this.finish(); return; } this.pose(dt); const r = this.x.renderer; r.shadowMap.needsUpdate = true; r.render(this.scene, this.cam); }
  once(k, t, f) { if (this.t >= t && !this.beat.has(k)) { this.beat.add(k); f(); } }
  say(s) { if (this.said === s) return; this.said = s; if (s) this.cap.textContent = s; this.cap.classList.toggle('on', !!s); }
  pose(dt) {
    const t = this.t, c = this.cam, up = at(t, A.up), go = at(t, A.walk), inn = at(t, A.enter), lean = at(t, A.lean) * (1 - at(t, A.tip)), step = Math.sin(clamp((t - A.walk[0]) / (A.walk[1] - A.walk[0]), 0, 1) * Math.PI), z = A.from + (A.near - A.from) * go - inn * 1.35;
    c.position.set(0, 1.65 - lean * .025 + Math.sin((t - A.walk[0]) * 7.5) * .009 * step, z - lean * .03); c.rotation.set(A.pitch * (1 - up) + .015 * up - at(t, A.push) * .13, 0, 0, 'YXZ'); c.updateMatrixWorld(true);
    this.veil.style.opacity = t < .5 ? 1 - ease(clamp(t / .5, 0, 1)) : at(t, A.light); this.say(t > A.say1[0] && t < A.say1[1] ? '一毛錢都沒有…' : t > A.say2[0] && t < A.say2[1] ? '去打工吧！' : '');
    // 錢包（身體座標：原點在眼睛、-Z 正前方）
    const w = this.purse, r = at(t, A.raise), op = at(t, A.open), tp = at(t, A.tip) * (1 - at(t, [5.05, 5.7])), dn = at(t, A.down), lead = at(t + .06, A.tip) * (1 - at(t + .05, [5.05, 5.7])); let jolt = 0; for (const s of A.shakes) { const k = clamp((t - s) / A.shake, 0, 1); jolt += Math.sin(k * Math.PI * 2) * Math.sin(k * Math.PI); }
    const p = V(0, -.36 - (1 - r) * .42 - dn * .5 + tp * .045 + jolt * .05, -.42 - tp * .03 + dn * .1), e = -.72 - tp * 2.05 + jolt * .07; w.visible = dn < 1; w.position.copy(p).add(c.position); w.rotation.set(e, 0, Math.sin(t * 1.3) * .012); const fold = 1.08 - op * .9; this.leafs[0].rotation.y = fold; this.leafs[1].rotation.y = -fold; w.updateMatrixWorld(true);
    // 手：先捏著錢包兩邊，再放下；最後右手推門
    const D = at(t, A.door), open = this.leaf.rotation.y = D * 1.32, ps = at(t, A.push), hit = V(DW * 2 - .3, .98, .06).applyAxisAngle(UP, open).add(this.leaf.position), let2 = clamp((t - 10.25) / .4, 0, 1); this.sign.rotation.z = Math.sin(t * 9) * .05 * D;
    for (const s of ['R', 'L']) {
      const a = this.x.arm[s], k = s === 'R' ? 1 : -1, root = a.root; root.position.copy(c.position); root.quaternion.identity(); root.updateMatrixWorld(true); let q = palm(V(-k * .5, .62, -.42), V(-k * .22, .25, .95)), pose = HOLD, o, K = 26; const ex = .118 * Math.cos(fold) - .012, ez = .118 * Math.sin(fold);
      { const hq = q1.setFromEuler(new THREE.Euler(-.35 - lead * 1.5, 0, 0)); q = hq.clone().multiply(q1.setFromAxisAngle(UP, -k * (fold - .18))).multiply(q); o = V(k * ex, -.02, ez - .015 - .012 * Math.sin(tp * Math.PI)).applyQuaternion(w.quaternion).add(p).sub(V(0, -.022, -.078).applyQuaternion(q)); }
      if (dn > .5) { o = V(k * .2, -.75, -.25); pose = REST; K = 12; } if (s === 'R' && ps > 0 && let2 < 1) { q = palm(V(-.08, .9, -.35), V(-.1, -.3, -1)); const to = root.worldToLocal(hit.clone()).sub(V(0, -.02, -.07).applyQuaternion(q)); o = V(.2, -.6, -.3).lerp(to, ps); if (let2 > 0) o.lerp(V(.25, -.7, -.15), ease(let2)); pose = FLAT; K = 22; }
      a.update(Math.max(dt, 1e-4), V(k * .19, -.3, .06), o, q, pose, K); root.updateMatrixWorld(true);
    }
    // 飛蛾：從倒過來的錢包掉出來，拍拍翅膀往右上飛走
    const b = this.bug, m = clamp((t - A.moth[0]) / (A.moth[1] - A.moth[0]), 0, 1); b.visible = m > 0 && m < 1; if (b.visible) { const f = m * 6.5, x = Math.sin(f * 1.15) * .07 * Math.min(1, m * 4) + m * m * .34, y = -.42 - Math.sin(Math.min(1, m * 7) * Math.PI) * .05 + Math.pow(m, 1.5) * .72 + Math.sin(f * 2.6) * .014; b.position.set(x, y, -.44 + Math.min(1, m * 5) * .07 - m * .08).add(c.position); b.rotation.set(.75 - m * .3, Math.sin(f * 1.1) * .7 - .4, Math.sin(f * 2) * .25); const fl = Math.sin(t * 34) * .85 + .25; this.wings[0].rotation.z = fl; this.wings[1].rotation.z = -fl; }
    for (let i = 0; i < 18; i++) { const u = clamp((t - A.shakes[i % 2] - .16 - (i % 5) * .03) / 1.25, 0, 1), h = n => { const v = Math.sin((i + 1) * n) * 43758.5453; return v - Math.floor(v) - .5; }, s = u > 0 && u < 1 ? (.004 + (h(3.1) + .5) * .005) * Math.sin(Math.min(1, u * 5) * Math.PI / 2) * (1 - u * u) : 0; this.dust.setMatrixAt(i, M4.makeScale(s, s, s).setPosition(c.position.x + h(12.9) * .14 * (.5 + u), c.position.y - .43 - u * .13 - u * u * .1, c.position.z - .44 + h(7.7) * .08)); } this.dust.instanceMatrix.needsUpdate = true;
    this.once('raise', .3, () => sfx.soft()); this.once('open', A.open[0] + .1, () => { sfx.clack(.25); sfx.soft(); }); A.shakes.forEach((s, i) => this.once('s' + i, s + .05, () => { sfx.whoosh(.05); sfx.soft(); })); this.once('sad', A.say1[0], () => sfx.meh()); this.once('yes', A.say2[0], () => sfx.happy()); for (let i = 0; i < 4; i++) this.once('w' + i, A.walk[0] + .35 + i * .5, () => sfx.thud(.02)); this.once('push', A.door[0], () => { sfx.clack(.5); sfx.bell(); });
  }
  /** 播完或略過都走這裡：手還回去、場景丟掉，然後開始遊戲 */
  finish() {
    if (!this.dom) return; const d = this.dom; this.dom = null; removeEventListener('keydown', this.key, true); removeEventListener('resize', this.size); for (const s of this.saved) { s.home.add(s.a.root); for (const [k, v] of s.v) s.a[k].copy(v); s.a.cur = s.cur; s.a.fv = s.fv; s.a.wristBend = s.bend; for (const [o, p, q, k] of s.parts) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(k); } s.a.root.position.copy(s.rp); s.a.root.quaternion.copy(s.rq); s.a.root.updateMatrixWorld(true); } document.body.classList.remove('intro'); this.cap.remove(); d.lastChild.remove(); d.style.pointerEvents = 'none'; this.veil.style.opacity = Math.max(.9, +this.veil.style.opacity); this.veil.offsetWidth; this.veil.style.transition = 'opacity .5s'; this.veil.style.opacity = 0; setTimeout(() => d.remove(), 600); this.dispose(); this.done();
  }
  dispose() { for (const o of this.own) o.dispose(); this.own.length = 0; this.dust.dispose(); this.sun.shadow.dispose(); this.sun.dispose(); this.scene.clear(); }
}
