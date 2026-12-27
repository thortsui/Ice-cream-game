// 多人模式的遊戲黏合層：房主裁定、事件、快照、其他玩家。畫面（大廳、名單）在 lobby.js，連線在 net.js。
// 原則：房主決定結果；自己的身體和手自己算；每一疊東西有編號，永遠只在一個地方（h2＝玩家 2 手上、p2＝玩家 2 的錢、s4＝貨架第 4 格、c7＝7 號客人、air＝飛行中）
import { V, clamp, rr, sfx, buzz } from './kit.js';
import { Mate } from './mates.js';
import { HURT, hurt } from './hurt.js';
import { STATES as STATE } from './npc.js';
import { Bank } from './wallet.js';
import { MAX, credit, got, load, phone, settled } from './progress.js';
import { TOPS } from './toppings.js';
import { ROOM, TOP } from './world.js';
import { DOOR, hold, inside } from './lounge.js';
import { SHELF } from './shelf.js';
import { Movers, MOVE } from './carry.js';
import { Tools, TOOL } from './tools.js';

const CARRY = ['taste', 'topay', 'pay', 'toseat', 'sit', 'eat', 'stand', 'leave'];
const FLAG = { act: 1, spoon: 2, on: 4, blend: 8, wash: 16 }, BOX = ['cone', 'cup', 'bowl', 'spoon', 'shake'], FL = ['choc', 'milk', 'straw'], ALL = Object.keys(TOPS), LIMIT = { items: 200, grains: 20000, soft: 6000 };
const I = (a, b) => ['int', a, b], F = (a, b) => ['num', a, b], ID = I(1, 1e9), P6 = I(1, 6);
/** 訪客訊息的格式；不合的一律丟掉 */
export const RULES = {
  new: { k: ['one', ...BOX, 'ball', 'top', 'ice'], f: ['opt', ['one', ...FL, ...ALL]], v: ['opt', F(0, 200)] },
  op: { id: ID, k: ['one', ...BOX, 'ball', 'top', 'ice', 'soft', 'blend'], f: ['opt', ['one', ...FL, 'soft', ...ALL]], v: ['opt', F(0, 200)] },
  rope: { id: ID, a: I(0, LIMIT.soft), s: ['str', 1800], t: I(-1, LIMIT.soft + 200) },
  use: { m: ['one', 'soft', 'shake', 'ice'], on: ['bool'] }, cash: { n: I(0, 2), id: ['opt', ID] }, bank: { n: I(0, 1), id: ID }, coin: { u: ID },
  give: { npc: I(1, 255), id: ID }, rob: { npc: I(1, 255), id: ID }, loot: { npc: I(1, 255) }, shoo: { npc: I(1, 255) }, steal: { to: P6, id: ID }, pass: { to: P6, id: ID }, toss: { id: ID, p: ['list', F(-15, 15), 3], o: ['opt', ['list', F(-15, 15), 3]], v: ['list', F(-60, 60), 3], power: F(0, 1) },
  mop: { a: ['one', 'take', 'back', 'wipe', 'throw'], p: ['opt', ['list', F(-15, 15), 3]], v: ['opt', ['list', F(-60, 60), 3]] },
  tool: TOOL, furn: MOVE, shelf: { i: I(0, 71), id: ID }, unshelf: { i: I(0, 71), id: ID },
  trash: { id: ID }, wash: { id: ID }, back: { id: ID }, hands: {}, enter: { c: I(0, MAX), n: I(0, 1e9), w: I(1, 4294967295) }, mine: { c: I(0, MAX), n: I(0, 1e9), w: I(1, 4294967295) }, got: { n: I(0, 1e9) },
};
const NO = { gone: '東西已經不在了', full: '手上已經有東西', safe: '剛剛才被搶過，等一下', far: '太遠了，走近一點', busy: '有人在用，等一下', acting: '對方正在忙，等一下', pause: '暫停中', lock: '還沒解鎖', wait: '房主還沒開始', taken: '這一格已經有東西了', sit: '有人在用', spot: '這裡放不下' };
const mod = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; }, mix = (a, b, k) => a + (b - a) * k, r4 = v => Math.round(v * 1e4) / 1e4, arr = v => [r4(v.x), r4(v.y), r4(v.z)];
/** 兩筆身體資料之間 */
function blendBody(a, b, k) {
  if (!b) return a; if (Math.hypot(b.x - a.x, b.z - a.z) > 2.8) return b; /* 衝刺時兩份快照可以差很遠，還是要順順地過去 */ const o = { ...b, x: mix(a.x, b.x, k), z: mix(a.z, b.z, k), yaw: a.yaw + mod(b.yaw - a.yaw) * k, pitch: mix(a.pitch, b.pitch, k), bx: mix(a.bx, b.bx, k), bz: mix(a.bz, b.bz, k), charge: mix(a.charge, b.charge, k) };
  for (const s of ['R', 'L']) { const A = a[s], B = b[s], d = A.q[0] * B.q[0] + A.q[1] * B.q[1] + A.q[2] * B.q[2] + A.q[3] * B.q[3] < 0 ? -1 : 1, q = B.q.map((v, i) => mix(A.q[i] * d, v, k)), l = Math.hypot(...q) || 1; o[s] = { p: B.p.map((v, i) => mix(A.p[i], v, k)), q: q.map(v => v / l), pose: B.pose }; } return o;
}

const DASH = { cap: 2, rate: 2.6 }; // 訪客衝刺的額度：最多累積公尺、每秒補幾公尺
export class Coop {
  constructor(K, N, room) {
    Object.assign(this, { K, N, room, id: room.id, boss: room.isHost, live: false, at: new Map(), view: new Map(), pk: new Map(), using: null, busy: {}, raw: new Map(), tl: new Map(), sum: null, sendT: 0, flushT: 0, slowT: 0, seq: 0, hitN: 0, t0: performance.now(), wrong: 0, knocked: new Map(), pace: new Map(), pool: new Map(), top: K.game.cash, rich: new Map(), earned: 0 }); const { game } = K; this.tools = new Tools(this); this.movers = new Movers(this);
    if (this.boss) { this.bank = new Bank({ read: () => room.read('iceShop'), save: d => room.save('iceShop', d) }, room.sid); this.bank.here = id => { const q = room.players.get(id); return id === 1 || !!(q && q.on); }; this.L = new N.Ledger(); room.handler = (t, d, from) => this.live ? this.tools.bars(t, d, from) || this.movers.bars(t, d, from) || this['do_' + t](d, from) : { no: 'wait' }; } else this.snap = new N.Timeline();
    room.on('msg', (t, d, from) => { if (this.boss) { if (this.live) t === 'enter' ? this.welcome(from, d) : t === 'mine' ? this.mineIs(from, d) : t === 'got' ? this.bank.ack(this.token(from), d.n) : t === 'op' ? this.gotOp(d, from) : t === 'rope' && this.gotRope(d, from); } else if (t === 'full') this.full(d); else if (this.live && this['on_' + t]) this['on_' + t](d); });
    room.on('cast', (d, from) => { if (this.boss) this.input(d, from); else { const s = N.unpackState(d); if (s && this.live) this.snap.push(s, performance.now()); } });
    room.on('join', p => { if (this.boss) this.L.robbed.delete(p.id); }); room.on('back', p => { if (this.boss && this.live) this.welcome(p.id); const m = game.mates.get(p.id); if (m) m.away(false); this.lost.delete(p.id); }); this.lost = new Map();
    room.on('away', p => { const m = game.mates.get(p.id); if (m) m.away(true); this.lost.set(p.id, performance.now()); if (this.boss) { game.mopper.left(p.id); this.tools.left(p.id); this.movers.left(p.id); } }); /* 斷線就先把拖把還回架上，別人才能用 */ room.on('leave', p => this.left(p.id));
    room.on('pause', () => { game.halt = true; if (this.boss) K.keep(); }); room.on('resume', e => { game.halt = false; if (this.snap) { this.snap.l = []; this.snap.off = null; this.snap.play = -1e15; } this.tl.clear(); if (e && e.fresh) { this.id = room.id; for (const m of this.me) m.userData.mate = this.id; room.send('enter', this.purseNow()); } }); room.on('end', () => { if (this.boss) { K.keep(); room.save('iceShop', null); } game.halt = true; });
    if (!this.boss) room.send('enter', this.purseNow()); /* 模型載好、可以收了才跟房主要整間店；先送來的會漏接 */ game.co = this; game.crowd = () => N.PLAY.crowd; game.folks = () => [K.P, ...[...game.mates.values()].filter(m => m.state).map(m => m.pos)]; game.near = p => { let b = K.eye, d = (b.x - p.x) ** 2 + (b.z - p.z) ** 2; for (const m of game.mates.values()) { if (!m.state) continue; const e = (m.pos.x - p.x) ** 2 + (m.pos.z - p.z) ** 2; if (e < d) { d = e; b = m.pos; } } return b; };
    this.me = ['head', 'torso'].map((k, i) => { const G = new K.THREE.Mesh(i ? new K.THREE.CapsuleGeometry(.21, .62, 4, 12) : new K.THREE.SphereGeometry(.17, 12, 10)); G.visible = false; G.userData.mate = this.id; K.scene.add(G); return G; });
  }
  /* ================= 共用 ================= */
  /** 送給除了 but 以外的所有人（房主） */
  tell(t, d, but) { for (const p of this.room.others) if (p.on && p.id !== but) this.room.send(t, d, p.id); }
  no(r) { this.K.hint(NO[r] || '沒有成功，再試一次'); }
  npc(id) { return this.K.game.customers.find(c => c.id === id); }
  mate(id) { const g = this.K.game; let m = g.mates.get(id); if (!m && id !== this.id && this.room.players.has(id)) { m = new Mate(g, id, this.K.PALM); g.mates.set(id, m); } return m; }
  mine(p) { return p === 'h' + this.id || p === 'p' + this.id; }
  /** 動作請求。房主當場有結果，訪客拿到 Promise */
  /** 加錢：房主先扣托盤、加上去，自己的手還在動。動作若被打斷，錢照樣要加到那一件上，不然兩邊不一樣 */
  owed(d, r) { d.v = r.no ? 0 : r.v; if (d.dead) this.settleDebt(d); }
  settleDebt(d) { const s = d.v && this.view.get(d.id); if (s) this.apply(s, 'money', null, d.v); d.v = 0; }
  broke() { const d = this.debt; this.debt = null; if (d) { d.dead = true; this.settleDebt(d); } }
  ask(t, d) { this.flush(d.id); const D = t === 'cash' && d.id ? this.debt = { id: d.id } : null; if (this.boss) { const r = this.room.run(t, d, 1); if (D) this.owed(D, r); return r; } return this.room.ask(t, d).then(r => { if (D) this.owed(D, r); return r; }).then(r => { if (!r.no && t === 'toss') { this.at.delete(d.id); this.view.delete(d.id); } return r; }); }
  bind(s, id) { s.id = id; this.pk.delete(id); if (this.at.get(id) !== 'h' + this.id) { this.wrong = 9; return; } this.view.set(id, s); }
  bindPurse(id, sum) { const g = this.K.game; if (!g.purse) return; if (g.purse.value !== sum) { const s = g.purse.side; this.K.clearPurse(); this.K.setPurse(sum, s); } g.purse.id = id; }
  /** 手上那疊加了一件 */
  op(h, k, o = {}) { if (!h.id) return; this.flush(h.id); const d = { id: h.id, k, ...o }; if (d.v != null) d.v = r4(d.v); this.ops = (this.ops || 0) + 1; this.boss ? this.tell('op', d) : this.room.send('op', d); }
  /** 連續增加的（奶昔杯擠霜淇淋、刨冰、打奶昔）：累積起來每 0.1 秒送一次 */
  acc(h, k, f, v) { const s = this.sum; if (s && (s.h !== h || s.k !== k)) this.flushSum(); if (!this.sum) this.sum = { h, k, f, v: 0 }; this.sum.v += v; }
  flushSum() { const s = this.sum; this.sum = null; if (!s || !s.h.id || !(s.v > 0)) return; const d = { id: s.h.id, k: s.k, v: s.v }; if (s.f) d.f = s.f; this.boss ? this.tell('op', d) : this.room.send('op', d); }
  /** 把還沒送的補齊；id 有給就先把那疊的霜淇淋定型 */
  flush(id) { this.flushSum(); const h = this.K.game.hold; if (h && h.id && h.soft) { if (id === h.id) h.soft.soft.freeze(); this.rope(h); } }
  rope(h) { const s = h.soft.soft, end = s.ready; let a = Math.min(s.sent || 0, s.n); if (s.tail < 0 && s.tailAt >= 0 && a > s.tailAt && a < s.n) a = s.tailAt; if (end <= a) return; while (a < end) { let b = Math.min(end, a + 150); if (s.tailAt >= 0 && s.tail < 0 && a < s.tailAt && b > s.tailAt) b = s.tailAt; const d = { id: h.id, a, s: s.dump(a, b), t: s.tailAt >= 0 && s.tail < 0 && b > s.tailAt ? s.tailAt : -1 }; this.boss ? this.tell('rope', d) : this.room.send('rope', d); a = b; } s.sent = end; }
  release() { if (!this.using) return; const m = this.using; this.using = null; this.flushSum(); const W = this.K.W; if (m === 'soft') { W.machine.on = false; W.machine.want = 0; } else if (m === 'shake') W.shake.on = false; else W.shaver.on = false; const r = this.boss ? this.do_use({ m, on: false }, 1) : this.room.ask('use', { m, on: false }); return r; }
  /** 刨冰的冰屑要飛到誰手上 */
  shaved() { const b = this.busy.ice; if (this.using === 'ice') return this.K.game.hold; const m = b && this.K.game.mates.get(b.id || b); return m ? m.item : null; }
  bodies(by) { const l = []; for (const m of this.K.game.mates.values()) if (m.id !== by && m.state) l.push(m.head, m.torso); if (by !== this.id) l.push(...this.me); return l; }

