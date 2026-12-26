// 多人連線的底層：房間、傳輸、驗證、物品裁定、快照格式。不依賴 3D，也不碰存檔。設計說明見 docs/多人連線設計.md
// 只在按下「多人模式」時才 import('./net.js')；PeerJS 也是到那時才下載。
/* ================= 可調整的數值 ================= */
export const NET = {
  proto: 1, prefix: 'thortsui-icecream-', max: 6,
  ping: 1000, quiet: 4000, grace: 60000, slack: 10000, tick: 250, // 毫秒：心跳、多久沒消息算斷線、等對方回來多久、訪客多等的緩衝
  dial: 15000, redial: 1200, hello: 8000, pending: 8,
  part: 12000, big: 512 * 1024, // 房主的大訊息切塊（字元）、組回來的上限
  guest: { msg: 2048, cast: 256, rate: 30, burst: 60, castRate: 40, castBurst: 80, strikes: 20, flood: 150 }, // 訪客資料的上限（每秒幾則、一次最多幾則、壞幾則就斷線）
};
/** 多人玩法的數值（使用者定規則，數字可調）；距離公尺、時間毫秒。被砸的擊退和沾色在 hurt.js */
export const PLAY = {
  crowd: 12, reach: 1.75,
  robSafe: 1000, // 剛被搶走後，多久內不能再被搶
};
export class NetError extends Error { constructor(code, msg) { super(msg || code); this.code = code; } }
/** 給玩家看的說明；key 是 NetError.code 或 end 事件的原因 */
export const WHY = {
  full: '這間店已經滿了（最多 6 人）', version: '遊戲版本不同，請兩邊都重新整理網頁', nobody: '找不到這個房號，請確認號碼，或請房主重新開房', unreachable: '找到房間，但兩邊的網路連不起來。請連同一個 Wi-Fi，或都改用另一種網路再試',
  signal: '連不上媒合服務，請稍後再試', lib: '連線程式下載失敗，請確認網路', unsupported: '這個瀏覽器不支援連線功能', code: '房號是 6 位數字', timeout: '房主離開太久，房間結束了', 'host-left': '房主關店了', kicked: '你已離開這個房間', left: '已離開房間', busy: '現在加入的人太多，請再試一次',
};
const now = () => Date.now(), noop = () => { }, wait = ms => new Promise(r => setTimeout(r, ms));
const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
/** 0～999999 平均分布 */
const newCode = () => { const a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= 4294000000); return String(a[0] % 1e6).padStart(6, '0'); };
export const okCode = s => typeof s === 'string' && /^\d{6}$/.test(s);
/** 從網址取房號；沒有或格式不對回傳 null */
export const codeFrom = (search = location.search) => { const c = new URLSearchParams(search).get('room'); return okCode(c) ? c : null; };
/** 給 QR Code 用的網址：目前頁面，只留房號 */
export const linkFor = (code, href = location.href) => { const u = new URL(href); u.search = '?room=' + code; u.hash = ''; return u.href; };

/* ================= 驗證：訪客送來的一律不可信 ================= */
/** 規則：['int',最小,最大]、['num',最小,最大]、['bool']、['one',...值]、['str',最長]、['list',規則,最多幾個]、['opt',規則]、或 {欄位:規則}。
 *  合格回傳只含已知欄位的新物件，不合格回傳 undefined */
export function check(r, v) {
  if (!Array.isArray(r)) { if (v === null || typeof v !== 'object' || Array.isArray(v)) return undefined; const o = {}; for (const k in r) { const has = Object.prototype.hasOwnProperty.call(v, k); if (!has && r[k][0] === 'opt') continue; const x = has ? check(r[k], v[k]) : undefined; if (x === undefined) return undefined; o[k] = x; } return o; }
  const [t, a, b] = r;
  if (t === 'int') return Number.isInteger(v) && v >= a && v <= b ? v : undefined; if (t === 'num') return typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b ? v : undefined;
  if (t === 'bool') return typeof v === 'boolean' ? v : undefined; if (t === 'one') return r.indexOf(v, 1) > 0 ? v : undefined; if (t === 'str') return typeof v === 'string' && v.length <= a ? v : undefined; if (t === 'opt') return check(a, v);
  if (t === 'list') { if (!Array.isArray(v) || v.length > b) return undefined; const o = []; for (const e of v) { const x = check(a, e); if (x === undefined) return undefined; o.push(x); } return o; }
  return undefined;
}
/** 每秒限量：rate 是平均、burst 是一次最多 */
class Bucket { constructor(rate, burst) { this.r = rate; this.b = this.n = burst; this.t = now(); } take() { const t = now(); this.n = Math.min(this.b, this.n + Math.max(0, t - this.t) / 1000 * this.r); this.t = t; if (this.n < 1) return false; this.n--; return true; } }
const parse = (s, max) => { if (typeof s !== 'string' || s.length > max) return null; try { const o = JSON.parse(s); return o && typeof o === 'object' && !Array.isArray(o) && typeof o.k === 'string' ? o : null; } catch { return null; } };
const session = () => { try { return globalThis.sessionStorage || null; } catch { return null; } };
const isId = v => Number.isInteger(v) && v >= 1 && v <= NET.max, isRoster = l => Array.isArray(l) && l.length <= NET.max && l.every(p => Array.isArray(p) && isId(p[0]));

