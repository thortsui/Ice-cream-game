// 錢的樣子：每一枚、每一張都至少有一顆冰球那麼大，會反光、會閃。金額多就換成一疊，件數很少
// 只管外觀和分成幾件；金額怎麼算、放在哪裡由 game.js、coop.js 決定
import * as THREE from 'three';
import { V, models, mesh, mat } from './kit.js';

/* ---------- 可調整的數值 ---------- */
export const MONEY = {
  50: { r: .069, h: .022 }, 10: { r: .0665, h: .021 }, 5: { r: .063, h: .02 }, // 半徑、厚度（公尺）；最小的冰球直徑 .124
  100: { l: .26, d: .13, h: .017 }, wad: { l: .248, d: .13, h: .056 }, // 長、寬、厚
  glow: .22, shine: 1.9, stars: 40, star: .078, far: 8, // 自己發亮多少、反光多強；同時最多幾顆星光、星光大小、多遠就不畫
};
const FALL = { 50: 0xe0b548, 10: 0xc9cdd0, 5: 0xb4b9bd, 100: 0xc9837e, wad: 0xc9837e }, time = { value: 0 }, lit = new Set();

/** 分成幾件：三張以上的鈔票綁成一疊，10 元疊在一起。每一件再拆一次還是同一件（多人模式靠這個對編號） */
export function pieces(v) {
  const o = [], n = Math.floor(v / 100); let r = v % 100; if (n > 2) o.push({ k: 'wad', v: n * 100 }); else for (let i = 0; i < n; i++) o.push({ k: 100, v: 100 });
  if (r >= 50) { o.push({ k: 50, v: 50 }); r -= 50; } const t = Math.floor(r / 10); if (t) o.push({ k: 10, v: t * 10 }); if (r % 10 >= 5) o.push({ k: 5, v: 5 }); return o;
}
/** 金屬感、自己帶一點亮，再加一道慢慢掃過去的反光。同一種錢共用一份材質 */
function shiny(m, metal) {
  if (lit.has(m)) return m; lit.add(m); m.metalness = metal ? .72 : .15; m.roughness = metal ? .27 : .42; m.envMapIntensity = MONEY.shine; m.onBeforeCompile = s => {
    s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=mat3(modelMatrix)*transformed;/* 相對於錢自己：用店裡的位置算的話，拿著走路會一直閃 */');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform float uT;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nfloat gl=smoothstep(.93,1.,sin(dot(vW,vec3(11.,7.,8.))-uT*2.6));totalEmissiveRadiance+=diffuseColor.rgb*(${MONEY.glow.toFixed(2)}+gl*.75);`);
  }; m.customProgramCacheKey = () => 'money'; m.needsUpdate = true; return m;
}
const geo = {}; const plain = k => { const q = MONEY[k]; if (!geo[k]) { geo[k] = q.r ? new THREE.CylinderGeometry(q.r, q.r, q.h, 28) : new THREE.BoxGeometry(q.l, q.h, q.d); geo[k].translate(0, q.h / 2, 0); } return mesh(geo[k], shiny(mat(q.r ? 'metal' : 'clay', FALL[k]).clone(), !!q.r)); }, own = {};
/** 一枚（一張、一疊）的模型；原點在底面中央 */
function one(k) {
  const q = MONEY[k], M = models[k === 'wad' ? 'bill_wad' : k === 100 ? 'bill_100' : 'coin_' + k]; if (!M) { const a = own[k] ||= plain(k); return a.clone(); }
  const b = M.box ||= new THREE.Box3().setFromObject(M.scene.clone(true)), s = b.getSize(V()), g = M.scene.clone(true), w = q.r ? q.r * 2 : q.l, S = V(w / s.x, q.h / s.y, (q.r ? w : q.d) / s.z); g.traverse(o => { if (o.isMesh) { shiny(o.material, !!q.r); if (k === 'wad') o.material.color.setRGB(.93, .84, .9); o.castShadow = o.receiveShadow = true; } }); g.position.y = -b.min.y * S.y; g.scale.copy(S); return g;
}
/** 一件錢。10 元有兩枚以上時畫兩枚疊著 */
export function makePiece({ k, v }) { const g = new THREE.Group(), q = MONEY[k], n = k === 10 && v > 10 ? 2 : 1; for (let i = 0; i < n; i++) { const m = one(k); m.position.y += i * q.h; m.position.x += i * .008; m.rotation.y = i * .9; g.add(m); } g.userData.coin = { k, h: q.h * n, r: q.r || q.l / 2, ph: Math.abs(Math.sin(++ids * 78.233)) }; return g; }
let ids = 0; const height = p => MONEY[p.k].h * (p.k === 10 && p.v > 10 ? 2 : 1);
/** 拿在手上、放在冰上的一堆：鈔票墊底，硬幣往上疊。snug：放在容器裡，疊得整齊一點 */
export function moneyPile(v, snug) {
  const g = new THREE.Group(); let y = 0, r = 0, c = 0; pieces(v).forEach((p, i) => { const m = makePiece(p), q = MONEY[p.k], o = q.r ? (snug ? .006 : .016) : 0, a = c * 2.3 + .6; m.position.set(Math.cos(a) * o, y, Math.sin(a) * o); m.rotation.y = q.r ? .3 - c++ * .5 : .1 + i * .28; y += height(p); r = Math.max(r, (q.r || q.l / 2) + o); g.add(m); }); g.userData.pile = { h: y, r }; return g;
}
/** 托盤上：鈔票直放在左邊，硬幣在右邊排兩疊；放得進托盤 */
export function layTray(g, v) {
  while (g.children.length) g.remove(g.children[0]); const top = [0, 0]; let b = 0; for (const p of pieces(v)) { const m = makePiece(p); if (MONEY[p.k].r) { const i = p.k === 50 ? 0 : p.k === 10 ? 1 : top[0] && !top[1] ? 1 : 0; m.position.set(i ? .112 : .036, .004 + top[i], i ? .06 : -.052); m.rotation.y = -1.2 + i * .5; top[i] += height(p); } else { m.position.set(-.107, .004 + b * MONEY[p.k].h, 0); m.rotation.y = Math.PI / 2 + b++ * .06; } g.add(m); } return g;
}