  /* ---------- 打包：把一整疊變成資料，再照順序疊回去 ---------- */
  pack(v) {
    if (v.cash) return { k: 'm', v: v.cash }; if (v instanceof this.K.Shake) { const u = e => { const k = v.k0 && v.k0.find(q => q[0] === e); return r4(k ? k[1] : e[1]); }, now = {}, lay = []; for (const l of v.lay) if (l.ice) lay.push(['b', l.ice[0], u(l.ice)]); else if (l.heap && !l.specks) { lay.push(['t', { ...l.heap.tot }]); for (const k in l.heap.tot) now[k] = (now[k] || 0) + l.heap.tot[k]; } else if (l.type && !l.gone) lay.push(['j', l.type, l.value || 0]); const old = {}; for (const k in v.tops) if (v.tops[k] > (now[k] || 0)) old[k] = v.tops[k] - (now[k] || 0); return { k: 'x', mix: v.mix.map(e => [e[0], u(e)]), old, gone: v.junk.filter(j => j.gone).map(j => [j.type, j.value || 0]), lay, prog: r4(v.prog), stir: !!v.stir }; }
    return { k: 's', i: v.items.map(i => i.type === 'ball' ? ['ball', i.f, r4(i.r0 || i.r)] : i.type === 'topping' ? ['top', { ...i.heap.tot }] : i.type === 'ice' ? ['ice', r4(i.u)] : i.type === 'soft' ? ['soft', i.soft.dump(0), i.soft.tail < 0 ? i.soft.tailAt : -1] : i.type === 'money' ? ['money', i.value] : [i.type]) };
  }
  unpack(p, id) {
    const { Stack, Shake } = this.K; let v; if (p.k === 'm') v = { cash: p.v }; else if (p.k === 'x') {
      v = new Shake(); if (p.mix.length || p.gone.length) { for (const [f, u] of p.mix) v.add(f, u); for (const k in p.old) v.addTop(k, p.old[k]); for (const [t, x] of p.gone) v.addJunk(t, x); v.prog = 1; v.blend(0); } for (const l of p.lay) if (l[0] === 'b') v.add(l[1], l[2]); else if (l[0] === 't') for (const k in l[1]) v.addTop(k, l[1][k]); else v.addJunk(l[1], l[2]); v.prog = p.prog; v.stir = p.stir; v.update(1);
    } else { v = new Stack(); for (const [t, a, b] of p.i) if (t === 'ball') v.push({ type: 'ball', f: a, r: b }); else if (t === 'top') for (const k in a) v.sprinkle(k, a[k]); else if (t === 'ice') { v.startIce(); v.growIce(a); } else if (t === 'soft') this.lay(v, 0, a, b, true); else if (t === 'money') v.push({ type: 'money', value: a }); else v.push({ type: t }); }
    v.id = id; return v;
  }
  /** 接上別人擠的霜淇淋 */
  lay(v, a, s, t, old) { let q = v.soft; if (!q) { v.startSoft(); q = v.soft; Object.assign(q.soft, { on: false, pen: false, cut: 0 }); q.soft.free.o.visible = false; } const ok = q.soft.feed(a, s, t, old); v.top = Math.max(q.base, q.soft.top); return ok; }
  apply(v, k, f, x = 0) {
    if (v instanceof this.K.Shake) { if (k === 'ball') v.add(f, x); else if (k === 'ice') v.add('ice', x); else if (k === 'top') v.addTop(f, Math.round(x)); else if (k === 'blend') v.blend(x); else if (k !== 'soft') v.addJunk(k, x); return; }
    if (k === 'ball') v.push({ type: 'ball', f, r: x }); else if (k === 'top') v.sprinkle(f, Math.round(x)); else if (k === 'ice') { v.startIce(); if (x) v.growIce(x); } else if (k === 'money') v.push({ type: 'money', value: x }); else if (k !== 'soft' && k !== 'blend') v.push({ type: k === 'spoon' ? 'layspoon' : k });
  }
  /* ---------- 東西換地方（畫面） ---------- */
  drop(id) {
    const p = this.at.get(id), v = this.view.get(id), g = this.K.game; if (!p) return v; const n = +p.slice(1), m = g.mates.get(n); this.at.delete(id);
    if (p[0] === 'h') { if (n === this.id) { if (g.hold && g.hold.id === id) g.hold = null; } else if (m && m.item && m.item.id === id) m.item = null; } else if (p[0] === 'p') { if (n === this.id) { if (g.purse && g.purse.id === id) this.K.clearPurse(); } else if (m && m.purse && m.purse.id === id) { m.purse.mesh.removeFromParent(); m.purse = null; } } else if (p[0] === 'c') { const c = this.npc(n); if (c && c.carry === v) c.carry = null; } else if (p[0] === 's') { const s = g.shelf.spots[n]; if (s.it && s.it.h === v) g.shelf.take(s); } return v;
  }
  put(id, to, quiet) {
    this.at.set(id, to); const v = this.view.get(id), g = this.K.game, n = +to.slice(1); if (!v) return;
    if (to[0] === 'h') { if (n === this.id) { g.robFrom = v.root.position.clone(); g.hold = v; v.last = null; v.root.visible = true; if (!quiet) { g.robK = 0; if (!g.act) { g.act = { g: function* () { let k = 0; while (k < 1) { k = Math.min(1, k + (yield) / .25); g.robK = k; } g.robK = null; }() }; g.act.g.next(); } } } else { const m = this.mate(n); if (m) m.item = v; } }
    else if (to[0] === 'p') { if (n === this.id) { this.K.clearPurse(); this.K.setPurse(v.cash, 'L'); g.purse.id = id; } else { const m = this.mate(n); if (m) { if (m.purse) m.purse.mesh.removeFromParent(); m.purse = { id, value: v.cash, mesh: this.K.moneyPile(v.cash) }; g.scene.add(m.purse.mesh); } } } else if (to[0] === 'c') { const c = this.npc(n); if (c) { c.carry = v; v.root.visible = true; } } else if (to[0] === 's') { const S = g.shelf, s = S.spots[n]; S.put(s, v, quiet ? null : v.root.position); if (quiet) S.settle(s); }
  }
  kill(id) { const v = this.drop(id); this.view.delete(id); this.pk.delete(id); if (v && v.dispose) v.dispose(); }