/* ================= 房間 ================= */
class Room {
  constructor(role, o) {
    Object.assign(this, { role, cfg: { ...NET, ...o.cfg, guest: { ...NET.guest, ...(o.cfg && o.cfg.guest) } }, ver: String(o.version ?? globalThis.VER ?? 'dev').slice(0, 32), tr: o.transport, rules: o.rules || {}, store: o.store === undefined ? session() : o.store, input: o.input || null, ev: {}, on1: new Map(), state: 'joining', code: null, id: role === 'host' ? 1 : 0, players: new Map(), handler: null, last: now(), stats: { in: 0, out: 0, bytesIn: 0, bytesOut: 0, bad: 0, dials: 0 } });
    this.timer = setInterval(() => this.beat(), this.cfg.tick);
  }
  /** 事件：join/leave/away/back(玩家)、pause({left})、resume、end(原因)、msg(類型,資料,誰)、cast(資料,誰)、signal(媒合服務是否連著) */
  on(t, f) { (this.ev[t] ||= []).push(f); return this; }
  emit(t, ...a) { for (const f of this.ev[t] || []) try { f(...a); } catch (e) { console.error(e); } }
  get isHost() { return this.role === 'host'; }
  get others() { return [...this.players.values()].filter(p => p.id !== this.id); }
  put(l, o) { if (!l) return; const s = JSON.stringify(o), P = this.cfg.part; if (s.length <= P + 200) this.raw(l, s); else { const id = this.pid = (this.pid || 0) + 1, n = Math.ceil(s.length / P); for (let i = 0; i < n; i++) this.raw(l, JSON.stringify({ k: '#', id, i, n, s: s.slice(i * P, i * P + P) })); } }
  raw(l, d, fast) { this.stats.out++; this.stats.bytesOut += d.length ?? d.byteLength; try { l.send(d, fast); } catch { } }
  got(d) { this.stats.in++; this.stats.bytesIn += d.length ?? d.byteLength ?? 0; }
  save(k, v) { try { v ? this.store && this.store.setItem(k, JSON.stringify(v)) : this.store && this.store.removeItem(k); } catch { } }
  read(k) { try { return this.store && JSON.parse(this.store.getItem(k)); } catch { return null; } }
  /** 頁面切到背景／回來；瀏覽器裡自動接好 */
  watch() { if (typeof document === 'undefined') return; const f = () => document.hidden ? this.hide() : this.show(), h = () => this.hide(), s = () => { if (!document.hidden) this.show(); }; document.addEventListener('visibilitychange', f); addEventListener('pagehide', h); addEventListener('pageshow', s); this.unwatch = () => { document.removeEventListener('visibilitychange', f); removeEventListener('pagehide', h); removeEventListener('pageshow', s); }; }
  hide() { } show() { }
  stop(why) { if (this.state === 'closed') return false; this.state = 'closed'; clearInterval(this.timer); this.unwatch && this.unwatch(); this.emit('end', why); return true; }
}

