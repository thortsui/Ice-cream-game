// 存檔的邏輯模型（不開瀏覽器）：node tests/savemodel.mjs [局數] [種子]（一次最多約 5000 局，再多記憶體不夠，請換種子分次跑）
// 假的 localStorage 和 IndexedDB，隨機：存錢、別人店裡入帳、開第二頁、重新開始、任何時刻當機、其中一份被清空或寫壞、空間滿。每次重開都對帳
const N = +process.argv[2] || 3000; let seed = +process.argv[3] || 5; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, pick = l => l[Math.floor(R() * l.length)], tick = () => new Promise(r => setImmediate(r));
let ls, idb, full = false, idbDown = false, live = 0; const Q = []; // Q：還沒真的寫進去的交易
globalThis.localStorage = { getItem: k => ls[k] ?? null, setItem(k, v) { if (full) throw new Error('quota'); ls[k] = String(v); }, removeItem: k => { delete ls[k]; } };
globalThis.indexedDB = { open() { const q = {}; Q.push({ tab: live, f: () => { if (idbDown) return q.onerror && q.onerror(); q.result = { transaction(_, m) { const t = {}, puts = [], gets = [], S = { get(k) { const g = {}; gets.push([k, g]); return g; }, put(v, k) { puts.push([k, v]); } }; t.objectStore = () => S; Q.push({ tab: live, f: () => { if (idbDown) return t.onerror && t.onerror(); for (const [k, g] of gets) { g.result = idb[k]; g.onsuccess && g.onsuccess(); } for (const [k, v] of puts) idb[k] = v; t.oncomplete && t.oncomplete(); } }); return t; } }; q.onsuccess(); } }); return q; } };
/** 讓背景的寫入往前走：n 步，或全部做完 */
async function run(n = 1e9) { for (; n > 0; n--) { await tick(); const e = Q.shift(); if (!e) { await tick(); if (!Q.length) return; continue; } if (!e.dead) e.f(); } }
const js = v => { try { return JSON.parse(v) || {}; } catch { return {}; } };
let T = 0, bad = [], count = { 開店: 0, 當機: 0, 存錢: 0, 入帳: 0, 重新開始: 0, 損壞還原: 0, 兩頁: 0 };
const boot = async () => { const id = ++T; live = id; const P = await import('../progress.js?m=' + id), t = { id, P, cash: 0, say: [] }; P.watch.on = k => t.say.push(k); const r = P.ready(); await run(); await r; const { save, note } = P.adopt(); t.cash = save ? save.cash : 0; t.note = note; count.開店++; return t; };
for (let g = 0; g < N && bad.length < 5; g++) {
  ls = {}; idb = {}; Q.length = 0; full = idbDown = false; let want = 0, room = 'R' + g, no = 0, log = []; if (R() < .3) { want = Math.floor(R() * 9000); ls.iceSave = JSON.stringify({ v: 1, cash: want, tut: true, open: [], ...(R() < .5 && { shelf: [[0, { k: 's' }]] }) }); log.push('舊存檔' + want); }
  let tabs = [await boot()]; const chk = (t, w) => { if (t.cash !== want) { bad.push({ g, w, 應該: want, 讀到: t.cash, log: log.slice(-14), ls: ls.iceSave, idb: idb.save }); return false; } return true; }; if (!chk(tabs[0], '第一次開')) continue;
  for (let i = 0; i < 24; i++) {
    const t = pick(tabs), x = R(); live = t.id;
    if (x < .36) { const v = 5 * Math.ceil(R() * 100); if (t.old) continue; t.cash += v; t.say.length = 0; const ok = t.P.save(t.cash, true, [], []); if (t.say.includes('old')) { t.old = true; log.push('舊頁不收'); continue; } want += v; count.存錢++; log.push(`頁${t.id}+${v}=${ok}`); }
    else if (x < .42) { t.old || t.P.save(t.cash, true); log.push('沒變也存'); } /* 切背景 */
    else if (x < .46) { for (const c of [NaN, undefined, -5, 1.5, null, Infinity, '9']) t.P.save(c, true); log.push('壞金額'); }
    else if (x < .56) { if (tabs.length > 1 || t.old) continue; const v = 5 * Math.ceil(R() * 50), l = [[++no, v]]; if (no > 1 && R() < .3) l.unshift([no - 1, 777]); const r = t.P.credit(room, l, 0); if (R() < .5) t.P.credit(room, l, 0); t.cash = r.cash; want += v; count.入帳++; log.push('入帳' + v); }
    else if (x < .62 && tabs.length < 2) { await run(); tabs.push(await boot()); count.兩頁++; log.push('開第二頁'); if (!chk(tabs.at(-1), '第二頁')) break; }
    else if (x < .66) { if (t.old) continue; t.P.wipe(); t.cash = 0; want = 0; no = 0; room += 'x'; count.重新開始++; log.push('重新開始'); }
    else if (x < .78) { await run(Math.floor(R() * 4)); }
    else { // 當機或關掉：還沒寫完的交易隨機做完或消失。之後可能壞掉一份，再重開
      const cut = R(); for (const e of Q) if (R() < cut) e.dead = true; await run(); let hurt = ''; const A = js(ls.iceSave), B = js(idb.save), synced = B.n != null && A.n === B.n && A.gen === B.gen; count.當機++;
      if (R() < .3) { if (synced && R() < .6) { hurt = pick(['清空', '亂碼', 'NaN', '截斷', '新版本']); if (hurt === '清空') delete ls.iceSave; else ls.iceSave = { 亂碼: '%%', NaN: '{"v":1,"cash":null,"tut":true}', 截斷: ls.iceSave.slice(0, 12), 新版本: '{"v":9,"cash":5}' }[hurt]; } else { hurt = '備份' + pick(['清空', '亂碼']); if (hurt === '備份清空') idb = {}; else idb.save = '??'; } if (R() < .25) { /* 讀取途中又關掉 */ const id = ++T; live = id; const P = await import('../progress.js?m=' + id); P.ready(); P.save(0, true); await run(1); P.save(0, true); for (const e of Q) e.dead = true; await run(); hurt += '＋載入中離開'; } }
      log.push('當機' + hurt); tabs = [await boot()]; if (hurt && !hurt.startsWith('備份') && want) { count.損壞還原++; if (tabs[0].note !== 'back') { bad.push({ g, w: '沒說用備份還原', note: tabs[0].note, hurt }); break; } } if (!chk(tabs[0], '重開')) break; if (hurt && hurt !== '清空' && !hurt.startsWith('備份') && !hurt.startsWith('清空') && !(ls.iceBad || '').length) { bad.push({ g, w: '原文沒留', hurt }); break; }
    }
  }
}
const ok = (n, v, x = '') => { console.log(v ? '通過' : '失敗', n, v ? '' : JSON.stringify(x, null, 1)); if (!v) process.exitCode = 1; }; ok(`${N} 局隨機當機、損壞、兩頁、重新開始：一毛不差`, !bad.length, bad.slice(0, 2)); console.log(JSON.stringify(count));
/* ---- 指定情況 ---- */
const world = (s, b) => { ls = s ? { iceSave: s } : {}; idb = b ? { save: b } : {}; Q.length = 0; full = idbDown = false; }, J = (cash, o = {}) => JSON.stringify({ v: 1, cash, tut: true, open: [], ...o });
let t; world(J(0), J(5000, { gen: 0, n: 40 })); t = await boot(); ok('舊版寫的 $0 蓋不掉備份', t.cash === 5000, t); world(J(6000), J(5000, { gen: 0, n: 40 })); t = await boot(); ok('舊版寫的錢比較多：用它', t.cash === 6000, t);
world(J(10, { gen: 1, n: 1 }), J(5000, { gen: 0, n: 400 })); t = await boot(); await run(); ok('重新開始後，舊備份不會救回來（不是取金額大的）', t.cash === 10 && JSON.parse(idb.save).cash === 10, t); world(J(700, { gen: 0, n: 3 }), J(300, { gen: 0, n: 9 })); t = await boot(); ok('比編號，不比金額', t.cash === 300);
world(J(90, { gen: 0, n: 5, in: [['Z', 4]] }), J(120, { gen: 0, n: 6, in: [['Z', 6]] })); t = await boot(); ok('還原時入帳編號跟著金額：不重複、不漏', t.P.got('Z') === 6 && t.P.credit('Z', [[5, 10], [6, 20], [7, 5]], 0).cash === 125);
world(null, null); full = true; t = await boot(); t.P.save(50, true); await run(); await tick(); ok('主要的存不進去：備份照樣存，不吵人', t.say.length === 0 && JSON.parse(idb.save).cash === 50 && t.P.healthy(), t.say); full = false; t = await boot(); ok('重開還在', t.cash === 50);
world(null, null); full = idbDown = true; t = await boot(); t.P.save(50, true); await run(); await tick(); ok('兩份都存不進去：通知畫面', t.say.includes('full') && !t.P.healthy(), t.say); full = idbDown = false; t.P.save(60, true); await run(); await tick(); ok('空間恢復後補存', JSON.parse(ls.iceSave).cash === 60 && t.P.healthy());
world(J(800, { gen: 0, n: 2 }), null); idbDown = true; t = await boot(); ok('沒有備份可用也照常', t.cash === 800); world('壞掉', null); t = await boot(); await run(); ok('兩份都沒有：說明讀不出來，原文留著', t.note === 'bad' && t.cash === 0 && ls.iceBad.includes('壞掉')); t.P.save(5, true); ok('之後存新的，原文還在', JSON.parse(ls.iceSave).cash === 5 && ls.iceBad.includes('壞掉')); t.P.wipe(); await run(); ok('確定重新開始：原文、兩份都清掉', !ls.iceBad && JSON.parse(ls.iceSave).cash === 0 && JSON.parse(idb.save).cash === 0 && t.P.load() === null);
world(null, null); ls.iceGuide = '{"v":1,"done":["cone"]}'; t = await boot(); ok('玩過卻沒有紀錄：說得出來', t.note === 'lost'); process.exit();
