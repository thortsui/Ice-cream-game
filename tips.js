// 遇到才教的事：guide.js 教「東西怎麼用」，這裡教「發生什麼事、該怎麼辦」
// 兩種：URGENT 一步一步帶（亂點餐的客人、發火的黑道），會先插隊，做完再回到原本的教學；TIPS 一句短提示，一次一句、中間隔幾秒
// 每一樣只教一次，記在 iceGuide（步驟是 id，短提示是 say_id）。短提示不排隊存著：輪到時情況還在才說，所以不會講過時的話
// 只看自己的畫面、自己做的事；除了「安排第一位亂點餐的客人」（只有單人），不影響遊戲
// 短句最多 16 字，規則要和 npc.js、rough.js 的分數與反應一致
import { V } from './kit.js';
import { LOCKS } from './progress.js';
import { PROPS } from './props.js';
import { score, wants } from './npc.js';

export const TEACH = {
  nth: 4, // 學會做冰之後，第幾位客人安排成亂點餐的（只有第一次）
  hold: 90, // 還沒學會趕走亂點餐的人之前，黑道最多晚來幾秒
  gap: 5, busy: 9, // 兩句短提示至少隔幾秒；正在教別的東西時隔更久
  sec: 3.6, // 一句顯示幾秒
};
const HIT = ['stagger', 'fall', 'angry', 'storm'], mine = g => g.co ? g.co.id : 1;
const near = (g, k, f = () => true) => g.customers.filter(c => c.rough === k && !c.dead && f(c)).sort((a, b) => a.pos.distanceTo(g.player) - b.pos.distanceTo(g.player))[0];
/** 自己剛剛丟過、揮過、噴過 */
const mineHit = g => g.time - (g.threw ?? -99) < 2.5;

/** 準心現在對著哪位客人（丟出去走直線，所以準心指誰就打誰） */
export function aimed(T) {
  const { eye, look } = T.x.aim(), v = V(); let b = null, bz = 1e9; for (const c of T.game.customers) { v.set(c.pos.x - eye.x, 0, c.pos.z - eye.z); const f = Math.hypot(look.x, look.z), z = (v.x * look.x + v.z * look.z) / Math.max(.01, f); if (z < .2 || z > bz) continue; const off = Math.abs(v.x * look.z - v.z * look.x) / Math.max(.01, f), y = eye.y + look.y * z / Math.max(.01, f); if (off < .2 && y > c.pos.y + .3 && y < c.pos.y + c.h) { b = c; bz = z; } } return b;
}
/** 帶玩家拿到可以丟的冰；手上已經有就回傳 null。why：為什麼要冰，先說一句再指路 */
function ammo(T, m, why) {
  const g = T.game, h = g.hold; if (g.lug) return null; if (h) { if (h.money) return T.clear(); if (h.edible) { m.need = 0; return null; } }
  const p = T.W.tubs.find(t => t.f === 'milk').pos; if ((m.need = (m.need || 0) + T.dt) < 2.2) return T.at('ammo', p, .12, why); return T.go('ammo', p, .12, '牛奶冰淇淋', '按住「互動」挖一球來丟', 'tub_milk');
}