class Host extends Room {
  constructor(o) { super('host', o); this.seats = new Map(); this.fresh = new Set(); this.players.set(1, { id: 1, on: true, rtt: 0 }); }
  async open(resume) {
    const C = this.cfg, old = resume && this.read('iceRoom'), good = old && okCode(old.code) && now() - old.at < C.grace && Array.isArray(old.seats); this.sid = good ? old.sid : hex(8); this.token = good ? old.token : hex(16);
    for (let i = 0; ; i++) { this.code = good && !i ? old.code : newCode(); try { this.end = await this.tr.host(C.prefix + this.code, this.token); break; } catch (e) { if (e.code !== 'taken' || i > 5) { clearInterval(this.timer); throw e; } } } // 撞號就換一個
    if (this.state === 'closed') { this.end.close(); throw new NetError('left'); }
    if (good) for (const s of old.seats.slice(0, C.max - 1)) if (isId(s.id) && s.id > 1) { this.seats.set(s.id, this.seat(s.id, s.token, s.n, old.at)); this.players.set(s.id, { id: s.id, on: false, rtt: 0 }); }
    this.end.onlink = l => this.meet(l); this.end.onsignal = v => this.emit('signal', v); this.state = 'open'; this.last = now(); this.keep(); this.watch(); return this;
  }
  seat(id, token, n = 0, lostAt = 0) { const G = this.cfg.guest; return { id, token, n, link: null, on: false, heard: now(), lostAt, done: [], strikes: 0, flood: 0, msgs: new Bucket(G.rate, G.burst), casts: new Bucket(G.castRate, G.castBurst) }; }
  keep() { this.save('iceRoom', { code: this.code, token: this.token, sid: this.sid, at: now(), seats: [...this.seats.values()].map(s => ({ id: s.id, token: s.token, n: s.n })) }); }
  roster() { return [...this.players.values()].map(p => [p.id, p.on ? 1 : 0]); }
  tell(e, id) { for (const s of this.seats.values()) if (s.on && s.id !== id) this.put(s.link, { k: 'pl', e, id, ps: this.roster() }); this.keep(); }
  /** 新的連線：先看第一則訊息，合格才給位置 */
  meet(l) {
    if (this.fresh.size >= this.cfg.pending || this.state === 'closed') { l.close(); return; } this.fresh.add(l); const t = setTimeout(() => { this.fresh.delete(l); l.close(); }, this.cfg.hello), off = () => { clearTimeout(t); this.fresh.delete(l); };
    l.onclose = off; l.onmessage = d => {
      off(); l.onmessage = noop; this.got(d); const m = parse(d, 512), no = why => { this.put(l, { k: 'no', why, ver: this.ver }); setTimeout(() => l.close(), 400); };
      if (!m || m.k !== 'hi' || typeof m.t !== 'string' || !/^[0-9a-f]{32}$/.test(m.t)) { this.stats.bad++; l.close(); return; } if (m.p !== this.cfg.proto || m.v !== this.ver) return no('version');
      let s = [...this.seats.values()].find(q => q.token === m.t), back = !!s; if (!s) { let id = 2; while (this.seats.has(id)) id++; if (id > this.cfg.max) return no('full'); s = this.seat(id, m.t); this.seats.set(id, s); }
      const o = s.link; s.link = l; if (o) { o.onmessage = o.onclose = noop; o.close(); } // 同一個人換了新連線：舊的作廢，舊連線上還沒處理的訊息不再理會
      s.on = true; s.heard = now(); s.strikes = s.flood = 0; l.onmessage = d => this.take(s, l, d); l.onclose = () => { if (s.link === l) this.lose(s); };
      const p = { id: s.id, on: true, rtt: 0 }; this.players.set(s.id, p); this.put(l, { k: 'ok', id: s.id, sid: this.sid, n: s.n, ps: this.roster(), hold: this.state === 'paused' ? Math.max(1, this.heldAt + this.cfg.grace - now()) : 0, back }); this.tell(back ? 'back' : 'join', s.id); this.emit(back ? 'back' : 'join', p);
    };
  }
  /** 訪客的一則訊息 */
  take(s, l, d) {
    if (s.link !== l || this.state === 'closed') return; s.heard = now(); this.got(d); const G = this.cfg.guest, bin = typeof d !== 'string';
    if (!(bin ? s.casts : s.msgs).take()) { if (++s.flood > G.flood) this.kick(s.id, 'flood'); return; }
    if (bin) { if (!(d instanceof ArrayBuffer) || d.byteLength > G.cast) return this.bad(s.id); const v = this.input ? this.input(d) : d; if (v == null) return this.bad(s.id); this.emit('cast', v, s.id); return; }
    const m = parse(d, G.msg); if (!m) return this.bad(s.id);
    if (m.k === 'p') { if (typeof m.t === 'number') this.put(l, { k: 'q', t: m.t }); else this.bad(s.id); } else if (m.k === 'q') { if (typeof m.t === 'number' && Number.isFinite(m.t)) { const p = this.players.get(s.id); p.rtt = Math.max(0, Math.min(9999, now() - m.t)); } else this.bad(s.id); }
    else if (m.k === 'bye') this.free(s, 'left');
    else if (m.k === 'm' || m.k === 'a') {
      const R = typeof m.t === 'string' && Object.prototype.hasOwnProperty.call(this.rules, m.t) ? this.rules[m.t] : null, v = R ? check(R, m.d) : undefined, ask = m.k === 'a'; if (ask && !(Number.isInteger(m.n) && m.n > 0 && m.n < 1e9)) return this.bad(s.id);
      if (v === undefined) { this.bad(s.id); if (ask && m.n > s.n) { s.n = m.n; this.put(l, { k: 'r', n: m.n, d: { no: 'bad' } }); } return; }
      if (!ask) { this.emit('msg', m.t, v, s.id); return; }
      if (m.n <= s.n) { const e = s.done.find(e => e[0] === m.n); this.put(l, { k: 'r', n: m.n, d: e ? e[1] : { no: 'old' } }); return; } // 重送的：回上次的結果，不再做一次
      s.n = m.n; const r = this.run(m.t, v, s.id); s.done.push([m.n, r]); if (s.done.length > 32) s.done.shift(); this.put(l, { k: 'r', n: m.n, d: r });
    } else this.bad(s.id);
  }
  run(t, d, from) { if (this.state === 'paused') return { no: 'pause' }; try { return (this.handler && this.handler(t, d, from)) || { ok: 1 }; } catch (e) { console.error(e); return { no: 'error' }; } }
  bad(id) { this.stats.bad++; const s = this.seats.get(id); if (s && ++s.strikes > this.cfg.guest.strikes) this.kick(id, 'bad'); }
  lose(s) { if (!s.on) return; s.on = false; s.lostAt = now(); const l = s.link; s.link = null; if (l) { l.onmessage = l.onclose = noop; l.close(); } const p = this.players.get(s.id); p.on = false; this.tell('away', s.id); this.emit('away', p); }
  free(s, why) { const l = s.link; s.link = null; s.on = false; if (l) { l.onmessage = l.onclose = noop; setTimeout(() => l.close(), 400); } this.seats.delete(s.id); const p = this.players.get(s.id); this.players.delete(s.id); this.tell('leave', s.id); this.emit('leave', p, why); }
  /** 請某人離開 */
  kick(id, why = 'kicked') { const s = this.seats.get(id); if (!s) return; this.put(s.link, { k: 'bye', why: 'kicked' }); this.free(s, why); }
  beat() {
    if (this.state === 'closed' || this.state === 'joining') return; const t = now(), slept = t - this.last, C = this.cfg; this.last = t; if (slept > 2000) { if (slept > C.grace) return this.leave('timeout'); for (const s of this.seats.values()) if (s.on) s.heard = t; else s.lostAt += slept; this.end.wake(); } // 手機凍結過：不能怪訪客沒消息
    if (this.state === 'paused' && t - this.heldAt > C.grace) return this.leave('timeout'); const ping = t - (this.pinged || 0) >= C.ping; if (ping) this.pinged = t; if (t - (this.kept || 0) > 5000) { this.kept = t; this.keep(); }
    for (const s of [...this.seats.values()]) if (s.on) { if (t - s.heard > C.quiet) this.lose(s); else if (ping) this.put(s.link, { k: 'p', t }); } else if (t - s.lostAt > C.grace) this.free(s, 'timeout');
  }
  hide() { if (this.state !== 'open') return; this.state = 'paused'; this.heldAt = now(); this.keep(); for (const s of this.seats.values()) if (s.on) this.put(s.link, { k: 'hold', left: this.cfg.grace }); this.emit('pause', { left: this.cfg.grace }); }
  show() { if (this.state !== 'paused') return; if (now() - this.heldAt > this.cfg.grace) return this.leave('timeout'); if (now() - this.heldAt > 2000) this.end.wake(); this.state = 'open'; this.last = now(); for (const s of this.seats.values()) if (s.on) { s.heard = now(); this.put(s.link, { k: 'go' }); } this.emit('resume'); }
  /** 可靠：給全部或某一位（to） */
  send(t, d, to) { for (const s of this.seats.values()) if (s.on && (to == null || s.id === to)) this.put(s.link, { k: 'm', t, d }); }
  /** 不可靠：位置快照。塞車的人這一份就跳過 */
  cast(buf, to) { for (const s of this.seats.values()) if (s.on && (to == null || s.id === to) && s.link.buffered() < 16384) this.raw(s.link, buf, true); }
  ask(t, d) { return Promise.resolve(this.run(t, d, 1)); }
  leave(why = 'left') { if (this.state === 'closed') return; for (const s of this.seats.values()) if (s.on) this.put(s.link, { k: 'bye', why: why === 'timeout' ? 'timeout' : 'host-left' }); const e = this.end; setTimeout(() => e && e.close(), 400); this.save('iceRoom', null); this.stop(why); }
}

