// 多人的休息室道具：誰拿著什麼、拿放、丟、噴、打中誰都由房主決定，大家看到的一樣。只有多人模式才會下載
// 道具本身的造型、手勢、效果在 props.js；這裡只管「誰的」和「告訴誰」。訪客一律送要求（do），房主把結果告訴所有人（on）
import { V, clamp, rnd, sfx, buzz } from './kit.js';
import { PROPS, PROP } from './props.js';
import { ROOM } from './world.js';
import { inside, LOUNGE } from './lounge.js';

const KEYS = Object.keys(PROPS), I = (a, b) => ['int', a, b], P3 = m => ['opt', ['list', ['num', -m, m], 3]], r3 = v => Math.round(v * 1e3) / 1e3, arr = v => [r3(v.x), r3(v.y), r3(v.z)], COL = PROP.paint.colors;
/** 訪客要求的格式 */
export const TOOL = { a: ['one', 'take', 'back', 'bin', 'lob', 'paint', 'lay', 'bat', 'rob'], k: ['opt', ['one', ...KEYS]], to: ['opt', I(1, 6)], p: P3(15), o: P3(15), v: P3(60), d: P3(1.01), power: ['opt', ['num', 0, 1]], c: ['opt', I(0, COL.length - 1)], s: ['opt', I(1, 1e9)] };
export const SPRAY = 32, DOWN = 64; // 身體資料裡的旗標：正在噴、倒在地上

export class Tools {
  constructor(co) { this.co = co; this.X = co.K.game.props; this.own = new Map(); this.n = 0; this.shots = 0; this.pend = 0; this.off = 0; this.beat = new Map(); this.said = new Map(); this.fell = new Map(); }
  get id() { return this.co.id; }
  get game() { return this.co.K.game; }
  /** 誰正在用這一樣（用不完的道具全店只有一支） */
  user(k) { for (const [id, o] of this.own) if (o.k === k) return id; return 0; }
  out(k) { return !PROPS[k].once && !!this.user(k); }
  tell(d, but) { this.co.tell('tool', d, but); }
  /** 房主：告訴所有人，自己的畫面也照做 */
  all(d) { this.tell(d); this.on(d); }

  /* ================= 自己的動作送出去 ================= */
  ask(d) { this.pend++; const r = this.co.ask('tool', d); if (r.then) return r.then(x => { this.pend--; return x; }, e => { this.pend--; throw e; }); this.pend--; return r; }
  /** 丟出去、射出去：先飛，房主說不行才收回。回傳這一發的編號 */
  toss(a, h, p, v, eye, power, c) {
    const s = ++this.shots, id = a === 'lob' ? 't' + h.n : `t${h.n}.${s}`, r = this.ask({ a, p: arr(p), v: arr(v), o: arr(eye), power, ...(c != null && { c: COL.indexOf(c), s }) }), no = e => { if (!e.no) return; if (e.no !== 'busy') this.co.no(e.no); const f = this.co.unfly(id); if (f) f.h.dispose(); };
    if (r.then) r.then(no); else if (r.no) { this.co.no(r.no); return null; } return id;
  }
  laid(o, h, eye) { o.n = h.n; const r = this.ask({ a: 'lay', p: arr(o.p), o: arr(eye) }), no = e => { if (e.no) { this.co.no(e.no); o.end ||= .3; } }; r.then ? r.then(no) : no(r); }