/* ================= 一步一步帶 ================= */
export const URGENT = [
  // 發火的黑道：最急，其他短句馬上讓開
  { id: 'thug', name: '趕走黑道', win: '黑道跑了！桌椅和道具也能丟', rush: true,
    on(g) { const b = g.rough.boss; if (b) this.c = b; else if (this.c && !(this.c.fleeing && this.by)) this.c = this.by = null; return !!this.c; },
    step(T, m) {
      const g = T.game, c = this.c; if (m.c !== c) { m.c = c; m.hp = c.hp; m.t = 0; m.n = g.struck || 0; this.by = false; } m.t += T.dt; if (c.hp < m.hp) { m.hp = c.hp; if (mineHit(g)) { this.by = true; m.ok = 1.6; m.ow = 0; } } if (c.fleeing) { const w = this.by; this.c = this.by = null; return w ? T.DONE : null; }
      if ((g.struck || 0) > m.n) { m.n = g.struck; m.ow = 2.4; m.ok = 0; } m.ow = (m.ow || 0) - T.dt; m.ok = (m.ok || 0) - T.dt; const n = c.hp, far = Math.hypot(c.pos.x - g.player.x, c.pos.z - g.player.z), at = (id, text) => { const r = T.npc(c, text); r.id = id; r.pos.y = Math.max(1.02, c.h * .8); if (far < 1.7) r.pos = null; /* 貼到面前時不放箭頭，才看得清楚他 */ return r; };
      if (m.t < 2.6 && !(m.ok > 0)) return at('rage', `他生氣了！丟中 ${n} 下就會跑`); if (m.ok > 0) return at('hit', `丟中了！再丟 ${n} 下`); if (m.ow > 0) return at('ow', '被他打到只會被推開');
      const p = g.prop && g.prop.k, need = p || g.mop ? null : ammo(T, m, `挖冰淇淋丟他，還要 ${n} 下`); if (need) return need; if (p === 'peel') return at('throw', `香蕉皮放地上，等他踩`);
      return aimed(T) === c ? at('throw', p ? `按「${PROPS[p].verb}」打他，還要 ${n} 下` : g.charge >= 0 ? '放開就丟出去！' : `按「丟」打他，還要 ${n} 下`) : at('aim', `把「＋」對準他，還要 ${n} 下`);
    } },
  // 亂點餐的客人：站到櫃檯才教
  { id: 'odd', name: '趕走亂點餐的人', win: '他走了！亂點的都這樣趕走',
    on(g) { const c = this.c; if (!c || c.dead || !g.customers.includes(c) || c.state !== 'wait' && !HIT.includes(c.state)) this.c = near(g, 'odd', c => c.state === 'wait') || null; return !!this.c; },
    step(T, m) {
      const g = T.game, c = this.c; if (HIT.includes(c.state)) { this.c = null; return m.c === c && (mineHit(g) || g.shooed === c) ? T.DONE : null; } if (m.c !== c) Object.assign(m, { c, seen: 0, need: 0, miss: 0, tip: 0, t: g.threw ?? -99 }); const at = (id, text, kb) => { const r = T.npc(c, text); r.id = id; r.kb = kb; return r; }, see = T.sees(V(c.pos.x, 1.2, c.pos.z));
      if ((g.threw ?? -99) > m.t && g.time - g.threw > .7) { // 剛丟完一下，他還站著：說為什麼
        m.t = g.threw; m.miss = 2.6; const l = g.lastHit; m.why = l && l.kind === 'npc' && l !== m.hit ? T.oops ? '丟到別人了！對準他再丟' : '要丟冰淇淋，他才會走' : '沒丟中，再丟一次'; }
      if (g.time - (g.threw ?? -99) < .7 && (g.threw ?? -99) > m.t) return null; m.hit = g.lastHit; // 還在飛
      if (g.charge >= 0) m.miss = 0; if ((m.miss -= T.dt) > 0) return at('miss', m.why);
      if (m.seen < 2.4) { if (see) { m.seen += T.dt; return at('look', '他亂點餐，店裡做不出來'); } return at('look', '有人亂點餐！滑動畫面看他', '有人亂點餐！按住滑鼠轉過去'); }
      if (m.tip < 2.8 && !(g.charge >= 0)) { m.tip += T.dt; return at('shoo', '對準他按「趕走」，他就會走'); }
      if (g.mop) return T.at('mop', V(g.mopper.spot.x, 1.3, g.mopper.spot.z), .1, '先把拖把放回架子'); if (g.lug) return { id: 'lug', text: '按「互動」把桌椅放下' }; const p = g.prop && g.prop.k; if (p === 'peel') return T.clear('先把香蕉皮丟掉');
      const need = p ? null : ammo(T, m, '或者用冰丟他，先挖一球'); if (need) return need; if (g.charge >= 0) return at('throw', aimed(T) === c ? '放開就丟出去！' : '先對準他，再放開');
      const a = aimed(T); if (a === c) return at('throw', p ? `按「${PROPS[p].verb}」打他` : '按住「丟」，放開就丟出去'); return see ? at('aim', a ? '前面有別人，換個角度' : '把「＋」對準亂點餐的人') : at('aim', '滑動畫面，轉向亂點餐的人', '按住滑鼠拖曳，轉向他');
    } },
];

