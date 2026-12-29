// 觸控漏掉「放開」時不會卡住：搖桿、轉視角、互動、砸。會實際模擬漏訊號。用法：node tests/stuck.mjs
import { start, ok, end } from './play.mjs';
const LOSE = ['pointerup', 'pointercancel', 'lostpointercapture', 'touchend', 'touchcancel'];
/** 模擬手機漏送事件：window.lose 裡的事件在最前面就被吃掉，遊戲收不到 */
const init = () => { window.lose = []; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture', 'touchend', 'touchcancel']) window.addEventListener(n, e => { if (window.lose.includes(n)) e.stopImmediatePropagation(); }, true); };
/** s＝搖桿中心、s2＝搖桿區裡另一點、b＝別的按鈕、v()＝搖桿左右值；down／move／up 是真的觸控 */
async function stuck({ p, s, s2, b, v, down, move, up, ok, ms }) {
  const lose = l => p.evaluate(l => { window.lose = l; }, l), push = async (id, dx) => { await down(id, ...s); await move(id, s[0] + dx / 2, s[1]); await move(id, s[0] + dx, s[1]); await ms(30); }, R = async (n, t) => { const x = await v(); ok(n, t(x), x); }, right = x => x > .3, left = x => x < -.3, zero = x => Math.abs(x) < .01;
  await push(1, 40); await R('推右邊', right); await up(1); await ms(90); await R('放開歸零', zero);
  for (const [n, l] of [['放開訊號全部漏掉', LOSE], ['只漏 pointerup／cancel／lostpointercapture', LOSE.slice(0, 3)]]) {
    await push(1, 40); await lose(l); await up(1); await ms(120); await lose([]); if (l.length === 3) await R(n + '：靠 touchend 自己歸零', zero); await push(2, -40); await R(n + '：再按能往反方向', left); await up(2); await ms(90); await R(n + '：再放開歸零', zero);
  }
  await push(1, 40); await p.evaluate(() => dispatchEvent(new Event('blur'))); await R('視窗失焦歸零', zero); await up(1); await ms(90);
  await push(1, 40); await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await R('切到背景歸零', zero); await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await up(1); await ms(90);
  await push(1, 40); await ms(3000); await R('按住不動 3 秒不會被放開', right); await down(2, ...s2); await ms(120); await R('第二指按在搖桿區，不會搶走', right); await up(2); await ms(120); await R('第二指放開，第一指還在推', right);
  await down(3, ...b); await ms(120); await R('同時按別的地方，搖桿不受影響', right); await up(3); await ms(120); await R('別的地方放開，搖桿還在推', right); await up(1); await ms(90); await R('最後放開歸零', zero);
  await push(1, 40); await down(3, ...b); await lose(LOSE); await up(1); await ms(80); await lose([]); await push(2, -40); await R('另一指按著時漏掉放開，再按也能恢復', left); await up(2); await up(3); await ms(90); await R('全部放開歸零', zero);
}
const g = await start({ seed: 3, init }), { p } = g, ms = t => p.waitForTimeout(t), box = await p.locator('#stick').boundingBox(), s = [box.x + box.width / 2, box.y + box.height / 2], look = [300, 300], act = await g.box('#act'), smash = await g.box('#smash');
await stuck({ p, s, s2: [s[0] + 75, s[1] + 20], b: look, v: () => p.evaluate(() => +(/translate\((-?[\d.]+)px/.exec(document.getElementById('nub').style.transform) || [0, 0])[1] / 20), down: g.down, move: g.move, up: g.up, ok, ms });
const lose = l => p.evaluate(l => { window.lose = l; }, l), miss = async id => { await lose(LOSE); await g.up(id); await ms(80); await lose([]); }, st = () => g.ev(() => { const q = __game.game; return { held: !!q.held, charge: q.charge, hold: !!q.hold, yaw: q.yaw, fly: q.flying.length + q.loose.length, act: document.getElementById('act').classList.contains('down'), smash: document.getElementById('smash').classList.contains('down') }; });
// 轉視角
await g.down(1, ...look); await g.move(1, look[0] - 40, look[1]); await g.fast(.3); await miss(1); let a = await st(); await g.down(2, ...look); await g.move(2, look[0] - 50, look[1]); await g.move(2, look[0] - 90, look[1]); await g.fast(.3); let b = await st(); await g.up(2); ok('轉視角：漏掉放開後再拖還會轉', Math.abs(b.yaw - a.yaw) > .05, [a.yaw, b.yaw]);
// 互動：拿甜筒；漏掉放開後，下一次按下和放開都正常
await g.down(1, ...act); await miss(1); ok('互動：漏掉時還當作按著', (await st()).held); await g.down(2, ...act); a = await st(); await g.up(2); await ms(90); b = await st(); ok('互動：再按、再放開恢復正常', a.held && !b.held && !b.act, [a, b]);
// 砸：手上有甜筒，蓄力中漏掉放開，去碰別的地方不能自己丟出去
await g.idle(); if (!(await st()).hold) await g.use('cones'); a = await st(); ok('砸：手上有甜筒', a.hold, a); await g.down(1, ...smash); await g.fast(.3); ok('砸：開始蓄力', (await st()).charge >= 0); await miss(1); await g.down(2, ...look); await g.up(2); await ms(90); await g.fast(1); b = await st(); ok('砸：漏掉放開後碰別處，不會自己丟出去，按鈕也彈起來', b.hold && b.charge < 0 && !b.smash && b.fly === a.fly, b);
await g.down(1, ...smash); await g.fast(.3); await miss(1); await g.down(2, ...smash); await g.fast(.3); ok('砸：再按重新蓄力', (await st()).charge >= 0 && (await st()).hold); await g.up(2); await ms(90); await g.fast(1); b = await st(); ok('砸：正常放開才丟出去', !b.hold, b);
// 兩指：一手按著互動，一手轉視角，互不影響
await g.down(1, ...act); await g.down(2, ...look); await ms(100); await g.up(2); await ms(120); ok('按著互動時另一指放開，互動還按著', (await st()).held); await g.up(1); await ms(90); ok('互動放開', !(await st()).held);
await end(g);
