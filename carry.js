// 多人的搬桌椅：誰搬著哪一件、放在哪裡、丟中誰都由房主決定，大家看到的一樣。只有多人模式才會下載
// 桌椅本身的動作、落點、物理在 furniture.js；房主那邊每次 lift／slide／hurl／砸中都會呼叫 say()，訪客收到後照做
import { V, clamp, sfx, buzz } from './kit.js';
import { FURN } from './furniture.js';
import { ROOM } from './world.js';

const I = (a, b) => ['int', a, b], P3 = m => ['opt', ['list', ['num', -m, m], 3]], r4 = v => Math.round(v * 1e4) / 1e4, arr = v => [r4(v.x), r4(v.y), r4(v.z)];
/** 訪客要求的格式 */
export const MOVE = { a: ['one', 'lift', 'put', 'toss', 'rob'], i: ['opt', I(0, 63)], to: ['opt', I(1, 6)], p: P3(15), o: P3(15), d: P3(1.01), yaw: ['opt', ['num', -7, 7]], power: ['opt', ['num', 0, 1]] };

export class Movers {
  constructor(co) { this.co = co; }
  get F() { return this.co.K.game.furn; }
  get L() { return this.F.L; }
  /** 這位玩家搬著哪一件 */
  of(id) { return this.F.with(id); }
  /** 搬著桌椅的人兩手都沒空 */
  bars(t, d, from) { return this.of(from) && (['new', 'cash', 'coin', 'rob', 'loot', 'steal', 'unshelf'].includes(t) || (t === 'mop' && d.a === 'take') || (t === 'tool' && ['take', 'rob'].includes(d.a))) ? { no: 'full' } : null; }
  full(id) { const { co } = this; return !!(co.L.in('h' + id) || co.L.in('p' + id) || co.tools.own.has(id) || co.K.game.mopper.held(id) || this.of(id)); }

  /* ================= 房主：裁定 ================= */
  do(d, from) {
    const { co, F } = this, a = d.a, b = co.body(from); if (!b) return { no: 'gone' };
    if (a === 'lift') { const f = this.L[d.i]; if (!f || f.held || f.to || f.line) return { no: 'gone' }; if (this.full(from)) return { no: 'full' }; if (co.far(from, f.g.position, FURN.reach + (f.kind === 'table' ? .2 : 0))) return { no: 'far' }; if (F.busy(f)) return { no: 'sit' }; if (co.slow(from, 'furn', 1, 3, 6)) return { no: 'busy' }; F.lift(f, from); return { ok: 1 }; }
    if (a === 'rob') { const f = d.to && this.of(d.to), L = co.L; if (d.to === from) return { no: 'bad' }; if (!f) return { no: 'gone' }; if (this.full(from)) return { no: 'full' }; if (!co.reach(from, d.to)) return { no: 'far' }; if (L.clock() - (L.robbed.get(d.to) ?? -1e12) < L.safe) return { no: 'safe' }; L.robbed.set(d.to, L.clock()); F.lift(f, from, d.to); return { ok: 1 }; }
    const f = this.L[d.i]; if (!f || !f.held || f.by !== from) return { no: 'gone' };
    if (a === 'put') { if (!d.p || d.yaw == null) return { no: 'bad' }; const p = V(d.p[0], 0, d.p[2]); if (co.far(from, p, FURN.far + FURN.slip)) return { no: 'far' }; if (!F.fits(f, p)) return { no: 'spot' }; F.drop(f, p, d.yaw); return { ok: 1 }; }
    if (!d.p || !d.o || !d.d || Math.abs(Math.hypot(...d.d) - 1) > .02 || co.far(from, { x: d.o[0], z: d.o[2] }, .3) || d.o[1] < .3 || d.o[1] > ROOM.h || Math.hypot(d.o[0] - d.p[0], d.o[1] - d.p[1], d.o[2] - d.p[2]) > 1.9) return { no: 'bad' }; F.shoot(f, V(...d.o), V(...d.d), V(...d.p), d.power || 0, from); return { ok: 1 };
  }
  /** 房主：桌椅的變化告訴大家 */
  say(d) { if (this.co.boss && this.co.live) this.co.tell('furn', { ...d, t: this.co.clock }); }
  i(f) { return this.L.indexOf(f); }
  /** 離開、斷線：手上的放到旁邊的地上 */
  left(id) { const f = this.of(id); if (!f) return; const p = this.F.spot(f, V(clamp(f.g.position.x, ROOM.x0 + .5, ROOM.x1 - .5), 0, clamp(f.g.position.z, ROOM.z0 + .5, ROOM.z1 - .5))); this.F.drop(f, p, 0); }
  /** 砸到玩家 */
  hit(f, id, p, dir, str) { const { co } = this, k = f.kind, dist = k === 'table' ? .75 : .6; co.shoved(id, dist); co.knock(id, dir, { dist, src: k }); }

  /* ================= 自己的動作 ================= */
  /** 丟出去：自己先看到飛出去；房主說不行就回到手上 */
  toss(f, o, d, a, power) { const me = this.co.id, r = this.co.ask('furn', { a: 'toss', i: this.i(f), o: arr(o), d: arr(d), p: arr(a), power }); r.then(e => { if (!e.no) return; this.co.no(e.no); if (f.by === me && !f.held) this.F.lift(f, me); }); }

  /* ================= 訪客：照做 ================= */
  on(d) {
    const { co, F } = this, f = this.L[d.i], me = co.id; if (!f) return; f.since = d.t;
    if (d.a === 'lift') { if (d.from === me) { co.K.abort(); this.robbed(d.by); } F.lift(f, d.by); }
    else if (d.a === 'slide') F.slide(f, V(...d.p), new co.K.THREE.Quaternion(...d.q), d.big, d.sp, d.arc, d.still);
    else if (d.a === 'hurl') { if (d.by === me) return; f.power = d.power; F.hurl(f, V(...d.o), V(...d.d), V(...d.p), d.v, d.stop, d.n && V(...d.n), d.by); sfx.whoosh(d.power * .6); }
    else if (d.a === 'hit') { F.cut(f, V(...d.p)); const c = d.npc && co.npc(d.npc); if (c) F.smack(f, c, V(...d.at), V(...d.dir), d.str); }
  }
  robbed(by) { this.co.K.hint(`玩家 ${by} 搶走了！`); buzz(40); sfx.oof(); }
  /** 中途加入：誰正搬著哪一件 */
  join(l) { l.forEach((by, i) => { if (by) this.F.lift(this.L[i], by); }); }
}
