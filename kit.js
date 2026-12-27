// 共用工具：亂數、黏土材質、音效、模型載入
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
let seed = 0;
export const setSeed = s => { seed = s >>> 0; };
export function rnd() { if (!seed) return Math.random(); seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
export const rr = (a, b) => a + (b - a) * rnd();
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const FLAVOR = { choc: { name: '巧克力', color: 0x8a3c12 }, milk: { name: '牛奶', color: 0xfffcf5 }, straw: { name: '草莓', color: 0xff8088 }, soft: { name: '霜淇淋', color: 0xfffdf8 }, ice: { name: '刨冰', color: 0xd8e7f0 } };

/* ---------- 程式產生的紋理 ---------- */
const S = 256;
function noise(px, py, sd) { // 可無縫拼接的雜訊
  const g = new Float32Array(px * py); let s = sd; for (let i = 0; i < g.length; i++) { s = (s * 16807) % 2147483647; g[i] = s / 2147483647; }
  return (u, v) => { const x = u * px, y = v * py, xi = Math.floor(x), yi = Math.floor(y), f = t => t * t * (3 - 2 * t), a = f(x - xi), b = f(y - yi), q = (i, j) => g[((j % py + py) % py) * px + (i % px + px) % px]; return (q(xi, yi) * (1 - a) + q(xi + 1, yi) * a) * (1 - b) + (q(xi, yi + 1) * (1 - a) + q(xi + 1, yi + 1) * a) * b; };
}
const KIND = {
  clay: { n: .75, tint: .1, rough: .82, h: () => { const a = noise(6, 6, 11), b = noise(20, 20, 7), c = noise(70, 70, 5); return (u, v) => { const d = a(u, v); return d * .7 + b(u, v) * .25 + c(u, v) * .08 + Math.sin((v + d * .16) * 150) * .016 * Math.max(0, a(v, u) - .45) * 4; }; } },
  wood: { n: .5, tint: .3, rough: .75, h: () => { const a = noise(3, 14, 3), b = noise(4, 90, 9); return (u, v) => { const w = a(u, v); return .5 + .3 * Math.sin((v * 9 + w * 1.6) * 6.283) * .6 + b(u, v) * .35; }; } },
  metal: { n: .35, tint: .08, rough: .36, h: () => { const a = noise(4, 128, 21), b = noise(5, 5, 4); return (u, v) => a(u, v) * .5 + b(u, v) * .5; } },
  ice: { n: 2, tint: .16, rough: .62, h: () => { const a = noise(12, 12, 31), b = noise(40, 40, 8), c = noise(90, 90, 2); return (u, v) => a(u, v) * .5 + Math.pow(b(u, v), 2) * .4 + c(u, v) * .2; } },
  stone: { n: .8, tint: .2, rough: .55, h: () => { const a = noise(8, 8, 13), b = noise(100, 100, 17); return (u, v) => a(u, v) * .45 + (b(u, v) > .8 ? .5 : .15); } },
};
const texCache = {}, matCache = {};
function tex(kind) {
  if (texCache[kind]) return texCache[kind];
  const K = KIND[kind], f = K.h(), H = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) H[y * S + x] = f(x / S, y / S);
  const mk = fill => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), d = g.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const p = fill(x, y), i = (y * S + x) * 4; d.data[i] = p[0]; d.data[i + 1] = p[1]; d.data[i + 2] = p[2]; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const map = mk((x, y) => { const v = 255 * (1 - K.tint * (1 - clamp(H[y * S + x], 0, 1))); return [v, v, v]; }); map.colorSpace = THREE.SRGBColorSpace;
  const at = (x, y) => H[((y + S) % S) * S + (x + S) % S];
  const nm = mk((x, y) => { const n = V((at(x - 1, y) - at(x + 1, y)) * K.n * 3, (at(x, y + 1) - at(x, y - 1)) * K.n * 3, 1).normalize(); return [n.x * 127 + 128, n.y * 127 + 128, n.z * 127 + 128]; });
  return texCache[kind] = { map, nm };
}
export function mat(kind, color, o = {}) {
  const key = kind + color + JSON.stringify(o); if (matCache[key]) return matCache[key];
  const t = tex(kind), m = new THREE.MeshStandardMaterial({ color, map: t.map, normalMap: t.nm, roughness: KIND[kind].rough, metalness: kind === 'metal' ? .75 : 0, ...o });
  return matCache[key] = m;
}
export const iceMat = f => f === 'soft' ? mat('clay', FLAVOR.soft.color, { roughness: .4, map: null, normalMap: null }) : mat('ice', FLAVOR[f].color);
/** 霜淇淋：滑順有光澤，凹處的深淺存在頂點顏色裡 */
let softM; export const softMat = () => softM ||= new THREE.MeshStandardMaterial({ color: FLAVOR.soft.color, roughness: .4, vertexColors: true, side: THREE.DoubleSide });