  /* ================= 事件（訪客收到；房主自己的畫面也走這裡） ================= */
  on_new({ id, to, p }) { this.at.set(id, to); if (this.mine(to)) { this.pk.set(id, p); return; } this.view.set(id, this.unpack(p, id)); this.put(id, to); }
  on_op({ id, k, f, v }) { const s = this.view.get(id); if (s) this.apply(s, k, f, v); }
  on_rope({ id, a, s, t }) { const v = this.view.get(id); if (v && v.items && v.base) this.lay(v, a, s, t); }
  /** 整疊換新（洗過、或自己和房主的不一致） */
  on_item({ id, p }) { const to = this.at.get(id); if (!to) return; if (this.mine(to)) this.K.abort(); this.kill(id); this.view.set(id, this.unpack(p, id)); this.put(id, to, true); }
  /** 換人拿。原本拿著的人用房主給的內容重做，才不會留著做到一半的樣子 */
  on_own({ id, to, why, p, by }) {
    const from = this.at.get(id), { K } = this, g = K.game; if (from && this.mine(from) && why === 'steal') { K.abort(); this.kill(id); K.hint(`玩家 ${by} 搶走了！`); buzz(40); sfx.oof(); } if (p && !this.view.has(id)) this.view.set(id, this.unpack(p, id)); if (from && from[0] === 'c' && why === 'rob') { const c = this.npc(+from.slice(1)); if (c) { c.w.hit = .5; c.bubble.want = 0; } }
    if (this.at.has(id)) this.drop(id); this.put(id, to); if (why === 'pass' && this.mine(to)) { K.hint(`玩家 ${by} 遞給你`); sfx.take(); buzz(12); }
  }
  on_sold({ npc, id, acc }) { const c = this.npc(npc), g = this.K.game, sh = (this.at.get(id) || '')[0] === 's', h = this.view.get(id), at = sh && h.root.position.clone(); if (this.at.get(id) === 'h' + this.id && !this.view.has(id) && this.pk.has(id)) this.view.set(id, this.unpack(this.pk.get(id), id)); this.drop(id); this.put(id, 'c' + npc); if (c) { c.told(acc); if (this.boss) return; } if (sh && c) g.shelf.slide.push({ c, h, from: at, t: 0 }); g.lastSale = { acc, order: c && c.order, shelf: sh }; }
  on_purse({ id, to, v, old }) { if (old) { if (this.mine(to)) { this.at.delete(old); this.view.delete(old); } else this.kill(old); } this.view.set(id, { id, cash: v }); if (this.mine(to)) { this.at.set(id, to); return; } this.put(id, to); }
  /** 用掉了。自己手上的由自己的動作收尾 */
  on_end({ id, how }) { const at = this.at.get(id); if (at && this.mine(at)) { this.at.delete(id); this.view.delete(id); this.pk.delete(id); } else this.kill(id); if (how === 'miss') this.unfly(id); if (how === 'bank0' || how === 'bank1') { const G = how === 'bank1' ? this.K.W.register2 : this.K.W.register; G.want = 1; setTimeout(() => { G.want = 0; }, 600); } }
  /** 離開的人手上的東西掉到地上 */
  on_fall({ id }) { const v = this.view.get(id); if (!v || !v.root) return this.kill(id); for (const e of v.junk || v.items) if (e.type === 'money') e.value = 0; /* 錢已經回托盤 */ this.drop(id); this.view.delete(id); this.K.game.slip.tag('f' + id); this.K.game.shatter(v, v.root.position.clone().add(V(0, .15, 0)), V(0, 1, 0), V(rr(-1, 1), 1.2, rr(-1, 1)), .2, true); }
  on_drop({ npc, id, slip }) { const c = this.npc(npc), v = this.drop(id), S = this.K.game.slip, all = f => slip ? S.hush(f) : f(); this.view.delete(id); S.tag('d' + id); if (v && v.root) all(() => this.K.game.shatter(v, (c ? c.pos.clone() : v.root.position.clone()).setY(v.root.position.y + .1), V(0, 1, 0), V(rr(-1, 1), 1.5, rr(-1, 1)), .2, true)); S.from = 0; }
  on_cash({ c, t, s, n, f }) { const g = this.K.game, W = this.K.W; this.top = c; if (!g.all) g.locks.total(c); t.forEach((v, i) => { if (g.till[i].v !== v) { g.till[i].v = v; g.redoTray(n === i && f ? V(...f) : null, i); if (n === i && f) sfx.coin(); } }); if (W.sink.money !== s) { W.sink.money = s; this.pile(); } }
  /* ---------- 錢算誰的：放進收銀機的人 ---------- */
  /** 訪客：這間房在自己存檔裡的代號、報給房主的總額 */
  get key() { return this.room.sid.slice(0, 8) + this.room.token.slice(0, 8); }
  purseNow() { const s = load(), c = s ? s.cash : this.live ? this.K.game.cash : 0; return { c, n: got(this.key), w: phone() }; }
  /** 訪客：自己放的錢入帳了。立刻存進自己的進度，再告訴房主收到第幾筆 */
  on_pay({ l }) { const g = this.K.game, r = credit(this.key, l, g.cash); g.cash = r.cash; this.earned += r.v; settled().then(() => { if (this.room.state !== 'closed') this.room.send('got', { n: r.n }); }); /* 兩份都存好才讓房主銷帳 */ }
  /** 有人放錢：名單的金額更新，別人放的才提示 */
  on_bank({ by, v, l }) { this.on_rich({ l }); if (by !== this.id) this.K.hint(`玩家 ${by} +$${v}`); }
  on_rich({ l }) { this.rich = new Map(l); this.money$ && this.money$(); }
  pile() { const S = this.K.W.sink; S.items.clear(); if (S.money) S.items.add(this.K.moneyPile(S.money)); }
  on_npc(d) { const c = new this.K.Customer(this.K.game, d.slot, d.order, d.shop, { id: d.id, kind: d.kind, remote: true, more: d.more }); this.K.game.customers.push(c); return c; }
  on_bye({ id }) { const c = this.npc(id); if (c) c.dead = true; }
  on_use(b) { this.busy = b; }
  on_prop(d) { const f = this.K.W.furniture[d.i]; if (f && !f.held) { f.want = d; f.since = d.t; } }
  on_fix({ x, z }) { this.K.game.dash = null; this.K.P.x = x; this.K.P.z = z; this.K.game.kick = null; }
  /* 錢幣 */
  on_spill({ id, u, v, p, d }) { this.K.spill(v, V(...p), V(...d), { id, u }); }
  on_rest(l) { for (const [u, x, y, z, ...q] of l) { const c = this.K.coins.find(c => c.u === u); if (!c || c.pick) continue; this.K.W.phys.removeBody(c.b); c.from = c.g.position.clone(); c.to = V(x, y, z); c.k = 0; c.q = new this.K.THREE.Quaternion(...q); } }
  on_picked({ us, by }) { if (by !== this.id) this.uncoin(us); }
  on_slip({ p, c, n }) { this.K.fx.burst(V(p[0], .03, p[2]), V(0, 1, 0), c, .35, n); sfx.whoosh(.35); }
  /** 地上的容器停在哪裡、哪些不見了；自己沒看到散開的就補一個 */
  on_junk({ r, x }) { const { K } = this, g = K.game, S = g.slip; for (const [key, type, ...e] of r) { let o = g.loose.find(o => o.key === key); if (!o) { S.from = 0; const n = g.loose.length; K.toss(type, 0, V(...e), V()); o = g.loose[n]; if (!o) continue; o.key = key; o.g.position.set(e[0], e[1], e[2]); } if (o.fade) continue; o.at = o.g.position.clone(); o.k = 0; o.b.position.set(e[0], e[1], e[2]); o.b.quaternion.set(e[3], e[4], e[5], e[6]); o.b.velocity.setZero(); o.b.angularVelocity.setZero(); o.b.sleep(); } if (x.length) { const X = new Set(x); for (const o of g.loose) if (X.has(o.key)) o.fade ||= 1; for (const h of S.pools.slice()) if (X.has(h.key)) S.remove(h); } }
  /** 房主：地上的容器（停下來的才說）、消失的東西。all：中途加入要全部 */
  junk(all) { const g = this.K.game, S = g.slip, r = [], x = all ? [] : S.gone.splice(0); for (const o of g.loose) { if (!o.key || !BOX.includes(o.type)) continue; if (o.fade) { if (!o.out) { o.out = true; x.push(o.key); } continue; } const p = o.b.position; if (!all && !(o.b.sleepState === 2 || o.b.velocity.length() < .05) || !all && o.told && Math.hypot(p.x - o.told[0], p.y - o.told[1], p.z - o.told[2]) < .015) continue; if (!all) o.told = [p.x, p.y, p.z]; const q = o.b.quaternion; r.push([o.key, o.type, ...[p.x, p.y, p.z, q.x, q.y, q.z, q.w].map(r4)]); } return { r, x, ...(all && { pools: S.pools.map(h => [h.key, r4(h.p.x), r4(h.p.z), r4(h.r), h.c]) }) }; }
  /** 剛進來：地上換成房主那邊的 */
  floor(d) { const { K } = this, g = K.game, S = g.slip, U = V(0, 1, 0); for (const o of g.loose) { K.scene.remove(o.g); K.W.phys.removeBody(o.b); } g.loose = []; for (const h of S.pools.slice()) S.remove(h); S.fading = []; this.on_junk(d); for (const [key, x, z, r, c] of d.pools) { S.add(V(x, 0, z), r, c, [K.fx.splat(V(x, .004, z), U, r, c), K.fx.splat(V(x + r * .7, .006, z - r * .3), U, r * .4, c)]); S.pools.at(-1).key = key; } }
  uncoin(us) { const { coins, scene, W } = this.K; for (let i = coins.length - 1; i >= 0; i--) if (us.includes(coins[i].u)) { W.phys.removeBody(coins[i].b); scene.remove(coins[i].g); coins.splice(i, 1); } }
  /* 砸 */
  /** 訪客丟出去了：先當成手上沒有，房主說不行再照他的還原 */
  threw(id, r) { this.at.delete(id); this.view.delete(id); this.pk.delete(id); r.then(e => { if (!e.no) return; this.no(e.no); const f = this.unfly(id); if (f) f.h.dispose(); this.recheck = true; }); }
  on_throw({ id, by, p, v, power, yaw, o }) { let h = this.view.get(id); this.drop(id); this.view.delete(id); if (!h) return; if (h.cash) { const root = this.K.moneyPile(h.cash), sc = this.K.scene; h = { root, cash: h.cash, dispose() { sc.remove(root); } }; } else if (h.soft) h.soft.soft.freeze(); this.K.launch(h, V(...p), V(...v), power, h.cash ? V() : V(0, h.top * .5, 0), id, by, yaw, V(...(o || p))); sfx.whoosh(power * .5); }
  unfly(id) { const { game, scene } = this.K, f = game.flying.find(f => f.id === id && !f.gone); if (!f) return null; f.gone = true; scene.remove(f.g); return f; }
  on_hit(d) {
    const f = this.unfly(d.id), g = this.K.game, npc = d.npc ? this.npc(d.npc) : null, fu = d.fu >= 0 ? this.K.W.furniture[d.fu] : null, dir = V(...d.dir), cols = f ? this.K.parts(f.h).ice.map(q => q.c) : []; if (d.mate) this.struck(d, dir, cols); if (!f) { if (npc || d.mate) this.K.game.bonk.hit({ who: npc || (d.mate !== this.id && this.K.game.mates.get(d.mate)) || null, dir, str: d.power }); return; } /* 沒看到飛行也要有聲音 */ f.h.root.removeFromParent();
    g.slip.tag('h' + d.id); const { has } = this.K.splash(f.h, { p: V(...d.p), n: V(...d.n), dir, power: d.power, npc, fu, mate: d.mate, tag: d.tag }); if (npc && has) npc.flinch();
  }
  /** 有玩家被砸到：自己就後退一小步、畫面角落沾到顏色 */
  struck(d, dir, cols) {
    if (d.mate !== this.id) { const m = this.K.game.mates.get(d.mate); if (m) m.hurt(); return; } hurt(this.K.game, { dir, dist: d.kb, colors: cols, dark: d.dark, force: true });
  }
  on_knock(d) { const dir = V(...d.dir), who = d.mate === this.id ? null : this.K.game.mates.get(d.mate); this.struck(d, dir, d.colors || []); if (d.src && who !== undefined) this.K.game.bonk.hit({ who, src: d.src, dir, str: .7, colors: d.colors || [] }); }
  /** 房主：客人之類的東西打到某位玩家（單人模式直接呼叫 game.knock，會走到這裡） */
  knock(id, dir, o) { const t = performance.now(), ok = t - (this.knocked.get(id) || -1e9) > HURT.safe, d = { mate: id, dir: arr(dir), kb: ok ? o.dist ?? HURT.knock : 0, colors: [].concat(o.colors ?? []), dark: o.dark || 0, src: o.src }; if (ok) this.knocked.set(id, t); this.tell('knock', d); this.on_knock(d); }
  /** 客人額外的狀態（血量、出手…）：房主 c.say(資料) → 每個人的 c.heard(資料) */
  say(c, d) { if (this.boss && this.live) this.tell('say', { id: c.id, d }); }
  on_say({ id, d }) { const c = this.npc(id); if (c) c.heard(d); }

