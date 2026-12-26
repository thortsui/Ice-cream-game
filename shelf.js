// 自助貨架：玩家把做好的東西擺上去，客人要的和架上的一樣或類似，就自己拿、再去收銀台付錢
// 判斷（保留、拿走、付錢）都在 think()／tempt()，多人模式只讓房主跑；擺了什麼由 data()／load() 變成資料再還原
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, mat, mesh, ease, rnd, sfx } from './kit.js';
import { ROOM } from './world.js';
import { score, price, verdict } from './npc.js';

/* ---------- 可調整的數值 ---------- */
export const SHELF = {
  max: 24, // 全部最多擺幾件
  racks: 6, y: [.55, .95, 1.33, 1.83], room: [.355, .335, .44, 2.4], x: -.36, dz: .36, // 每座幾排（最下層太低不用；最後一個是架頂）、每層放得下多高、左右間隔
  sway: 1.2, grab: .55, near: .5, look: 15, // 放上去後晃幾秒就定住；拿貨動作幾秒；多近算走到；沒貨又沒位子時等幾秒才離開
};
const BUY = ['cone', 'cup', 'bowl', 'shake'], GO = ['toshelf', 'pick'], ITEM = [...BUY, 'spoon', 'layspoon'];

/* ---------- 把一整疊變成資料，再照順序疊回去（和 coop.js 的 pack／unpack 同一種格式） ---------- */
const r4 = v => Math.round(v * 1e4) / 1e4;
export function pack(v) {
  if (v.raw) { const now = {}, lay = [], old = {}; for (const l of v.lay) if (l.ice) lay.push(['b', l.ice[0], r4(l.ice[1])]); else if (l.heap && !l.specks) { lay.push(['t', { ...l.heap.tot }]); for (const k in l.heap.tot) now[k] = (now[k] || 0) + l.heap.tot[k]; } else if (l.type && !l.gone) lay.push(['j', l.type, l.value || 0]); for (const k in v.tops) if (v.tops[k] > (now[k] || 0)) old[k] = v.tops[k] - (now[k] || 0); return { k: 'x', mix: v.mix.map(e => [e[0], r4(e[1])]), old, gone: v.junk.filter(j => j.gone).map(j => [j.type, j.value || 0]), lay, prog: r4(v.prog), stir: !!v.stir }; }
  return { k: 's', i: v.items.map(i => i.type === 'ball' ? ['ball', i.f, r4(i.r0 || i.r)] : i.type === 'topping' ? ['top', { ...i.heap.tot }] : i.type === 'ice' ? ['ice', r4(i.u)] : i.type === 'soft' ? ['soft', i.soft.dump(0), i.soft.tail < 0 ? i.soft.tailAt : -1] : i.type === 'money' ? ['money', i.value] : [i.type]) };
}
export function unpack(p, { Stack, Shake }) {
  let v; try {
    if (p.k === 'x') { v = new Shake(); if (p.mix.length || p.gone.length) { for (const [f, u] of p.mix) v.add(f, u); for (const k in p.old) v.addTop(k, p.old[k]); for (const [t, x] of p.gone) v.addJunk(t, x); v.prog = 1; v.blend(0); } for (const l of p.lay) if (l[0] === 'b') v.add(l[1], l[2]); else if (l[0] === 't') for (const k in l[1]) v.addTop(k, l[1][k]); else v.addJunk(l[1], l[2]); v.prog = p.prog; v.stir = p.stir; v.update(1); return v; }
    if (!p.i.length) return null; v = new Stack(); for (const [t, a, b] of p.i) if (t === 'ball') v.push({ type: 'ball', f: a, r: b }); else if (t === 'top') for (const k in a) v.sprinkle(k, a[k]); else if (t === 'ice') { v.startIce(); v.growIce(a); } else if (t === 'money') v.push({ type: 'money', value: a }); else if (t !== 'soft') { if (!ITEM.includes(t)) throw new Error(t); v.push({ type: t }); }
    else { v.startSoft(); const q = v.soft; Object.assign(q.soft, { on: false, pen: false, cut: 0 }); q.soft.free.o.visible = false; if (!q.soft.feed(0, a, b, true)) throw new Error('soft'); v.top = Math.max(q.base, q.soft.top); } return v;
  } catch (e) { if (v) v.dispose(); return null; } // 存檔裡有一件壞掉就跳過那件
}