/** 字的深色 */
export const INK = '#22324a';
const paper = (w, draw, o) => { const c = document.createElement('canvas'); c.width = c.height = w; draw(c.getContext('2d'), w); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, normalMap: tex('clay').nm, ...o }); };
/** 大圓點牆：圓點直徑 20～50 公分，遠看不會閃。牆的貼圖座標是每公尺 .5，圖樣每 1.8 公尺重複 */
export function dots(bg, a, b) {
  const m = paper(512, (g, w) => { g.fillStyle = bg; g.fillRect(0, 0, w, w); for (const [x, y, r, c] of [[.25, .25, .125, a], [.75, .75, .125, a], [.75, .25, .062, b], [.25, .75, .062, b]]) { g.fillStyle = c; g.beginPath(); g.arc(x * w, y * w, r * w, 0, 7); g.fill(); } }, { roughness: .7 }); m.map.repeat.setScalar(1 / .9); m.normalScale.setScalar(.4); return m;
}
/** 大格亮面磚：80 公分一格，淺米與霧藍，對比放低；每格深淺稍微不同，像手工磚 */
export function checker() {
  return paper(1024, (g, w) => { const n = 4, q = w / n; g.fillStyle = '#b9ad95'; g.fillRect(0, 0, w, w); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = ((i * 7 + j * 5) % 4) * 1.6, l = (i + j) % 2 ? [205, 21, 63 - k] : [38, 34, 85 - k]; g.fillStyle = `hsl(${l[0]} ${l[1]}% ${l[2]}%)`; g.beginPath(); g.roundRect ? g.roundRect(i * q + 3, j * q + 3, q - 6, q - 6, 12) : g.rect(i * q + 3, j * q + 3, q - 6, q - 6); g.fill(); } }, { roughness: .32, normalScale: new THREE.Vector2(.25, .25) });
}
/** 整間店的光：少一點平均的環境光、主光強一點，暗處帶顏色；色調映射用不會把顏色洗淡的 Neutral */
export function setMood(renderer, scene, sun) {
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.14; scene.background = new THREE.Color(0xb4c9d3); scene.environmentIntensity = .52; scene.traverse(o => { if (o.isHemisphereLight) { o.color.set(0xffffff); o.groundColor.set(0xd9cfc4); o.intensity = 1.1; } }); sun.color.set(0xfff3e4); sun.intensity = 1.75; sun.shadow.intensity = .85;
}

/** 依比例混合口味顏色，並維持高飽和。list：[[口味, 量], ...] */
export function mixColor(list) { const c = new THREE.Color(0, 0, 0), t = list.reduce((a, b) => a + b[1], 0) || 1, k = new THREE.Color(), h = {}; for (const [f, w] of list) { k.set(FLAVOR[f].color); c.r += k.r * w / t; c.g += k.g * w / t; c.b += k.b * w / t; } c.getHSL(h); return c.setHSL(h.h, Math.min(1, h.s * 1.2), h.l); }

/* ---------- 造型小工具 ---------- */
export function mesh(g, m, x = 0, y = 0, z = 0, sh = true) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = sh; return o; }
export function rbox(w, h, d, r = .015) { // 圓角方塊
  r = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r;
  s.moveTo(-a, -b - r); s.lineTo(a, -b - r); s.absarc(a, -b, r, -Math.PI / 2, 0); s.lineTo(a + r, b); s.absarc(a, b, r, 0, Math.PI / 2); s.lineTo(-a, b + r); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.lineTo(-a - r, -b); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(d - 2 * r, .001), bevelEnabled: true, bevelSize: r * .6, bevelOffset: -r * .6, bevelThickness: r, bevelSegments: 2, curveSegments: 3 }); g.translate(0, 0, -(d - 2 * r) / 2); return g;
}
export const lathe = (pts, n = 28) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);
export function lumpy(g, amp, f = 9, sd = 1) { // 手捏的不規則感
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = amp * (Math.sin(x * f + sd) * Math.sin(y * f * 1.1 + sd * 2) + Math.sin(z * f * .9 + sd * 3) * Math.cos((x + y) * f * 1.7)); p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d); }
  g.computeVertexNormals(); return g;
}

