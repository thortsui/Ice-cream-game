// 進度：解鎖門檻、售價、存檔（不依賴 3D，數值都在這裡調）
/* ---------- 解鎖（看收銀機總額，到了就開，不扣錢） ---------- */
/** 每種配料各自開放。tops 就是第一種配料（彩虹米），ice 是刨冰店和第一種刨冰配料（紅豆），其他用配料自己的代號；照金額由小到大排，動畫照這個順序播 */
const FIRST = { rainbow: 'tops', redbean: 'ice' }; export const lockOf = k => FIRST[k] || k;
export const LOCKS = {
  soft: { name: '霜淇淋機', at: 10 }, choc: { name: '巧克力口味', at: 10 }, straw: { name: '草莓口味', at: 10 },
  tops: { name: '彩虹米', at: 50 }, shake: { name: '奶昔機', at: 100 }, sugar: { name: '脆片', at: 200 }, choco: { name: '巧克力豆', at: 400 }, jam: { name: '草莓果醬', at: 700 }, left: { name: '自助貨架', at: 1000 }, cookie: { name: '餅乾碎', at: 1000 }, nut: { name: '堅果碎', at: 1400 }, marsh: { name: '棉花糖', at: 1800 },
  ice: { name: '刨冰店', at: 2000 }, taro: { name: '芋頭', at: 2250 }, boba: { name: '粉圓', at: 2500 }, mungbean: { name: '綠豆', at: 2800 }, grassjelly: { name: '仙草', at: 3100 }, nata: { name: '椰果', at: 3400 }, longan: { name: '桂圓', at: 3700 }, tangyuan: { name: '湯圓', at: 4000 },
};
/* ---------- 售價倍率：[收銀機總額到多少, 倍率]；全部解鎖後是原價（一球 85 元） ---------- */
export const RATE = [[0, 5 / 85], [10, .08], [50, .13], [100, .3], [300, .5], [1000, .75], [2000, 1]];
export const rate = total => RATE.reduce((r, [at, k]) => total >= at ? k : r, RATE[0][1]);
/** 原價換成目前的價錢：取到 5 元，最少 5 元 */
export const charge = (full, total) => full > 0 ? Math.max(5, Math.round(full * rate(total) / 5) * 5) : 0;

/* ---------- 存檔（完整說明在 docs/存檔檢查.md） ----------
   存兩份：localStorage 的 iceSave（當場寫、當場讀回確認）和 IndexedDB（另外寫，擋住前一份被清空或寫壞）。
   gen：按幾次「確定重新開始」；n：第幾次存。先比 gen 再比 n 就知道哪一份比較新，不看金額大小。
   總額只會變多：存的是「目前最新那份＋這一頁新賺的」，所以舊頁面、讀到一半的頁面都蓋不掉已有的錢。 */
const KEY = 'iceSave', BAD = 'iceBad', VER = 1, KEEP = 4; export const MAX = 1e9, /** 別人店裡一筆入帳的上限；更大的由房主拆成好幾筆 */ ONE = 1e5;
const whole = v => Number.isInteger(v) && v >= 0, valid = v => whole(v) && v <= MAX;
let cur = null, /* 這一頁知道的最新一份 */ first = null, /* 開店時讀到的那一份 */ base = 0, /* 這一頁的總額已經存到多少 */ gen = 0, last = 0, adopted = false, shared = false, /* 有別的頁面也在存：貨架、桌椅以它的為準 */ frozen = false, wiped = false, broken = false, spoiled = '';
/** 出事時通知畫面：full＝存不進去、value＝金額不對、old＝別的視窗重新開始了、found＝晚一點才讀到備份 */
export const watch = { on: null }; const tell = k => { if (watch.on) watch.on(k); };
/** 存檔文字 → 一份紀錄；壞掉、版本不合、金額不對都是 null。舊版沒有 gen、n */
function parse(raw) {
  try {
    const o = JSON.parse(raw); if (!o || o.v !== VER || !Number.isFinite(o.cash) || o.cash < 0 || o.cash > MAX) return null;
    return { cash: Math.floor(o.cash), tut: o.tut === true || o.cash > 0, gen: whole(o.gen) ? o.gen : 0, n: whole(o.n) ? o.n : 0, old: !whole(o.n), fresh: o.fresh === 1, in: Array.isArray(o.in) ? o.in.filter(e => Array.isArray(e) && typeof e[0] === 'string' && whole(e[1])).slice(-KEEP) : [], shelf: Array.isArray(o.shelf) ? o.shelf : null, furn: Array.isArray(o.furn) ? o.furn : null };
  } catch { return null; }
}
/** in：在別人店裡收到第幾筆（房間代號 → 編號），和金額同一次寫，所以重送、還原都不會多加或漏加；open 只是方便查看 */
const text = r => JSON.stringify({ v: VER, cash: r.cash, tut: r.tut, open: Object.keys(LOCKS).filter(k => r.cash >= LOCKS[k].at), gen: r.gen, n: r.n, ...(r.fresh && { fresh: 1 }), ...(r.in.length && { in: r.in }), ...(r.shelf && r.shelf.length && { shelf: r.shelf }), ...(r.furn && r.furn.length && { furn: r.furn }) });
/** 比較新的那一份。舊版程式寫的沒有編號：錢沒有比較少才算新的（舊版會在載入途中寫成 $0） */
function newer(a, b) {
  if (!a || !b) return a || b; if (a.old !== b.old) { const o = a.old ? a : b, m = a.old ? b : a; return o.cash > m.cash || o.cash === m.cash && !m.fresh && o.tut && !m.tut ? { ...o, gen: m.gen, n: m.n + 1 } : m; }
  return b.gen > a.gen || b.gen === a.gen && b.n > a.n ? b : a;
}
const raw = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
/** 現在最新的一份：別的頁面可能剛寫過，所以每次都重讀 */
const now = () => newer(parse(raw()), cur);
/** 讀不懂的原文另外留著（最多 3 份），留好了才可以蓋掉 */
function setAside() {
  const s = raw(); if (s == null || parse(s)) return true; spoiled = s;
  try { let l = []; try { l = JSON.parse(localStorage.getItem(BAD)) || []; } catch { } if (!Array.isArray(l)) l = []; if (!l.includes(s)) localStorage.setItem(BAD, JSON.stringify([...l, s].slice(-3))); return true; } catch { return false; }
}
/** 寫兩份。第一份寫完馬上讀回來比對；回傳第一份成不成功 */
function put(r) {
  const s = text(r); cur = parse(s); let ok = false; if (setAside()) try { localStorage.setItem(KEY, s); ok = localStorage.getItem(KEY) === s; } catch { }
  const b = backup(s); b.then(k => { const bad = !ok && !k; if (bad) tell('full'); broken = bad; }); return ok;
}

