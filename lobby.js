// 多人模式的畫面：開房、輸入房號、等待室、店裡的名單、暫停等待。按下「多人模式」才下載
import * as N from './net.js';
import { drawQR } from './qr.js';
import { Coop, RULES } from './coop.js';
import { COLORS } from './mates.js';
import { loadExtra } from './kit.js';
import { freeze, healthy } from './progress.js';

const CSS = `
#room{position:absolute;inset:0;display:flex;background:linear-gradient(#0000 calc(100% - 34%),#3d74a5 0),#e6d2ab;padding:calc(14px + var(--t)) calc(16px + var(--r)) calc(14px + var(--b)) calc(16px + var(--l));text-align:center;z-index:5;overflow-y:auto;touch-action:pan-y}
#room.over{background:#22324ab8}#room[hidden],#room [hidden]{display:none!important}
#room .in{margin:auto;display:flex;flex-direction:column;align-items:center;gap:12px;max-width:100%;background:#fffaf0;border-radius:28px;padding:18px 24px 20px;box-shadow:0 5px 0 #3d74a5,0 10px 22px #22324a33}#room h2{margin:0;color:#23446a;font-size:25px}#room p{margin:0;font-size:16px;line-height:1.6;max-width:21em}#room .dim{color:#5b6472;font-size:14px}
#room button{font:inherit;cursor:pointer;border:0;color:inherit}#room .plain{color:#5b6472}#room .soft{position:static;padding:11px 24px 13px;border-radius:18px;font-size:18px;font-weight:700}#room button:disabled{opacity:.5}
#room .num{font-size:42px;font-weight:900;letter-spacing:.14em;margin-right:-.14em;font-variant-numeric:tabular-nums;line-height:1.1}#room canvas{position:static;width:min(196px,48vw,25vh);height:auto;border-radius:12px;display:block}
#room input{-webkit-user-select:text;user-select:text;touch-action:auto;width:210px;border:0;border-radius:18px;background:#f1e6d0;box-shadow:inset 0 2px 5px #0002;padding:12px 8px;text-align:center;font:inherit;font-size:30px;font-weight:800;letter-spacing:.16em;color:#22324a;outline-offset:3px}
#room .row{display:flex;gap:26px;align-items:center;justify-content:center;flex-direction:column}#room .col{display:flex;flex-direction:column;align-items:center;gap:10px}
#room ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr;gap:7px;width:236px}#room ul.two{grid-template-columns:1fr 1fr;width:min(336px,100vw - 66px)}#room ul.two li{padding:7px 8px;gap:6px}#room li{display:flex;align-items:center;gap:8px;background:#f1e6d0;border-radius:13px;padding:7px 11px;font-size:15px;font-weight:700;min-height:38px}#room li i{width:17px;height:17px;border-radius:50%;flex:none;box-shadow:inset 0 -2px 0 #0002}#room li.off{opacity:.5}#room li div{text-align:left;line-height:1.2}#room li small{display:block;font-size:12.5px;font-variant-numeric:tabular-nums;color:#5b6472}#room li button{margin-left:auto;font-size:13px;padding:5px 9px;border-radius:10px;background:#ad4e3b;color:#fff}
#room .sum{font-weight:800;color:#23446a;font-variant-numeric:tabular-nums}
#mates{right:calc(14px + var(--r));top:calc(62px + var(--t));padding:8px 13px 10px;border-radius:16px;font-size:14px;cursor:pointer}#mates[hidden]{display:none}
@media (orientation:portrait){#room .in{padding:18px 16px 20px}}@media (max-height:520px) and (orientation:landscape){#room .row{flex-direction:row}#room h2{font-size:21px}#room .in{gap:8px;padding:10px 20px 12px}#room canvas{width:min(168px,46vh)}#room .num{font-size:34px}#room p{font-size:15px}#room .col{gap:7px}#room ul.two{width:min(336px,54vw)}}@media (max-height:700px) and (orientation:portrait){#room .in{gap:8px;padding:12px 16px 14px}#room .row{gap:12px}#room .col{gap:7px}#room h2{font-size:21px}#room .num{font-size:36px}}@media (max-height:600px) and (orientation:portrait),(max-height:350px){#room{padding-top:calc(6px + var(--t));padding-bottom:calc(8px + var(--b))}#room .in{gap:5px;padding-top:8px;padding-bottom:6px}#room .col,#room .row{gap:5px}#room canvas{width:min(150px,21vh)}#room li{min-height:32px;padding-top:4px;padding-bottom:4px}}@media (max-height:350px) and (orientation:landscape){#room canvas{width:42vh}#room .row{gap:20px}}`;
const el = (t, o = {}, ...c) => { const e = document.createElement(t); for (const k in o) k === 'class' ? e.className = o[k] : k === 'on' ? e.addEventListener('click', o[k]) : e[k] = o[k]; e.append(...c.filter(x => x != null && x !== false && x !== '')); return e; };
const session = k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } };

export function lobby(K) {
  const { game } = K, $ = id => document.getElementById(id), nap = ms => new Promise(r => setTimeout(r, ms)); document.head.append(el('style', { textContent: CSS })); const box = el('div', { id: 'room', hidden: true }), chip = el('button', { id: 'mates', className: 'clay', hidden: true }); document.body.append(box, chip); for (const n of ['pointerdown', 'pointerup']) box.addEventListener(n, e => e.stopPropagation()); game.shade = () => !box.hidden; /* 面板開著時鍵盤不會動到遊戲 */
  if (window.NETCFG) lobby.cfg = window.NETCFG; let room = null, co = null, started = false, clock = 0, busy = 0, transport = window.NETTEST ? N.localTransport(window.NETTEST) : null; /* 測試用的假網路 */ const opt = () => ({ version: window.VER, transport: transport || undefined, ...(lobby.cfg ? { cfg: lobby.cfg } : {}) });
  const show = (over, ...c) => { clearInterval(clock); box.className = over ? 'over' : ''; box.replaceChildren(el('div', { class: 'in' }, ...c)); box.hidden = false; }, hide = () => { clearInterval(clock); box.hidden = true; box.replaceChildren(); };
  const main = (s, f) => el('button', { class: 'clay main', textContent: s, on: f }), soft = (s, f) => el('button', { class: 'clay soft', textContent: s, on: f }), plain = (s, f) => el('button', { class: 'plain', textContent: s, on: f }), p = (s, dim) => el('p', { textContent: s, class: dim ? 'dim' : '' }), h = s => el('h2', { textContent: s });
  /** 回到開始畫面：重新載入最乾淨，自己的存檔會重新讀出來 */
  const home = () => { location.href = location.pathname; };
  const url = q => { try { history.replaceState(null, '', location.pathname + q); } catch { } };
  function list(kick) {
    const u = el('ul'); if (room.players.size > 3) u.className = 'two'; for (const q of [...room.players.values()].sort((a, b) => a.id - b.id)) { const dot = el('i'); dot.style.background = COLORS[q.id]; const l = el('li', { class: q.on ? '' : 'off' }, dot, el('div', {}, `玩家 ${q.id}` + (q.id === room.id ? '（你）' : q.id === 1 ? '（房主）' : '') + (q.on ? '' : '　斷線中'), co && co.rich.has(q.id) && el('small', { textContent: '$' + co.rich.get(q.id) }))); if (kick && q.id !== 1) { let sure = 0; const b = el('button', { textContent: '請離開', on: () => { if (!sure) { sure = 1; b.textContent = '確定？'; setTimeout(() => { sure = 0; b.textContent = '請離開'; }, 3000); return; } room.kick(q.id); redraw(); } }); l.append(b); } u.append(l); } return u;
  }
  let redraw = () => { };
  let qr = null; /* 同一間房只畫一次，之後重複用 */ const code = big => { if (!qr || qr.code !== room.code) { qr = { code: room.code, c: el('canvas') }; drawQR(qr.c, N.linkFor(room.code), { size: 480 }); } const { c } = qr; return el('div', { class: 'col' }, c, el('div', { class: 'num', textContent: room.code }), big && p('用相機掃 QR Code，或輸入房號加入', 1)); };
  /* ---------- 開始前 ---------- */
  function first(note) { redraw = () => { }; const i = el('input', { type: 'text', inputMode: 'numeric', maxLength: 6, placeholder: '房號', autocomplete: 'off' }); i.setAttribute('aria-label', '6 位數房號'); const go = soft('加入', () => enter(i.value.trim())); i.addEventListener('input', () => { i.value = i.value.replace(/\D/g, '').slice(0, 6); go.disabled = i.value.length < 6; }); i.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && i.value.length === 6) enter(i.value); }); go.disabled = true; show(0, h('多人模式'), note && p(note), el('div', { class: 'row' }, el('div', { class: 'col' }, main('開房間', () => make(false)), p('誰把錢放進收銀機，錢就是誰的', 1)), el('div', { class: 'col' }, i, go)), plain('返回', () => { hide(); url(''); })); }
  const wait = s => { redraw = () => { }; show(0, h('多人模式'), p(s)); };
  const fail = (e, back) => { const s = N.WHY[e && e.code] || '連線失敗，請再試一次'; if (!N.WHY[e && e.code]) console.warn(e); redraw = () => { }; show(0, h('連不上'), p(s), main('再試一次', back), plain('返回', () => { url(''); first(); })); };
  const staff = () => loadExtra('staff').catch(e => console.warn(e)); // 下載失敗就用簡單造型
  async function make(resume) {
    if (busy) return; busy = 1; wait(resume ? '正在回到剛才的房間…' : '正在開房…'); const old = resume && session('iceRoom'); try { [room] = await Promise.all([N.host({ ...opt(), rules: RULES, input: N.unpackInput, resume }), staff()]); } catch (e) { busy = 0; return fail(e, () => make(resume)); } busy = 0; link(); if (resume && old && old.code === room.code && session('iceOn')) begin(); else hostWait();
  }
  function hostWait() { redraw = hostWait; const l = p(room.players.size < 2 ? '等朋友加入…也可以先開始' : '', 1); if (room.cut) l.textContent = '媒合服務暫時斷線，新朋友先等一下再加入'; show(0, el('div', { class: 'row' }, code(true), el('div', { class: 'col' }, h('等待室'), list(true), l.textContent ? l : null, main('開始營業', begin), plain('關閉房間', () => { room.leave(); })))); }
  async function enter(c) {
    if (busy) return; if (!N.okCode(c)) return first(N.WHY.code); busy = 1; game.guest = true; freeze(true); /* 從這裡開始，自己的存檔只會因為「自己放進收銀機的錢」增加 */ wait('正在加入房間 ' + c + '…'); url('?room=' + c);
    try { [room] = await Promise.all([N.join(c, opt()), staff()]); } catch (e) { busy = 0; game.guest = false; freeze(false); return fail(e, () => enter(c)); } busy = 0; if (room.state === 'closed') return; link(); if (!started) guestWait();
  }
  function guestWait() { redraw = guestWait; show(0, h('等待室'), p('已加入房間 ' + room.code), list(), p('等房主按「開始營業」…', 1), plain('離開', () => room.leave())); }
  /* ---------- 連上之後 ---------- */
  function link() {
    co = new Coop(K, N, room); co.money$ = () => { if (!box.hidden) redraw(); }; co.ready = () => { if (!started) { started = true; enterShop(); } else if (room.state === 'open') hide(); };
    const change = () => { label(); redraw(); }; for (const t of ['join', 'leave', 'away', 'back']) room.on(t, q => { change(); if (started) K.hint(`玩家 ${q.id} ` + { join: '來上班了', leave: '離開了', away: '斷線了，等他回來', back: '回來了' }[t]); }); room.on('signal', v => { room.cut = !v; redraw(); });
    room.on('pause', ({ left }) => paused(left)); room.on('resume', () => { if (started) hide(); else redraw = room.isHost ? hostWait : guestWait, redraw(); }); room.on('end', ended);
    if (room.state === 'paused') paused(Math.max(0, (room.until || 0) - Date.now()));
  }
  function begin() { started = true; try { sessionStorage.setItem('iceOn', '1'); } catch { } enterShop(); K.keep(); co.open(); }
  function enterShop() { redraw = () => { }; hide(); K.play(); game.halt = false; label(); chip.hidden = false; $('invite').hidden = true; }
  /* ---------- 遊戲中按 Esc（手機按「邀請」）---------- */
  const shut = () => { redraw = () => { }; hide(); };
  /** 打開或關掉房號面板；單人就直接開房，自己當房主，店裡接著營業 */
  function esc() {
    if (room) { if (started && room.state === 'open') { if (box.hidden) { game.letgo(); panel(); } else if (redraw === panel) shut(); } return; }
    if (busy === 2) return box.hidden ? turning() : shut(); if (busy) return; if (!box.hidden) return shut(); convert();
  }
  function turning() { game.letgo(); redraw = turning; show(1, h('多人模式'), p('正在開房間…'), plain('先繼續玩', shut)); }
  async function convert() {
    busy = 2; turning(); let r = null; const seen = () => !box.hidden;
    try {
      [r] = await Promise.all([N.host({ ...opt(), rules: RULES, input: N.unpackInput }), staff()]);
      for (let t = 0; r.state !== 'closed' && (document.hidden || r.state !== 'open' || (game.act && t < 100)); t++) await nap(50); if (r.state === 'closed') throw new Error('closed'); // 手上的動作做完再換，才不會做到一半消失
    } catch (e) {
      busy = 0; const s = N.WHY[e && e.code] || '開房沒有成功，請再試一次'; if (!N.WHY[e && e.code]) console.warn(e); if (!seen()) { K.hint('房間沒有開成，可以再試一次', 2.4); return; }
      game.letgo(); redraw = () => { }; show(1, h('開不了房間'), p(s), p('店照常營業，進度都還在', 1), main('再試一次', convert), plain('繼續玩', shut)); return;
    }
    const open = seen(); room = r; busy = 0; link(); begin(); if (open) { game.letgo(); panel(); } else K.hint('房間開好了，按右上角看房號', 2.4);
  }
  function label() { if (room) chip.textContent = '玩家 ' + room.players.size; }
  chip.addEventListener('click', esc);
  /** 在場的人加起來多少 */
  function total() { let v = 0; for (const q of room.players.values()) if (q.on) v += co.rich.get(q.id) || 0; return el('p', { class: 'sum', textContent: `合計 $${v}，看總和開放新東西` }); }
  function panel() { redraw = panel; show(1, el('div', { class: 'row' }, code(room.players.size < 2), el('div', { class: 'col' }, h('一起玩的人'), list(room.isHost), total(), main('繼續玩', shut), leaveBtn()))); }
  function leaveBtn() { let sure = 0; const s = room.isHost ? '關店，結束多人' : '離開這間店', b = plain(s, () => { if (!sure) { sure = 1; b.textContent = room.isHost ? '大家都會離開，確定？' : '確定離開？'; setTimeout(() => { sure = 0; b.textContent = s; }, 3500); return; } b.disabled = true; bye(); }); return b; }
  /** 剛放進收銀機的錢可能還在路上：訪客最多等 1.5 秒，收到再離開 */
  async function bye() { if (!room.isHost) for (let i = 0; i < 15 && room.want.size && room.state === 'open'; i++) await new Promise(r => setTimeout(r, 100)); room.leave(); }
  function paused(left) { redraw = () => { }; const n = el('div', { class: 'num' }), t0 = Date.now(), tick = () => { n.textContent = Math.max(0, Math.ceil((left - (Date.now() - t0)) / 1000)); }; show(1, h(room.isHost ? '暫停中' : '等房主回來'), n, p(room.isHost ? '回到這個畫面就會繼續' : '房主的手機暫時離開了，回來就會繼續'), room.isHost ? null : plain('不等了，離開', () => room.leave())); tick(); clock = setInterval(tick, 250); }
  const sum = () => !healthy() ? '這支手機存不了進度，這次賺的可能留不下來' : co && co.earned ? `你賺了 $${co.earned}，已存進自己的遊戲` : room.isHost ? '你的錢都存好了' : '你原本的進度都還在';
  function ended(why) { chip.hidden = true; redraw = () => { }; try { sessionStorage.removeItem('iceOn'); } catch { } K.keep(); show(started, h(why === 'left' ? '已離開' : '房間結束了'), p(why === 'left' ? room.isHost ? '房間已關閉。' + sum() : '謝謝幫忙！' + sum() : (N.WHY[why] || '連線中斷了') + '。' + sum()), main('回到開始畫面', home)); url(''); }
  return {
    /** auto：從 QR Code 的網址或重新整理進來；沒有要接的就不打擾 */
    open(auto) { const c = N.codeFrom(); if (auto) { if (c) return void enter(c); const o = session('iceRoom'); if (o && Date.now() - o.at < N.NET.grace) return void make(true); try { sessionStorage.removeItem('iceRoom'); sessionStorage.removeItem('iceOn'); } catch { } return; } first(); },
    make, enter, begin, esc, N, get room() { return room; }, get co() { return co; }, set transport(t) { transport = t; }, set cfg(c) { lobby.cfg = c; },
  };
}
