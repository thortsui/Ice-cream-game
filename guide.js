// 解鎖後的教學：每樣東西解鎖後各有一套步驟。每一格都從目前的狀態決定下一步，所以做錯、丟掉、被搶走都會回到正確的一步
// 每個人各自學、各自記（存在這台裝置的 iceGuide），和金額存檔分開；多人模式的朋友也是看自己有沒有學會
// 加新的教學：teach.add({ id, lock, name, step(x, m) })
//   id    存檔用的名字，不要重複　lock 對應 progress.js 的 LOCKS　fresh:true 舊玩家也要教（之後才新增的功能）
//   can(game) 現在能不能教（例如多人模式沒有貨架）；不能就先跳過
//   instead:'某項' 取代原本那一項
//   step  回傳 x.at(步驟名, 位置, 往上幾公尺, 短句)；短句寫手機的講法就好（按「互動」、按住「互動」、按「砸」），電腦會自動換成 E、F；要另外寫就放第五個參數。
//         準心對到了，短句會自動換成「按「互動」＋按鈕上的字」；這時不用指就回傳 null；學會了回傳 DONE。m 是這一項自己的暫存，重來會清空
// 遇到才教的事（亂點餐的客人、黑道、看懂點單、錢…）在 tips.js
// 只要一句話、不用一步一步教：teach.say(手機短句, 電腦短句, { sec: 3, once: '名字', pos: 位置 })，見下面的 say()
import { LOCKS, load } from './progress.js';
import { V } from './kit.js';
import { TOPS } from './toppings.js';
import { score, wants } from './npc.js';
import { fit } from './shelf.js';
import { PROPS } from './props.js';
import { Moments, URGENT } from './tips.js';

export const DONE = Symbol('學會了');
const KEY = 'iceGuide', VER = 1, CALM = 90; // CALM：每一項教學最多讓黑道晚來幾秒
const NAME = { milk: '牛奶', choc: '巧克力', straw: '草莓' };
/** 手機的短句換成鍵盤的講法 */
export const keyed = s => { const F = ['砸', ...Object.values(PROPS).map(p => p.verb)]; return s.replace(/按(住?)「([^」]+)」/g, (_, l, k) => `按${l} ${F.includes(k) ? 'F' : 'E'} `).replace(/放開手指/g, '放開 E').replace(/ (?=[，。…！]|$)/g, ''); };
const sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
const balls = (h, f) => !!h && (h.raw ? [...h.raw, ...h.mix].some(e => e[0] === f) : h.items.some(i => i.type === 'ball' && i.f === f && !i.eaten));
/** 手上這份有多少霜淇淋，1 以上算擠夠了（和客人的最低要求一樣） */
const soft = h => !h ? 0 : h.raw ? h.raw.reduce((a, e) => a + (e[0] === 'soft' ? e[1] : 0), 0) / .4 : h.items.reduce((a, i) => Math.max(a, i.type === 'soft' && !i.eaten ? (i.count ?? i.soft.count) / 70 : 0), 0);