  /* ================= 房主：裁定 ================= */
  /** 拿著道具的人不能再拿別的（其他動作的要求先問這裡） */
  bars(t, d, from) { if (this.own.has(from) && (['new', 'cash', 'coin', 'rob', 'loot', 'steal', 'unshelf'].includes(t) || t === 'mop' && d.a === 'take')) return { no: 'full' }; return null; }
  do(d, from) {
    const { co, X, own } = this, G = this.game, me = own.get(from), a = d.a, k = me ? me.k : d.k, D = PROPS[k], b = co.body(from); if (!b) return { no: 'gone' };
    if (a === 'take') {
      if (me || co.L.in('h' + from) || co.L.in('p' + from) || G.mopper.held(from)) return { no: 'full' }; if (!D) return { no: 'bad' }; if (!X.open(k)) return { no: 'lock' }; if (co.far(from, X.show[k].g.position) || !inside(b)) return { no: 'far' }; if (this.out(k) || co.slow(from, 'tool', 1, 8, 16)) return { no: 'busy' }; this.all({ a, by: from, k, n: ++this.n }); return { n: this.n };
    }
    if (a === 'rob') {
      const o = own.get(d.to), L = co.L; if (d.to === from) return { no: 'bad' }; if (!o) return { no: 'gone' }; if (me || L.in('h' + from) || L.in('p' + from) || G.mopper.held(from)) return { no: 'full' }; if (!co.reach(from, d.to)) return { no: 'far' }; if (L.clock() - (L.robbed.get(d.to) ?? -1e12) < L.safe) return { no: 'safe' }; L.robbed.set(d.to, L.clock()); this.all({ a, by: from, to: d.to, k: o.k, n: o.n }); return { k: o.k, n: o.n };
    }
    if (!me) return { no: 'gone' };
    if (a === 'back' || a === 'bin') { if (co.far(from, a === 'back' ? X.show[k].g.position : co.K.W.trash.pos)) return { no: 'far' }; this.all({ a: 'end', by: from, why: a }); return { ok: 1 }; }
    if (this.down(from)) return { no: 'busy' };
    if (a === 'bat') { if (k !== 'bat' || !d.d || !(Math.hypot(...d.d) > .5)) return { no: 'bad' }; if (co.slow(from, 'bat', 1, 1 / PROP.bat.wait * 1.2, 1.6)) return { no: 'busy' }; X.judge({ k, by: from, p: [b.x, 1.25, b.z], d: d.d }); return { ok: 1 }; }
    if (!d.p || !d.o || Math.hypot(d.o[0] - d.p[0], d.o[1] - d.p[1], d.o[2] - d.p[2]) > (a === 'lay' ? 5 : 1.6) || co.far(from, { x: d.o[0], z: d.o[2] }, .3) || d.o[1] < 0 || d.o[1] > ROOM.h) return { no: 'bad' };
    if (a === 'lay') { const p = V(d.p[0], 0, d.p[2]), q = V(b.x, 0, b.z), w = LOUNGE.walk; if (k !== 'peel' || co.far(from, p, 4.7) || (inside(p) ? !X.floor(p) : Math.abs(p.x) > ROOM.x1 - .1 || p.z < ROOM.z0 + .1 || G.world.onBar(p.x, p.z, .05)) || !X.clear(q, p)) return { no: 'bad' }; this.all({ a, by: from, n: me.n, p: arr(p), o: d.o }); return { ok: 1 }; }
    if (!d.v || !(Math.hypot(...d.v) > 1) || Math.hypot(...d.v) > 60 || co.far(from, { x: d.p[0], z: d.p[2] }, .8)) return { no: 'bad' }; const e = { a, by: from, k, p: d.p, o: d.o, v: d.v, power: d.power || 0, yaw: r3(from === 1 ? G.yaw : b.yaw) };
    if (a === 'lob') { if (k !== 'tomato' && k !== 'pie') return { no: 'bad' }; this.all({ ...e, id: 't' + me.n }); return { ok: 1 }; }
    if (a === 'paint') { if (k !== 'paint' || d.c == null || !(d.s > (me.s || 0))) return { no: 'bad' }; if (co.slow(from, 'paint', 1, 1 / PROP.paint.wait * 1.2, 3)) return { no: 'busy' }; me.s = d.s; this.all({ ...e, c: COL[d.c], id: `t${me.n}.${d.s}` }); return { ok: 1 }; } return { no: 'bad' };
  }
  down(id) { return performance.now() < (this.fell.get(id) || 0); }
  /** 效果送給那位玩家；推得比較遠，位置檢查也跟著放寬 */
  feel(id, e) { const M = PROP.me, L = e.k === 'gun' || e.k === 'ext' ? PROP[e.k].push * PROP.tick * 1.8 : M[e.k] || .3; if ((e.k === 'bat' || e.k === 'peel') && performance.now() > (this.fell.get(id) || 0) + M.safe * 1000) this.fell.set(id, performance.now() + M.down * 1000 - 250); this.co.shoved(id, L); const m = this.game.mates.get(id); if (m && e.k !== 'gun' && e.k !== 'ext') m.hurt(); this.co.room.send('tool', { a: 'feel', e }, id); }
  /** 逼逼槌打中、被噴到：聲音和星星讓大家都看得到 */
  swat(o, p, dir) { this.tell({ a: 'swat', ...o, p: arr(p), dir: arr(dir) }); }
  wet(o, k, dir) { const t = performance.now(), id = o.npc ? 'n' + o.npc : 'm' + o.mate; if (t - (this.said.get(id) || 0) < 340) return; this.said.set(id, t); const e = { a: 'wet', k, ...o, dir: arr(dir) }; this.tell(e); if (o.mate) this.on(e); }
  /** 飛出去的打中了（props.landed）：把打到的地方告訴大家，各自畫出來 */
  hit(f, p, n, dir, o) { const G = this.game; this.tell({ a: 'hit', id: f.id, k: f.h.prop, c: f.h.c, p: arr(p), n: arr(n), dir: arr(dir), npc: o.npc ? o.npc.id : 0, fu: o.furn ? G.world.furniture.indexOf(o.furn) : -1, mate: o.mate || 0, tag: o.tag }); }
  missed(f) { this.tell({ a: 'miss', id: f.id }); }
  trip(o) { this.tell({ a: 'trip', n: o.n, k: o.kick ? arr(o.kick) : 0 }); }
  /** 離開、斷線：手上的道具回架上 */
  left(id) { if (this.own.has(id)) this.all({ a: 'end', by: id, why: 'left' }); this.beat.delete(id); this.fell.delete(id); }

