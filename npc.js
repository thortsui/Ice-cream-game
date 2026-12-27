// 客人：模型與骨架動作、走位、點單、情緒、計分
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { models, mat, mesh, rbox, V, rnd, clamp, damp, ease, sfx, FLAVOR, mixColor } from './kit.js';
import { lockOf } from './progress.js';
import { TOPS, TOP_KEYS, ICE_KEYS, Heap } from './toppings.js';
import { charge } from './progress.js';
import { makeDish } from './dishes.js';
import { shadowKind } from './batch.js';
import { dressUp, styleOf, sizeOf } from './looks.js';
import { BAR, SPOT, TOP, ROOM, ICE, makeCone, makeCup, makeShakeCup, makeBowl, makeSnow, makeBall, makeSwirl, CONE, CUP, BOWL, SHAKE, mute } from './world.js';

/* ---------- 點單機率（容易調整）：奶昔 20%，其他按原比例縮成 80% ---------- */
export const ORDER = { cone: .6, shake: .2, one: .42, soft: .23, two: .2, three: .06, ballSoft: .06, twoSoft: .03, sameTwo: 1 / 3, sameThree: .5, top: .3, top2: .25, // 一球、霜淇淋、兩球、三球、一球加霜淇淋、兩球加霜淇淋；sameThree 是三球裡有重複口味的比例；top2 是要加配料的人裡加兩種的比例
  softShake: .15, shakeTop: .75, shakeTop2: .2, rushShake: .1 }; // 奶昔只用一種口味：霜淇淋奶昔的比例；打好後上面要灑配料、灑兩種的比例；急客人點奶昔的比例
/** 刨冰：加幾種配料的機率（1～4 種）；上面再加一球冰淇淋、加霜淇淋的機率 */
export const ICE_ORDER = { tops: [.36, .37, .2, .07], ball: .14, soft: .05 };
const some = (l, n) => { l = l.slice(); const o = []; while (o.length < n && l.length) o.push(l.splice(Math.floor(rnd() * l.length), 1)[0]); return o; }, nth = p => { let r = rnd(), i = 0; while (i < p.length - 1 && (r -= p[i]) >= 0) i++; return i; };
/** 客人只點已經開放的配料 */ const able = (l, open) => l.filter(k => open(lockOf(k)));
const flavors = open => ['choc', 'milk', 'straw'].filter(f => f === 'milk' || open(f));
const ALL = () => true;
/** 約三成的客人會指定配料，一種或兩種；奶昔的變化都在上面灑的配料，所以比例高一些。open(id) 回答某樣東西解鎖了沒，客人只點已經解鎖的 */
export function makeOrder(open = ALL) { const o = plainOrder(open), s = o.type === 'shake'; if (rnd() < (s ? ORDER.shakeTop : ORDER.top) && open('tops')) { const l = some(able(TOP_KEYS, open), rnd() < (s ? ORDER.shakeTop2 : ORDER.top2) ? 2 : 1); if (l.length > 1) o.tops = l; else o.top = l[0]; } return o; }
/** 刨冰：一碗，加 1～4 種不同的配料，有些人上面還要一球冰淇淋或霜淇淋。plain：還在學做刨冰，先點簡單的 */
export function makeIce(open = ALL, plain = false) { const o = { type: 'bowl', items: ['ice'], tops: some(able(ICE_KEYS, open), plain ? 1 + nth([.6, .4]) : 1 + nth(ICE_ORDER.tops)) }, r = rnd(); if (!plain && r < ICE_ORDER.ball) o.items.push(some(flavors(open), 1)[0]); else if (!plain && r < ICE_ORDER.ball + ICE_ORDER.soft && open('soft')) o.items.push('soft'); return o; }
/** 很急的客人：只點一下子就做得好的 */
export function makeEasy(open = ALL, shop = 0) { if (shop) return makeIce(open, true); const o = { type: open('shake') && rnd() < ORDER.rushShake ? 'shake' : rnd() < ORDER.cone ? 'cone' : 'cup', items: some(open('soft') ? [...flavors(open), 'soft'] : flavors(open), 1) }; if (rnd() < .25 && open('tops')) o.top = some(able(TOP_KEYS, open), 1)[0]; return o; }
/** 客人指定的配料（一種或好幾種） */
export const wants = o => o.tops || (o.top ? [o.top] : []);
function plainOrder(open) {
  const FL = flavors(open), S = open('soft'), N = FL.length; if (N < 2 && !S) return { type: 'cone', items: ['milk'] }; // 開場固定是牛奶甜筒
  const i = Math.floor(rnd() * N), a = FL[i], other = () => N < 2 ? a : FL[(i + 1 + Math.floor(rnd() * (N - 1))) % N];
  if (rnd() < ORDER.shake && open('shake')) return { type: 'shake', items: [S && rnd() < ORDER.softShake ? 'soft' : a] };
  const type = rnd() < ORDER.cone ? 'cone' : 'cup', O = ORDER, two = () => [a, rnd() < O.sameTwo ? a : other()], k = nth([O.one, O.soft, O.two, O.three, O.ballSoft, O.twoSoft]); let items;
  if (k === 1) items = S ? ['soft'] : [a]; else if (k === 2) items = two(); else if (k === 4) items = S ? [a, 'soft'] : [a]; else if (k === 5) items = S ? [...two(), 'soft'] : two(); else if (k < 1) items = [a];
  else if (N < 3 || rnd() < O.sameThree) { const b = other(); items = [[a, a, b], [a, b, a], [a, b, b], [a, a, a]][nth([.3, .3, .3, .1])]; } else items = some(FL, 3);
  return { type, items };
}
/* ---------- 正確度與付款（容易調整） ---------- */
// shakeMin：奶昔要幾份才算足量；挖滿一匙是 0.95 份，所以一球就夠
export const SCORE = { iceMin: .3, flavor: 65, box: 25, extra: 8, size: 10, rMin: .05, rMax: .135, softMin: 70, junk: 8, shakeMin: .9, topMiss: 15, topPay: 20 };
/** made：{bottom:'cone'|'cup'|'spoon'|'shake'|null, extras, items:[{f,r,count}], blended, units, junk}，items 由下往上。
 *  extras 是多疊的甜筒、紙杯、湯匙和加上去的錢（每次算一件）；湯匙當底一定算容器錯誤。
 *  bottom 是由下往上的第一個容器；徒手捧冰球、上面才疊容器時也一樣。 */
