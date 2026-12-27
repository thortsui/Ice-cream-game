// 打中人的那一下：「咚」的聲音和漫畫感特效。每支手機各自依看到的命中播一次（單人、房主、訪客共用）
//   hit({ who, src, p, dir, str, colors })　who：被打的客人或其他玩家；不給＝打到自己
import * as THREE from 'three';
import { V, rr, clamp, tone, hiss, sfx } from './kit.js';
import { bang } from './hurt.js';

/* ---------- 可調整的數值 ---------- */
/** every：連續噴的東西，同一個人隔幾秒才再響；voices／gap：gap 秒內最多幾聲「咚」；stars、booms：畫面上最多幾顆星星、幾朵爆炸花；calm：兩朵爆炸花至少隔幾秒（閃光每秒不超過 3 次） */
export const BONK = { every: .8, voices: 4, gap: .12, stars: 48, booms: 3, calm: .36 };
/** 每種東西的聲音：pitch 音高、vol 音量、low 低音份量；stars 幾顆星；spray 是連續噴的 */
export const KIND = {
  ice: { pitch: 1, vol: 1, low: 1, stars: 7 }, item: { pitch: 1.3, vol: .75, low: .5, stars: 4 }, money: { pitch: 1.2, vol: .8, low: .6, stars: 5 },
  tomato: { pitch: 1.08, vol: .9, low: .9, stars: 6 }, pie: { pitch: .92, vol: .95, low: 1.1, stars: 6 }, paint: { pitch: 1.35, vol: .5, low: .4, stars: 3, spray: true },
  bat: { pitch: 1.12, vol: .42, low: .6, stars: 10, squeak: 1.25 }, fist: { pitch: .8, vol: 1.1, low: 1.4, stars: 8, slap: 1 }, wad: { pitch: 1.1, vol: .8, low: .7, stars: 5 },
  mop: { pitch: 1.05, vol: .95, low: 1, stars: 6, wood: 1 }, chair: { pitch: .9, vol: 1.1, low: 1.3, stars: 9, wood: 2 }, table: { pitch: .7, vol: 1.2, low: 1.7, stars: 12, wood: 3 },
  gun: { pitch: 1.2, vol: .4, low: .3, stars: 0, spray: true }, ext: { pitch: .95, vol: .35, low: .4, stars: 0, spray: true },
};
/** 「咚」：空心木頭被敲到。k 力道 0～1、g 遠近 0～1、me 打到自己（更低、更悶、更重） */
export function knockSound(src, k = .5, g = 1, me = false) {
  const K = KIND[src] || KIND.ice, r = K.pitch * rr(.93, 1.08) * (me ? .74 : 1), v = K.vol * g * (.45 + .55 * clamp(k, 0, 1)), L = K.low;
  tone('sine', 235 * r, 88 * r, me ? .46 : .38, v * .8 * (me ? 1.15 : 1)); // 身體：往下滑的低音
  tone('sine', 455 * r, 265 * r, me ? .24 : .26, v * (me ? .6 : .62)); if (K.pitch * (me ? .74 : 1) < .95) tone('triangle', 350 * rr(.95, 1.05), 235, .22, v * .55); // 空心的共鳴，手機的小喇叭也聽得到
  if (!me) tone('triangle', 760 * r, 520 * r, .06, v * .22);
  hiss('bandpass', me ? 420 : 1100, me ? 180 : 480, me ? .07 : .035, v * (me ? .8 : .5), 1.1); // 敲到的那一下
  if (L > .8) tone('sine', 118 * r, 44, .2 + .1 * L, v * .5 * L * (me ? 1.2 : .8));
  if (K.slap) hiss('bandpass', 1500, 380, .09, v * .95, .8);
  if (K.squeak) sfx.squeak(K.squeak * g * (.45 + .55 * clamp(k, 0, 1)), me ? .86 : 1); // 逼逼槌：以「逼」為主，底下墊一點「咚」
  for (let i = 1; i < (K.wood || 0) + 1; i++) tone('triangle', (560 - i * 70) * r, (300 - i * 30) * r, .07, v * .34 / i, .05 + i * .065); // 桌椅的喀啦聲
}