/** 剛好會買這一份的點單；這份不能賣就是 null */
const orderOf = m => { const t = Object.keys(m.tops || {}).filter(k => m.tops[k]), ice = m.bottom === 'bowl', o = { type: m.bottom, items: m.items.map(i => i.f) }; if (ice ? !t.length || o.items[0] !== 'ice' || o.items.lastIndexOf('ice') || o.items.length > 2 : o.items.includes('ice')) return null; if (ice) o.tops = t.filter(k => TOPS[k].shop).slice(0, 3); else if (t.some(k => !TOPS[k].shop)) o.top = t.find(k => !TOPS[k].shop); return (!ice || o.tops.length) && fit(o, m) > 0 ? o : null; };
/** 挖新口味：手空著先拿甜筒；手上有東西就直接挖上去 */
const flavor = f => ({ id: f, lock: f, name: LOCKS[f].name, step(x) {
  if (balls(x.hold, f)) return DONE; const b = x.block(); if (b) return b; if (!x.hold) return x.cone(); if (x.hold.full) return x.clear();
  return x.at(f, x.W.tubs.find(t => t.f === f).pos, .12, `按住「互動」挖${f === 'choc' ? '巧克力' : '草莓'}`);
} });
export const TOPICS = [flavor('choc'), flavor('straw'),
  { id: 'soft', lock: 'soft', name: LOCKS.soft.name, step(x, m) {
    const h = x.hold, n = x.W.machine.nozzle; if (x.using('soft')) { m.h = h; return x.by('squeeze', n, -.02, soft(h) < 1 ? '繼續按住…' : '夠了，放開手指'); }
    if (m.h && m.h === h && soft(h) >= 1) return DONE; if (m.h !== h) m.h = null; const b = x.block(); if (b) return b; if (!h) return x.cone(); if (h.full) return x.clear();
    return x.by('machine', n, -.02, m.h ? '擠太少了，再按住「互動」' : '對準霜淇淋機，按住「互動」');
  } },
  { id: 'tops', lock: 'tops', name: LOCKS.tops.name, step(x, m) {
    const h = x.hold, n = h ? sum(h.tops) : 0; if (h && h === m.h && h.edible && n > m.n) return DONE; m.h = h && h.edible ? h : null; m.n = n; const b = x.block(); if (b) return b; if (!h) return x.cone();
    if (!h.edible) return n ? x.clear() : x.at('milk', x.W.tubs.find(t => t.f === 'milk').pos, .12, '先挖一球冰淇淋');
    return x.at('top', x.W.tops.find(t => t.k === 'rainbow').pos, .1, '對準配料，按「互動」灑上去');
  } },
  { id: 'shake', lock: 'shake', name: LOCKS.shake.name, step(x) {
    const h = x.hold, W = x.W; if (h && h.raw && h.blended) return DONE; if (x.using('shake')) return x.by('blend', W.shake.cup, .16, '按住不放，打到變滑順'); const b = x.block(); if (b) return b;
    if (!h) return x.at('shakes', W.shakes.pos, .14, '拿一個奶昔杯'); if (!h.raw) return x.clear('要空手才能拿奶昔杯，先丟掉');
    if (h.units < .3) return x.at('milk', W.tubs.find(t => t.f === 'milk').pos, .12, '挖冰淇淋裝進奶昔杯'); return x.by('blend', W.shake.cup, .16, '到奶昔機前，按住「互動」');
  } },
  { id: 'shelf', lock: 'left', name: '自助貨架', fresh: true, can: g => g.shelf && g.shelf.open, step(x, m) {
    const { game: g, W, hold: h } = x, S = g.shelf, s = g.lastSale; if (m.banked) return DONE; if (!('old' in m)) m.old = s; if (m.shop == null && s !== m.old && s && s.shelf) m.shop = s.order.type === 'bowl' ? 1 : 0;
    if (m.got && !g.purse) { const c = !h && x.coin(); if (c) return c; m.got = false; if (!g.till[m.shop].v) { m.shop = null; m.old = s; } } // 錢掉了就撿；真的沒了就再賣一次
    if (g.purse) { if (h) return x.clear('先空出手'); const n = m.got ? m.shop : 0; return x.at(n ? 'register2' : 'register', (n ? W.register2 : W.register).pos, n ? .5 : .55, m.got ? '把錢放進收銀機' : '先把錢放進收銀機'); }
    if (m.shop != null) { // 客人拿走了，去那一台收銀機收錢
      const T = m.shop ? W.tray2 : W.tray; if (g.till[m.shop].v) return h ? x.clear('先空出手') : x.at('tray', T.pos, .08, '客人付錢了，拿托盤上的錢');
      if (g.customers.some(c => c.shop === m.shop && ['taste', 'topay', 'line', 'pay'].includes(c.state))) return x.at('pay', T.pos, .08, '客人拿了，會來這裡付錢'); m.shop = null; m.old = s;
    }
    const w = x.wares()[0]; if (w) { m.wait = (m.wait || 0) + x.dt; const c = g.customers.find(c => c.pick && ['toshelf', 'pick'].includes(c.state)); return c || m.wait < 8 ? x.at('wait', (c && S.spotOf(c.pick) || w).p, .4, c ? '客人自己來拿了' : '放好了，客人會自己來拿') : null; } m.wait = 0; // 等太久就先收起來，不擋畫面
    if (!h) return x.cone(); if (h.money) return x.clear(); if (!h.edible && !h.raw && h.items.length === 1 && ['cone', 'cup'].includes(h.base.type)) return x.at('milk', W.tubs.find(t => t.f === 'milk').pos, .12, '先挖一球冰淇淋');
    if (h.k0 || !orderOf(h.made())) return x.clear('這份不能賣，先丟掉'); const p = g.player, q = S.spots.filter(s => !s.it && s.l < 3 && S.fits(s, h)).concat(S.spots.filter(s => !s.it && s.l === 3 && S.fits(s, h))), t = q.sort((a, b) => a.p.distanceTo(p) + Math.abs(a.p.y - 1) * 2 - b.p.distanceTo(p) - Math.abs(b.p.y - 1) * 2)[0]; if (!t) return x.clear('太高了放不下，先丟掉');
    return Math.hypot(t.p.x - p.x, t.p.z - p.z) > 2.6 ? x.at('go', t.p, .45, '拿到門口左邊的貨架') : x.at('put', t.p, .4, '對準貨架，按「放置」');
  } },
  { id: 'ice', lock: 'ice', name: LOCKS.ice.name, step(x, m) {
    const { game: g, W, hold: h } = x; if (m.banked) return DONE;
    if (g.purse) { if (h) return x.clear(); if (m.got) return x.at('register2', W.register2.pos, .5, '把錢放進這台收銀機'); } // 手上是刨冰店收的錢
    if (!g.purse && m.got) { if (h) return x.clear('先空出手'); const c = x.coin(); if (c) return c; m.got = false; } // 錢掉了就撿；真的沒了就再賣一碗
    if (!h && !g.purse && g.till[1].v) return x.at('tray2', W.tray2.pos, .08, '拿托盤上的錢'); if (g.purse && !h) return x.bank();
    const mine = g.customers.filter(c => c.shop === 1 && c.order && c.order.type === 'bowl' && c.order.items.length < 2), c = mine.filter(c => c.state === 'wait').sort((a, b) => a.pos.distanceTo(g.player) - b.pos.distanceTo(g.player))[0];
    if (!h) { if (mine.some(c => ['taste', 'topay', 'pay'].includes(c.state))) return x.at('pay', W.tray2.pos, .08, '等客人付錢'); const p = W.bowls.pos; return Math.hypot(p.x - g.player.x, p.z - g.player.z) > 2.6 ? x.at('go', p, .75, '走到右邊的刨冰店') : x.at('bowls', p, .16, '拿一個紙碗'); }
    if (h.raw || h.base.type !== 'bowl' || h.items.some((i, n) => n && i.type !== 'ice' && i.type !== 'topping')) return x.clear(); const u = Math.max(0, ...h.items.map(i => i.type === 'ice' && !i.eaten ? i.u : 0));
    if (x.using('ice')) return x.by('shave', W.shaver.cup, .16, u < .5 ? '繼續按住…' : '夠了就放開手指'); if (u < .3) return h.items.length > 1 && !u ? x.clear() : x.by('shave', W.shaver.cup, .16, '放到刨冰機，按住「互動」');
    const t = h.tops, want = (c || mine.find(c => ['enter', 'queue'].includes(c.state)) || {}).order, miss = want && want.tops ? want.tops.find(k => !t[k]) : null, k = miss || (sum(t) ? null : 'redbean');
    if (k) return x.at('top2', W.tops.find(q => q.k === k).pos, .12, `加${TOPS[k].name}${miss ? '，客人點的' : ''}`); return c ? x.npc(c, '拿給刨冰客人') : x.at('soon', V(W.tray2.pos.x - .9, W.tray2.pos.y, W.tray2.pos.z), .3, '等刨冰客人過來');
  } },
];