export function score(order, made) { const a = base(order, made); return Math.max(0, a - SCORE.topMiss * (wants(order).length - topHits(order, made))); }
/** 指定的配料有加到就算對；同時加了別種、加太多、沒點卻加都不扣分 */
export const topHits = (order, made) => wants(order).filter(k => made.tops && made.tops[k]).length;
function base(order, made) {
  const S = SCORE, shakeO = order.type === 'shake', shakeM = made.bottom === 'shake';
  if (shakeO || shakeM) {
    const need = new Set(order.items), have = new Set(made.items.map(m => m.f)), hit = [...need].filter(f => have.has(f)).length, all = new Set([...need, ...have]).size, real = shakeO && shakeM && made.blended;
    let fl = S.flavor * hit / all; if (!real) fl = Math.min(fl, S.flavor / 2); fl = Math.max(0, fl - S.junk * (made.junk || 0));
    return Math.round(fl + (shakeO && shakeM ? S.box : 0) + (real && made.units >= S.shakeMin ? S.size : 0));
  }
  const n = Math.max(order.items.length, made.items.length), hit = order.items.filter((f, i) => made.items[i] && made.items[i].f === f).length;
  const ok = made.items.filter(m => m.f === 'ice' ? m.u >= S.iceMin : m.f === 'soft' ? m.count >= S.softMin : m.r >= S.rMin - 1e-6 && m.r <= S.rMax + 1e-6).length;
  return Math.round(S.flavor * hit / n + (made.bottom === order.type ? Math.max(0, S.box - S.extra * made.extras) : 0) + (made.items.length ? S.size * ok / made.items.length : 0));
}
export const pay = (n, a, top = 0) => Math.max(5, Math.round((45 + 40 * n) * Math.pow(a / 100, 1.4) / 5) * 5) + SCORE.topPay * top;
/** 目前的售價：原價乘上解鎖階段的倍率；配料加價和扣分同比例 */
export const price = (order, made, a, total) => charge(pay(order.items.length, a, 0), total) + charge(SCORE.topPay * topHits(order, made), total);
export const verdict = a => a >= 95 ? '完美！' : a >= 70 ? '好吃！' : a >= 45 ? '還行吧…' : '這不是我要的…';