/* ================= 一句短提示 =================
   if(T, g) 回傳 false＝現在不用說；true＝說，不加箭頭；位置（V）＝說，加箭頭。text 可以是函式
   busy:true 正在教別的東西時也可以說（和眼前的客人有關）；co:true 只有多人才說，co:false 只有單人才說 */
const seen = (T, c) => T.sees(V(c.pos.x, 1.2, c.pos.z)), over = (c, y = 1.02) => () => V(c.pos.x - .36, y, c.pos.z + .1), spot = (p, y = .15) => V(p.x, p.y + y, p.z);
/** 看得到、正在等的一般客人裡，第一位點了這種東西的 */
const asks = (T, g, f) => { const c = g.customers.find(c => c.state === 'wait' && c.rough !== 'odd' && f(c.order, c) && seen(T, c)); return c ? over(c) : false; };
/** 對著等餐的客人、手上有做到一半或做好的東西 */
const offer = (T, g) => { const t = g.target, c = t && t.npc, h = g.hold; return c && c.state === 'wait' && t.d <= t.reach && h && h.edible && c.order.type !== 'dish' ? [c.order, h.made(), h] : null; };
const fits = (g, m) => g.customers.some(c => c.state === 'wait' && c.order && c.order.type !== 'dish' && score(c.order, m) >= 70);
/** 到目前為止都對，只是還沒做完 */
const partial = (o, m) => m.bottom === o.type && m.items.length < o.items.length && m.items.every((i, n) => i.f === o.items[n]);
/** 下一個快要開放的東西：[名稱, 還差多少, 記錄用的名字] */
const goal = g => { const c = g.rich(), l = [...Object.keys(LOCKS).filter(k => k !== 'soft' && k !== 'straw').map(k => [k === 'choc' ? '新口味' : LOCKS[k].name, LOCKS[k].at, k, c]), ...Object.entries(PROPS).filter(([, p]) => p.at > LOCKS.ice.at).map(([k, p]) => [p.name, p.at, k, g.props.sum])].filter(e => e[3] < e[1]).sort((a, b) => a[1] - a[3] - b[1] + b[3])[0]; return l && l[3] > 0 && l[1] - l[3] <= Math.max(5, l[1] * .3) ? [l[0], Math.ceil(l[1] - l[3]), l[2]] : null; };
export const TIPS = [
  { id: 'thug_in', busy: true, text: '黑道來了，好好做給他就沒事', if: (T, g) => { const c = near(g, 'thug', c => !c.mad && ['enter', 'wait'].includes(c.state) && c.pos.z > -8 && seen(T, c)); return c ? over(c) : false; } },
  { id: 'suit_in', busy: true, text: '西裝客：做得好會多給小費', if: (T, g) => { const c = near(g, 'suit', c => !c.mad && ['enter', 'wait'].includes(c.state) && c.pos.z > -8 && seen(T, c)); return c ? over(c) : false; } },
  { id: 'oops', busy: true, text: '丟到客人，他會生氣走掉', if: T => T.oops },
  { id: 'wad', busy: true, text: '丟到西裝客，他會拿錢丟你', if: (T, g) => !!near(g, 'suit', c => c.state === 'aim' || c.threw) },
  { id: 'rush', busy: true, text: '急客人在倒數，先做他的', if: (T, g) => { const c = near(g, 'rush', c => c.state === 'wait' && seen(T, c)); return c ? over(c) : false; } },
  // 看懂點單
  { id: 'o_cup', busy: true, text: '客人想要紙杯，就要用紙杯裝', if: (T, g) => asks(T, g, o => o.type === 'cup') },
  { id: 'o_two', busy: true, text: '照客人想吃的順序，從下往上做', if: (T, g) => asks(T, g, o => o.type !== 'shake' && o.items && o.items.length > 1) },
  { id: 'o_top', busy: true, text: '客人想吃的配料，記得灑上去', if: (T, g) => asks(T, g, (o, c) => wants(o).length > 0 && !c.shop) },
  { id: 'o_soft', busy: true, text: '他要霜淇淋，用機器擠', if: (T, g) => asks(T, g, o => o.items.includes('soft')) },
  { id: 'o_shake', busy: true, text: '他要奶昔，用奶昔杯做', if: (T, g) => asks(T, g, o => o.type === 'shake') },
  { id: 'less', busy: true, text: '還沒做完，再看看他想吃什麼', if: (T, g) => { const a = offer(T, g); return !!a && !fits(g, a[1]) && partial(a[0], a[1]); } },
  { id: 'spoon', busy: true, text: '客人沒點湯匙，放了會扣分', if: (T, g) => !!g.hold && g.hold.edible && !!g.hold.items && g.hold.items.some((i, n) => n && i.type === 'layspoon') },
  { id: 'bad', busy: true, text: '做錯了，丟到垃圾桶重做', if: (T, g) => { const a = offer(T, g); return a && !fits(g, a[1]) && !partial(a[0], a[1]) ? spot(T.W.trash.pos) : false; } },
  { id: 'sink', text: '洗手台能洗掉冰，留下容器', if: (T, g) => T.done.has('say_bad') && g.hold && g.hold.edible && !g.hold.money && g.hold.base && ['cone', 'cup', 'bowl'].includes(g.hold.base.type) && !fits(g, g.hold.made()) && (g.hold.items || []).length > 2 ? spot(T.W.sink.pos, .3) : false },
  { id: 'low', co: false, busy: true, text: '和客人想吃的不一樣，錢就給得少', if: (T, g) => !!g.lastSale && g.lastSale !== T.sale0 && g.lastSale.acc < 70 },
  // 錢
  { id: 'coin', text: '掉在地上的錢可以撿起來', if: (T, g) => { const c = !g.purse && T.x.coins.find(c => !c.pick && !c.to && !c.got); return c ? spot(c.g.position, .08) : false; } },
  { id: 'bank', text: '錢放進收銀機才算賺到', if: (T, g) => (T.purseT = g.purse ? T.purseT + T.tick : 0) > 4 ? spot(T.W.register.front, .1) : false },
  { id: 'goal', many: true, text: (T, g) => { const e = goal(g); return `再賺 $${e[1]}，就開放${e[0]}`; }, key: g => { const e = goal(g); return e && 'goal_' + e[2]; }, if: (T, g) => !g.purse && !!goal(g) },
  // 其他玩法
  { id: 'slip', text: '地上有東西，客人會滑倒', if: (T, g) => { const c = g.customers.find(c => c.state === 'slip' && seen(T, c)); return c ? over(c, .7) : false; } },
  { id: 'rob', text: '東西可以搶回來，但他會生氣', if: (T, g) => { const t = g.target; return !!t && !!t.npc && t.label === '搶回來' && t.d <= t.reach; } },
  { id: 'm_steal', co: true, text: '按「互動」搶朋友手上的東西', if: (T, g) => { const t = g.target; return !!t && !!t.mate && t.label === '搶過來' && t.d <= t.reach; } },
  { id: 'm_pass', co: true, text: '按「互動」把東西遞給朋友', if: (T, g) => { const t = g.target; return !!t && !!t.mate && /^遞給/.test(t.label) && t.d <= t.reach; } },
  { id: 'm_toss', co: true, text: '對準朋友按「丟」，可以丟他', if: (T, g) => !!(g.hold || g.purse) && [...g.mates.values()].some(m => m.state && T.sees(V(m.pos.x, 1.2, m.pos.z)) && Math.hypot(m.pos.x - g.player.x, m.pos.z - g.player.z) < 6) },
  { id: 'aim', text: '手上的東西都能丟，對準就中', if: (T, g) => T.done.has('odd') && !!g.hold },
  { id: 'power', text: '「丟」按越久，丟得越大力', kb: 'F 按越久，丟得越大力', if: (T, g) => T.done.has('say_aim') && !!g.hold },
  { id: 'dash2', text: '搖桿推到「衝刺」放開，也能衝', if: (T, g) => { if (g.flick) { T.done.add('say_dash2'); T.save(); return false; } return !T.kb && T.done.has('say_dash') && g.pace > 1; } },
  { id: 'invite', co: false, text: '按「邀請」找朋友一起玩', kb: '按 Esc 找朋友一起玩', if: (T, g) => g.cash >= LOCKS.shake.at && T.x.alone() },
];