class Guest extends Room {
  constructor(code, o) { super('guest', o); this.code = code; const s = this.read('iceSeat'); this.token = s && s.code === code && /^[0-9a-f]{32}$/.test(s.token) ? s.token : hex(16); this.save('iceSeat', { code, token: this.token }); this.want = new Map(); this.n = 0; this.link = null; this.parts = null; }
  async open() { try { await this.dial(); } catch (e) { clearInterval(this.timer); throw e; } this.watch(); return this; }
  /** 連一次並報到。失敗丟 NetError */
  async dial(ms = this.cfg.dial) {
    this.stats.dials++; const l = await this.tr.connect(this.cfg.prefix + this.code, ms); if (this.state === 'closed') { l.close(); throw new NetError('left'); }
    const m = await new Promise((r, j) => { const t = setTimeout(() => { l.close(); j(new NetError('unreachable')); }, this.cfg.hello); l.onclose = () => { clearTimeout(t); j(new NetError('unreachable')); }; l.onmessage = d => { const m = parse(d, this.cfg.big); if (!m || (m.k !== 'ok' && m.k !== 'no')) return; clearTimeout(t); l.onmessage = noop; r(m); }; this.put(l, { k: 'hi', p: this.cfg.proto, v: this.ver, t: this.token }); });
    if (m.k === 'no') { l.onclose = noop; l.close(); throw new NetError(['full', 'version', 'busy'].includes(m.why) ? m.why : 'unreachable'); } if (!isId(m.id) || m.id < 2 || typeof m.sid !== 'string' || !Number.isInteger(m.n) || !isRoster(m.ps) || (this.sid && this.sid !== m.sid)) { l.onclose = noop; l.close(); throw new NetError('nobody'); } // sid 不同＝別人撿走了這個房號
    const o = this.link; if (o) { o.onmessage = o.onclose = noop; o.close(); } this.link = l; this.sid = m.sid; this.id = m.id; this.heard = this.last = now(); this.parts = null; l.onmessage = d => { if (this.link === l) this.take(d); }; l.onclose = () => { if (this.link === l) { this.link = null; this.pause(); } };
    this.seated(m.ps); this.n = Math.max(this.n, m.n); for (const [n, a] of [...this.want]) if (m.back) this.put(l, a.m); else { this.want.delete(n); a.r({ no: 'lost' }); } // 位置還在：沒收到結果的動作依序補送；位置沒了：全部作廢
    if (m.hold > 0) { this.quietPause = false; if (this.state === 'paused') this.until = now() + Math.min(this.cfg.grace, m.hold); else this.pause(m.hold); } else if (this.state === 'paused') { this.state = 'open'; this.emit('resume', { fresh: !m.back }); } else this.state = 'open';
  }
  seated(ps) { const N = new Map(); for (const [id, on] of ps) N.set(id, { id, on: !!on, rtt: 0 }); this.players = N; }
  take(d) {
    this.heard = now(); this.got(d); if (typeof d !== 'string') { if (d instanceof ArrayBuffer) this.emit('cast', d, 1); return; } let m = parse(d, this.cfg.part * 8); if (!m) return;
    if (m.k === '#') { const N = Math.ceil(this.cfg.big / this.cfg.part); if (!Number.isInteger(m.n) || m.n < 1 || m.n > N || typeof m.s !== 'string') return; if (m.i === 0) this.parts = { id: m.id, n: m.n, l: [] }; const q = this.parts; if (!q || q.id !== m.id || q.l.length !== m.i) { this.parts = null; return; } q.l.push(m.s); if (q.l.length < q.n) return; this.parts = null; m = parse(q.l.join(''), this.cfg.big * 2); if (!m) return; }
    if (m.k === 'p') { this.put(this.link, { k: 'q', t: m.t }); if (this.quietPause && this.state === 'paused') { this.quietPause = false; this.state = 'open'; this.emit('resume', {}); } } else if (m.k === 'q') { this.rtt = Math.max(0, now() - m.t); } else if (m.k === 'm') { if (typeof m.t === 'string') this.emit('msg', m.t, m.d, 1); } else if (m.k === 'r') { const a = this.want.get(m.n); if (a) { this.want.delete(m.n); a.r(m.d && typeof m.d === 'object' ? m.d : { no: 'bad' }); } }
    else if (m.k === 'pl') { if (!isRoster(m.ps)) return; const old = this.players; this.seated(m.ps); if (['join', 'leave', 'away', 'back'].includes(m.e)) this.emit(m.e, this.players.get(m.id) || old.get(m.id) || { id: m.id, on: false }); } else if (m.k === 'hold') this.pause(m.left); else if (m.k === 'go') { this.quietPause = false; if (this.state === 'paused') { this.state = 'open'; this.emit('resume', {}); } } else if (m.k === 'bye') this.finish(Object.prototype.hasOwnProperty.call(WHY, m.why) ? m.why : 'host-left');
  }
  /** 房主沒消息：先暫停，同時在背景重連；left 是房主說的剩餘毫秒 */
  pause(left) { const G = this.cfg.grace, l = Number.isFinite(left) ? Math.min(G, Math.max(0, left)) : G; if (this.state !== 'open' && this.state !== 'joining') return; this.state = 'paused'; this.quietPause = left == null; this.until = now() + l; this.emit('pause', { left: l }); }
  /** 重撥：邀請可能剛好送到正在關掉的舊頁面而沒有任何回音，所以前幾次等短一點（5 秒、6.5 秒…）就再撥 */
  async again() { if (this.dialing) return; this.dialing = true; this.tryN = (this.tryN || 0) + 1; try { await this.dial(Math.min(this.cfg.dial, 3500 + this.tryN * 1500)); this.tryN = 0; } catch (e) { if (e.code === 'version' || e.code === 'full') this.finish(e.code); else await wait(this.cfg.redial); } this.dialing = false; }
  beat() {
    if (this.state === 'closed' || this.state === 'joining') return; const t = now(), slept = t - this.last, C = this.cfg; this.last = t; if (slept > 2000) { this.heard = Math.max(this.heard, t - C.quiet + 1500); if (this.state === 'paused') this.until += slept; } // 自己剛從背景回來：給 1.5 秒，還沒聽到就重連
    if (t - (this.pinged || 0) >= C.ping && this.link) { this.pinged = t; this.put(this.link, { k: 'p', t }); } const quiet = !this.link || t - this.heard > C.quiet; if (quiet) { this.pause(); this.again(); } if (this.state === 'paused' && t > this.until + C.slack) this.finish('timeout');
  }
  show() { this.beat(); }
  /** 送一個動作給房主，等裁定結果：{ok:1,…} 或 {no:'原因'}。斷線會等重連後補送，房主保證只做一次 */
  ask(t, d) { if (this.state === 'closed') return Promise.resolve({ no: 'closed' }); if (this.want.size >= 40) return Promise.resolve({ no: 'busy' }); const n = ++this.n, m = { k: 'a', n, t, d }; return new Promise(r => { this.want.set(n, { m, r }); this.put(this.link, m); }); }
  send(t, d) { this.put(this.link, { k: 'm', t, d }); }
  cast(buf) { if (this.link && this.link.buffered() < 4096) this.raw(this.link, buf, true); }
  finish(why) { const l = this.link; this.link = null; if (l) { l.onmessage = l.onclose = noop; setTimeout(() => l.close(), 400); } for (const a of this.want.values()) a.r({ no: 'closed' }); this.want.clear(); if (why !== 'timeout') this.save('iceSeat', null); this.tr.idle && this.tr.idle(); this.stop(why); }
  leave() { if (this.state === 'closed') return; this.put(this.link, { k: 'bye' }); this.finish('left'); }
}
/** 開房。o：{version, rules, input, transport, store, cfg, resume:true＝重新整理後接回 60 秒內的同一間房} */
export async function host(o = {}) { return new Host({ ...o, transport: o.transport || peerTransport() }).open(o.resume); }
/** 用房號加入。失敗會丟 NetError（code 對照 WHY） */
export async function join(code, o = {}) { if (!okCode(code)) throw new NetError('code'); return new Guest(code, { ...o, transport: o.transport || peerTransport() }).open(); }

