// 客人長相：8 種都在場、或只剩「剛離開那位」沒在場時，再來客人也不能卡死
// 用法：node tests/kinds.mjs　（上限調成多人模式的 12 位）
import { start, ok, end } from './play.mjs';
const g = await start({ seed: 31 });
/** 場上放好指定長相的假客人，再叫一位進來；卡死時 evaluate 不會回來，所以用時限判斷 */
const come = (used, last) => Promise.race([g.ev(([u, l]) => {
  const q = __game.game; __game.STAY.crowd = 12; q.customers.forEach(c => { c.dead = true; }); __game.fast(.05); const first = [];
  for (let t = 0; t < 400 && first.kind !== l; t++) { const c = __game.spawn({ type: 'cone', items: ['milk'] }); first.kind = c.kind; c.dead = true; __game.fast(.02); }
  const fake = u.map(kind => ({ kind, update() { }, slot: -1, shop: 0, queued: false, path: [], pos: { x: 99, z: 99 } })); q.customers.push(...fake);
  let k = -1; try { k = __game.spawn({ type: 'cone', items: ['milk'] }).kind; } finally { fake.forEach(f => q.customers.splice(q.customers.indexOf(f), 1)); } return { last: first.kind, k };
}, [used, last]), new Promise(r => setTimeout(() => r('卡死'), 8000))]);
const all = [0, 1, 2, 3, 4, 5, 6, 7], a = await come(all.filter(k => k !== 3), 3); ok('只剩剛離開的那種長相：照樣進來（同一位，或別位換一套打扮）', a.last === 3 && a.k >= 0 && a.k < 8, a);
if (a !== '卡死') { const b = await come(all, 5); ok('8 種長相都在場：可以重複，照樣進來', b.k >= 0 && b.k < 8, b); const c = await come([0, 1, 2, 4, 6], 5); ok('還有沒出現的長相時不重複，也不和上一位相同', c.k === 3 || c.k === 7, c); }
if (a === '卡死') process.exit(1); await end(g);