/* ---------- 星光：全部的錢共用一次繪製，沒有真的光源 ---------- */
export class Twinkle {
  constructor(scene) {
    const n = MONEY.stars, g = this.g = new THREE.BufferGeometry(); this.p = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); this.a = new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.p); g.setAttribute('a', this.a); g.setDrawRange(0, 0); this.u = { h: { value: 800 } };
    this.o = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute float a;varying float k;uniform float h;void main(){k=a;vec4 q=modelViewMatrix*vec4(position,1.);q.z+=.03;gl_Position=projectionMatrix*q;gl_PointSize=clamp(${MONEY.star.toFixed(3)}*(.5+.5*a)*projectionMatrix[1][1]*h/-q.z,0.,96.);}`, fragmentShader: 'varying float k;void main(){vec2 p=abs(gl_PointCoord*2.-1.);float r=length(p),s=max(0.,1.-r);float f=s*s*.5+smoothstep(.09,0.,p.x*(.35+p.y)*2.)*s+smoothstep(.09,0.,p.y*(.35+p.x)*2.)*s;gl_FragColor=vec4(vec3(1.,.95,.78)*f*k,1.);}' })); this.o.frustumCulled = false; this.o.renderOrder = 5; this.o.onBeforeRender = r => { this.u.h.value = r.domElement.height / 2; }; scene.add(this.o); this.v = V(); this.n = 0;
  }
  /** roots：現在畫面上有錢的那些群組；t 是遊戲時間 */
  update(roots, cam, t) {
    time.value = t; this.n = 0; this.t = t; this.c = cam.position; for (const r of roots) if (r) this.walk(r); this.g.setDrawRange(0, this.n); if (this.n) { this.p.needsUpdate = this.a.needsUpdate = true; }
  }
  walk(o) {
    if (!o.visible) return; const q = o.userData.coin; if (!q) { for (const c of o.children) this.walk(c); return; } o.updateWorldMatrix(true, false); if (this.v.setFromMatrixPosition(o.matrixWorld).distanceTo(this.c) > MONEY.far) return;
    for (let i = 0; i < 2 && this.n < MONEY.stars; i++) { const T = this.t * .55 + q.ph * 7 + i * .5, w = T % 1, s = Math.sin(Math.min(1, w * 2.2) * Math.PI); if (s < .02) continue; const a = (Math.floor(T) * 2.4 + q.ph * 40 + i * 3) % 6.283, e = q.r * (q.k > 90 || q.k === 'wad' ? .55 : .86); this.v.set(Math.cos(a) * e, q.h, Math.sin(a) * e * (q.r > .1 ? .8 : 1)).applyMatrix4(o.matrixWorld); this.p.setXYZ(this.n, this.v.x, this.v.y, this.v.z); this.a.setX(this.n++, s); }
  }
}