/* ---------- 頭上的 3D 對話框 ---------- */
let bubG, tailG, cupG, domeG; const strawG = new THREE.CylinderGeometry(.007, .007, .17, 10), wordG = new THREE.PlaneGeometry(.6, .225), nameG = new THREE.PlaneGeometry(.36, .09), nameG2 = new THREE.PlaneGeometry(.36, .153), clockG = new THREE.PlaneGeometry(.2, .2);
class Bubble {
  constructor(scene) { this.g = new THREE.Group(); bubG ||= rbox(.46, .52, .06, .05); tailG ||= new THREE.ConeGeometry(.05, .12, 14); const m = mat('clay', 0xf4eee0), t = mesh(tailG, m, 0, -.3, 0, false); t.rotation.x = Math.PI; this.box = new THREE.Group(); this.box.add(mesh(bubG, m, 0, 0, 0, false), t); this.g.add(this.box); scene.add(this.g); this.s = 0; this.want = 0; this.scene = scene; }
  order(o) {
    if (o.type === 'none') return; if (o.type === 'dish') { const g = this.inner = makeDish(o.dish); g.position.z = .1; g.traverse(m => { m.castShadow = false; }); this.box.add(g); return; } // 亂點餐的客人
    const g = this.inner = new THREE.Group(), r = .062; let y;
    if (o.type === 'shake') { // 滿到杯口的奶昔（配料灑在鼓起的表面上），旁邊放一球同口味的冰
      const p = g.sub = new THREE.Group(); p.position.x = .038; g.add(p); p.add(makeShakeCup()); cupG ||= new THREE.CylinderGeometry(SHAKE.r1 - .002, SHAKE.r0, SHAKE.h - SHAKE.y0 - .004, 26); domeG ||= new THREE.SphereGeometry(1, 26, 12, 0, 6.2832, 0, Math.PI / 2); this.cm = new THREE.MeshStandardMaterial({ color: mixColor(o.items.map(f => [f, 1])), roughness: .4 }); const d = mesh(domeG, this.cm, 0, SHAKE.h - .002, 0); d.scale.set(SHAKE.r1 - .001, .026, SHAKE.r1 - .001); const st = mesh(strawG, mat('clay', 0x8ba09b), .024, SHAKE.h + .035, -.018); st.rotation.z = -.2; p.add(mesh(cupG, this.cm, 0, (SHAKE.h + SHAKE.y0 - .004) / 2, 0), d, st);
      const f = o.items[0], s = f === 'soft', b = s ? makeSwirl() : makeBall(f); b.scale.setScalar(s ? .1 / b.userData.h : .042); b.position.set(-.062, s ? 0 : .042, .02); g.add(b); y = SHAKE.h + .1; }
    else { const C = o.type === 'cone' ? CONE : o.type === 'bowl' ? BOWL : CUP; g.add(o.type === 'cone' ? makeCone() : o.type === 'bowl' ? makeBowl() : makeCup()); y = C.h; o.items.forEach((f, i) => { if (f === 'ice') { const s = makeSnow(); s.scale.set(BOWL.r * .98, BOWL.r * 1.05, BOWL.r * .98); s.position.y = y - .008; g.add(s); y += BOWL.r * 1.05; } else if (f === 'soft') { const s = makeSwirl(); s.scale.setScalar(.155 / s.userData.h); s.position.y = y - .004; g.add(s); y += .15; } else { const b = makeBall(f); b.scale.setScalar(r); b.position.y = y + (i ? r * .72 : r * .45); g.add(b); y = b.position.y + r; } }); }
    this.heaps = []; const tl = wants(o); if (o.type === 'bowl') tl.forEach((k, i) => { // 刨冰：每種配料各一小堆，放在雪堆正面
      const n = tl.length, a = n < 2 ? 0 : (i / (n - 1) - .5) * 1.75, h = new Heap({ r: .036 }, { size: 1.25, shadow: false }); h.add(k, Math.round(TOPS[k].pinch * 1.3)); const e = .62, d = V(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); h.g.position.copy(d).multiplyScalar(BOWL.r * .97).y += BOWL.h - .008; h.g.quaternion.setFromUnitVectors(V(0, 1, 0), d); g.add(h.g); this.heaps.push(h); });
    else if (tl.length) { // 配料：放大顆粒灑在最上面（兩種就混在一起），下面再寫名稱
      const sh = o.type === 'shake', soft = o.items[o.items.length - 1] === 'soft', hp = new Heap(sh ? { ball: true, r: SHAKE.r1, k: .026 / SHAKE.r1 } : soft ? { r: .034 } : { ball: true, r }, { size: 1.5, shadow: false }); for (const k of tl) hp.add(k, k === 'jam' ? 5 : Math.round(TOPS[k].pinch * (sh || soft ? 1.6 : 2.2) / tl.length ** .6)); hp.g.position.y = sh ? SHAKE.h - .002 : soft ? y - .035 : y - r; (g.sub || g).add(hp.g); this.heaps.push(hp); y += sh ? 0 : .02; }
    let low = 0; if (tl.length) { // 名稱：太長就分兩行，字才夠大
      const nm = tl.map(k => TOPS[k].name), l = nm.length < 2 ? ['＋' + nm[0]] : nm.join('').length < 6 ? [nm.join(' ')] : nm.length < 3 ? nm : [nm.slice(0, 2).join(' '), nm.slice(2).join(' ')]; low = l.length > 1 ? .062 : 0; const H = l.length > 1 ? 136 : 80, c = document.createElement('canvas'); c.width = 320; c.height = H; const q = c.getContext('2d'); q.fillStyle = '#5e4a3a'; let fz = 60; do q.font = `bold ${fz}px "Noto Sans TC","Microsoft JhengHei",sans-serif`; while (Math.max(...l.map(s => q.measureText(s).width)) > 312 && --fz > 20); q.textAlign = 'center'; l.forEach((s, i) => q.fillText(s, nm.length > 1 ? 160 : 150, 57 + i * 64)); const t = this.lt = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const p = this.label = new THREE.Mesh(low ? nameG2 : nameG, new THREE.MeshBasicMaterial({ map: t, transparent: true })); p.position.set(0, low ? -.172 : -.2, .036); this.box.add(p); }
    if (low) { this.tall = 1.18; this.box.children[0].scale.y = this.tall; this.box.children[0].position.y = .047; } const room = tl.length ? low ? .38 : .35 : .42, k = Math.min(1.35, room / y); g.scale.setScalar(k); g.position.set(0, -y * k / 2 + (tl.length ? low ? .105 : .045 : 0), .1); g.traverse(m => { m.castShadow = false; }); this.box.add(g);
  }
  say(text, color) { if (this.inner) this.inner.visible = false; if (this.label) this.label.visible = false; const c = document.createElement('canvas'); c.width = 512; c.height = 192; const g = c.getContext('2d'); g.font = `bold ${text.length > 5 ? 66 : 104}px "Noto Sans TC","Microsoft JhengHei",sans-serif`; g.textAlign = 'center'; g.fillStyle = color; g.fillText(text, 256, 125); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const p = this.txt = new THREE.Mesh(wordG, new THREE.MeshBasicMaterial({ map: t, transparent: true })); p.position.z = .038; this.box.children[0].scale.set(1.4, .46, 1); this.box.children[0].position.y = 0; this.box.children[1].position.y = -.16; this.box.add(p); this.s = .4; }
  /** 說完話之後，換回訂單的圖 */
  ask() { if (this.txt) { this.txt.removeFromParent(); this.txt.material.map.dispose(); this.txt.material.dispose(); this.txt = null; } if (this.inner) this.inner.visible = true; if (this.label) this.label.visible = true; this.box.children[0].scale.set(1, this.tall || 1, 1); this.box.children[0].position.y = this.tall ? .047 : 0; this.box.children[1].position.y = -.3; }
  /** 泡泡左邊的倒數（右上角會被音樂、邀請擋到，左下角會被衝刺鍵擋到）：還剩幾秒、總共幾秒、剩幾秒開始變紅；null 就收起來 */
  clock(left, all, hot) {
    if (left == null) { if (this.ck) this.ck.visible = false; if (this.red) for (const m of this.box.children.slice(0, 2)) m.material = this.plain; return; } const n = Math.max(0, Math.ceil(left)), red = n <= hot; if (!this.ck) { const c = this.cc = document.createElement('canvas'); c.width = c.height = 128; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.ck = new THREE.Mesh(clockG, new THREE.MeshBasicMaterial({ map: t, transparent: true })); this.ck.position.set(-.315, .075, .06); this.box.add(this.ck); this.plain = this.box.children[0].material; this.red = this.plain.clone(); } this.ck.visible = true;
    if (n !== this.cn) { this.cn = n; const q = this.cc.getContext('2d'), a = -Math.PI / 2; q.clearRect(0, 0, 128, 128); q.fillStyle = red ? '#c8321f' : '#fffaf0'; q.beginPath(); q.arc(64, 64, 60, 0, 7); q.fill(); q.lineWidth = 11; q.strokeStyle = red ? '#ffb3a4' : '#ead9bd'; q.beginPath(); q.arc(64, 64, 53, 0, 7); q.stroke(); q.strokeStyle = red ? '#fff' : '#2f6fb5'; q.beginPath(); q.arc(64, 64, 53, a, a + 6.2832 * n / all); q.stroke(); q.fillStyle = red ? '#fff' : '#3b2c22'; q.font = 'bold 66px "Noto Sans TC","Microsoft JhengHei",sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(n, 64, 68); this.ck.material.map.needsUpdate = true; }
    const p = red ? .5 + .5 * Math.sin(left * 6.2832) : 0; this.ck.scale.setScalar(1 + p * .14); if (red) this.red.color.setRGB(.95, .2 + p * .14, .14 + p * .1); for (const m of this.box.children.slice(0, 2)) m.material = red ? this.red : this.plain;
  }
  update(dt, x, y, z, cam) { this.s = damp(this.s, this.want, 9, dt); this.g.visible = this.s > .01; this.g.scale.setScalar(Math.max(.001, this.s)); this.g.position.set(x, y, z); this.g.rotation.y = Math.atan2(cam.x - x, cam.z - z); if (this.inner) this.inner.rotation.y = Math.sin(performance.now() * .0012) * .3; }
  dispose() { this.scene.remove(this.g); for (const h of this.heaps || []) h.dispose(); if (this.ck) { this.ck.material.map.dispose(); this.ck.material.dispose(); this.red.dispose(); } if (this.cm) this.cm.dispose(); if (this.lt) { this.lt.dispose(); this.label.material.dispose(); } if (this.txt) { this.txt.material.map.dispose(); this.txt.material.dispose(); } }
}
let angG; function angerMark() { const g = new THREE.Group(), m = mat('clay', 0xc8493c); angG ||= new THREE.TorusGeometry(.05, .014, 8, 12, Math.PI / 2); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, t = mesh(angG, m, Math.cos(a + .785) * .1, Math.sin(a + .785) * .1, 0, false); t.rotation.z = a + Math.PI; g.add(t); } return g; }