/* ================= 傳輸：PeerJS（WebRTC） ================= */
/* 傳輸要提供 host(id,token)→{onlink,onsignal,wake(),close()} 與 connect(id,ms)→link；
 * link 是 {send(資料,不可靠?),close(),buffered(),onmessage,onclose} */
export const PEER = { url: 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', sri: 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu', ice: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] }; // PeerJS 內建的 TURN 已停用，所以自己指定
let lib = null;
function loadPeer() { return lib ||= new Promise((r, j) => { if (typeof RTCPeerConnection === 'undefined') return j(new NetError('unsupported')); if (globalThis.Peer) return r(globalThis.Peer); const s = document.createElement('script'), bad = () => { clearTimeout(t); s.remove(); lib = null; j(new NetError('lib')); }, t = setTimeout(bad, 20000); s.src = PEER.url; s.integrity = PEER.sri; s.crossOrigin = 'anonymous'; s.onload = () => { clearTimeout(t); globalThis.Peer ? r(globalThis.Peer) : bad(); }; s.onerror = bad; document.head.append(s); }).catch(e => { lib = null; throw e; }); }
/** 把 PeerJS 的連線包成 link。PeerJS 的 reliable:false 只是不排序、仍會重送，所以真正的「不可靠」通道另外開一條 */
function wrap(c) {
  let fast = null, dead = false; const L = { onmessage: null, onclose: null, buffered: () => fast && fast.readyState === 'open' ? fast.bufferedAmount : 1e9, send(d, un) { if (dead) return; if (un) { if (fast && fast.readyState === 'open') try { fast.send(d); } catch { } } else if (c.open) c.send(d); }, close() { if (dead) return; dead = true; try { fast && fast.close(); } catch { } try { c.close(); } catch { } } };
  L.ready = new Promise(r => c.on('open', () => { try { fast = c.peerConnection.createDataChannel('fast', { negotiated: true, id: 100, ordered: false, maxRetransmits: 0 }); fast.binaryType = 'arraybuffer'; fast.onmessage = e => { if (!dead && L.onmessage) L.onmessage(e.data); }; } catch (e) { console.warn(e); } r(); }));
  const early = []; c.on('data', d => { if (dead) return; if (L.onmessage) L.onmessage(d); else if (early.length < 8) early.push(d); }); L.flush = () => { for (const d of early.splice(0)) L.onmessage && L.onmessage(d); }; const gone = () => { if (dead) return; dead = true; L.onclose && L.onclose(); }; c.on('close', gone); c.on('error', () => { if (!c.open) gone(); }); return L;
}
export function peerTransport(o = {}) {
  const opt = { debug: 0, config: { iceServers: o.ice || PEER.ice }, ...o.peer }; let me = null; // 訪客自己的 Peer，重連時沿用
  return {
    async host(id, token) {
      const Peer = await loadPeer(); let peer, shut = false, tries = 0, dog = 0, retry = 0; const E = { onlink: null, onsignal: null, wake() { if (shut) return; tries = 0; clearTimeout(retry); if (peer.destroyed) make(); else { if (!peer.disconnected) peer.disconnect(); again(0); } }, close() { shut = true; clearTimeout(dog); clearTimeout(retry); peer.destroy(); } };
      let up, fail; const ready = new Promise((r, j) => { up = r; fail = j; });
      /** 同一組 id 和 token 可以重新登記；舊的登記還在時伺服器不會回 OPEN，所以 4 秒沒消息就斷開再來一次 */
      const guard = () => { clearTimeout(dog); dog = setTimeout(() => { if (shut || peer.open) return; if (up && ++tries > 6) { fail(new NetError('signal')); E.close(); return; } if (!peer.destroyed && !peer.disconnected) peer.disconnect(); again(300); }, 4000); };
      const again = ms => { clearTimeout(retry); retry = setTimeout(() => { if (shut) return; if (peer.destroyed) return make(); if (peer.disconnected) { try { peer.reconnect(); } catch { } } guard(); }, ms); };
      const make = () => { const p = peer = new Peer(id, { ...opt, token }); guard();
        p.on('open', () => { if (p !== peer) return; clearTimeout(dog); tries = 0; E.onsignal && E.onsignal(true); if (up) { up(); up = null; } });
        p.on('connection', c => { const l = wrap(c); l.ready.then(() => { if (shut || !E.onlink) return l.close(); E.onlink(l); l.flush(); }); });
        p.on('error', e => { if (up && e.type === 'unavailable-id') { shut = true; clearTimeout(dog); p.destroy(); fail(new NetError('taken')); } else if (up && e.type === 'browser-incompatible') { E.close(); fail(new NetError('unsupported')); } });
        p.on('disconnected', () => { if (p !== peer || shut) return; E.onsignal && E.onsignal(false); if (++tries > 6 && up) { fail(new NetError('signal')); E.close(); return; } again(Math.min(8000, 500 * 2 ** tries)); }); }; // 只是和媒合服務斷線，已連上的玩家不受影響
      make(); await ready; return E;
    },
    async connect(id, ms) {
      const Peer = await loadPeer(); if (!me || me.destroyed || me.disconnected || !me.open) { me && me.destroy(); const p = me = new Peer(NET.prefix + 'g-' + hex(12), { ...opt }); await new Promise((r, j) => { const bad = () => { clearTimeout(t); p.destroy(); j(new NetError('signal')); }, t = setTimeout(bad, Math.min(ms, 10000)); p.on('open', () => { clearTimeout(t); r(); }); p.on('error', e => { if (!p.open && e.type !== 'peer-unavailable') bad(); }); }); }
      const p = me, c = p.connect(id, { reliable: true, serialization: 'raw' }), l = c && wrap(c); if (!l) throw new NetError('signal'); let t, no; try { await Promise.race([l.ready, new Promise((_, j) => { no = e => { if (e.type === 'peer-unavailable') j(new NetError('nobody')); }; p.on('error', no); l.onclose = () => j(new NetError('unreachable')); t = setTimeout(() => j(new NetError('unreachable')), ms); })]); } catch (e) { l.onclose = null; l.close(); throw e; } finally { clearTimeout(t); no && p.off('error', no); } return l;
    },
    idle() { const p = me; me = null; p && setTimeout(() => p.destroy(), 600); },
  };
}