export class Teach {
  /** x：{ coins, roof(), hint(字), happy(), sees(位置), keep(), reach }，由主程式提供 */
  constructor(game, x) { this.game = game; this.x = x; this.list = TOPICS.slice(); this.done = new Set(); this.now = null; this.dt = 0; this.hush = false; /* 開場動畫播放時設成 true，播完改回 false */ this.mute = false; /* 測試用：不要自動出現 tips.js 的內容 */ this.DONE = DONE; this.msg = []; this.live = new Moments(this); this.reset();
    this.kb = matchMedia('(hover:hover) and (pointer:fine)').matches; addEventListener('keydown', e => { if (/^(Key[WASDEF]|Space|Arrow)/.test(e.code)) this.kb = true; }, true); addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.kb = false; else if (e.pointerType === 'mouse') this.kb = true; }, true); // 看最後用的是手指還是鍵盤滑鼠
  }
  add(t) { const i = t.instead ? this.list.findIndex(o => o.id === t.instead) : -1; i < 0 ? this.list.push(t) : this.list.splice(i, 1, t); }
  reset() { this.cur = null; this.m = {}; this.now = null; this.rest = 1; this.calm = 0; this.trays = [0, 0]; this.f = { seen: 0, t: 0, order: null }; this.msg = []; this.was = this.game.tut; this.hi = false; this.live.reset(); }
  /** 讀「學會了哪些」。沒有紀錄（舊玩家第一次遇到）或壞掉時：自己存檔裡已經解鎖的都算學會 */
  load() {
    this.reset(); this.mute = false; let o = null; try { o = JSON.parse(localStorage.getItem(KEY)); } catch { } if (o && o.v === VER && Array.isArray(o.done)) { this.done = new Set(o.done.filter(k => typeof k === 'string')); return; }
    const s = load(), cash = s ? s.cash : 0; this.done = new Set(this.list.filter(t => !t.fresh && cash >= LOCKS[t.lock].at).map(t => t.id)); this.save(); // 立刻寫下來，下次才分得出「還沒學完」和「舊玩家」
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ v: VER, done: [...this.done] })); } catch { } }
  /** 重新開始：全部重教 */
  forget() { this.reset(); this.done.clear(); this.save(); }
  /** 只供測試：現在已經解鎖的當作都學會（不寫進存檔） */
  skip() { this.reset(); this.mute = true; for (const u of URGENT) this.done.add(u.id); for (const t of this.list) if (this.game.open(t.lock)) this.done.add(t.id); }
  /** 錢放進收銀機了 */
  banked() { if (this.m.got) this.m.banked = true; }
  /** 黑道先等一下：正在學的時候晚點來，每一項最多 90 秒，不會永遠不來 */
  get quiet() { return !!this.cur && !this.cur.loud && this.calm < CALM; }
  /** 每一格算一次；this.now 是現在要指的地方 */
  update(dt) {
    const g = this.game, L = g.locks; this.dt = dt; const old = this.now; this.now = null; if (g.all || g.menu || g.halt || this.hush) return;
    if (!g.tut) { this.was = false; this.now = this.first(old); return; } if (this.was === false) { this.was = true; this.x.happy(); this.say('完成！換你自己試試看', null, { sec: 3.5 }); } this.tips(dt); { const n = this.cur ? this.cur.id === 'ice' ? 1 : this.m.shop ?? -1 : -1; if (n >= 0 && g.purse && !this.m.got && this.trays[n] > 0 && !g.till[n].v) this.m.got = true; this.trays = g.till.map(t => t.v); } // 剛從這家店的托盤拿起來
    const hot = this.live.urgent(dt); if (hot !== undefined && !this.msg.length) { this.now = hot; this.rest = Math.max(this.rest, 1.2); return; } // 眼前的事先教，做完再回來
    if (this.msg.length) { const m = this.msg[0]; m.age = (m.age || 0) + dt; if (m.once && !this.done.has('say_' + m.once)) { this.done.add('say_' + m.once); this.save(); } if ((m.sec -= dt) <= 0) this.msg.shift(); this.rest = Math.max(this.rest, .3); return; }
    if (L.now || L.wait.length) { this.rest = Math.max(this.rest, .8); return; } if ((this.rest -= dt) > 0) return;
    if (this.cur && this.cur.can && !this.cur.can(g)) this.cur = null; if (!this.cur) { this.cur = this.list.find(t => !this.done.has(t.id) && g.open(t.lock) && (!t.can || t.can(g))) || null; this.m = {}; this.calm = 0; if (!this.cur) return; } this.calm += dt;
    const r = this.cur.step(this, this.m); if (r !== DONE) { this.now = this.press(r || null); return; }
    this.done.add(this.cur.id); this.save(); this.x.hint(this.cur.name + ' 學會了！'); this.x.happy(); this.cur = null; this.rest = 1.6;
  }

  /** 架上賣得掉的東西 */
  wares() { return this.game.shelf.list.filter(s => !s.it.used && !s.it.money && orderOf(s.it.m)); }
  /** 正在教貨架、還沒有客人要拿時：下一位客人剛好要架上的東西，才不會等很久 */
  wish(shop) { if (!this.cur || this.cur.id !== 'shelf' || this.m.shop != null || this.game.customers.some(c => c.pick)) return undefined; const s = this.wares().find(s => (s.it.m.bottom === 'bowl' ? 1 : 0) === shop); return s ? orderOf(s.it.m) : undefined; }

  /* ---------- 第一次開店：帶著做完一份、賣掉、收錢 ---------- */
  /** 每一格從目前的狀態決定這一步；做錯了就說怎麼補救 */
  first(old) {
    const { game: g, W, f: F } = this, h = g.hold; F.t += this.dt; if (g.act && old) return old.id === 'milk' && g.held ? { ...old, text: '按住越久，球越大', kb: null } : old;
    if (g.prop) return this.press(this.clear('先把道具丟掉')); if (g.lug) return { id: 'lug', text: '按「互動」把桌椅放下' };
    const mine = g.customers.filter(c => c.shop === 0 && c.order && c.order.type === 'cone' && !wants(c.order).length && c.order.items.every(k => NAME[k])), c = mine.filter(c => c.state === 'wait').sort((a, b) => a.pos.distanceTo(g.player) - b.pos.distanceTo(g.player))[0]; if (c) F.order = c.order; const o = F.order || { type: 'cone', items: ['milk'] };
    if (h) {
      if (h.money) return this.press(this.clear()); const bad = this.wrong(h, o); if (bad) return this.press(this.clear(bad)); if (g.purse) return this.go('register', W.register.front, .1, '收銀機', '按「互動」放錢');
      const l = o.items.slice(); for (const i of h.made().items) { const n = l.indexOf(i.f); if (n >= 0) l.splice(n, 1); } if (l.length) return this.go('milk', W.tubs.find(t => t.f === l[0]).pos, .12, NAME[l[0]] + '冰淇淋', `按住「互動」挖${NAME[l[0]]}冰淇淋`, 'tub_' + l[0]);
      return c ? this.go('npc', { x: c.pos.x - .36, y: 0, z: c.pos.z + .1 }, 1.02, '客人', '按「互動」拿給客人') : { id: 'soon', text: '做好了！等客人走過來' };
    }
    if (g.purse) return this.go('register', W.register.front, .1, '收銀機', '按「互動」把錢放進去'); if (g.till[0].v) return this.go('tray', W.tray.pos, .08, '托盤上的錢', '按「互動」拿錢'); const m = this.coin(); if (m) return this.press(m);
    if (mine.some(c => ['taste', 'topay', 'line', 'pay'].includes(c.state))) return { id: 'pay', text: '客人在吃了，等他付錢' };
    if (F.seen < 2.4) { // 先看客人要什麼
      if (c) { const r = this.npc(c, `看他頭上：想吃「${o.items.map(k => NAME[k]).join('＋')}甜筒」`); r.id = 'look'; if (this.sees(r.pos)) { F.seen += this.dt; const b = c.bubble.g.position; r.pos = V(b.x, b.y + .3, b.z); /* 箭頭指他頭上的圖 */ } else { r.text = '客人來了！滑動畫面看他'; r.kb = '客人來了！按住滑鼠轉過去'; } return r; } if (F.t < 15 || mine.length) return { id: 'come', text: '客人要來了，等他走過來' };
    }
    return this.go('cones', W.cones.pos, .12, '甜筒', '按「互動」拿甜筒');
  }
  /** 手上這份哪裡不對；沒問題回傳空字串 */
  wrong(h, o) {
    if (h.raw) return '拿錯杯子了，先丟掉'; const m = h.made(), n = {}; if (h.k0 || h.items.some(i => i.eaten)) return '被吃過了，丟掉重做'; if (h.base.type === 'ball') return '要先拿甜筒，這球先丟掉'; if (h.base.type !== 'cone' || m.bottom !== 'cone') return '要用甜筒裝，這個先丟掉'; if (m.extras) return '多加東西了，丟掉重做';
    for (const k of o.items) n[k] = (n[k] || 0) + 1; for (const i of m.items) { if (!n[i.f]) return '口味不對，丟到垃圾桶重做'; } return m.items.length > o.items.length && score(o, m) < 70 ? '太多球了，丟掉重做' : '';
  }
  /** 還沒對準時先教怎麼過去：轉視角 → 走近 → 對準 → 按 */
  go(id, p, dy, name, text, target = id) {
    const r = this.at(id, p, dy, text), t = this.game.target, P = this.game.player; if (t && t.id === target && t.d <= t.reach && !(t.run && t.run.no)) return r;
    if (!this.sees(r.pos)) { r.text = '滑動畫面，轉向' + name; r.kb = '按住滑鼠拖曳，轉向' + name; } else if (Math.hypot(p.x - P.x, p.z - P.z) > (id === 'npc' ? this.x.give : this.x.reach)) { r.text = '推左邊搖桿，走近' + name; r.kb = '按 W A S D，走近' + name; } else r.text = '把「＋」對準' + name; return r;
  }
  /** 準心已經對到箭頭指的東西：短句換成現在該按什麼 */
  press(r) { const t = this.game.target; if (!r || !r.pos || /按|放開/.test(r.text) || ['wait', 'pay', 'soon', 'go'].includes(r.id) || !t || !t.label || t.d > t.reach || (t.run && t.run.no) || Math.hypot(t.pos.x - r.pos.x, t.pos.z - r.pos.z) > .42) return r; return { ...r, text: `按「互動」${t.label}`, kb: null }; }

  /* ---------- 一句話的提示（給拖把、衝刺、砸東西這類用） ---------- */
  /** touch 手機短句；kb 電腦短句（不給就自動把「互動」換成 E、「砸」換成 F）。sec 顯示幾秒；once 給名字就只會出現一次（記在存檔）；pos 給位置就加箭頭。回傳有沒有排進去 */
  say(touch, kb, { sec = 3, once = null, pos = null, skip = false } = {}) { const g = this.game; if (!g.tut || g.all || g.menu || (once && (this.done.has('say_' + once) || this.msg.some(m => m.once === once)))) return false; this.msg.push({ id: 'say', text: touch, kb, sec, once, pos, skip }); return true; }
  /** 自動出現的小提示：中途加入的新朋友、第一次對著桌椅、第一次搬起來 */
  tips(dt) {
    const g = this.game, t = g.target; if (g.guest && g.co && !this.hi) { this.hi = true; const s = load(); if (!s || !s.tut) { this.say('照客人想吃的做冰淇淋', null, { once: 'join1', sec: 3.5 }); this.say('對準東西，按「互動」', null, { once: 'join2', sec: 3.5 }); this.say('收到的錢，放進收銀機', null, { once: 'join3', sec: 3.5 }); } }
    if (!this.cur && t && t.label && /^搬/.test(t.label) && t.d <= t.reach && !(t.run && t.run.no)) this.say(`按「互動」可以${t.label}`, null, { once: 'furn' }); if (g.lug) this.say('按「互動」放下，按「砸」丟出去', null, { once: 'lug', sec: 4 });
    if (!this.done.has('say_dash')) { if (g.dashAt > 0) { this.done.add('say_dash'); this.save(); } else if (!this.cur && !g.act && !this.msg.length && g.pace > 1 && (this.far = (this.far || 0) + this.dt) > 1) this.say('按「衝刺」，往前衝一段', '按 Shift，往前衝一段', { once: 'dash', sec: 4 }); } // 學會做冰之後，走一小段路才提；自己先會用就不提
    this.live.tips(dt);
  }
  /** 現在畫面上要顯示的：{ pos, text, skip }；沒有就是 null */
  get show() { const g = this.game; if (g.menu || g.all || g.halt || this.hush) return null; const m = g.tut && this.msg[0], r = m || (g.tut && g.prop && !this.live.now && (this.cur || {}).id !== 'prop_' + g.prop.k ? null : this.now); return r && { id: r.id, pos: typeof r.pos === 'function' ? r.pos() : r.pos, text: this.kb ? r.kb || keyed(r.text) : r.text, skip: !m || m.skip }; }
  /** 按了「略過教學」：第一次的教學整段略過；解鎖後的只略過這一項 */
  pass() { const g = this.game; if (g.tut && this.msg.length && this.msg[0].skip) { this.msg.shift(); this.now = null; return; } if (g.tut && this.live.pass()) { this.now = null; this.rest = 1.6; return; } if (!g.tut) { g.tut = this.was = true; this.x.keep(); } else if (this.cur) { this.done.add(this.cur.id); this.save(); this.cur = null; this.rest = 1.6; } this.now = null; }

  /* ---------- 給每一項用的小工具 ---------- */
  get W() { return this.game.world; } get hold() { return this.game.hold; }
  at(id, p, dy, text, kb) { return { id, pos: V(p.x, p.y + dy, p.z), text, kb }; }
  /** 高的機器：箭頭放在旁邊、靠玩家這一側，才不會被機身擋住 */
  by(id, p, dy, text) { const P = this.game.player, dx = P.x - p.x, dz = P.z - p.z, l = Math.hypot(dx, dz) || 1, s = Math.min(.23, l * .2); /* 靠很近時收進來，才不會跑出直向畫面 */ return this.at(id, { x: p.x + dx / l * .12 - dz / l * s, y: p.y, z: p.z + dz / l * .12 + dx / l * s }, dy, text); }
  /** 自己正在用這台機器：soft、shake、ice */
  using(k) { const g = this.game, M = { soft: this.W.machine, shake: this.W.shake, ice: this.W.shaver }[k]; return !!(g.act && g.hold && M.on && (!g.co || g.co.using === k)); }
  sees(p) { return !!this.x.sees(p); }
  cone() { return this.at('cones', this.W.cones.pos, .12, '先拿一支甜筒'); }
  bank() { return this.at('register', this.W.register.front, .1, '先把錢放進收銀機'); }
  /** 空出手：上面黏了錢就先去洗下來，不會把錢丟掉 */
  clear(text = '先把手上的東西丟掉') { const h = this.hold; return h && h.money ? this.at('sink', this.W.sink.pos, .25, '先到洗手台把錢洗下來') : this.at('trash', this.W.trash.pos, .12, text); }
  npc(c, text) { return this.at('npc', { x: c.pos.x - .36, y: 0, z: c.pos.z + .1 }, 1.02, text); }
  coin() { const l = this.x.coins; if (!l.length) return this.game.flying.some(f => f.h.cash) ? this.at('coin', this.game.player, .5, '把錢撿起來') : null; const c = l.find(c => !c.pick && !c.to); return c ? this.at('coin', c.g.position, .05, '把錢撿起來') : this.at('coin', this.game.player, .5, '正在撿錢…'); }
  /** 共用的前置狀況：左手拿著錢、手上這份剛好是客人要的、疊到天花板 */
  block() {
    const g = this.game, h = g.hold; if (g.purse) return this.bank(); if (!h) return null; if (h.money) return this.clear();
    if (h.edible) { const made = h.made(), c = g.customers.find(c => c.state === 'wait' && c.order && c.order.type !== 'none' && c.order.type !== 'dish' && score(c.order, made) >= 95); if (c) return this.npc(c, '這份做好了，先拿給客人'); }
    return this.x.roof() ? this.clear() : null;
  }
}
