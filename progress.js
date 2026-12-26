// 進度：解鎖門檻、售價、存檔（不依賴 3D，數值都在這裡調）
/* ---------- 解鎖（看收銀機總額，到了就開，不扣錢） ---------- */
export const LOCKS = {
  soft: { name: '霜淇淋機', at: 10 }, choc: { name: '巧克力口味', at: 10 }, straw: { name: '草莓口味', at: 10 },
  tops: { name: '配料', at: 50 }, shake: { name: '奶昔機', at: 100 }, left: { name: '自助貨架', at: 1000 }, ice: { name: '刨冰店', at: 2000 },
};
/* ---------- 售價倍率：[收銀機總額到多少, 倍率]；全部解鎖後是原價（一球 85 元） ---------- */
export const RATE = [[0, 5 / 85], [10, .08], [50, .13], [100, .3], [300, .5], [1000, .75], [2000, 1]];
export const rate = total => RATE.reduce((r, [at, k]) => total >= at ? k : r, RATE[0][1]);
/** 原價換成目前的價錢：取到 5 元，最少 5 元 */
export const charge = (full, total) => full > 0 ? Math.max(5, Math.round(full * rate(total) / 5) * 5) : 0;

/* ---------- 存檔 ---------- */
const KEY = 'iceSave', VER = 1, MAX = 1e9;
/** 讀存檔；沒有、壞掉、版本不合、不能存取時都回傳 null，當成新遊戲 */
export function load() { try { const o = JSON.parse(localStorage.getItem(KEY)); return o && o.v === VER && Number.isFinite(o.cash) && o.cash >= 0 && o.cash <= MAX ? { cash: Math.floor(o.cash), tut: o.tut === true || o.cash > 0, ...(Array.isArray(o.shelf) && { shelf: o.shelf }), ...(Array.isArray(o.furn) && { furn: o.furn }) } : null; } catch { return null; } }
/** 解鎖由總額推算，open 只是方便查看 */
let frozen = false;
/** 到別人的店幫忙時：自己的存檔完全不寫、不刪 */
export const freeze = v => { frozen = v; };
/** shelf：貨架上的東西、furn：動過的桌椅；空的就不寫，舊存檔沒有這一欄也能讀 */
export function save(cash, tut, shelf = [], furn = []) { if (frozen) return false; try { localStorage.setItem(KEY, JSON.stringify({ v: VER, cash, tut: !!tut, open: Object.keys(LOCKS).filter(k => cash >= LOCKS[k].at), ...(shelf.length && { shelf }), ...(furn.length && { furn }) })); return true; } catch { return false; } }
export function wipe() { if (frozen) return; try { localStorage.removeItem(KEY); } catch { } }