/* ================= 傳輸：假的（測試用，同一台電腦的分頁或 Node 之間） ================= */
/** delay、jitter 毫秒；loss 0～1（可靠通道不會掉，改成晚到）。down=true 模擬這台裝置凍結或斷網 */
export function localTransport({ delay = 0, jitter = 0, loss = 0, seed = 1, name = 'ice-net' } = {}) {
  let s = seed >>> 0; const rnd = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, bc = new BroadcastChannel(name), links = new Map(), rooms = new Map(), asks = new Map(); let seq = 0; const me = hex(6);
  const post = m => { if (!T.down) try { bc.postMessage(m); } catch { } }, lag = () => delay + rnd() * jitter; bc.unref && bc.unref();
  const link = id => { let at = 0, dead = false; const q = []; const L = { id, onmessage: null, onclose: null, buffered: () => 0, send(d, un) { if (dead) return; const lost = rnd() < loss; if (un) { if (!lost) setTimeout(() => { if (!dead) post({ op: 'd', id, d }); }, lag()); return; } at = Math.max(at, now() + lag() + (lost ? delay * 2 + 60 : 0)); q.push(d); setTimeout(() => { const d = q.shift(); post({ op: 'd', id, d }); }, at - now()); }, close() { if (dead) return; dead = true; links.delete(id); setTimeout(() => post({ op: 'x', id }), Math.max(0, at - now()) + 1); }, take(d) { if (dead) return; L.onmessage && L.onmessage(d); }, gone() { if (dead) return; dead = true; links.delete(id); L.onclose && L.onclose(); } }; links.set(id, L); return L; };
  const T = {
    down: false, close() { bc.close(); },
    async host(id, token) { let taken = false; asks.set(id, t => { if (t !== token) taken = true; }); post({ op: 'who', id }); await wait(40); asks.delete(id); if (taken) throw new NetError('taken'); const E = { onlink: null, onsignal: null, wakes: 0, wake() { E.wakes++; }, close() { rooms.delete(id); }, token }; rooms.set(id, E); return E; },
    async connect(id, ms) { const k = me + '-' + ++seq; let L, t; try { await new Promise((r, j) => { asks.set(k, () => { L = link(k + '/g'); r(); }); setTimeout(() => post({ op: 'dial', id, k }), lag()); t = setTimeout(() => j(new NetError('nobody')), Math.min(ms, 800 + delay * 4)); }); } finally { clearTimeout(t); asks.delete(k); } return L; },
  };
  bc.onmessage = e => { if (T.down) return; const m = e.data; if (m.op === 'who') { const r = rooms.get(m.id); if (r) post({ op: 'mine', id: m.id, token: r.token }); } else if (m.op === 'mine') { const f = asks.get(m.id); f && f(m.token); } else if (m.op === 'dial') { const r = rooms.get(m.id); if (r && r.onlink) { const L = link(m.k + '/h'); setTimeout(() => { post({ op: 'up', k: m.k }); r.onlink(L); }, lag()); } } else if (m.op === 'up') { const f = asks.get(m.k); f && f(); } else { const o = m.id.slice(0, -1) + (m.id.endsWith('g') ? 'h' : 'g'), L = links.get(o); if (L) m.op === 'd' ? L.take(m.d) : L.gone(); } };
  return T;
}