/* ---------- 像不像：容器一樣、冰的口味一樣（順序可以不同）就算類似；配料、大小不同也可以 ---------- */
const bag = l => [...new Set(l)].sort().map(f => f + l.filter(x => x === f).length).join();
/** 這位客人願意拿嗎？回傳分數；0＝不拿。順序不同時，取「照順序」和「不管順序」兩種分數的平均 */
export function fit(order, m) {
  if (!BUY.includes(order.type) || m.bottom !== order.type || !m.items.length) return 0;
  if (order.type === 'shake') return m.blended && bag([...new Set(order.items)]) === bag([...new Set(m.items.map(i => i.f))]) ? score(order, m) : 0;
  const mine = m.items.map(i => i.f); if (bag(order.items) !== bag(mine)) return 0; const a = score(order, m); if (mine.every((f, i) => f === order.items[i])) return a;
  const left = m.items.slice(), sorted = order.items.map(f => left.splice(left.findIndex(i => i.f === f), 1)[0]); return Math.round((a + score(order, { ...m, items: sorted })) / 2);
}

let standG; /** 甜筒、湯匙自己站不住：插在小銅架上 */
function stand() {
  standG ||= mergeGeometries([new THREE.CylinderGeometry(.052, .055, .01, 20).translate(0, .005, 0), new THREE.TorusGeometry(.036, .0045, 6, 20).rotateX(Math.PI / 2).translate(0, .1, 0), ...[0, 1, 2].map(i => new THREE.CylinderGeometry(.0035, .0035, .098, 6).translate(.04, .052, 0).rotateY(i * 2.094))]);
  return mesh(standG, mat('metal', 0xc99a42));
}
const LIFT = { cone: .011, spoon: .011, ball: .004, ice: .02 };

