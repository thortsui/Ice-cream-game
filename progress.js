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

/* ---------- 存檔 ---------- */
const KEY = 'iceSave', VER = 1; export const MAX = 1e9, /** 別人店裡一筆入帳的上限；更大的由房主拆成好幾筆 */ ONE = 1e5;
/** 在別人店裡賺的錢收到第幾筆：房間代號 → 編號。和金額寫在同一次存檔裡，所以重送也不會加兩次 */
const seen = new Map(), KEEP = 4;
/** 讀存檔；沒有、壞掉、版本不合、不能存取時都回傳 null，當成新遊戲 */
export function load() { try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && o.v === VER && Array.isArray(o.in)) for (const e of o.in) if (Array.isArray(e) && typeof e[0] === 'string' && Number.isInteger(e[1]) && e[1] > (seen.get(e[0]) || 0)) seen.set(e[0], e[1]); return o && o.v === VER && Number.isFinite(o.cash) && o.cash >= 0 && o.cash <= MAX ? { cash: Math.floor(o.cash), tut: o.tut === true || o.cash > 0, ...(Array.isArray(o.shelf) && { shelf: o.shelf }), ...(Array.isArray(o.furn) && { furn: o.furn }) } : null; } catch { return null; } }
/** 解鎖由總額推算，open 只是方便查看 */
let frozen = false;
/** 到別人的店幫忙時：一般的存檔和刪除都停用，只有 credit() 能把賺到的錢加進去 */
export const freeze = v => { frozen = v; };
/** shelf：貨架上的東西、furn：動過的桌椅；空的就不寫，舊存檔沒有這一欄也能讀 */
function write(cash, tut, shelf, furn) { const l = [...seen].slice(-KEEP); try { localStorage.setItem(KEY, JSON.stringify({ v: VER, cash, tut: !!tut, open: Object.keys(LOCKS).filter(k => cash >= LOCKS[k].at), ...(l.length ? { in: l } : {}), ...(shelf && shelf.length && { shelf }), ...(furn && furn.length && { furn }) })); return true; } catch { return false; } }
export function save(cash, tut, shelf = [], furn = []) { return frozen ? false : write(cash, tut, shelf, furn); }
/** 這個房間已經收到第幾筆（先 load 過才準） */
export const got = room => seen.get(room) || 0;
/** 在別人店裡賺的錢：l＝[[編號, 金額]…]。編號收過的跳過、金額不合理的不收；加在存檔目前的總額上並立刻存。mem＝不能存檔時用的總額 */
export function credit(room, l, mem) {
  const s = load(), had = s ? s.cash : mem; let n = got(room), v = 0; if (Array.isArray(l)) for (const e of l) { if (!Array.isArray(e) || !Number.isInteger(e[0]) || e[0] <= n || e[0] > 1e9) continue; n = e[0]; if (Number.isInteger(e[1]) && e[1] > 0 && e[1] <= ONE) v += e[1]; }
  if (n === got(room)) return { cash: had, v: 0, n }; seen.delete(room); seen.set(room, n); const cash = Math.min(MAX, had + v); write(cash, v > 0 || !!(s && s.tut), s && s.shelf, s && s.furn); /* 自己店裡的貨架、桌椅原樣留著 */ return { cash, v, n };
}
/** 這支手機的隨機代號：只用來避免同一個人被算兩次，不含任何個人資料 */
let mine = 0; export function phone() { if (mine) return mine; try { mine = +localStorage.getItem('iceMe') || 0; } catch { } if (!Number.isInteger(mine) || mine < 1 || mine > 4294967295) { mine = 1 + Math.floor(Math.random() * 4294967294); try { localStorage.setItem('iceMe', mine); } catch { } } return mine; }
export function wipe() { if (frozen) return; try { localStorage.removeItem(KEY); } catch { } }