/* ================= 物品裁定（只在房主執行） ================= */
/** 對著另一位玩家按互動會發生什麼；參數是「手上有沒有東西」 */
export const touch = (mine, theirs) => !mine && theirs ? 'steal' : mine && !theirs ? 'pass' : mine ? 'both' : 'none';
/** 每一整疊東西（或一把錢）是一件，永遠只在一個地方。地方：'h2'＝玩家 2 的手、'c7'＝7 號客人、'air'＝飛行中、其他自訂。
 *  所有轉手都是「它現在真的還在 from，才搬到 to」，先到先贏；JS 一次只做一件事，所以不會同時成立兩個 */
export class Ledger {
  constructor({ clock = now, near = () => true, safe = PLAY.robSafe } = {}) { Object.assign(this, { clock, near, safe, items: new Map(), spot: new Map(), next: 1, robbed: new Map(), log: [] }); }
  static solo(p) { return /^[hcps]\d+$/.test(p); } // 一次只能放一件的地方
  /** 憑空做出一件（拿甜筒、徒手挖球…）；那隻手已經有東西就失敗 */
  add(at, data = null) { if (Ledger.solo(at) && this.spot.has(at)) return null; const it = { id: this.next++, rev: 0, at, data }; this.items.set(it.id, it); if (Ledger.solo(at)) this.spot.set(at, it.id); return it; }
  in(at) { const i = this.spot.get(at); return i ? this.items.get(i) : null; }
  /** 換地方；id 可不給（代表那裡現在的東西） */
  move(from, to, id) { const it = id == null ? this.in(from) : this.items.get(id); if (!it || it.at !== from) return { no: 'gone' }; if (Ledger.solo(to) && this.spot.has(to)) return { no: 'full' }; if (Ledger.solo(from)) this.spot.delete(from); it.at = to; it.rev++; if (Ledger.solo(to)) this.spot.set(to, it.id); this.log.push([it.id, from, to]); if (this.log.length > 200) this.log.shift(); return { ok: 1, id: it.id }; }
  /** 用掉（丟垃圾桶、砸碎、吃完） */
  end(id, from) { const it = this.items.get(id); if (!it || (from && it.at !== from)) return { no: 'gone' }; if (Ledger.solo(it.at)) this.spot.delete(it.at); this.items.delete(id); return { ok: 1, id }; }
  /** 搶：by 搶 to 手上的 id。id 是按下去那一刻看到的那件，所以不會搶到後來才拿起的別件 */
  steal(by, to, id) { if (by === to) return { no: 'self' }; if (!this.near(by, to)) return { no: 'far' }; const it = this.items.get(id); if (!it || it.at !== 'h' + to) return { no: 'gone' }; if (this.spot.has('h' + by)) return { no: 'full' }; if (this.clock() - (this.robbed.get(to) ?? -1e12) < this.safe) return { no: 'safe' }; const r = this.move('h' + to, 'h' + by, id); if (r.ok) this.robbed.set(to, this.clock()); return r; }
  pass(by, to, id) { if (by === to) return { no: 'self' }; if (!this.near(by, to)) return { no: 'far' }; return this.move('h' + by, 'h' + to, id); }
  give(by, npc, id) { return this.move('h' + by, 'c' + npc, id); }
  toss(by, id) { return this.move('h' + by, 'air', id); }
  /** 離開的人：手上的東西交給 fn 處理 */
  quit(p) { const it = this.in('h' + p); if (it) this.end(it.id); this.robbed.delete(p); return it; }
  /** 自我檢查：有沒有重複或對不起來；正常回傳 null */
  audit() { for (const [p, i] of this.spot) if (!this.items.has(i) || this.items.get(i).at !== p) return p; const seen = new Set(); for (const it of this.items.values()) if (Ledger.solo(it.at)) { if (seen.has(it.at) || this.spot.get(it.at) !== it.id) return it.at; seen.add(it.at); } return null; }
}

/* ================= 快照格式（二進位） ================= */
class W { constructor(n) { this.v = new DataView(new ArrayBuffer(n)); this.i = 0; } u8(x) { this.v.setUint8(this.i, x); this.i++; } i8(x) { this.v.setInt8(this.i, Math.max(-127, Math.min(127, Math.round(x)))); this.i++; } u16(x) { this.v.setUint16(this.i, x & 65535); this.i += 2; } u32(x) { this.v.setUint32(this.i, x >>> 0); this.i += 4; } mm(x) { this.v.setInt16(this.i, Math.max(-32767, Math.min(32767, Math.round(x * 1000)))); this.i += 2; } k(x) { this.u8(Math.round(Math.max(0, Math.min(1, x)) * 255)); } ang(a) { this.u16(Math.round(a / TAU * 65536)); }
  /** 四元數：省略最大的一項，其餘各 10 位元 */
  q(q) { let m = 0; for (let i = 1; i < 4; i++) if (Math.abs(q[i]) > Math.abs(q[m])) m = i; const s = q[m] < 0 ? -1 : 1; let b = m; for (let i = 0; i < 4; i++) if (i !== m) b = b * 1024 + Math.max(0, Math.min(1023, Math.round((q[i] * s * Math.SQRT2 + 1) * 511.5))); this.u32(b); } done() { return this.v.buffer.slice(0, this.i); } }