/* ---------- 第二份：IndexedDB ---------- */
let db = null, opening = null, tail = Promise.resolve(true);
const connect = () => opening ||= new Promise(r => { try { const q = indexedDB.open('iceSave', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onsuccess = () => { db = q.result; db.onclose = () => { db = opening = null; }; db.onversionchange = () => { db.close(); db = opening = null; }; r(true); }; q.onerror = q.onblocked = () => { opening = null; r(false); }; } catch { opening = null; r(false); } });
/** 同一個交易裡先比新舊再寫，所以別的頁面剛寫的新紀錄不會被蓋掉。strict：真的寫進儲存空間才算完成 */
function swap(s) {
  return new Promise(r => { let t; try { t = db.transaction('s', 'readwrite', { durability: 'strict' }); } catch { db = opening = null; r(null); return; } const S = t.objectStore('s'), q = S.get('save'); q.onsuccess = () => { const a = parse(s), b = parse(q.result); if (newer(a, b) === a) S.put(s, 'save'); }; t.oncomplete = () => r(true); t.onerror = t.onabort = () => r(false); });
}
function backup(s) { if (typeof indexedDB === 'undefined') return tail = Promise.resolve(false); const again = () => connect().then(k => k ? swap(s) : false).then(k => !!k), p = db ? swap(s).then(k => k === null ? again() : k) : again(); /* 已經連上就當場送出，關掉頁面前也來得及；背景太久會斷線，重連一次 */ return tail = p; }
const peek = () => connect().then(k => k && new Promise(r => { try { const q = db.transaction('s').objectStore('s').get('save'); q.onsuccess = () => r(parse(q.result)); q.onerror = () => r(null); } catch { r(null); } })).then(v => v || null);
const cap = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms, undefined))]);
/** 兩份都寫完了（最多等 3 秒） */
export const settled = () => cap(tail, 3000);
/** 開店前先讀備份；和下載模型同時進行。太久沒回應就先開店，晚到再補（late） */
let reading = null, spare; export const ready = (ms = 6000) => reading ||= (async () => { if (typeof indexedDB === 'undefined') { spare = null; return; } const p = peek(); spare = await cap(p, ms); if (spare === undefined) p.then(late); })();
function late(b) {
  if (!b) return; if (wiped) { gen = Math.max(gen, b.gen + 1); if (cur) put({ ...cur, gen, n: cur.n + 1 }); return; } if (newer(now(), b) !== b) return;
  const more = (cur ? cur.cash : 0) - (first ? first.cash : 0); shared = true; gen = b.gen; put({ ...b, cash: Math.min(MAX, b.cash + Math.max(0, more)), n: b.n + 1 }); tell('found');
}