  /* ================= 每個人都照做 ================= */
  hand(id, o) { if (o) this.own.set(id, o); else this.own.delete(id); if (id === this.id) return; const m = this.co.mate(id); if (!m) return; if (m.tool) { m.tool.m.removeFromParent(); m.tool = null; } if (o) { m.tool = { k: o.k, ...this.X.fit(o.k) }; this.game.scene.add(m.tool.m); } }
  on(d) {
    const { X, co } = this, G = this.game, mine = d.by === this.id, { a } = d;
    if (a === 'take') { this.hand(d.by, { k: d.k, n: d.n }); if (!mine && PROPS[d.k].once) X.show[d.k].k = .3; }
    else if (a === 'end') { const o = this.own.get(d.by); this.hand(d.by); if (o && !mine && d.why !== 'bin') X.show[o.k].k = Math.min(X.show[o.k].k, .4); if (mine && d.why === 'left') X.drop(); }
    else if (a === 'rob') { if (d.to === this.id) { co.K.abort(); X.drop(); co.K.hint(`玩家 ${d.by} 搶走了！`); buzz(40); sfx.oof(); } this.hand(d.to); this.hand(d.by, { k: d.k, n: d.n }); }
    else if (a === 'lob' || a === 'paint') { if (a === 'lob') this.hand(d.by); if (mine) return; X.fly(d.k, V(...d.p), V(...d.v), d.power, d.c, d.by, d.yaw, V(...d.o), d.id); a === 'paint' ? sfx.plop() : sfx.whoosh(d.power * .5); }
    else if (a === 'lay') { this.hand(d.by); if (!mine) X.lay(V(...d.p), d.by, V(...d.o).add(V(0, -.3, 0)), V(...d.o)).n = d.n; }
    else if (a === 'trip') { const o = X.peels.find(o => o.n === d.n); if (o && !o.end) { o.end = .35; if (d.k) o.kick = V(...d.k); } }
    else if (a === 'miss') { const f = co.unfly(d.id); if (f) f.h.dispose(); }
    else if (a === 'hit') this.mark(d);
    else if (a === 'swat' || a === 'wet') { if (a === 'swat') X.struck(V(...d.p)); const who = d.npc ? co.npc(d.npc) : G.mates.get(d.mate); if (!who || d.mate === this.id) return; const dir = V(...d.dir); if (a === 'wet') { G.bonk.hit({ who, src: d.k, dir, str: .3 }); return; } const p = V(...d.p); if (who.hurt) who.hurt(); G.bonk.hit({ who, src: 'bat', p, dir, str: .9 }); X.X.fx.ring(p, dir.negate(), 1.6); }
    else if (a === 'feel') X.feel(d.e);
  }
  /** 訪客：照房主說的位置畫出番茄汁、奶油、油漆 */
  mark(d) {
    const { co, X } = this, G = this.game, f = co.unfly(d.id) || { h: { prop: d.k, c: d.c, dispose() { } } }, npc = d.npc ? co.npc(d.npc) : null; if (d.npc && !npc) { f.h.dispose(); return; }
    X.landed(f, { point: V(...d.p), face: { normal: V(...d.n) }, object: { matrixWorld: new co.K.THREE.Matrix4(), userData: { npc, furn: d.fu >= 0 ? G.world.furniture[d.fu] : null, mate: d.mate, tag: d.tag } } }, V(...d.dir)); if (d.mate && d.mate !== this.id) { const m = G.mates.get(d.mate); if (m) m.hurt(); }
  }