class R { constructor(b) { this.v = new DataView(b); this.i = 0; } u8() { return this.v.getUint8(this.i++); } i8() { return this.v.getInt8(this.i++); } u16() { this.i += 2; return this.v.getUint16(this.i - 2); } u32() { this.i += 4; return this.v.getUint32(this.i - 4); } mm() { this.i += 2; return this.v.getInt16(this.i - 2) / 1000; } k() { return this.u8() / 255; } ang() { const a = this.u16() / 65536 * TAU; return a > Math.PI ? a - TAU : a; } q() { let b = this.u32(); const o = [0, 0, 0, 0], m = b >>> 30; b &= 0x3fffffff; let s = 0; for (let i = 3; i >= 0; i--) if (i !== m) { o[i] = ((b & 1023) / 511.5 - 1) / Math.SQRT2; b >>>= 10; s += o[i] * o[i]; } o[m] = Math.sqrt(Math.max(0, 1 - s)); return o; } }
const TAU = Math.PI * 2, HAND = { p: [0, -.3, -.4], q: [0, 0, 0, 1], pose: 0 };
/** 一位玩家的身體：x,z,yaw,pitch、兩手（身體座標的 p、q、手勢編號）、手上那件的 id、彎曲、蓄力、flags 位元 */
const body = (w, b) => { w.mm(b.x); w.mm(b.z); w.ang(b.yaw); w.i8(b.pitch * 80); for (const h of [b.R || HAND, b.L || HAND]) { for (const c of h.p) w.mm(c); w.q(h.q); w.u8(h.pose); } w.u16(b.item || 0); w.i8((b.bx || 0) * 700); w.i8((b.bz || 0) * 700); w.k(b.charge || 0); w.u8(b.flags || 0); };
const unbody = r => { const h = () => ({ p: [r.mm(), r.mm(), r.mm()], q: r.q(), pose: r.u8() }), o = { x: r.mm(), z: r.mm(), yaw: r.ang(), pitch: r.i8() / 80 }; o.R = h(); o.L = h(); o.item = r.u16(); o.bx = r.i8() / 700; o.bz = r.i8() / 700; o.charge = r.k(); o.flags = r.u8(); return o; };
/** 訪客 → 房主：序號、最後套用的擊退編號、身體 */
export function packInput(o) { const w = new W(64); w.u8(1); w.u16(o.seq); w.u8(o.hit || 0); body(w, o); return w.done(); }
/** 長度、類型、範圍不對就回傳 null */
export function unpackInput(b) { if (!(b instanceof ArrayBuffer) || b.byteLength !== 39) return null; const r = new R(b); if (r.u8() !== 1) return null; const o = { seq: r.u16(), hit: r.u8() }; Object.assign(o, unbody(r)); return Math.abs(o.x) <= 11 && Math.abs(o.z) <= 13 && Math.abs(o.pitch) <= 1.6 && [...o.R.p, ...o.L.p].every(c => Math.abs(c) <= 2) && o.R.pose < 16 && o.L.pose < 16 ? o : null; }
/** 房主 → 訪客。o：{t 房主遊戲時間毫秒, seq, players:[{id,ack,...身體}], guests:[{id,state,x,z,y,yaw,speed,age,look,eaten}], gear:[最多 8 個 0～1 的機器數值], props:[{i,p,q}] 正在動的家具} */
export function packState(o) {
  const w = new W(1400); w.u8(2); w.u16(o.seq); w.u32(o.t); w.u8(o.players.length); for (const p of o.players) { w.u8(p.id); w.u16(p.ack || 0); body(w, p); }
  w.u8(o.guests.length); for (const c of o.guests) { w.u8(c.id); w.u8(c.state); w.mm(c.x); w.mm(c.z); w.i8((c.y || 0) * 100); w.u8(Math.round(c.yaw / TAU * 256) & 255); w.k((c.speed || 0) / 3); w.u16(Math.min(65535, Math.round((c.age || 0) * 100))); w.u8(c.look || 0); w.k(c.eaten || 0); }
  w.u8(o.gear.length); for (const g of o.gear) w.k(g); w.u8(o.props.length); for (const p of o.props) { w.u8(p.i); for (const c of p.p) w.mm(c); w.q(p.q); } return w.done();
}
export function unpackState(b) {
  try { const r = new R(b); if (r.u8() !== 2) return null; const o = { seq: r.u16(), t: r.u32(), players: [], guests: [], gear: [], props: [] }, n = m => { const c = r.u8(); if (c > m) throw 0; return c; }; for (let i = n(6); i > 0; i--) { const id = r.u8(), ack = r.u16(); o.players.push({ id, ack, ...unbody(r) }); }
    for (let i = n(16); i > 0; i--) o.guests.push({ id: r.u8(), state: r.u8(), x: r.mm(), z: r.mm(), y: r.i8() / 100, yaw: r.u8() / 256 * TAU, speed: r.k() * 3, age: r.u16() / 100, look: r.u8(), eaten: r.k() }); for (let i = n(8); i > 0; i--) o.gear.push(r.k()); for (let i = n(32); i > 0; i--) o.props.push({ i: r.u8(), p: [r.mm(), r.mm(), r.mm()], q: r.q() }); return o; } catch { return null; }
}
/** 快照的播放時間軸：晚一點點播放，把網路的忽快忽慢吃掉。push 收到的快照，at(現在) 回傳 {a,b,k}：畫面＝a 往 b 走 k；晚到時 k 會稍微超過 1（最多往前推 80 毫秒），b 是 null 代表只有一筆 */
export class Timeline {
  constructor({ delay = 140, min = 80, max = 350 } = {}) { Object.assign(this, { l: [], off: null, gap: 50, delay, min, max, late: 0, play: -1e15 }); }
  push(s, recv) { const o = recv - s.t; if (this.off == null) this.off = o; else this.off += o < this.off ? (o - this.off) * .5 : Math.min(.4, (o - this.off) * .01); const e = o - this.off; this.late = Math.max(e, this.late * .985); this.delay += (Math.max(this.min, Math.min(this.max, this.gap * 1.5 + this.late * 1.1)) - this.delay) * .08; { const e = this.l[this.l.length - 1], g = e ? s.t - e.t : 0; if (g > 5 && g < 250) this.gap += (g - this.gap) * .05; } let i = this.l.length; while (i && this.l[i - 1].t > s.t) i--; if (i && this.l[i - 1].t === s.t) return; if (s.t < this.play - 1000) return; this.l.splice(i, 0, s); if (this.l.length > 40) this.l.shift(); }
  at(t) { if (!this.l.length) return null; this.play = Math.max(this.play, t - this.off - this.delay); const p = this.play, L = this.l; while (L.length > 2 && L[1].t <= p) L.shift(); if (L.length < 2 || p <= L[0].t) return { a: L[0], b: null, k: 0, t: p }; return { a: L[0], b: L[1], k: (Math.min(p, L[1].t + 80) - L[0].t) / (L[1].t - L[0].t), t: p }; }
}