/* ---------- 給遊戲用的 ---------- */
const shape = r => r && !r.fresh ? { cash: r.cash, tut: r.tut, ...(r.shelf && { shelf: r.shelf }), ...(r.furn && { furn: r.furn }) } : null;
/** 讀存檔（不會改變任何東西）；沒有存檔回傳 null，當成新遊戲 */
export const load = () => shape(now());
/** 開店：決定用哪一份，兩份補成一樣。在這之前 save() 一律不寫。note 說明有沒有狀況：back＝用備份還原、bad＝讀不懂也沒有備份、lost＝玩過卻找不到紀錄 */
export function adopt() {
  const s = raw(), a = parse(s); setAside(); const r = newer(a, newer(spare || null, cur)); let note = ''; if (r && !r.fresh && !a) note = 'back'; else if (!r && s != null) note = 'bad'; else if (!r) try { const g = JSON.parse(localStorage.getItem('iceGuide')); if (g && Array.isArray(g.done) && g.done.length) note = 'lost'; } catch { }
  cur = first = r; base = r ? r.cash : 0; gen = r ? r.gen : 0; if (r && (r !== a || !spare || spare.n !== r.n || spare.gen !== r.gen)) put({ ...r, n: r.n + (r.old ? 1 : 0) }); last = cur ? cur.n : 0; shared = false; adopted = true; return { save: shape(cur), note };
}
/** 到別人的店幫忙時：一般的存檔和刪除都停用，只有 credit() 能把賺到的錢加進去 */
export const freeze = v => { frozen = v; };
/** 存檔。shelf：貨架上的東西、furn：動過的桌椅。回傳 false＝沒有寫 */
export function save(cash, tut, shelf = [], furn = []) {
  if (frozen || !adopted) return false; if (!valid(cash)) { tell('value'); return false; } const D = now(); if (D && D.gen !== gen) { tell('old'); return false; } if (D && D.n !== last) shared = true;
  const r = { cash: Math.min(MAX, (D ? D.cash : 0) + Math.max(0, cash - base)), tut: !!tut || !!(D && D.tut), gen, n: (D ? D.n : 0) + 1, in: D ? D.in : [], shelf: shared && D ? D.shelf : shelf, furn: shared && D ? D.furn : furn }; base = Math.max(base, cash);
  if (D && !D.fresh && !broken && text({ ...r, n: D.n }) === raw()) { last = D.n; return true; } /* 沒有變就不用再寫 */ last = r.n; return put(r);
}
/** 這個房間已經收到第幾筆 */
const upto = (D, room) => { const e = D && D.in.find(e => e[0] === room); return e ? e[1] : 0; }; export const got = room => upto(now(), room);
/** 在別人店裡賺的錢：l＝[[編號, 金額]…]。編號收過的跳過、金額不合理的不收；加在存檔目前的總額上並立刻存。mem＝還沒有存檔時用的總額 */
export function credit(room, l, mem) {
  const D = now(), had = D ? D.cash : valid(mem) ? mem : 0, n0 = upto(D, room); let n = n0, v = 0; if (Array.isArray(l)) for (const e of l) { if (!Array.isArray(e) || !Number.isInteger(e[0]) || e[0] <= n || e[0] > 1e9) continue; n = e[0]; if (Number.isInteger(e[1]) && e[1] > 0 && e[1] <= ONE) v += e[1]; }
  if (n === n0) return { cash: had, v: 0, n }; const cash = Math.min(MAX, had + v); put({ cash, tut: v > 0 || !!(D && D.tut), gen: D ? D.gen : gen, n: (D ? D.n : 0) + 1, in: [...(D ? D.in : []).filter(e => e[0] !== room), [room, n]].slice(-KEEP), shelf: D && D.shelf, furn: D && D.furn }); /* 自己店裡的貨架、桌椅原樣留著 */ base = cash; last = cur.n; return { cash, v, n };
}
/** 這支手機的隨機代號：只用來避免同一個人被算兩次，不含任何個人資料 */
let mine = 0; export function phone() { if (mine) return mine; try { mine = +localStorage.getItem('iceMe') || 0; } catch { } if (!Number.isInteger(mine) || mine < 1 || mine > 4294967295) { mine = 1 + Math.floor(Math.random() * 4294967294); try { localStorage.setItem('iceMe', mine); } catch { } } return mine; }
/** 「確定重新開始」：兩份都換成新一代的空紀錄。不是單純刪掉，不然會被另一份舊的救回來 */
export function wipe() { if (frozen) return; const D = now(); gen = Math.max(D ? D.gen : 0, gen) + 1; first = null; base = last = 0; shared = false; wiped = true; put({ cash: 0, tut: false, gen, n: 0, fresh: true, in: [], shelf: null, furn: null }); spoiled = ''; try { localStorage.removeItem(BAD); } catch { } }
/** 別的頁面存過更新的紀錄了（從瀏覽紀錄回到舊畫面時用） */
export const stale = () => { const D = now(); return !!D && adopted && (D.gen !== gen || D.n !== last); };
/** 目前存得進去嗎 */
export const healthy = () => !broken;
/** 請瀏覽器不要自動清掉（不一定答應） */
export const persist = () => { try { const s = navigator.storage; if (s && s.persist) s.persist().catch(() => { }); } catch { } };