/** 管理上面兩種；由 guide.js 的 Teach 每格呼叫 */
export class Moments {
  constructor(T) { this.T = T; this.reset(); }
  reset() { this.now = null; this.m = {}; this.gap = 2; this.tick = 0; this.held = 0; this.fed = 0; this.oopsT = 0; for (const u of URGENT) u.c = u.by = null; this.T.oops = false; this.T.purseT = 0; this.T.tick = .2; this.T.sale0 = this.T.game.lastSale; }
  /** 還沒學會趕走亂點餐的人：黑道先別來（有時間上限） */
  get calm() { const T = this.T, g = T.game; return !T.mute && !g.all && g.tut && !g.co && !T.done.has('odd') && this.held < TEACH.hold; }
  /** 有新客人要進門：是不是該安排第一位亂點餐的 */
  odd(shop) { const T = this.T, g = T.game; if (T.mute || g.all || g.co || !g.tut || T.done.has('odd') || shop) return false; if (++this.fed < TEACH.nth || g.customers.some(c => c.rough === 'odd' || c.rough === 'thug')) return false; this.fed = -8; /* 他被別的事弄走、沒學到的話，過一陣子再來一位 */ return true; }
  /** 自己砸到一般客人了嗎：記幾秒，讓提示和亂點餐教學用 */
  watch(dt) { const T = this.T, g = T.game; this.oopsT -= dt; if (mineHit(g)) for (const c of g.customers) if (!c.rough && c.foe === mine(g) && ['stagger', 'fall'].includes(c.state) && c.t < .3) this.oopsT = 6; T.oops = this.oopsT > 0; }
  /** 要一步一步帶的。回傳 undefined＝沒有；null＝有，但這一格不用指 */
  urgent(dt) {
    const T = this.T, g = T.game; this.watch(dt); if (this.calm && g.rough.open) this.held += dt; const u = T.mute ? null : URGENT.find(u => !T.done.has(u.id) && u.on(g)); if (!u) { this.now = null; return undefined; } if (this.now !== u) { this.now = u; this.m = {}; }
    if (u.rush && T.msg.length) { const m = T.msg.shift(); T.msg.length = 0; if (m.once && m.age < 1.2) T.done.delete('say_' + m.once); } if (T.msg.length) return null; const r = u.step(T, this.m); if (r !== T.DONE) return r || null;
    T.done.add(u.id); T.save(); T.x.happy(); T.say(u.win, null, { sec: 3.4 }); this.now = null; this.gap = TEACH.gap; return null;
  }
  /** 現在這一項不想學 */
  pass() { if (!this.now) return false; this.T.done.add(this.now.id); this.T.save(); this.now = null; this.gap = TEACH.gap; return true; }
  /** 短提示：沒有別的字、隔得夠久才說一句 */
  tips(dt) {
    const T = this.T, g = T.game; if (T.mute || this.now) return; if (T.msg.length) { this.gap = TEACH.gap; return; } this.gap -= dt; if ((this.tick -= dt) > 0) return; this.tick = T.tick; if (g.act || g.locks.now || g.locks.wait.length) return;
    for (const t of TIPS) { if (t.co != null && t.co !== !!g.co) continue; const k = t.key ? t.key(g) : t.id; if (!k || T.done.has('say_' + k)) continue; const p = t.if(T, g); if (!p || this.gap > 0 || T.cur && (!t.busy || this.gap > TEACH.gap - TEACH.busy)) continue; if (T.say(typeof t.text === 'function' ? t.text(T, g) : t.text, t.kb || null, { sec: TEACH.sec, once: k, pos: p === true ? null : p, skip: true })) return; }
  }
}
