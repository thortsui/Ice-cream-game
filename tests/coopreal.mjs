// node tests/coopreal.mjs peer　真的 PeerJS 公共服務（只送遊戲資料）；node tests/coopreal.mjs minute　房主消失 60 秒
import { team, ok } from './team.mjs';
const mode = process.argv[2] || 'peer', w = ms => new Promise(r => setTimeout(r, ms)), T = await team(mode === 'peer' ? 3 : 2, { real: mode === 'peer', name: mode });
try {
  const t0 = Date.now(), code = await T.up({ all: false, cash: 30 }); const [h, g, k] = T.P; console.log('全部進店', Date.now() - t0, 'ms', code);
  if (mode === 'peer') {
    await g.use('cones'); await g.use('milk', 900); await g.use('machine', 1600); await h.ev(() => __game.spawn({ type: 'cone', items: ['milk', 'soft'] })); await g.wait(() => __game.game.customers.some(c => c.state === 'wait'), null, 15000); await g.give(); await k.wait(() => __game.game.till[0].v > 0, null, 15000); await k.use('tray'); await k.use('register'); await w(800); const st = await Promise.all(T.P.map(q => q.state())); ok('真連線：玩家 2 做冰賣掉，玩家 3 收錢就歸玩家 3', st[0].cash === 30 && st[2].cash > 0 && (await k.saved()) === st[2].cash, st.map(s => s.cash)); ok('三邊一致', !(await T.same()).length); console.log('來回', await g.ev(() => __game.game.co.room.rtt), 'ms，房主上傳', await h.ev(() => { const s = __game.game.co.room.stats; return Math.round(s.bytesOut * 8 / performance.now()) + ' kbps（兩位訪客、開店平均）'; }));
    await g.p.reload(); await g.wait(() => window.__game && __game.game.co && __game.game.co.live, null, 45000); await w(800); ok('真連線：重新整理後接回同一個位置', await g.ev(() => __game.game.co.id) === 2);
  } else {
    await h.ev(() => { __game.game.cash = 91; Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await w(800); ok('暫停時房主的錢先存好', JSON.parse(await h.ev(() => localStorage.getItem('iceSave'))).cash === 91); await w(30000); ok('30 秒：還在等，倒數過半', +(await g.p.locator('#room .num').innerText()) <= 31, await g.p.locator('#room .num').innerText()); await g.wait(() => /房主離開太久/.test(document.getElementById('room').innerText), null, 50000); ok('超過 60 秒：房間結束，說明原因', true, await g.p.locator('#room').innerText()); await g.click('回到開始畫面'); await g.wait(() => window.__game && document.getElementById('load').classList.contains('off') && !document.getElementById('menu').classList.contains('off'), null, 30000); ok('回到開始畫面', true);
  }
} catch (e) { ok('流程跑完', false, String(e.stack || e).slice(0, 600)); }
ok('主控台沒有錯誤', !T.errors.length, T.errors.slice(0, 5)); await T.close();