export class Shelf {
  /** x：{ Stack, Shake, saved }；saved() 在架上的東西變了時呼叫（存檔） */
  constructor(game, x) {
    this.game = game; this.x = x; this.spots = []; const W = game.world, w = (W.shelfZ[1] - W.shelfZ[0]) / SHELF.racks, X = ROOM.x0 + .06 + .203;
    for (let r = 0; r < SHELF.racks; r++) SHELF.y.forEach((y, l) => { for (const c of [1, 0, -1]) this.spots.push({ i: this.spots.length, l, p: V(X + .02, y, W.shelfZ[0] + (r + .5) * w + c * SHELF.dz), it: null }); });
    this.ghostM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .5, depthWrite: false }); this.ring = new THREE.Mesh(new THREE.RingGeometry(.075, .1, 28).rotateX(-Math.PI / 2), this.ghostM); this.ring.visible = false; game.scene.add(this.ring); this.slide = [];
  }
  get list() { return this.spots.filter(s => s.it); }
  get count() { return this.spots.reduce((a, s) => a + (s.it ? 1 : 0), 0); }
  get open() { return this.game.open('left'); }
  tall(h) { return h.top + (LIFT[h.items[0].type] || 0); }
  fits(s, h) { return this.tall(h) <= SHELF.room[s.l]; }

  /* ---------- 玩家：放上去、拿回來 ---------- */
  /** 視線對準哪一格；回傳給 options() 用的目標，沒對準就是 null */
  aim(eye, look, need, put, take) {
    const g = this.game, h = g.hold; if (!this.open || g.player.x > ROOM.x0 + 2.6 || look.x > -.05) return null; let b = null, bs = .2, blocked = null; const full = h && this.count >= SHELF.max;
    for (const s of this.spots) { if (h ? !!s.it : !s.it) continue; const y = s.p.y + (h ? .1 : Math.min(.2, s.it.h.top * .5)), k = (s.p.x - eye.x) / look.x, d = Math.hypot(eye.y + look.y * k - y, eye.z + look.z * k - s.p.z); if (d < bs) { bs = d; b = s; } }
    if (!b) { if (!h) return null; for (const s of this.spots) if (s.it) { const k = (s.p.x - eye.x) / look.x, d = Math.hypot(eye.y + look.y * k - s.p.y - .1, eye.z + look.z * k - s.p.z); if (d < bs) { bs = d; blocked = s; } } if (!blocked) return null; }
    const see = b || blocked; if (h && b && !full && !this.fits(b, h)) { const o = b.i % 3 + Math.floor(b.i / 12) * 12, alt = [0, 3, 6, 9].map(n => this.spots[o + n]).filter(s => !s.it && this.fits(s, h)).sort((x, y) => Math.abs(x.l - b.l) - Math.abs(y.l - b.l))[0]; if (alt) b = alt; } // 對準的那層太矮：改放同一直排裡最近、放得下的那層
    const s = b || blocked, pos = see.p.clone(); pos.y += h ? .1 : Math.min(.2, s.it.h.top * .5);
    return { id: 'shelf_' + s.i, pos, spot: s, r: .2, as: .03, reach: 1.75, label: h ? s.l === 3 ? '放到架頂' : '放置' : '拿回來', run: g.purse ? need('先把錢放進收銀機') : !h ? () => take(s) : blocked ? need('這一格已經有東西了') : full ? need(`貨架滿了，最多放 ${SHELF.max} 件`) : !this.fits(s, h) ? need(this.fits(this.spots[9], h) ? '太高了，這一排放不下，換一排' : '太高了，貨架放不下') : () => put(s) };
  }
  /** 擺上去；from 有給就從那裡滑過去 */
  put(s, h, from, o = {}) {
    if (h.soft) h.soft.soft.freeze(); const it = s.it = { h, t: 0, m: h.made(), money: h.money > 0, used: !!o.used || !!h.k0 || h.items.some(i => i.eaten), from: from ? from.clone() : null }; it.p = pack(h); h.root.visible = true; h.last = null; h.shelved = true; h.root.quaternion.identity(); h.root.rotation.set(0, Math.PI / 2, 0);
    if (h.items[0].type === 'cone' || h.items[0].type === 'spoon') { it.stand = stand(); it.stand.castShadow = false; it.stand.position.copy(s.p); this.game.scene.add(it.stand); } this.pose(s); return it;
  }
  pose(s) { const it = s.it, r = it.h.root.position, t = it.h.items[0].type; r.copy(s.p).y += LIFT[t] || 0; if (t === 'spoon') r.x -= .06; if (it.from) { const k = it.t / .22; if (k < 1) r.lerp(it.from, 1 - ease(k)); else it.from = null; } }
  /** 從架上拿走；東西交給呼叫的人 */
  take(s) { const it = s.it; if (!it) return null; s.it = null; if (it.stand) it.stand.removeFromParent(); it.h.shelved = false; it.h.last = null; it.h.root.traverse(m => { if (m.userData.cast != null) { m.castShadow = m.userData.cast; m.userData.cast = null; } }); return it.h; }
  clear() { for (const s of this.spots) if (s.it) this.take(s).dispose(); this.slide = []; this.ghost(null); }
  /** 剛放了東西：正要去排隊的客人會改來拿 */
  stocked() { for (const c of this.game.customers) if (c.state === 'enter') this.tempt(c); this.x.saved(); }

  /* ---------- 存檔 ---------- */
  data() { return this.list.map(s => s.it.used ? [s.i, s.it.p, 1] : [s.i, s.it.p]); }
  load(l) { this.clear(); if (!Array.isArray(l)) return; for (const e of l.slice(0, SHELF.max)) { const s = Array.isArray(e) && this.spots[e[0]]; if (!s || s.it || !e[1]) continue; const h = unpack(e[1], this.x); if (!h) continue; this.put(s, h, null, { used: e[2] === 1 }); s.it.p = e[1]; this.settle(s); } }

  /* ---------- 客人（只有單人或房主執行） ---------- */
  spotOf(it) { return it && this.spots.find(s => s.it === it); }
  /** 已經有客人要來拿了；由客人的狀態推算，客人被打、被嚇跑就自動放開 */
  taken(it, me) { return this.game.customers.some(c => c !== me && c.pick === it && GO.includes(c.doing) && !c.dead); }
  /** 這位客人最想拿哪一件；沒有就是 null */
  best(c) { let b = null, bs = 0; for (const s of this.spots) { const it = s.it; if (!it || it.used || it.money) continue; const a = fit(c.order, it.m); if (!a || this.taken(it, c)) continue; const v = a - c.pos.distanceTo(s.p) * .01; if (!b || v > bs) { bs = v; b = s; } } return b; }
  /** 找得到類似的就改去貨架；回傳有沒有 */
  tempt(c) {
    if (!this.open || !BUY.includes(c.order.type) || c.carry || !this.count) return false; const s = this.best(c); if (!s) return false; c.pick = s.it; c.slot = -1; c.bubble.want = 1; c.front = V(ROOM.x0 + .95, 0, s.p.z); c.tries = 0; this.walk(c); return true;
  }
  walk(c) { const D = V(0, 0, ROOM.z0 + .5); c.go(c.out ? [D, ...this.game.world.path(D, c.front)] : this.game.world.path(c.pos, c.front), 'toshelf', 1.5); }
  /** 想拿的東西不見了：找別件；沒有就去櫃檯排隊；隊伍滿了先在旁邊等 */
  redo(c) {
    c.pick = null; if (this.tempt(c)) return true; const L = this.game.customers.filter(o => o !== c && o.shop === c.shop && (o.queued || o.state === 'taste')).map(o => o.slot), n = [0, 1, 2].find(i => !L.includes(i));
    if (n != null) { c.slot = n; const [x, z] = c.S.wait[n]; c.go(this.game.world.path(c.pos, V(x, 0, z)), 'enter', 1.5); return true; } if (c.state !== 'browse') { c.path = []; c.state = 'browse'; c.t = 0; c.hitYaw = c.yaw; } return false;
  }
  think(c) {
    const S = c.state; if (S === 'toshelf') {
      if (!this.spotOf(c.pick)) this.redo(c); else if (Math.hypot(c.pos.x - c.front.x, c.pos.z - c.front.z) < SHELF.near) c.path = []; else if (c.t > 14) { if (++c.tries > 2) { c.bubble.want = 0; c.go(c.exit(), 'leave'); } else this.walk(c); }
    } else if (S === 'pick') { c.hitYaw = -Math.PI / 2; const s = this.spotOf(c.pick); if (!s) this.redo(c); else { c.reachAt.copy(s.p).y += .08; if (c.t > SHELF.grab) this.sell(c, s); } }
    else if (S === 'browse') { if (c.t > SHELF.look) { c.bubble.want = 0; c.go(c.exit(), 'leave'); } else if (Math.floor(c.t * 2) !== c.look) { c.look = Math.floor(c.t * 2); this.redo(c); } }
  }
  sell(c, s) {
    const g = this.game, m = s.it.m, a = fit(c.order, m), v = price(c.order, m, a, g.all ? 1e9 : g.rich()), h = this.take(s); if (g.co) g.co.shelfSold(c, h, s.i, a); c.pick = null; this.slide.push({ c, h, from: h.root.position.clone(), t: 0 }); c.receive(h, a, v); g.lastSale = { acc: a, pay: v, order: c.order, made: m, verdict: verdict(a), shelf: true }; sfx.take(); this.x.saved();
  }

  /* ---------- 每一格 ---------- */
  update(dt) {
    for (const s of this.spots) { const it = s.it; if (!it || it.t > SHELF.sway) continue; it.t += dt; this.pose(s); if (it.t > SHELF.sway) this.settle(s); else it.h.update(dt); }
    this.slide = this.slide.filter(e => { e.t += dt / .35; if (e.t >= 1 || e.c.carry !== e.h) return false; e.h.root.position.lerpVectors(e.from, e.h.root.position.clone(), ease(e.t)); return true; });
    const g = this.game, t = g.target, h = g.hold; this.ghost(h && !g.act && t && t.spot && !t.spot.it && t.d <= t.reach ? t.spot : null);
  }
  /** 不再晃、不再計算，之後只是擺著 */
  settle(s) { const it = s.it, h = it.h; it.t = 9; it.from = null; this.pose(s); if (h.v) { for (const i of h.items) i.pop = 1; h.v.set(0, 0, 0); h.bend.value.x = h.bend.value.y = 0; h.place(); } h.root.traverse(m => { if (m.isMesh && m.userData.cast == null) { m.userData.cast = m.castShadow; m.castShadow = false; } }); h.root.updateMatrixWorld(true); }
  /** 放置預覽：半透明的同一個東西和底下的圓圈；放不下時是紅色 */
  ghost(s) {
    const h = this.game.hold, key = s ? h.items.length + '/' + h.top.toFixed(3) + '/' + (h.units || 0) : ''; this.ring.visible = !!s; if (!s || this.gh !== h || this.gk !== key) { if (this.gm) this.gm.removeFromParent(); this.gm = null; this.gh = null; } if (!s) return;
    if (!this.gm) { this.gm = new THREE.Group(); h.root.updateMatrixWorld(true); const inv = h.root.matrixWorld.clone().invert(); h.root.traverse(m => { if (!m.isMesh || m.isInstancedMesh || !m.visible) return; const q = new THREE.Mesh(m.geometry, this.ghostM); q.matrixAutoUpdate = false; q.matrix.multiplyMatrices(inv, m.matrixWorld); q.frustumCulled = false; this.gm.add(q); }); this.game.scene.add(this.gm); this.gh = h; this.gk = key; }
    this.ghostM.color.set(this.fits(s, h) ? 0xfff3c4 : 0xff5a4a); this.ghostM.opacity = .5 + .14 * Math.sin(this.game.time * 5); this.ring.position.copy(s.p).y += .006; this.gm.position.copy(s.p).y += LIFT[h.items[0].type] || 0; if (h.items[0].type === 'spoon') this.gm.position.x -= .06; this.gm.rotation.y = Math.PI / 2;
  }
}