/* ---------- 特效 ---------- */
/** 圓胖的五角星，黏土感 */
function starShape() { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? .5 : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: .26, bevelEnabled: true, bevelThickness: .12, bevelSize: .1, bevelSegments: 1, curveSegments: 1 }); g.translate(0, 0, -.13); return g; }
/** 漫畫的爆炸花：中間白、外圈帶顏色的尖角 */
function boomShape() {
  const N = 26, pos = [0, 0, .01], col = [1, 1, 1], ix = [], ring = (k, c, z) => { for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, r = (i % 2 ? .62 : .92 + .16 * Math.sin(i * 2.3)) * k; pos.push(Math.cos(a) * r, Math.sin(a) * r, z); col.push(c, c, c); } };
  ring(.55, 1, .01); ring(.62, .97, .005); ring(1, .97, 0); for (let i = 0; i < N; i++) { const j = (i + 1) % N; ix.push(0, 1 + i, 1 + j); for (const o of [1, 1 + N]) ix.push(o + i, o + N + i, o + j, o + j, o + N + i, o + N + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); const k = new Float32Array(pos.length / 3); for (let i = 0; i < k.length; i++) k[i] = i < 1 + N ? 1 : 0; g.setAttribute('core', new THREE.BufferAttribute(k, 1)); return g;
}
const GOLD = [0xffd53a, 0xfff3c4, 0xffb21e], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), C = new THREE.Color();
export class Bonk {
  constructor(game, x) {
    this.game = game; this.x = x; this.played = []; this.me = {}; this.log = []; this.boomAt = -9;
    this.st = Array.from({ length: BONK.stars }, () => ({ on: false, p: V(), v: V(), c: new THREE.Color(), r: 0, t: 0, life: 1, a: 0, w: 0 })); this.next = 0;
    this.im = new THREE.InstancedMesh(starShape(), new THREE.MeshStandardMaterial({ roughness: .45, emissive: 0xffffff, emissiveIntensity: .12 }), BONK.stars); this.im.setColorAt(0, C.set(0xffffff)); this.im.count = 0; this.im.frustumCulled = false; x.scene.add(this.im);
    const g = boomShape(); this.booms = Array.from({ length: BONK.booms }, () => { const mt = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }); mt.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float core; varying float vCore;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCore = core;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCore;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .98, .9), smoothstep(.4, .6, vCore));'); }; mt.customProgramCacheKey = () => 'boom'; const m = new THREE.Mesh(g, mt); m.visible = false; m.renderOrder = 3; x.scene.add(m); return { m, t: 1, r: 1, a: 0, dy: 0, who: null, off: V() }; });
    this.meshes = [this.im, ...this.booms.map(b => b.m)];
  }
  /** 有人被打中。連續噴的東西太密就略過；回傳有沒有真的發生 */
  hit({ who = null, src = 'ice', p, dir, str = .5, colors = [] }) {
    const K = KIND[src] || KIND.ice, G = this.game, t = G.time, key = who || this.me; if (K.spray && t - (key.bonkAt ?? -9) < BONK.every) return false; key.bonkAt = t;
    const at = p || (who ? who.head.position : G.player), d = who ? at.distanceTo(this.x.cam.position) : 0, near = who ? clamp(1.25 / (1 + d * .28), .16, 1) : 1; this.sound(src, str, near, !who); this.log.push({ id: who ? who.id : 0, src, t }); if (this.log.length > 64) this.log.shift();
    if (!who) { bang(colors.length ? colors : [K.slap ? 0xffa64d : 0xfff0c0], K.stars); return true; }
    who.jolt = Math.max(who.jolt || 0, K.spray ? .3 : .55 + .45 * clamp(str, 0, 1)); if (K.stars) this.pop(who, K, at, dir, str, colors); return true;
  }
  /** 同一瞬間太多人被打：只留前幾聲，不會糊成一團 */
  sound(src, k, near, me) { const t = performance.now() / 1000; while (this.played.length && t - this.played[0] > BONK.gap) this.played.shift(); if (this.played.length >= BONK.voices && !me) return; const n = this.played.length; this.played.push(t); knockSound(src, k, near * (me ? 1 : 1 / (1 + n * .5)), me); if (me || near > .5) G_duck(this.game); }
  /** 星星從頭上彈出來，加一朵爆炸花和衝擊環 */
  pop(who, K, at, dir, str, colors) {
    const h = who.head.position, n = Math.round(K.stars * (.7 + .5 * str)), a0 = rr(0, 6.28); for (let i = 0; i < n; i++) { const s = this.st[this.next = (this.next + 1) % BONK.stars], a = a0 + i / n * 6.283, v = rr(1.1, 2) * (.8 + .4 * str); s.on = true; s.t = 0; s.life = rr(.6, .95); s.p.copy(h); s.p.y += .12; s.v.set(Math.cos(a) * v, rr(1.6, 2.9), Math.sin(a) * v); s.r = rr(.035, .06) * (1 + .25 * str); s.a = rr(0, 6.28); s.w = rr(-9, 9); s.c.set(i % 3 === 2 && colors.length ? colors[i % colors.length] : GOLD[i % 3]); }
    const t = this.game.time; if (t - this.boomAt < BONK.calm || K.spray) return; this.boomAt = t; const b = this.booms.find(b => b.t >= 1) || this.booms[0], cp = this.x.cam.position; b.t = 0; b.r = (.62 + .36 * str) * (K.stars > 8 ? 1.2 : 1); b.a = rr(0, 6.28); b.who = who; b.off.copy(at).sub(cp).setLength(.8); b.dy = at.y - h.y; /* 開在他背後、跟著他退，不擋住表情 */ b.m.material.color.set(colors.length ? colors[0] : 0xffc21e); if (colors.length) b.m.material.color.lerp(C.set(0xffffff), .12); b.m.visible = true;
  }
  update(dt) {
    let n = 0; for (const s of this.st) { if (!s.on) continue; s.t += dt; if (s.t >= s.life) { s.on = false; continue; } s.v.y -= 6.5 * dt; s.p.addScaledVector(s.v, dt); const k = s.t / s.life, z = s.r * Math.min(1, s.t * 16 + .2) * (k > .65 ? (1 - k) / .35 : 1) * clamp((s.p.distanceTo(this.x.cam.position) - .3) * 2, 0, 1); /* 貼到鏡頭前就縮小，不擋視線 */ Q.setFromEuler(E.set(Math.sin(s.a) * .5, this.game.yaw + Math.sin(s.a * .7) * .6, s.a + s.w * s.t)); M.compose(s.p, Q, S.setScalar(Math.max(.0001, z))); this.im.setMatrixAt(n, M); this.im.setColorAt(n++, s.c); }
    this.im.count = n; if (n) { this.im.instanceMatrix.needsUpdate = true; this.im.instanceColor.needsUpdate = true; }
    for (const b of this.booms) { if (!b.m.visible) continue; b.t += dt * 4.2; if (b.t >= 1) { b.m.visible = false; b.who = null; continue; } b.m.position.copy(b.who.head.position).add(b.off).y += b.dy; const k = 1 - (1 - Math.min(1, b.t * 2.6)) ** 3; b.m.scale.setScalar(b.r * (.35 + .65 * k)); b.m.material.opacity = b.t < .45 ? .95 : .95 * (1 - (b.t - .45) / .55); b.m.quaternion.copy(this.x.cam.quaternion).multiply(Q.setFromAxisAngle(S.set(0, 0, 1), b.a)); }
  }
  reset() { for (const s of this.st) s.on = false; this.im.count = 0; for (const b of this.booms) { b.t = 1; b.m.visible = false; } }
}
/** 打中的瞬間音樂小聲一下 */
const G_duck = g => { if (g.music && g.music.duck) g.music.duck(); };