/* ---------- 走路 ---------- */
const run = v => clamp((v - 1.2) / 1.4, 0, 1); // 跑起來時步子變大，而不是只有腳變快
/** 每秒走多少相位（弧度）；leg 是腿長。走路時踩地的腳往後的速度等於身體往前的速度，腳才不會滑 */
export const cadence = (v, leg) => v * Math.PI / (1.04 * leg) / (1 + .45 * run(v));
/** 這個相位的腳在哪裡：前半圈抬腳往前，後半圈踩著地往後，接點速度相同；down 是髖部要降多少，腿才搆得到地 */
export function tread(a, v, leg) { const A = .52 * leg * (1 + .2 * run(v)), k = ((a / Math.PI) % 2 + 2) % 2, down = leg * (.045 + .05 * run(v)); if (k > 1) return { y: 0, z: A * (3 - 2 * k), down }; const s = Math.sin(k * Math.PI); return { y: s * s * leg * .2, z: A * (-1 - 2 * k + 12 * k * k - 8 * k * k * k), down }; }
/* ---------- 骨架工具 ---------- */
const EASE = 20, EASED = ['spine', 'chest', 'head', 'upperArmL', 'upperArmR', 'lowerArmL', 'lowerArmR'], ax = V();
/** 從 a 轉到 b 的旋轉向量（弧度） */
const spin = (a, b) => { const q = q3.copy(a).invert().premultiply(b); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const s = Math.hypot(q.x, q.y, q.z); return V(q.x, q.y, q.z).multiplyScalar(s < 1e-6 ? 2 : 2 * Math.atan2(s, q.w) / s); };
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(); export const wp = o => V().setFromMatrixPosition(o.matrixWorld);
/** 遠景的低面數版：共用同一副骨架，所以換過去動作不會跳。回傳要切換顯示的網格 */
export function farSkins(far, B, body) {
  const out = []; if (!far) return out; far.traverse(o => { if (!o.isSkinnedMesh) return; const bones = o.skeleton.bones.map(b => B[b.name.replace(/\./g, '')]); if (bones.some(b => !b)) return; const m = new THREE.SkinnedMesh(o.geometry, o.material); m.bind(new THREE.Skeleton(bones, o.skeleton.boneInverses), o.bindMatrix); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.visible = false; body.add(m); out.push(m); }); return out;
}
/** 同一個人身上各部位骨頭一樣的，共用一份骨架：每格只算一次、上傳一次 */
export function share(l) { const k = []; for (const s of l) { shadowKind(s); const a = s.skeleton; if (!a) continue; const b = k.find(b => b.bones.length === a.bones.length && b.bones.every((x, i) => x === a.bones[i]) && b.boneInverses.every((m, i) => m.elements.every((v, j) => Math.abs(v - a.boneInverses[i].elements[j]) < 1e-5))); if (b) { if (b !== a) { a.dispose(); s.skeleton = b; } } else k.push(a); } return k.length; }
/** 超過幾公尺換遠景版；近回來時多留半公尺，不會在交界一直切換 */
export const FAR = { at: 4.5, look: { cust_01: 6 }, gap: .5 };
export function farSwap(o, d) { if (!o.far.length) return; const far = d > o.farAt + (o.isFar ? -FAR.gap : 0); if (far === !!o.isFar) return; o.isFar = far; for (const s of o.skins) s.visible = !far; for (const s of o.far) s.visible = far; }
export function turn(b, q) { b.parent.getWorldQuaternion(q1); q2.copy(q1).invert(); b.quaternion.premultiply(q1).premultiply(q).premultiply(q2); b.updateWorldMatrix(false, true); }
export function ik(a, b, c, t, pole) {
  const A = wp(a), B = wp(b), C = wp(c), l1 = A.distanceTo(B), l2 = B.distanceTo(C), d = t.clone().sub(A), R = l1 + l2, s = R * .06, l0 = d.length(), L = Math.max(l0 > R - s ? R - s * Math.exp((R - s - l0) / s) : l0, Math.abs(l1 - l2) + .01); /* 快伸直時慢慢接近，膝蓋、手肘不會突然彈直 */ d.normalize(); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), E = A.clone().addScaledVector(d, x).addScaledVector(p, h);
  turn(a, q3.setFromUnitVectors(B.sub(A).normalize(), E.sub(A).normalize())); const B2 = wp(b), C2 = wp(c); turn(b, q3.setFromUnitVectors(C2.sub(B2).normalize(), A.addScaledVector(d, L).sub(B2).normalize()));
}
function fallback(i, cloth) { // 模型載入失敗時的簡單黏土人
  const g = new THREE.Group(), B = {}, bone = (n, p, x, y, z) => { const b = new THREE.Bone(); b.name = n; b.position.set(x, y, z); p.add(b); return B[n] = b; }, sk = mat('clay', 0xe8b997), cl = mat('clay', cloth ?? [0x8c9aa0, 0xa08c8c, 0x98a088, 0xa39a82][i % 4]), pt = mat('clay', 0x6d6a70), limb = (p, r, l, m) => p.add(mesh(new THREE.CapsuleGeometry(r, l, 6, 12), m, 0, -l / 2 - r * .4, 0));
  bone('hips', g, 0, .78, 0); bone('spine', B.hips, 0, .12, 0); bone('chest', B.spine, 0, .18, 0); bone('neck', B.chest, 0, .2, 0); bone('head', B.neck, 0, .08, 0); B.spine.add(mesh(new THREE.CapsuleGeometry(.16, .28, 8, 18), cl, 0, .1, 0)); B.head.add(mesh(new THREE.SphereGeometry(.15, 24, 18), sk, 0, .12, 0), mesh(new THREE.SphereGeometry(.158, 24, 14, 0, 7, 0, 1.5), mat('clay', 0x5a4436), 0, .135, -.012)); for (const x of [-.05, .05]) B.head.add(mesh(new THREE.SphereGeometry(.014, 8, 8), mat('clay', 0x2c2520), x, .12, .143));
  for (const [s, x] of [['L', 1], ['R', -1]]) { bone('shoulder' + s, B.chest, x * .08, .14, 0); bone('upperArm' + s, B['shoulder' + s], x * .12, 0, 0); bone('lowerArm' + s, B['upperArm' + s], 0, -.24, 0); bone('hand' + s, B['lowerArm' + s], 0, -.22, 0); limb(B['upperArm' + s], .05, .16, cl); limb(B['lowerArm' + s], .042, .15, sk); B['hand' + s].add(mesh(new THREE.SphereGeometry(.05, 14, 10), sk)); bone('upperLeg' + s, B.hips, x * .09, -.02, 0); bone('lowerLeg' + s, B['upperLeg' + s], 0, -.35, 0); bone('foot' + s, B['lowerLeg' + s], 0, -.34, 0); limb(B['upperLeg' + s], .07, .24, pt); limb(B['lowerLeg' + s], .058, .24, pt); B['foot' + s].add(mesh(rbox(.1, .07, .2, .03), mat('clay', 0x5a4a40), 0, -.03, .04)); }
  return g;
}