  /* ================= 中途加入 ================= */
  state() {
    const { X } = this, F = this.game.world.furniture, w = V(), n = V(), Q = new this.co.K.THREE.Quaternion(), l = []; for (const s of X.paints) { if (s.fade || s.npc || s.parent && s.fu && s.fu.held) continue; let hand = false; for (let q = s.parent; q; q = q.parent) if (q.userData.held) hand = true; if (hand) continue; w.copy(s.p); n.set(0, 0, 1).applyQuaternion(s.lq || s.q); if (s.parent) { s.parent.updateWorldMatrix(true, false); w.applyMatrix4(s.parent.matrixWorld); n.applyQuaternion(s.parent.getWorldQuaternion(Q)); } l.push([...arr(w), ...arr(n), r3(s.r0 || s.r), s.c.getHex(), s.fu ? F.indexOf(s.fu) : -1]); }
    return { own: [...this.own].map(([by, o]) => [by, o.k, o.n]), peels: X.peels.filter(o => !o.end).map(o => [o.n, o.by, r3(o.p.x), r3(o.p.z), r3(o.m.rotation.y)]), paint: l };
  }
  join(d) {
    const { X } = this, G = this.game; for (const id of [...this.own.keys()]) this.hand(id); for (const [by, k, n] of d.own) this.hand(by, { k, n }); for (const [n, by, x, z, ry] of d.peels) { const o = X.lay(V(x, 0, z), by); o.n = n; o.m.rotation.y = ry; }
    for (const [x, y, z, a, b, c, r, col, fu] of d.paint) { const F = fu >= 0 ? G.world.furniture[fu] : null; if (F) F.g.updateMatrixWorld(true); const s = X.blob(V(x, y, z), V(a, b, c), r, col, F ? F.g : null, null); if (F) { s.fu = F; s.r0 = s.r; } }
  }
  /** 單人玩到一半開房：手上的、地上的、飛在半空的都算進來 */
  adopt() { const G = this.game, X = this.X; if (G.prop) { G.prop.n = ++this.n; this.own.set(1, { k: G.prop.k, n: this.n }); } for (const o of X.peels) o.n = ++this.n; for (const f of G.flying) if (f.h.prop) f.id = `t${++this.n}.0`; }

  /* ================= 每一格 ================= */
  tick(dt) {
    const { co, X } = this, G = this.game, K = co.K;
    for (const [id, o] of this.own) {
      if (id === this.id || (o.k !== 'gun' && o.k !== 'ext')) continue; const m = G.mates.get(id), s = m && m.state; if (!s || !(s.flags & SPRAY) || co.lost.has(id)) { this.beat.delete(id); continue; }
      const c = Math.cos(s.pitch), d = V(-Math.sin(s.yaw) * c, Math.sin(s.pitch), -Math.cos(s.yaw) * c), e = V(s.x, K.CFG.eye, s.z), far = PROP[o.k].far; if (m.tool && m.g.visible) for (let i = 0; i < 2; i++) if (o.k === 'gun' || rnd() < .55) X.spray.emit(o.k, X.nozzle(m.tool.m, o.k), e.clone().addScaledVector(d, X.reach(e, d, far)));
      const t = (this.beat.get(id) || 0) - dt; this.beat.set(id, t > 0 ? t : PROP.tick); if (t > 0) continue; if (m.pos.distanceTo(G.player) < 6) sfx[o.k === 'gun' ? 'glug' : 'shave'](); if (co.boss && !this.down(id)) X.judge({ k: o.k, by: id, p: e.toArray(), d: d.toArray() });
    }
    // 手上的道具和房主記的不一樣（動作被打斷、房主沒收到）：停下來後照房主的
    const o = this.own.get(this.id), h = G.prop; if ((o ? o.n : 0) === (h ? h.n : 0) || G.act || G.charge >= 0 || this.pend) { this.off = 0; return; } if ((this.off += dt) < .5) return; this.off = 0; this.fixed = (this.fixed || 0) + 1; X.drop(); if (o && !G.hold && !G.purse) X.hold(o.k, o.n);
  }
}