  /* ================= 房主：裁定 ================= */
  body(id) { return id === 1 ? this.K.P : this.raw.get(id); }
  /** 訪客離目標夠近嗎（網路慢，多給 0.7 公尺） */
  far(from, p, r = this.K.CFG.reach) { if (from === 1) return false; const b = this.raw.get(from); return !b || Math.hypot(b.x - p.x, b.z - p.z) > r + .7; }
  /** 限速：每秒 rate、最多累積 cap */
  slow(from, k, cost, rate, cap) { if (from === 1) return false; const id = from + k, t = performance.now(); let b = this.pool.get(id); if (!b) this.pool.set(id, b = { n: cap, t }); b.n = Math.min(cap, b.n + (t - b.t) / 1000 * rate); b.t = t; if (b.n < cost) return true; b.n -= cost; return false; }
  viewOf(id) { let v = this.view.get(id); if (!v && this.pk.has(id)) this.view.set(id, v = this.unpack(this.pk.get(id), id)); return v; }
  held(id, from) { const it = this.L.items.get(id); return it && (it.at === 'h' + from || it.at === 'p' + from) ? it : null; }
  acting(id) { return id === 1 ? !!this.K.game.act : !!((this.raw.get(id) || {}).flags & FLAG.act); }
  spot0(k) { const W = this.K.W; return { cone: W.cones, cup: W.cups, bowl: W.bowls, spoon: W.spoons, shake: W.shakes }[k].pos; }
  shut(k) { const g = this.K.game; return (k === 'bowl' && !g.open('ice')) || (k === 'shake' && !g.open('shake')); }
  end(id, how, but) { this.L.end(id); this.tell('end', { id, how }, but); this.on_end({ id, how }); }
  money(n, f) { const g = this.K.game, d = { c: this.top, t: g.till.map(t => t.v), s: this.K.W.sink.money }; if (f) { d.n = n; d.f = f; } this.tell('cash', d); }
  purse(from, v) { const at = 'p' + from, o = this.L.in(at), sum = v + (o ? this.view.get(o.id).cash : 0); if (o) this.L.end(o.id); const it = this.L.add(at), d = { id: it.id, to: at, v: sum, old: o ? o.id : 0 }; this.tell('purse', d); this.on_purse(d); return { v, id: it.id, sum }; }
  do_new({ k, f, v = 0 }, from) {
    const { W, CFG, game } = this.K, at = 'h' + from; if (this.L.in(at)) return { no: 'full' }; let p; if (this.slow(from, 'new', 1, 8, 16)) return { no: 'busy' };
    if (k === 'ball') { const t = W.tubs.find(t => t.f === f); if (!t || !(v >= .04)) return { no: 'bad' }; if (!game.open(f)) return { no: 'lock' }; if (this.far(from, t.pos)) return { no: 'far' }; p = { k: 's', i: [['ball', f, r4(Math.min(v, CFG.ballHand))]] }; }
    else if (k === 'top') { const t = W.tops.find(t => t.k === f); if (!t) return { no: 'bad' }; if (!game.open(t.lock)) return { no: 'lock' }; if (this.far(from, t.pos)) return { no: 'far' }; p = { k: 's', i: [['top', { [f]: TOPS[f].liquid ? 4 : TOPS[f].pinch * 3 }]] }; }
    else if (k === 'ice') { if (!this.busy.ice || this.busy.ice.id !== from) return { no: 'busy' }; p = { k: 's', i: [['ice', 0]] }; }
    else { if (this.shut(k)) return { no: 'lock' }; if (this.far(from, this.spot0(k))) return { no: 'far' }; p = k === 'shake' ? { k: 'x', mix: [], old: {}, gone: [], lay: [], prog: 0, stir: false } : { k: 's', i: [[k]] }; }
    const it = this.L.add(at), d = { id: it.id, to: at, p }; this.tell('new', d); this.on_new(d); return { id: it.id };
  }
  /** 訪客往手上那疊加東西。不合理的不收，把房主這份整疊送回去更正 */
  gotOp({ id, k, f, v = 0 }, from) {
    const it = this.L.items.get(id); if (!it || it.at !== 'h' + from) return; const s = this.viewOf(id), { W, CFG, game } = this.K, sh = s instanceof this.K.Shake, use = m => this.busy[m] && this.busy[m].id === from; let ok = sh || s.items.length < LIMIT.items;
    if (k === 'ball') { if (f === 'soft') ok &&= sh && use('soft') && !this.slow(from, 'soft', v, 1, 2.5); else { const t = W.tubs.find(t => t.f === f); ok &&= !!t && game.open(f) && !this.far(from, t.pos) && v > .02 && v <= (sh ? CFG.ballSpoon / .065 : CFG.ballSpoon) + .001 && !this.slow(from, 'add', 1, 3, 6); } }
    else if (k === 'top') { const t = W.tops.find(t => t.k === f); ok &&= !!t && game.open(t.lock) && !this.far(from, t.pos) && v <= TOPS[f].pinch * 3.5 + 4 && Object.values(s.tops).reduce((a, b) => a + b, 0) < LIMIT.grains && !this.slow(from, 'add', 1, 4, 8); }
    else if (k === 'ice') ok &&= use('ice') && !this.slow(from, 'ice', v, CFG.shave * 1.3 * (sh ? 2 : 1), 1.4); else if (k === 'blend') ok &&= sh && use('shake') && !this.slow(from, 'blend', v, 1.3, 2.5); else if (k === 'soft') ok &&= !sh && use('soft'); else ok &&= !this.shut(k) && !this.far(from, this.spot0(k)) && !this.slow(from, 'add', 1, 3, 6);
    if (!ok) { this.room.send('item', { id, p: this.pack(s) }, from); this.bads = (this.bads || 0) + 1; return; } this.apply(s, k, f, v); if (k === 'ice') W.shaver.left = Math.max(.1, W.shaver.left - v / (sh ? 2 : 1) / CFG.block * .9); this.tell('op', { id, k, f, v }, from);
  }
  gotRope({ id, a, s, t }, from) {
    const it = this.L.items.get(id); if (!it || it.at !== 'h' + from) return; const v = this.viewOf(id), b = this.busy.soft, n = Math.floor(s.length * .75 / 8), had = v.items && v.soft ? v.soft.soft.n : 0; if (v.items && v.base && b && (b.id === from || b.last === from && performance.now() - b.t < 4000) && a + n <= LIMIT.soft && !this.slow(from, 'rope', Math.max(0, a + n - had), 45, 160) && this.lay(v, a, s, t)) { this.tell('rope', { id, a, s, t }, from); return; }
    this.bads = (this.bads || 0) + 1; this.room.send('item', { id, p: this.pack(v) }, from);
  }
  do_use({ m, on }, from) {
    const b = this.busy[m], W = this.K.W; if (!on) { if (b && b.id === from) { this.busy[m] = { id: 0, last: from, t: performance.now() }; if (from !== 1) this.stopGear(m); this.telluse(); } return { ok: 1 }; } if (b && b.id && b.id !== from) return { no: 'busy' }; if (!this.K.game.open(m === 'ice' ? 'ice' : m)) return { no: 'lock' }; if (this.far(from, m === 'soft' ? W.machine.nozzle : m === 'shake' ? W.shake.cup : W.shaver.cup)) return { no: 'far' }; this.busy[m] = { id: from, t: performance.now() }; this.telluse(); return { ok: 1 };
  }
  stopGear(m) { const W = this.K.W; if (m === 'soft') { W.machine.on = false; W.machine.want = 0; } else if (m === 'shake') W.shake.on = false; else W.shaver.on = false; }
  telluse() { const o = {}; for (const k in this.busy) o[k] = this.busy[k].id; this.tell('use', o); }
  free(id) { for (const m in this.busy) if (this.busy[m].id === id) this.do_use({ m, on: false }, id); }
  do_cash({ n, id }, from) {
    const { game, W } = this.K, T = n === 2 ? W.sink : n ? W.tray2 : W.tray, v = n === 2 ? W.sink.money : game.till[n].v; if (!v) return { no: 'gone' }; if (this.far(from, T.pos)) return { no: 'far' }; if (id) { const it = this.L.items.get(id); if (n === 2 || !it || it.at !== 'h' + from) return { no: 'gone' }; } else if (this.L.in('h' + from)) return { no: 'full' };
    if (n === 2) { W.sink.money = 0; this.pile(); } else { game.till[n].v = 0; game.redoTray(null, n); } this.money(); if (!id) return this.purse(from, v); const d = { id, k: 'money', v }; if (from !== 1) this.apply(this.viewOf(id), 'money', null, v); this.tell('op', d, from); return { v };
  }
  do_bank({ n, id }, from) { const { game, W } = this.K, it = this.held(id, from), G = n ? W.register2 : W.register; if (!it || it.at[0] !== 'p') return { no: 'gone' }; if (this.far(from, G.pos)) return { no: 'far' }; if (n && !game.open('ice')) return { no: 'lock' }; const v = this.view.get(id).cash; if (!Number.isSafeInteger(v) || v <= 0) return { no: 'gone' }; this.end(id, 'bank' + n);
    let up; if (from === 1) { game.cash = Math.min(MAX, game.cash + v); game.tut = true; this.K.keep(); this.earned += v; up = this.bank.set(1, game.cash); } else { const top = this.bank.top, l = this.bank.owe(from, this.token(from), v); up = this.bank.top > top; this.room.send('pay', { l }, from); } this.rise(up); const d = { by: from, v, l: this.bank.list() }; this.tell('bank', d); this.on_bank(d); return { ok: 1 };
  }
  token(id) { const s = this.room.seats.get(id); return s ? s.token : ''; }
  /** 解鎖看的數變大：大家的數字牌、售價一起更新，到門檻的依序解鎖 */
  rise(up) { this.top = this.bank.top; if (up) { if (!this.K.game.all) this.K.game.locks.total(this.top); this.money(); } }
  /** 訪客報上自己的總額：只影響這一局的解鎖、售價和名單 */
  mineIs(id, { c, n, w }) { if (!this.slow(id, 'mine', 1, .5, 6)) this.wealth(id, c, n, w); }
  wealth(id, c, n, w) { this.rise(this.bank.report(id, this.token(id), c, n, w)); const d = { l: this.bank.list() }; this.tell('rich', d); this.on_rich(d); }
  do_coin({ u }, from) {
    const { coins } = this.K, c = coins.find(c => c.u === u && !c.got && !c.pick); if (!c) return { no: 'gone' }; if (this.L.in('h' + from)) return { no: 'full' }; if (this.far(from, c.g.position)) return { no: 'far' }; const l = coins.filter(o => o.id === c.id && !o.got && !o.pick && Math.hypot(o.g.position.x - c.g.position.x, o.g.position.z - c.g.position.z) < 2.2), us = l.map(o => o.u), v = l.reduce((a, o) => a + o.v, 0); for (const o of l) o.got = from; this.tell('picked', { us, by: from }); if (from !== 1) this.uncoin(us); return { us, ...this.purse(from, v) };
  }
  do_give({ npc, id }, from) {
    const c = this.npc(npc), it = this.L.items.get(id), g = this.K.game; if (!c || c.state !== 'wait' || c.dead || !it || it.at !== 'h' + from) return { no: 'gone' }; if (this.far(from, c.pos, this.K.CFG.give)) return { no: 'far' }; if (c.refuse) { c.refuse(); return { ok: 1 }; } const h = this.viewOf(id); if (!h.edible) return { no: 'gone' }; if (h.soft) h.soft.soft.freeze(); this.free(from); const m = h.made(), a = this.K.score(c.order, m), v = this.K.price(c.order, m, a, g.all ? 1e9 : g.rich()); this.L.move('h' + from, 'c' + npc, id); this.drop(id); this.put(id, 'c' + npc); c.receive(h, a, v); g.lastSale = { acc: a, pay: v, order: c.order, made: m, verdict: this.K.verdict(a), by: from }; this.tell('sold', { npc, id, acc: a }); return { ok: 1 };
  }
  do_rob({ npc, id }, from) { const c = this.npc(npc), it = this.L.items.get(id), b = this.body(from); if (!c || !c.carry || c.dead || !it || it.at !== 'c' + npc || !CARRY.includes(c.state)) return { no: 'gone' }; if (this.L.in('h' + from) || this.L.in('p' + from)) return { no: 'full' }; if (this.far(from, c.pos)) return { no: 'far' }; this.L.move('c' + npc, 'h' + from, id); c.robbed(b); const d = { id, to: 'h' + from, why: 'rob', by: from }; this.tell('own', d); this.on_own(d); return { ok: 1 }; }
  /** 趕走亂點餐的客人；別人剛趕走就當作成功，不算第二次 */
  do_shoo({ npc }, from) { const c = this.npc(npc); if (!c || !c.shoo || c.dead || c.state !== 'wait') return { ok: 1, late: 1 }; if (this.far(from, c.pos, this.K.CFG.give)) return { no: 'far' }; c.shoo(); return { ok: 1 }; }
  /** 把劫匪手上的錢搶回來 */
  do_loot({ npc }, from) { const c = this.npc(npc); if (!c || !(c.loot > 0) || c.dead) return { no: 'gone' }; if (this.L.in('h' + from)) return { no: 'full' }; if (this.far(from, c.pos, this.K.CFG.give)) return { no: 'far' }; return this.purse(from, c.snatched(this.body(from))); }
  /** 搶、遞共用的檢查 */
  reach(a, b) { const A = this.body(a), B = this.body(b); return A && B && this.room.players.has(b) && Math.hypot(A.x - B.x, A.z - B.z) <= this.N.PLAY.reach + .6; }
  shift(it, from, to, why, by) { const id = it.id, v = it.at[0] === 'h' ? this.viewOf(id) : null, own = from === 1 && v && v === this.K.game.hold; if (own && v.soft) this.flush(id); else if (v && v.soft) v.soft.soft.freeze(); if (why === 'steal') this.free(from); const p = why === 'steal' ? v ? this.pack(v) : { k: 'm', v: this.view.get(id).cash } : null, d = { id, to: it.at[0] + to, why, by }; this.L.move(it.at, d.to, id); for (const q of this.room.others) if (q.on) this.room.send('own', q.id === from && p ? { ...d, p } : d, q.id); this.on_own(from === 1 && p ? { ...d, p } : d); return { ok: 1 }; }
  do_steal({ to, id }, by) { if (to === by) return { no: 'bad' }; const it = this.held(id, to), L = this.L; if (!it) return { no: 'gone' }; if (L.in('h' + by) || L.in('p' + by)) return { no: 'full' }; if (!this.reach(by, to)) return { no: 'far' }; if (L.clock() - (L.robbed.get(to) ?? -1e12) < L.safe) return { no: 'safe' }; L.robbed.set(to, L.clock()); return this.shift(it, to, by, 'steal', by); }
  do_pass({ to, id }, by) { if (to === by) return { no: 'bad' }; const it = this.held(id, by), L = this.L; if (!it) return { no: 'gone' }; if (L.in('h' + to) || L.in('p' + to) || this.tools.own.has(to) || this.movers.of(to)) return { no: 'full' }; if (!this.reach(by, to)) return { no: 'far' }; const q = this.room.players.get(to); if (this.acting(to) || !q.on || this.K.game.mopper.held(to)) return { no: 'acting' }; return this.shift(it, by, to, 'pass', by); }
  /* 自助貨架：放上去、拿回來、客人拿走 */
  do_shelf({ i, id }, from) {
    const S = this.K.game.shelf, s = S.spots[i], it = this.L.items.get(id); if (!S.open) return { no: 'lock' }; if (!s || !it || it.at !== 'h' + from) return { no: 'gone' }; if (s.it || S.count >= SHELF.max) return { no: 'taken' }; if (this.far(from, s.p, 1.75)) return { no: 'far' }; const v = this.viewOf(id); if (!S.fits(s, v)) return { no: 'bad' };
    if (v.soft) v.soft.soft.freeze(); this.free(from); this.L.move(it.at, 's' + i, id); this.moved({ id, to: 's' + i, why: 'shelf', by: from }, from, v); S.stocked(); return { ok: 1 };
  }
  do_unshelf({ i, id }, from) { const S = this.K.game.shelf, s = S.spots[i], it = this.L.in('s' + i); if (!s || !it || it.id !== id) return { no: 'gone' }; if (this.L.in('h' + from) || this.L.in('p' + from)) return { no: 'full' }; if (this.far(from, s.p, 1.75)) return { no: 'far' }; this.L.move('s' + i, 'h' + from, id); this.moved({ id, to: 'h' + from, why: 'unshelf', by: from }, from, this.viewOf(id)); return { ok: 1 }; }
  /** 告訴大家換地方了；動手的人另外附上內容，他那份不完整時照這份重做 */
  moved(d, from, v) { for (const q of this.room.others) if (q.on) this.room.send('own', q.id === from ? { ...d, p: this.pack(v) } : d, q.id); this.on_own(d); }
  shelfSold(c, h, i, acc) { if (!this.boss) return; this.L.move('s' + i, 'c' + c.id, h.id); this.at.set(h.id, 'c' + c.id); this.tell('sold', { npc: c.id, id: h.id, acc }); }
  do_toss({ id, p, v, power, o = p }, from) {
    const it = this.held(id, from); if (!it) return { no: 'gone' }; if (p.length !== 3 || v.length !== 3 || o.length !== 3 || !(Math.hypot(...v) > 1) || Math.hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2]) > 1.6 || o[1] < 0 || o[1] > ROOM.h || this.far(from, { x: o[0], z: o[2] }, .3) || Math.hypot(...v) > 60 || p[1] < 0 || p[1] > ROOM.h || this.far(from, { x: p[0], z: p[2] }, .6)) return { no: 'bad' }; this.viewOf(id); this.free(from); this.L.move(it.at, 'air', id); const b = this.raw.get(from), d = { id, by: from, p: p.map(r4), o: o.map(r4), v: v.map(r4), power, yaw: r4(from === 1 ? this.K.game.yaw : b.yaw) }; this.tell('throw', d, from); if (from === 1) { this.at.delete(id); this.view.delete(id); } else this.on_throw(d); return { ok: 1 };
  }
  /** 拖把（mop.js）：全店一支，房主決定誰拿、擦哪裡、丟中誰 */
  do_tool(d, from) { return this.tools.do(d, from); }
  on_tool(d) { this.tools.on(d); }
  do_furn(d, from) { return this.movers.do(d, from); }
  on_furn(d) { this.movers.on(d); }
  do_mop(d, from) { return this.K.game.mopper.judge(d, from); }
  on_mop(d) { this.K.game.mopper.hear(d); }
  do_trash({ id }, from) { if (!this.held(id, from)) return { no: 'gone' }; if (this.far(from, this.K.W.trash.pos)) return { no: 'far' }; this.end(id, 'trash'); return { ok: 1 }; }
  do_back({ id }, from) { const v = this.held(id, from) && this.viewOf(id); if (!v) return { no: 'gone' }; if (v.cash || !(v instanceof this.K.Shake ? v.empty : v.items.length === 1 && v.base.type === 'spoon')) return { no: 'bad' }; if (this.far(from, this.spot0(v.base ? v.base.type : 'shake'))) return { no: 'far' }; this.end(id, 'back'); return { ok: 1 }; }
  do_wash({ id }, from) {
    const it = this.L.items.get(id), W = this.K.W; if (!it || it.at !== 'h' + from) return { no: 'gone' }; if (this.far(from, W.sink.pos)) return { no: 'far' }; const v = this.viewOf(id), money = v.money, sh = v instanceof this.K.Shake, box = sh || BOX.includes(v.base.type);
    if (!box) { this.end(id, 'wash'); return money ? this.purse(from, money) : { ok: 1 }; } if (money) { W.sink.money += money; this.pile(); this.money(); } const p = sh ? { k: 'x', mix: [], old: {}, gone: [], lay: [], prog: 0, stir: false } : { k: 's', i: [[v.base.type]] }; this.tell('item', { id, p }, from); if (from !== 1) this.on_item({ id, p }); return { ok: 1 };
  }
  /** 這個人手上到底有什麼：自己和房主對不上時用 */
  do_hands(_, from) { const h = this.L.in('h' + from), p = this.L.in('p' + from); return { h: h ? [h.id, this.pack(this.viewOf(h.id))] : 0, p: p ? [p.id, this.view.get(p.id).cash] : 0 }; }

  /* ---------- 房主：遊戲主程式通知的事 ---------- */
  came(c) { if (this.live) this.tell('npc', { id: c.id, kind: c.kind, slot: Math.max(0, c.slot), shop: c.shop, order: c.order, more: c.more() }); }
  gone(c) { for (const [id, at] of [...this.at]) if (at === 'c' + c.id) { this.at.delete(id); this.view.delete(id); if (this.boss) this.L.end(id); } if (this.boss) this.tell('bye', { id: c.id }); }
  paid(n, from) { if (this.boss) this.money(n, from && arr(from)); }
  dropped(c, s) { if (!this.boss || !s.id) return; this.L.end(s.id); this.at.delete(s.id); this.view.delete(s.id); const S = this.K.game.slip; S.tag('d' + s.id); this.tell('drop', { npc: c.id, id: s.id, slip: !!S.drop }); }
  /** 客人踩到了 */
  slipped(h) { if (this.boss) this.tell('slip', { p: arr(h.p), c: h.c ?? 0xf1e6d0, n: h.o ? 4 : 12 }); }
  spilled(d) { if (this.boss) this.tell('spill', { id: d.id, u: d.u, v: d.v, p: arr(d.p), d: arr(d.d) }); }
  missed(f) { if (f.h.prop) return this.tools.missed(f); this.end(f.id, 'miss'); }
  landed(f, I) {
    this.L.end(f.id); this.K.game.slip.tag('h' + f.id); const t = performance.now(), d = { id: f.id, p: arr(I.p), n: arr(I.n), dir: arr(I.dir), power: f.power, npc: I.npc ? I.npc.id : 0, fu: I.fu ? this.K.W.furniture.indexOf(I.fu) : -1, mate: I.mate, tag: I.tag, kb: 0 };
    if (I.mate && t - (this.knocked.get(I.mate) || -1e9) > HURT.safe) { d.kb = HURT.knock; this.knocked.set(I.mate, t); } this.tell('hit', d); if (I.mate) this.struck(d, I.dir, this.K.parts(f.h).ice.map(q => q.c));
  }
  /** 道具把訪客推得比較遠：這段時間多給一點額度 */
  shoved(id, L) { const p = this.pace.get(id), t = performance.now(); if (p) { p.k = Math.min(3.5, (t < p.kt ? p.k : 0) + L + .25); p.kt = t + 1600; } }
  /** 訪客的位置：太快或跑進櫃檯裡就拉回來 */
  input(b, id) {
    if (!this.live) return; const o = this.raw.get(id), now = performance.now(), { CFG, W } = this.K; let T = this.tl.get(id); const t = T && T.base != null ? T.base + ((b.seq - T.seq & 65535) << 16 >> 16) * 4 : b.seq * 4; if (T && t <= T.base) return;
    if (o && !this.trust) { const p = this.pace.get(id) || { n: 1, d: DASH.cap, t: now }, kicked = now - (this.knocked.get(id) || -1e9) < 900; p.n = Math.min(1.7, p.n + (now - p.t) / 1000 * CFG.walk * 1.5); p.d = Math.min(DASH.cap, p.d + (now - p.t) / 1000 * DASH.rate); /* 衝刺另外算，補得慢，不能一直衝 */ p.t = now; this.pace.set(id, p); const l = Math.hypot(b.x - o.x, b.z - o.z), q = V(b.x, 0, b.z), k = now < p.kt ? p.k : 0; W.push(q, .25); hold(q); /* 店裡、門口、休息室 */ const wall = Math.hypot(q.x - b.x, q.z - b.z) > .08 || inside(b) && !!this.movers.of(id) || inside(o) !== inside(b) && Math.abs(o.x + (b.x - o.x) * (ROOM.z1 - .25 - o.z) / (b.z - o.z) - DOOR.x) > DOOR.w; if (l > p.n + p.d + k + (kicked ? .6 : 0) || wall) { if (now - (this.fixT || 0) > 250) { this.fixT = now; this.fixes = (this.fixes || 0) + 1; this.room.send('fix', { x: r4(o.x), z: r4(o.z) }, id); } b.x = o.x; b.z = o.z; } else { const w = Math.min(l, Math.max(p.n, 0)); p.n -= w; const e = Math.max(0, l - w - p.d); p.d = Math.max(0, p.d - (l - w)); if (k) p.k = Math.max(0, k - e); } }
    this.raw.set(id, b); if (!T) this.tl.set(id, T = new this.N.Timeline({ delay: 95, min: 65, max: 260 })); T.base = t; T.seq = b.seq; T.push({ ...b, t }, now);
  }
  /** 某人進來或重新連上：整間店的狀態一次給他 */
  welcome(id, w) {
    if (w) this.wealth(id, w.c, w.n, w.w);
    const { game: g, W, coins } = this.K; this.flush(); this.raw.delete(id); this.tl.delete(id); this.pace.delete(id); this.free(id); this.tools.left(id); this.movers.left(id); const items = []; for (const it of this.L.items.values()) if (it.at !== 'air') items.push([it.id, it.at, this.pack(this.viewOf(it.id))]);
    this.room.send('full', { all: g.all, top: this.top, base: Math.min(this.top, ...Object.values(g.locks.L).filter(l => !g.locks.open.has(l.id)).map(l => l.at - 1)), rich: this.bank.list(), till: g.till.map(t => t.v), sink: W.sink.money, items, npcs: g.customers.filter(c => !c.dead).map(c => ({ id: c.id, kind: c.kind, slot: Math.max(0, c.slot), shop: c.shop, order: c.order, more: c.more(), s: this.guest(c) })), coins: coins.filter(c => !c.got).map(c => [c.u, c.id, c.v, ...[c.g.position.x, c.g.position.y, c.g.position.z, c.g.quaternion.x, c.g.quaternion.y, c.g.quaternion.z, c.g.quaternion.w].map(r4)]), props: W.furniture.map((f, i) => this.prop(f, i)), lug: W.furniture.map(f => f.held ? f.by : 0), clock: this.clock, mop: g.mopper.by, tools: this.tools.state(), junk: this.junk(true), use: Object.fromEntries(Object.entries(this.busy).map(([k, b]) => [k, b.id])) }, id);
    const l = this.bank.pending(this.token(id)); if (l.length) this.room.send('pay', { l }, id); // 上次沒確認收到的入帳，補送
  }
  /** 房主的時間（和快照同一個）：訪客收到可靠的結果後，比它舊的快照就不能再蓋過去 */
  get clock() { return Math.round(performance.now() - this.t0); }
  prop(f, i) { if (f.to) return { i, p: arr(f.to.p), q: f.to.q.toArray().map(r4) }; return { i, p: arr(f.b.position), q: [f.b.quaternion.x, f.b.quaternion.y, f.b.quaternion.z, f.b.quaternion.w].map(r4) }; }
  guest(c) { return { id: c.id, state: STATE.indexOf(c.state), x: c.pos.x, z: c.pos.z, y: c.pos.y, yaw: c.yaw, speed: c.speed, age: Math.min(650, c.t), look: c.seen && c.seen !== this.K.eye ? ([...this.K.game.mates.values()].find(m => m.pos === c.seen) || { id: 1 }).id : 1, eaten: c.eaten }; }
  /** 朋友離開：錢回托盤，其他掉到地上 */
  left(id) {
    const g = this.K.game, m = g.mates.get(id); this.lost.delete(id); if (this.boss) {
      this.bank.leave(id); const d = { l: this.bank.list() }; this.tell('rich', d); this.on_rich(d);
      this.free(id); g.mopper.left(id); this.tools.left(id); this.movers.left(id); const h = this.L.in('h' + id), p = this.L.in('p' + id); let cash = 0; if (p) { cash += this.view.get(p.id).cash; this.end(p.id, 'left'); } if (h) { const v = this.viewOf(h.id); cash += v.money; this.L.end(h.id); this.tell('fall', { id: h.id }); this.on_fall({ id: h.id }); } if (cash) g.putMoney(cash, m && m.state ? m.pos.clone().setY(1.1) : V(0, 1.2, 0), 0);
      this.L.robbed.delete(id); for (const k of [this.raw, this.tl, this.pace, this.knocked]) k.delete(id); for (const k of [...this.pool.keys()]) if (k[0] === String(id)) this.pool.delete(k);
    } if (m) { if (m.purse) m.purse.mesh.removeFromParent(); m.gone = true; m.dispose(); g.mates.delete(id); }
  }

  /* ================= 訪客：收下整間店 ================= */
  full(d) {
    const { K } = this, g = K.game, { W } = K, first = !this.live; K.abort(); this.live = true; this.using = null; this.sum = null; for (const id of [...this.at.keys()]) this.kill(id); this.view.clear(); this.pk.clear(); if (g.hold) { g.hold.dispose(); g.hold = null; } K.clearPurse(); for (const c of g.customers) { c.gone = true; c.dispose(); } g.customers = []; for (const f of g.flying) { f.h.dispose(); K.scene.remove(f.g); } g.flying = []; this.uncoin(K.coins.map(c => c.u)); this.snap.l = []; this.snap.off = null; this.snap.play = -1e15;
    g.all = !!d.all; const own = this.purseNow(); K.start({ cash: own.c, tut: true }, d.base); this.top = d.top; if (g.all) g.locks.reset(0, true); else g.locks.total(d.top); this.on_rich({ l: d.rich }); g.till.forEach((t, i) => { t.v = d.till[i]; g.redoTray(null, i); }); W.sink.money = d.sink; this.pile(); this.busy = d.use; g.spawning = false; if (first) { const S = { 2: [-.9, .3], 3: [.9, .3], 4: [-.9, -.55], 5: [.9, -.55], 6: [0, .55] }[this.id]; K.P.set(S[0], 0, S[1]); for (const f of W.furniture) f.b.type = 4, f.b.mass = 0, f.b.updateMassProperties(); }
    for (const n of d.npcs) { const c = this.on_npc(n), s = this.named(n.s); c.sync(s, 0); c.bubble.want = s.state === 'wait' ? 1 : 0; } for (const [id, at, p] of d.items) { this.view.set(id, this.unpack(p, id)); this.put(id, at, true); } if (d.coins.length) for (const [u, id, v, x, y, z, ...q] of d.coins) { K.spill(v, V(x, y, z), V(), { id, u, quiet: true }); const c = K.coins.at(-1); W.phys.removeBody(c.b); c.g.position.set(x, y, z); c.g.quaternion.set(...q); c.still = true; }
    for (const p of d.props) { const f = W.furniture[p.i]; f.want = null; f.b.position.set(...p.p); f.b.quaternion.set(...p.q); f.sync(); } for (const f of W.furniture) f.since = d.clock; this.movers.join(d.lug); g.mopper.join(d.mop); this.tools.join(d.tools); this.floor(d.junk); this.room.send('mine', this.purseNow()); this.ready && this.ready(first);
  }
  named(s) { return { ...s, state: STATE[s.state] || 'leave' }; }

  /* ================= 每一格 ================= */
  tick(dt) {
    if (!this.live) return; const { K } = this, g = K.game, W = K.W, now = performance.now(), eye = K.eye; this.me[0].position.set(K.P.x, 1.5, K.P.z); this.me[1].position.set(K.P.x, .95, K.P.z); for (const m of this.me) m.updateMatrixWorld(); if ((this.flushT += dt) > .1) { this.flushT = 0; this.flush(); }
    if (this.boss) { for (const [id, T] of this.tl) { const m = this.mate(id), s = T.at(now); if (m && s) m.update(dt, blendBody(s.a, s.b, s.k), eye); } this.gear(); if (now - this.sendT >= 48) { this.sendT = now; this.share(now); } if ((this.slowT += dt) > .2) { this.slowT = 0; this.settle(now); } } else this.play(dt, now); this.tools.tick(dt);
    if (!this.boss && now - this.sendT >= 48) { this.sendT = now; this.room.cast(this.N.packInput({ seq: Math.floor(now / 4) & 65535, hit: 0, ...this.self() })); } this.heal(dt);
  }
  /** 自己的身體（別人看到的樣子） */
  self() {
    const { K } = this, g = K.game, Y = (this.yq ||= new K.THREE.Quaternion()).setFromAxisAngle(V(0, 1, 0), -g.yaw), hand = s => { const a = K.arm[s], p = a.root.localToWorld(a.pos.clone()).sub(V(K.P.x, 1.6, K.P.z)).applyQuaternion(Y), q = a.root.quaternion.clone().multiply(a.quat).premultiply(Y); return { p: [p.x, p.y, p.z].map(v => clamp(v, -1.9, 1.9)), q: [q.x, q.y, q.z, q.w], pose: 0 }; }, h = g.hold, b = h && h.bend ? h.bend.value : null;
    return { x: K.P.x, z: K.P.z, yaw: mod(g.yaw), pitch: g.pitch, R: hand('R'), L: hand('L'), item: h && h.id ? h.id & 65535 : 0, bx: b ? b.x : 0, bz: b ? b.y : 0, charge: clamp(g.charge, 0, 1), flags: (g.act ? FLAG.act : 0) | (g.lspoon ? FLAG.spoon : 0) | ((this.using === 'soft' && W0(K).machine.on) || (this.using === 'ice' && W0(K).shaver.on) || (this.using === 'shake' && W0(K).shake.on) ? FLAG.on : 0) | (this.using === 'shake' && W0(K).shake.on ? FLAG.blend : 0) | (W0(K).sink.on && g.act ? FLAG.wash : 0) | (g.props.spraying ? 32 : 0) | (g.props.still ? 64 : 0) };
  }
  /** 房主：訪客正在用的機器，照他的旗標動起來 */
  gear() {
    const { W, game: g } = this.K; let wash = 0; for (const [id, b] of this.raw) if (b.flags & FLAG.wash && !this.lost.has(id)) wash = id; if (wash) W.sink.on = true; else if (this.washing && !g.act) W.sink.on = false; this.washing = wash;
    for (const m of ['soft', 'shake', 'ice']) { const u = this.busy[m]; if (!u || !u.id || u.id === 1) continue; const on = !!((this.raw.get(u.id) || {}).flags & FLAG.on); if (m === 'soft') { const h = g.mates.get(u.id) && g.mates.get(u.id).item, top = h ? h.top : 0; W.machine.on = on; W.machine.want = on ? Math.max(0, Math.max(TOP + .045, TOP + .325 - top) + top + .075 - (TOP + .4)) : 0; } else if (m === 'shake') W.shake.on = on; else W.shaver.on = on; if (this.lost.has(u.id) && performance.now() - this.lost.get(u.id) > 2000) this.free(u.id); }
  }
  share(now) {
    if (!this.room.others.some(p => p.on)) return; const g = this.K.game, W = this.K.W, S = (id, s) => ({ id, ack: 0, ...s }), players = [S(1, this.self())]; for (const m of g.mates.values()) if (m.state) players.push(S(m.id, { ...m.state, pitch: clamp(m.state.pitch, -1.5, 1.5) })); const props = []; W.furniture.forEach((f, i) => { if (f.b.sleepState !== 2 && !f.held && !f.to && !f.line && props.length < 24) { f.told = false; props.push({ i, p: arr(f.b.position), q: [f.b.quaternion.x, f.b.quaternion.y, f.b.quaternion.z, f.b.quaternion.w] }); } });
    this.room.cast(this.N.packState({ t: Math.round(now - this.t0), seq: this.seq++, players, guests: g.customers.filter(c => !c.dead).slice(0, 16).map(c => this.guest(c)), gear: [W.machine.want / W.machine.max, +W.machine.on, +W.shake.on, +W.shaver.on, W.shaver.left, +W.sink.on], props }));
  }
  /** 房主：停下來的錢幣和桌椅，可靠地告訴大家最後的位置 */
  settle() { { const j = this.junk(); if (j.r.length || j.x.length) this.tell('junk', j); } const l = []; for (const c of this.K.coins) { const q = c.b.position, rest = !c.to && !c.got && (c.b.sleepState === 2 || (c.t > 1 && c.b.velocity.length() < .08)), moved = !c.told || Math.hypot(q.x - c.told[0], q.y - c.told[1], q.z - c.told[2]) > .015; if (rest && moved) l.push([c.u, ...[c.g.position.x, c.g.position.y, c.g.position.z, c.g.quaternion.x, c.g.quaternion.y, c.g.quaternion.z, c.g.quaternion.w].map(r4)]); if (rest && moved) c.told = [q.x, q.y, q.z]; } if (l.length) this.tell('rest', l); this.K.W.furniture.forEach((f, i) => { if (f.b.sleepState === 2 && f.told === false && !f.held && !f.to && !f.line) { f.told = true; this.tell('prop', { ...this.prop(f, i), t: this.clock }); } }); }
  /** 訪客：播放快照 */
  play(dt, now) {
    const { K } = this, g = K.game, W = K.W, s = this.snap.at(now); if (!s) return; const { a, b, k } = s, z = b || a; for (const q of z.players) if (q.id !== this.id) { const m = this.mate(q.id), o = a.players.find(p => p.id === q.id); if (m) m.update(dt, o && b ? blendBody(o, q, k) : q, K.eye); }
    for (const q of z.guests) { const c = this.npc(q.id); if (!c) continue; const o = b && a.guests.find(p => p.id === q.id), m = this.named(q); if (o && Math.hypot(o.x - q.x, o.z - q.z) < 1.5) { m.x = mix(o.x, q.x, k); m.z = mix(o.z, q.z, k); m.y = mix(o.y, q.y, k); m.yaw = o.yaw + mod(q.yaw - o.yaw) * k; if (o.state === q.state) m.age = mix(o.age, q.age, k); else if (k < .5) { m.state = STATE[o.state]; m.age = o.age + k * .05; } } c.sync(m, dt); c.seen = q.look === this.id ? K.eye : (g.mates.get(q.look) || { pos: K.eye }).pos; }
    const G = z.gear; if (this.using !== 'soft') { W.machine.want = G[0] * W.machine.max; W.machine.on = G[1] > .5; } if (this.using !== 'shake') W.shake.on = G[2] > .5; if (this.using !== 'ice') { W.shaver.on = G[3] > .5; W.shaver.left = G[4]; } if (!(g.act && W.sink.on && this.selfWash)) { if (!g.act) W.sink.on = G[5] > .5; } for (const p of z.props) { const f = W.furniture[p.i]; if (f && !f.held && !f.to && !f.line && z.t > (f.since || 0)) f.want = p; }
    for (const f of W.furniture) if (f.want && !f.held && !f.to && !f.line) { const e = 1 - Math.exp(-18 * dt), B = f.b, [x, y, w] = f.want.p; B.position.x += (x - B.position.x) * e; B.position.y += (y - B.position.y) * e; B.position.z += (w - B.position.z) * e; const q = new K.THREE.Quaternion(B.quaternion.x, B.quaternion.y, B.quaternion.z, B.quaternion.w).slerp(new K.THREE.Quaternion(...f.want.q), e); B.quaternion.set(q.x, q.y, q.z, q.w); f.sync(); if (Math.hypot(x - B.position.x, y - B.position.y, w - B.position.z) < 5e-4 && q.angleTo(new K.THREE.Quaternion(...f.want.q)) < .003) f.want = null; }
  }
  /** 手上的東西和房主記的對不上（斷線、被中斷）：停下來後照房主的重拿。recheck：動作被打斷，房主可能已經加上去、自己卻沒加，編號一樣也要重拿 */
  heal(dt) {
    const g = this.K.game; let h = 0, p = 0; for (const [id, at] of this.at) if (at === 'h' + this.id) h = id; else if (at === 'p' + this.id) p = id; if (g.act || g.charge >= 0 || (!this.recheck && h === (g.hold ? g.hold.id || -1 : 0) && p === (g.purse ? g.purse.id || -1 : 0))) { this.wrong = 0; return; } if ((this.wrong += dt) < (this.recheck ? .05 : .7) || this.asking) return;
    this.asking = true; this.healed = (this.healed || 0) + 1; const n = this.ops; const set = r => { this.asking = false; this.wrong = 0; if (r.no || g.act || n !== this.ops) return; this.recheck = false; this.K.abort(); for (const [id, at] of [...this.at]) if (this.mine(at)) this.kill(id); if (g.hold) { g.hold.dispose(); g.hold = null; } this.K.clearPurse(); if (r.h) { this.view.set(r.h[0], this.unpack(r.h[1], r.h[0])); this.put(r.h[0], 'h' + this.id, true); } if (r.p) { this.view.set(r.p[0], { id: r.p[0], cash: r.p[1] }); this.put(r.p[0], 'p' + this.id); } if (this.boss) this.uncoin(this.K.coins.filter(c => c.got === 1).map(c => c.u)); }; const r = this.boss ? this.do_hands({}, 1) : this.room.ask('hands', {}); r.then ? r.then(set) : set(r);
  }
  /** 變成多人之前收拾店裡：多人用預設的擺設，單人才有的東西（搬過的桌椅、貨架）先收起來。
   *  自己的擺設留在 game.stash，存檔照樣寫它，回到單人時還在 */
  tidy() {
    const { K } = this, g = K.game, F = g.furn, S = g.slip; if (g.act) K.abort(); g.charge = -1; if (!g.stash) g.stash = { shelf: g.shelf.data(), furn: F.save() };
    for (const c of g.customers) if (c.state === 'slip' && c.after) S.up(c);
    const off = f => f.held || f.to || f.fly || F.pose(f).some((v, i) => Math.abs(v - f.home[i]) > .02), up = g.customers.filter(c => c.seat && ['sit', 'eat', 'stand'].includes(c.state) && off(c.seat)); for (const c of up) { c.pos.set(c.front.x, 0, c.front.z); c.leaveSeat(); } F.load(null); for (const c of up) if (c.state === 'stand' || !c.findSeat()) c.go(c.exit(), 'leave'); F.reroute();
    g.shelf.clear(); for (const c of g.customers) if (['toshelf', 'pick', 'browse'].includes(c.state)) g.shelf.redo(c);
  }
  /** 單人玩到一半開房：手上、客人手上、飛在半空的東西都記進帳本，之後加入的人才看得到、拿得到 */
  adopt() {
    const g = this.K.game, L = this.L, reg = (at, v) => { if (v.soft) v.soft.soft.freeze(); const { id } = L.add(at); v.id = id; this.at.set(id, at); this.view.set(id, v); };
    if (g.hold) reg('h1', g.hold); if (g.purse) { const { id } = L.add('p1'); g.purse.id = id; this.at.set(id, 'p1'); this.view.set(id, { id, cash: g.purse.value }); }
    for (const c of g.customers) if (c.carry && !c.dead) reg('c' + c.id, c.carry); for (const f of g.flying) if (!f.id && !f.h.prop) f.id = L.add('air').id; this.tools.adopt(); let n = 0; for (const o of [...g.loose, ...g.slip.pools]) o.key = 'a' + n++;
  }
  /** 房主開始營業：所有人一起進店 */
  open() {
    const g = this.K.game; this.tidy(); this.adopt(); this.live = true; this.bank.set(1, g.cash, phone()); this.top = this.bank.top; this.on_rich({ l: this.bank.list() }); if (!g.all && this.top > g.cash) g.locks.reset(this.top); /* 重新整理前已經開放的，這一局繼續開著 */
    for (const p of this.room.others) if (p.on) this.welcome(p.id);
  }
}
const W0 = K => K.W;