/** 三個等候位置（x）與離櫃檯的距離；付錢時站在托盤外側 */
export const SLOTS = [0, -1.15, 1.15], WAIT_Z = BAR.oz - .46;
/** 兩間店各自的排隊位置、付錢位置。0＝冰淇淋、1＝刨冰（在 L 型櫃檯正面外側） */
export const SHOPS = [
  { wait: SLOTS.map(x => [x, WAIT_Z]), pay: [[BAR.ox + .42, SPOT.tray[1]], [BAR.ox + .42, SPOT.tray[1] + .62]], tray: 'tray' },
  { wait: [6.75, 5.85, 7.65].map(x => [x, ICE.oz - .46]), pay: [[SPOT.tray2[0] + .1, ICE.oz - .46], [SPOT.tray2[0] + .85, ICE.oz - .46]], tray: 'tray2' },
];
const pt = a => V(a[0], 0, a[1]);
/** 付完錢坐下來吃的機率、吃多久（秒）、店內總人數上限 */
export const STAY = { sit: .5, min: 20, max: 40, crowd: 8 };
/** 客人的狀態名稱；多人連線用順序傳，所以新的加在最後面 */
export const STATES = ['enter', 'wait', 'taste', 'topay', 'pay', 'toseat', 'sit', 'eat', 'stand', 'leave', 'stagger', 'fall', 'angry', 'storm', 'prowl', 'menace', 'hunt', 'glare', 'punch', 'reel', 'aim', 'toshelf', 'pick', 'browse', 'line', 'slip', 'raid', 'loot', 'flee'];
let lastKind = -1; const recent = []; /* 最近來過的打扮：客人 * 10 + 第幾套 */ const headG = new THREE.SphereGeometry(.17, 12, 10);
/** 這一款客人的顏色調淡一點。開店預熱前就要換好，第一次出現才不會臨時編譯 */
export function softTone() { const M = models.cust_05; if (M && !M.muted) { M.muted = true; mute(M.scene, .6); } }
export class Customer {
  constructor(game, slot, order, shop = 0, o = {}) {
    this.game = game; this.slot = slot; this.shop = shop; this.S = SHOPS[shop]; this.order = order || (shop ? makeIce(game.open, !!game.teach && !game.all && !game.teach.done.has('ice')) : makeOrder(game.open)); this.state = 'enter'; this.t = 0; this.ph = rnd() * 6; this.speed = 0; this.vel = V();
    const ks = Object.keys(models).filter(k => k.startsWith('cust_')).sort(), N = ks.length || 8; const used = i => game.customers.some(c => c.kind === i); let i = o.kind, n = 0; if (i == null) do i = Math.floor(rnd() * N); while (n++ < 40 && (i === lastKind || used(i))); if (o.kind == null && (used(i) || i === lastKind)) { const free = [...Array(N).keys()].filter(k => !used(k)); if (free.length) i = free[Math.floor(rnd() * free.length)]; } 
    const look = k => k * 10 + styleOf(o.id, k); if (o.kind == null && !o.look && recent.includes(look(i))) { const l = [...Array(N).keys()].filter(k => k !== lastKind && !recent.includes(look(k))), free = l.filter(k => !used(k)), f = free.length ? free : l; if (f.length) i = f[(o.id || 0) % f.length]; } this.kind = lastKind = i; // 長相都在場時就重複，不能一直找；最近才來過的打扮先不要
    this.style = o.look ? 0 : styleOf(o.id, i); if (!o.look) { recent.push(look(i)); if (recent.length > 14) recent.shift(); }
    const M = o.look ? models[o.look] : models[ks[i]]; softTone(); this.body = M ? clone(M.scene) : fallback(i, o.cloth); const size = M ? sizeOf(i, this.style) : 1; this.body.scale.multiplyScalar(size);
    const g = this.g = new THREE.Group(); this.tilt = new THREE.Group(); this.tilt.add(this.body); g.add(this.tilt); game.scene.add(g); this.yaw = 0;
    this.skins = []; this.B = {}; this.body.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.isSkinnedMesh) { o.frustumCulled = false; o.boundingBox = o.boundingSphere = null; } this.skins.push(o); } if (o.isBone) this.B[o.name.replace(/\./g, '')] = o; });
    this.id = o.id || 0; this.far = farSkins(M && M.far, this.B, this.body); if (M) dressUp(this, i, this.style, M); share([...this.skins, ...this.far]); this.farAt = FAR.look[ks[i]] || FAR.at; g.updateMatrixWorld(true); this.rest = new Map(); for (const b of Object.values(this.B)) this.rest.set(b, [b.position.clone(), b.quaternion.clone()]);
    const y = n => wp(this.B[n]).y, B = this.B; this.h = M ? M.size[1] * size : 1.5; this.dim = { hip: y('hips') - .04, foot: y('footL'), arm: wp(B.upperArmL).distanceTo(wp(B.lowerArmL)) + wp(B.lowerArmL).distanceTo(wp(B.handL)), chest: y('chest'), head: y('head'), leg: wp(B.upperLegL).distanceTo(wp(B.lowerLegL)) + wp(B.lowerLegL).distanceTo(wp(B.footL)), fx: Math.abs(wp(B.upperLegL).x - wp(B.upperLegR).x) / 2 };
    this.side = B.handR.children.some(c => c.isBone) ? 'L' : 'R'; // 沒提東西的那隻手拿冰淇淋
    this.head = new THREE.Mesh(headG); this.torso = new THREE.Mesh(new THREE.CapsuleGeometry(.21, this.h * .42, 4, 12)); for (const p of [this.head, this.torso]) { p.visible = false; p.userData.npc = this; game.scene.add(p); }
    this.bubble = new Bubble(game.scene); this.bubble.order(this.order); this.anger = angerMark(); game.scene.add(this.anger);
    this.w = { hold: 0, reach: 0, dodge: 0, hit: 0, rage: 0, fall: 0, sit: 0, bite: 0, stomp: 0 }; this.reachAt = V(); this.carry = null; g.position.set(0, 0, ROOM.z0 - 1.1); this.path = o.remote ? [] : [V(0, 0, ROOM.z0 + .5), ...game.world.path(V(0, 0, ROOM.z0 + .5), pt(this.S.wait[slot]))]; this.maxSpeed = 1.5; this.eaten = this.ate = 0; this.pushed = V(); this.dodgeT = 0;
  }
  /** 多人：出現時、中途加入時要一起帶過去的額外資料（特殊身分、血量…），在建構子的 o.more 收到 */
  more() { return undefined; }
  /** 多人：途中的變化。房主呼叫 this.say(資料)，每個人的畫面收到 heard(資料) */
  heard(d) { if (d.fear) { this.fear = true; this.dodgeT = 99; this.dodgeK = .75; this.bubble.want = 0; sfx.oof(); } }
  say(d) { this.heard(d); if (this.game.co) this.game.co.say(this, d); }
  get pos() { return this.g.position; }
  /** 正在做的事；滑倒時是滑倒前的那件，位子和保留的東西都還算他的 */
  get doing() { return this.state === 'slip' && this.after ? this.after.state : this.state; }
  /** 面向某個點要轉到幾度 */
  toward(q) { return Math.atan2(q.x - this.pos.x, q.z - this.pos.z); }
  get queued() { return this.doing === 'enter' || this.doing === 'wait'; }
  go(path, state, sp = 1.15) { this.path = path; this.state = state; this.maxSpeed = sp; this.t = 0; }
  /** 去付錢：兩個位置都有人就在後面排隊，有空位再上前 */
  toPay() {
    const L = this.game.customers.filter(c => c !== this && c.shop === this.shop), i = [0, 1].find(n => !L.some(c => c.spot === n && (c.doing === 'topay' || c.doing === 'pay'))), W = this.game.world, far = Math.abs(this.pos.x - this.S.pay[0][0]) > 5.5;
    if (i == null && this.state === 'line') return; let to; if (i != null) { this.spot = i; to = pt(this.S.pay[i]); } else { const q = L.filter(c => c.state === 'line').length, r = .7 * (1 + (q >> 1)); to = pt(this.S.pay[q % 2]).add(this.shop ? V(0, 0, -r) : V(r, 0, 0)); this.lineN = (this.game.lineN = (this.game.lineN || 0) + 1); }
    const via = V(this.S.pay[0][0], 0, -3.5), l = far ? [...W.path(this.pos, via), ...W.path(via, to)] : W.path(this.pos, to); this.go(l, i != null ? 'topay' : 'line'); // 從貨架過來時走外側，不穿過排隊的人
  }
  receive(stack, acc, amount) { this.carry = stack; this.amount = amount; this.told(acc); this.state = 'taste'; this.t = 0; }
  /** 吃了第一口的反應 */
  told(acc) { this.acc = acc; this.bubble.say(verdict(acc), acc >= 70 ? '#5f7f4f' : acc >= 45 ? '#8a6b3c' : '#a5493c'); acc >= 70 ? sfx.happy() : sfx.meh(); this.happy = acc >= 70; }
  get out() { return this.pos.z < ROOM.z0 + .4; }
  exit() { const d = V(0, 0, ROOM.z0 + .5); return this.out ? [V(0, 0, ROOM.z0 - 1.3)] : [...this.game.world.path(this.pos, d), V(0, 0, ROOM.z0 - 1.3)]; }
  leaveSeat() { if (this.seat) { this.seat.used = null; this.seat = null; } this.table = null; }
  /** 找一張站得好好、走得到的空椅子（furniture.js） */
  findSeat() {
    const o = this.game.furn.seat(); if (!o) return false; this.seat = o.f; this.table = o.table; o.f.used = this; this.seatAt = o.f.g.position.clone().setY(0); this.seatYaw = o.yaw; this.front = o.front; this.go(this.game.world.path(this.pos, this.front), 'toseat', 1.3); return true;
  }
  /** 手上的東西被搶走 */
  robbed(by = this.game.player) { const c = this.carry; this.carry = null; this.bubble.want = 0; this.standUp(); this.hitYaw = Math.atan2(by.x - this.pos.x, by.z - this.pos.z); this.w.hit = .5; this.state = 'stagger'; this.t = .2; sfx.oof(); return c; }
  standUp() { if (['sit', 'eat', 'stand'].includes(this.state) && this.seat) { this.pushed.copy(this.front).sub(this.seatAt).multiplyScalar(2.6); this.pos.y = 0; } this.leaveSeat(); }
  hit(dir, power, big) {
    this.w.hit = 1; this.bubble.want = 0; sfx.oof(); if (this.carry) this.game.dropCarry(this); if (this.state === 'fall') return; const sat = ['sit', 'eat', 'stand'].includes(this.state); this.standUp(); big = big || sat;
    this.pushed.copy(dir).setY(0).normalize().multiplyScalar(1.2 + power * 1.6); this.wasHit = true; this.hitYaw = Math.atan2(-dir.x, -dir.z); this.state = big ? 'fall' : 'stagger'; this.t = 0; this.boom = false;
  }
  /** 被空容器丟到：縮一下、不高興，但不離開 */
  annoy() { this.dodge(.7); this.w.hit = .35; this.w.rage = 1; sfx.oof(); }
  dodge(k) { if (['fall', 'stagger', 'slip'].includes(this.state)) return; this.dodgeT = .5 + k * .9; this.dodgeK = k; }
  update(dt, cam) { this.think(dt, cam); this.show(dt, cam); }
  /** 決定要做什麼、走到哪裡（多人時只有房主算） */
  think(dt, cam) {
    this.t += dt; this.game.shelf.think(this); this.game.slip.think(this); const S = this.state, p = this.pos; cam = this.seen = this.game.near ? this.game.near(p) : cam; let sp = 0, face = null; const want = V(); const away = (x, z, r, k, s, d) => { const e = V(p.x - x, 0, p.z - z), q = e.length(); if (q < r && q > .01) { e.normalize(); d.addScaledVector(e, (r - q) * k).addScaledVector(V(-e.z, 0, e.x), (r - q) * s); } };
    if (['enter', 'topay', 'toseat', 'leave', 'storm', 'prowl', 'hunt', 'toshelf', 'line', 'raid', 'flee'].includes(S)) {
      const out = S === 'leave' || S === 'storm' || S === 'flee', reach = () => this.path.length > 1 || out ? .3 : .12; while (this.path.length && Math.hypot(this.path[0].x - p.x, this.path[0].z - p.z) < reach()) this.path.shift(); // 到轉折點直接接下一段，不停一格
      if (!this.path.length) { this.arrive(); if (S === 'line') face = this.toward(this.game.world[this.S.tray].pos); } else { const t = this.path[0], d = V(t.x - p.x, 0, t.z - p.z), L = d.length(); d.normalize(); for (const o of this.game.customers) if (o !== this) away(o.pos.x, o.pos.z, .62, 2.6, 1.6, d); for (const f of this.game.world.furniture) if (f !== this.seat && !this.ghost) away(f.g.position.x, f.g.position.z, f.r + .16, 5, 2, d); for (const q of this.game.folks()) away(q.x, q.z, .7, 4, 2, d); d.normalize(); sp = (this.maxSpeed || 1.15) * (this.path.length === 1 && !out ? clamp(L * 2.2, .25, 1) : 1); want.copy(d).multiplyScalar(sp); face = Math.atan2(d.x, d.z); }
    } else if (S === 'wait') face = 0; /* 等餐時正對櫃檯（兩間店的櫃檯都在 +z 那一側），不跟著店員轉 */ else if (S === 'taste') face = this.toward(cam); else if (S === 'pay') face = Math.atan2(this.reachAt.x - p.x, this.reachAt.z - p.z); else if (S === 'sit' || S === 'eat' || S === 'stand') face = this.seatYaw; else face = this.hitYaw;
    { const v = this.vel, k = ['sit', 'eat', 'stand', 'fall', 'slip'].includes(S) ? v.set(0, 0, 0) && 1 : 9, a = Math.exp(-k * dt), g = (1 - a) / k; p.x += want.x * dt + (v.x - want.x) * g; p.z += want.z * dt + (v.z - want.z) * g; v.sub(want).multiplyScalar(a).add(want); if (sp && v.lengthSq() > .04) face = Math.atan2(v.x, v.z); } // 起步、轉彎、停下都是漸變
    if (S === 'taste' && this.t > 1.7) { this.bubble.want = 0; this.toPay(); }
    if (S === 'topay' && this.t > 14) this.toPay(); if (S === 'line' && !this.game.customers.some(c => c !== this && c.shop === this.shop && c.state === 'line' && c.lineN < this.lineN)) this.toPay();
    if (S === 'pay') { this.reachAt.copy(this.game.world[this.S.tray].pos).setY(TOP + .07); if (this.t > .75 && !this.paid) { this.paid = true; this.game.putMoney(this.amount, wp(this.B['hand' + this.free]), this.shop); } if (this.t > 1.5 && !(rnd() < STAY.sit && this.findSeat())) this.go(this.exit(), 'leave'); }
    if (S === 'toseat' && (this.seat.up < .9 || this.seat.g.position.distanceTo(V(this.seatAt.x, this.seat.hh, this.seatAt.z)) > .15)) { this.leaveSeat(); if (!this.findSeat()) this.go(this.exit(), 'leave'); }
    if (S === 'sit') { const k = ease(this.t / .8); p.lerpVectors(this.front, this.seatAt, k); if (this.t > .8) { this.state = 'eat'; this.t = 0; this.stay = STAY.min + rnd() * (STAY.max - STAY.min); } }
    if (S === 'eat') { p.copy(this.seatAt); const k = Math.min(1, this.t / this.stay); if (this.carry && k > this.eaten + .02) this.eaten = k; if (this.seat.up < .9 || this.seat.b.position.distanceTo(V(this.seatAt.x, this.seat.hh, this.seatAt.z)) > .14) { this.hit(V(this.seat.b.velocity.x + .01, 0, this.seat.b.velocity.z), .3, true); } else if (this.t > this.stay) { this.state = 'stand'; this.t = 0; } }
    if (S === 'stand') { const k = ease(this.t / .8); p.lerpVectors(this.seatAt, this.front, k); if (this.t > .8) { this.leaveSeat(); this.go(this.exit(), 'leave'); } }
    if ((S === 'stagger' && this.t > .75) || (S === 'fall' && this.t > 2.3)) { this.state = 'angry'; this.t = 0; sfx.angry(); } else if (S === 'angry' && this.t > 1.25) this.go(this.exit(), 'storm', 2.6);
    if (this.pushed.lengthSq() > .001) { p.addScaledVector(this.pushed, dt); this.pushed.multiplyScalar(Math.exp(-4.5 * dt)); }
    if (p.z > ROOM.z0 + .3) { p.x = clamp(p.x, ROOM.x0 + .3, ROOM.x1 - .3); if (S !== 'leave' && S !== 'storm' && S !== 'flee') p.z = Math.max(p.z, ROOM.z0 + .3); } this.game.world.push(p, .34);
    if (face != null) { const d = ((face - this.yaw) % 6.28319 + 9.42478) % 6.28319 - Math.PI; this.turnV = ((this.turnV || 0) + 169 * d * dt) / (1 + 26 * dt + 169 * dt * dt); this.yaw += this.turnV * dt; } /* 轉身有起步和收尾，不會第一格就轉一大截 */ this.g.rotation.y = this.yaw; this.speed = damp(this.speed, sp, 10, dt); this.ph += cadence(this.speed, this.dim.leg) * dt;
  }
  /** 多人的訪客：照房主的快照擺位置和狀態 */
  sync(s, dt) {
    this.pos.set(s.x, s.y, s.z); this.yaw = this.g.rotation.y = s.yaw; this.speed = s.speed; this.ph += cadence(s.speed, this.dim.leg) * dt; this.t = s.age; this.eaten = Math.max(this.eaten, s.eaten); const S = s.state; if (S === this.state) return; const old = this.state; this.state = S; if (['wait', 'toshelf', 'pick', 'browse'].includes(S)) { this.bubble.want = 1; if (S === 'wait' && old === 'enter') sfx.bell(); } else if (S !== 'taste') this.bubble.want = 0; if (S === 'angry') sfx.angry(); if (S === 'fall' || S === 'slip') this.boom = false; if (S === 'slip') { this.w.hit = .5; sfx.oof(); } if (S === 'stagger' || S === 'fall') this.wasHit = true; if (S === 'pick') this.reachAt.set(ROOM.x0 + .3, 1, this.pos.z); if (S === 'pay') this.reachAt.copy(this.game.world[this.S.tray].pos).setY(TOP + .07);
  }
  /** 被丟到的樣子；真正的反應由房主決定 */
  flinch() { this.w.hit = 1; this.bubble.want = 0; sfx.oof(); }
  /** 動作、表情、對話框（每個人自己畫） */
  show(dt, eye) {
    const S = this.state, W = this.w, cam = this.seen || eye; { const c = this.t % 2.6; if (S === 'sit') W.sit = ease(this.t / .8); else if (S === 'eat') W.sit = 1; else if (S === 'stand') W.sit = 1 - ease(this.t / .8); else W.sit = damp(W.sit, 0, 9, dt); W.bite = damp(W.bite, S === 'eat' && c > 1.2 && c < 2.2 ? 1 : 0, 7, dt); if (this.carry && this.eaten > this.ate) { this.ate = this.eaten; this.carry.consume(this.eaten); } }
    this.dodgeT -= dt; const w = (k, v, s = 9) => { W[k] = damp(W[k], v, s, dt); }; w('hold', this.carry ? 1 : 0, 6); w('reach', (S === 'pay' || S === 'loot') && this.t < 1.05 || S === 'pick' ? 1 : 0, S === 'pick' ? 12 : 7); w('dodge', this.dodgeT > 0 ? this.dodgeK : 0, 12); w('hit', 0, 2.6); w('stomp', S === 'angry' ? 1 : 0, 9); if (this.jolt > .001) this.jolt = damp(this.jolt, 0, 4.5, dt); else this.jolt = 0; w('rage', S === 'angry' || S === 'storm' && !this.fear ? 1 : 0, 7);
    W.fall = S === 'fall' ? (this.t < .42 ? ease(this.t / .42) : this.t < 1.35 ? 1 : 1 - ease((this.t - 1.35) / .95)) : S === 'slip' ? (this.t < .32 ? ease(this.t / .32) : this.t < 1.1 ? 1 : 1 - ease((this.t - 1.1) / .85)) : damp(W.fall, 0, 10, dt); if ((S === 'fall' && this.t > .4 || S === 'slip' && this.t > .3) && !this.boom) { this.boom = true; sfx.thud(.8); this.game.shake(.012); }
    this.pose(cam); this.smooth(dt); const hp = wp(this.B.head), top = hp.y + .28 + this.h * .1, an = this.anger, as = W.rage * (1 + Math.sin(this.t * 11) * .1); this.bubble.update(dt, hp.x, Math.min(top + .32, 2.35), hp.z, eye); an.visible = as > .02; an.scale.setScalar(Math.max(.001, as)); an.position.set(hp.x, top + .1, hp.z); an.rotation.y = Math.atan2(eye.x - hp.x, eye.z - hp.z);
    this.head.position.copy(hp).y += .09; const c = wp(this.B.chest), u = wp(this.B.hips); this.torso.quaternion.setFromUnitVectors(V(0, 1, 0), c.clone().sub(u).normalize()); this.torso.position.copy(c.lerp(u, .55)); this.head.updateMatrixWorld(); this.torso.updateMatrixWorld();
  }
  /** 手臂、身體、頭用彈簧跟上這一格的姿勢：狀態切換時不會一格就跳過去，平順的動作不會落後 */
  smooth(dt) {
    if (!(dt > 0)) return; const E = this.ez ||= EASED.map(n => ({ b: this.B[n], q: null, to: null, v: V() })), n = Math.ceil(dt / .017), h = dt / n; for (const e of E) {
      const now = e.b.quaternion; if (!e.q) { e.q = now.clone(); e.to = now.clone(); continue; } const f = spin(e.to, now).divideScalar(dt); f.clampLength(0, 7); e.to.copy(now); for (let i = 0; i < n; i++) { const x = spin(e.q, now).addScaledVector(f, -(n - 1 - i) * h); e.v.addScaledVector(x, EASE * EASE * h).addScaledVector(f, 2 * EASE * h).multiplyScalar(1 / (1 + 2 * EASE * h)); const a = e.v.length() * h; if (a > 1e-6) e.q.premultiply(q3.setFromAxisAngle(ax.copy(e.v).normalize(), a)).normalize(); } now.copy(e.q);
    }
    this.g.updateMatrixWorld(true); if (this.carry) this.carry.follow(wp(this.B['hand' + this.side]), this.yaw);
  }
  get free() { return this.side === 'R' ? 'L' : 'R'; }
  pose(cam) {
    const B = this.B, W = this.w, D = this.dim, t = this.game.time + this.kind, mv = clamp(this.speed / .9, 0, 1), f = W.fall; for (const [b, [p, q]] of this.rest) { b.position.copy(p); b.quaternion.copy(q); }
    this.tilt.rotation.x = -f * 1.42; this.tilt.position.set(0, f * .13, f * this.h * .35); B.hips.position.y += Math.abs(Math.sin(this.ph)) * .022 * mv + Math.sin(t * 1.8) * .003 - (.025 + tread(0, this.speed, D.leg).down) * mv; const st0 = W.sit, hy = this.dim.hip; B.hips.position.y += st0 * (.36 + .085 - hy) ;
    const rot = (b, x, y = 0, z = 0) => b.quaternion.premultiply(q1.setFromEuler(new THREE.Euler(x, y, z))); rot(B.spine, .04 * mv + W.rage * .12 - W.hit * .28 * (1 - f) - W.dodge * .2 + W.reach * .22, Math.sin(this.ph) * .06 * mv); rot(B.spine, W.bite * .1); const jo = (this.jolt || 0) * (1 - f); /* 被砸的瞬間上半身往後仰 */ if (jo) { rot(B.spine, -.3 * jo); rot(B.chest, -.2 * jo); rot(B.head, -.22 * jo); } rot(B.chest, W.rage * .05 - W.hit * .15 * (1 - f) - W.dodge * .1, 0, Math.sin(t * .9) * .012);
    const ly = ((Math.atan2(cam.x - this.pos.x, cam.z - this.pos.z) - this.yaw) % 6.28319 + 9.42478) % 6.28319 - Math.PI, look = Math.abs(ly) < 1.7 && f < .1 && this.state !== 'leave' ? clamp(ly, -.75, .75) : 0, idle = this.state === 'wait'; /* 等餐：頭也朝櫃檯，只會瞄一下店員、偶爾低頭看冰 */ if (idle) rot(B.head, .05 + Math.max(0, Math.sin(t * .7)) * .07, clamp(look, -.14, .14) + Math.sin(t * .43) * .06); rot(B.head, W.dodge * .3 - W.hit * .35 + W.rage * .05 + (this.happy && this.state === 'taste' ? Math.sin(this.t * 9) * .09 : 0), (idle ? 0 : look * .7) + (this.state === 'angry' ? W.rage * Math.sin(this.t * 13) * .1 : 0));
    this.g.updateMatrixWorld(true); const L = (x, y, z) => this.tilt.localToWorld(V(x, y, z)), fw = V(0, 0, 1).transformDirection(this.tilt.matrixWorld), bk = fw.clone().negate();
    for (const [s, x, o] of [['L', 1, 0], ['R', -1, Math.PI]]) { // 腳、手
      const a = this.ph + o, st = tread(a, this.speed, D.leg), stomp = W.stomp > .01 ? Math.max(0, Math.sin(this.game.time * 14 + o)) * .07 * W.stomp : 0; ik(B['upperLeg' + s], B['lowerLeg' + s], B['foot' + s], L(x * D.fx * 1.05, D.foot + st.y * mv + stomp + f * .03, st.z * mv + f * .02 + st0 * .3), fw);
      const S = this.tilt.worldToLocal(wp(B['upperArm' + s])), len = D.arm, tg = V(S.x + x * .045, S.y - len * .95, S.z + .04 + Math.cos(a) * .15 * mv), mix = (v, k) => tg.lerp(v, clamp(k, 0, 1));
      if (s === this.side) mix(V(S.x * .72, D.chest - .02 + st0 * (.445 - D.hip), S.z + len * .74), W.hold), W.bite > .01 && mix(V(x * .05, D.head + st0 * (.445 - D.hip) - .02 - .1 * (this.carry ? 1 : 0), S.z + len * .5), W.bite); else if (W.reach > .01) { const r = this.tilt.worldToLocal(this.reachAt.clone()).sub(S); mix(r.clampLength(0, len).add(S), W.reach); } /* 目標比手長遠時只伸到手長，不然手會瞬間甩過去 */
      mix(V(S.x + x * .1, S.y - len * .45 + Math.sin(this.t * 12 + o) * .05, S.z + len * .5), W.rage * (this.state === 'angry' ? .95 : .55)); mix(V(x * .1, D.head + .05, S.z + len * .62), W.dodge); mix(V(S.x + x * len * .6, S.y + len * .35, S.z + len * .3), W.hit * .8); mix(V(S.x + x * len * .75, S.y - len * .2, S.z + .05), f);
      ik(B['upperArm' + s], B['lowerArm' + s], B['hand' + s], L(tg.x, tg.y, tg.z), bk.clone().add(V(x * .35, -.6, 0).applyQuaternion(this.g.quaternion)));
    }
    if (this.carry) this.carry.follow(wp(B['hand' + this.side]), this.yaw);
  }
  arrive() { this.t = 0; if (this.state === 'enter') { this.state = 'wait'; this.bubble.want = 1; sfx.bell(); } else if (this.state === 'topay') this.state = 'pay'; else if (this.state === 'toshelf') this.state = 'pick'; else if (this.state === 'line') return; else if (this.state === 'toseat') { this.state = 'sit'; this.front = this.pos.clone().setY(0); } else this.dead = true; }
  /** 找離撞擊點最近的骨頭，讓污漬跟著身體動 */
  boneNear(p) { let b = null, d = 9; for (const n of ['head', 'chest', 'spine', 'hips', 'upperLegL', 'upperLegR', 'lowerLegL', 'lowerLegR']) { const e = wp(this.B[n]); if (n === 'head') e.y += .1; const q = e.distanceTo(p); if (q < d) { d = q; b = this.B[n]; } } return b; }
  dispose() { this.leaveSeat(); this.game.scene.remove(this.g, this.head, this.torso, this.anger); this.torso.geometry.dispose(); this.bubble.dispose(); this.carry && this.carry.dispose(); this.carry = null; for (const s of [...this.skins, ...this.far]) s.skeleton && s.skeleton.dispose(); }
}