/* ---------- 音效（全部即時合成） ---------- */
let ac, out, nb;
export function audioOn() { if (ac) { if (ac.state !== 'running') ac.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; wire(new C()); }
/** 音效的總出口：平常原音，太多聲音疊在一起時柔柔壓住，最大到 .92，不會爆音 */
function wire(c) { ac = c; out = ac.createGain(); out.gain.value = .25; const w = ac.createWaveShaper(), k = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2, a = Math.abs(x); k[i] = Math.sign(x) * (a < .6 ? a : .6 + .32 * Math.tanh((a - .6) / .32)); } w.curve = k; out.connect(w).connect(ac.destination); nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
/** 把 f 排出來的音效算成一段聲音（試聽檔和測試用） */
export function renderSound(sec, f, sr = 44100) { const old = [ac, out, nb], c = new OfflineAudioContext(1, Math.ceil(sec * sr), sr); wire(c); try { f(); } finally { [ac, out, nb] = old; } return c.startRendering(); }
/** 音樂和音效共用同一個聲音裝置；第一次觸控之前是 undefined */
export const audio = () => ac;
export function hiss(type, f0, f1, dur, vol, q = 1, when = 0) { if (!ac) return; const t = ac.currentTime + when, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur); s.onended = () => g.disconnect(); }
export function tone(type, f0, f1, dur, vol, when = 0) { if (!ac) return; const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur); o.onended = () => g.disconnect(); }
/** 塑膠玩具「逼」：有起音和收尾的短聲，濾掉刺耳的高音 */
export function beep(f0, f1, dur, vol, when = 0) { if (!ac) return; const t = ac.currentTime + when, g = ac.createGain(), f = ac.createBiquadFilter(), l = [['square', 1, .55], ['triangle', 1.006, .7]].map(([y, k, v]) => { const o = ac.createOscillator(), a = ac.createGain(); o.type = y; a.gain.value = v; o.frequency.setValueAtTime(f0 * k, t); o.frequency.exponentialRampToValueAtTime(f1 * k, t + dur * .35); o.frequency.exponentialRampToValueAtTime(f1 * .9 * k, t + dur); o.connect(a).connect(f); return o; }); f.type = 'lowpass'; f.frequency.value = 3400; f.Q.value = .6; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.setValueAtTime(vol, t + dur * .6); g.gain.linearRampToValueAtTime(.0001, t + dur); f.connect(g).connect(out); for (const o of l) { o.start(t); o.stop(t + dur + .01); } l[0].onended = () => g.disconnect(); }
export const sfx = {
  /** 逼逼槌：壓下去「逼」，彈回來再輕輕一聲；k 是大小聲，r 是音高 */
  squeak(k = 1, r = 1) { r *= .92 + .18 * Math.random(); /* 不動用遊戲的種子亂數 */ beep(880 * r, 1330 * r, .1, .62 * k); hiss('bandpass', 2300, 1500, .05, .16 * k, 1); beep(1080 * r, 860 * r, .075, .3 * k, .125); },
  scoop() { hiss('bandpass', 900, 350, .28, .5, 1.5); }, put() { tone('sine', 190, 110, .12, .35); hiss('lowpass', 700, 200, .1, .3); },
  take() { tone('triangle', 420, 560, .07, .18); }, soft() { hiss('bandpass', 380, 300, .16, .12, 3); },
  whoosh(p) { hiss('bandpass', 500, 1600 + p * 1200, .22, .3 + p * .4, 1.2); },
  splat(p, g = 1) { hiss('lowpass', 1800 + p * 1500, 140, .28 + p * .2, (.7 + p * .6) * g); tone('sine', 130, 42, .2 + p * .15, (.6 + p * .5) * g); hiss('bandpass', 700, 250, .3, .4 * g, 4, .05); },
  clack(p = .5) { tone('triangle', 520, 240, .06, .3 * p); hiss('highpass', 2000, 900, .04, .2 * p); }, thud(p) { tone('sine', 110, 45, .22, .5 * p + .2); hiss('lowpass', 500, 100, .15, .4 * p); },
  coin() { [0, .06, .13].forEach((w, i) => tone('sine', 2100 + i * 380, 2000 + i * 380, .16, .14, w)); },
  register() { hiss('bandpass', 700, 300, .12, .4); tone('sine', 1568, 1568, .5, .22, .1); tone('sine', 2093, 2093, .6, .16, .18); sfx.coin(); },
  bell() { tone('sine', 1320, 1310, .5, .12); tone('sine', 1760, 1750, .6, .08, .12); }, happy() { [523, 659, 784].forEach((f, i) => tone('triangle', f, f, .16, .16, i * .08)); }, meh() { tone('triangle', 330, 240, .3, .16); },
  blend() { hiss('bandpass', 420, 520, .13, .3, 5); tone('sawtooth', 150, 156, .12, .06); }, glug() { hiss('lowpass', 500, 260, .12, .25, 4); }, plop() { tone('sine', 260, 90, .13, .35); hiss('lowpass', 900, 200, .12, .3); },
  unlock() { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .24, .2, i * .09)); tone('sine', 2093, 2100, .5, .1, .36); hiss('highpass', 3000, 6000, .5, .1, 1, .3); }, shave() { hiss('highpass', 2600, 1700, .12, .2, 1.5); hiss('bandpass', 700, 520, .12, .16, 5); }, step() { tone('sine', 880, 990, .12, .12); },
  mop() { hiss('bandpass', 620, 1250, .2, .16, 2.2); hiss('lowpass', 420, 240, .16, .12, 3); },
  angry() { tone('sawtooth', 190, 120, .22, .1); tone('sawtooth', 170, 90, .28, .1, .18); }, oof() { tone('triangle', 420, 170, .24, .22); },
  /** 自己被打到的「喔」：短、低、近 */ ow() { tone('triangle', 330, 185, .15, .26, .06); tone('sine', 660, 380, .1, .07, .06); },
};
export const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch { } };

/* ---------- 模型庫 ---------- */
export const models = {}; let extra = async () => null;
/** 之後才需要的模型（多人模式的店員） */
export const loadExtra = k => extra(k);
export async function loadModels(onProgress) {
  /** 下載失敗自動再試，最多 3 次，間隔越來越長 */
  const again = async f => { for (let i = 0; ; i++) try { return await f(); } catch (e) { if (i >= 3) throw e; await new Promise(r => setTimeout(r, [400, 1200, 3000][i])); } };
  let man; try { man = await again(async () => { const r = await fetch('assets/models/manifest.json', { cache: 'no-cache' }); if (!r.ok) throw r.status; return r.json(); }); } catch { return; }
  const L = new GLTFLoader(); const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js'); L.setMeshoptDecoder(MeshoptDecoder);
  const all = Object.entries(man.models || man), list = all.filter(([k]) => !/^(staff|suit|thug|dish_|prop_)/.test(k)); let n = 0; /* 店員只有多人模式才用到，特殊客人配料解鎖後才來，都等需要時再下載 */ extra = async k => { const e = all.find(e => e[0] === k); if (!e || models[k]) return models[k]; const [g, l] = await Promise.all([again(() => L.loadAsync('assets/models/' + e[1].file)), e[1].lod ? again(() => L.loadAsync('assets/models/' + e[1].lod)).catch(() => null) : null]); return models[k] = { ...e[1], scene: g.scene, far: l && l.scene }; };
  await Promise.all(list.map(async ([k, info]) => { try { const g = await again(() => L.loadAsync('assets/models/' + (info.file || k + '.glb'))); models[k] = { ...info, scene: g.scene }; if (info.lod) { const l = await again(() => L.loadAsync('assets/models/' + info.lod)).catch(() => null); if (l) models[k].far = l.scene; } } catch (e) { console.warn('模型載入失敗，改用內建造型：' + k); } onProgress && onProgress(++n / list.length); }));
}
