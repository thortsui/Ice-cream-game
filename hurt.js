// 玩家被打到：小擊退、畫面角落沾色、邊緣變黑。單人和多人共用；多人時由 coop.js 轉送給被打的那一位
import * as THREE from 'three';
import { V, rr, sfx, buzz } from './kit.js';
/** 擊退距離（公尺）、停下的時間常數（秒）、多久內不再擊退（毫秒）、鏡頭晃動；沾色：佔畫面寬、出現與淡出毫秒、最多幾坨；變黑毫秒 */
export const HURT = { knock: .42, tau: .07, safe: 600, shake: .008, stain: { size: [.18, .25], grow: 300, fade: 1500, max: 3 }, dark: 700 };
const CSS = `#stains{position:absolute;inset:0;pointer-events:none;overflow:hidden}#stains div{position:absolute;animation:stain linear both}#stains i{position:absolute;border-radius:50%;background:currentColor;box-shadow:inset -3px -5px 8px #0002,inset 3px 4px 6px #fff8}#stains b{position:absolute;inset:0;background:radial-gradient(ellipse at center,#0000 48%,#120c0a99 82%,#120c0ae0 100%);animation:dark ease-out both}
@keyframes stain{0%{transform:scale(.2);opacity:0}9%{transform:scale(1.06);opacity:.96}17%{transform:scale(1);opacity:.96}45%{transform:scale(.96);opacity:.9}100%{transform:scale(.35) translateY(30%);opacity:0}}@keyframes dark{0%{opacity:0}16%{opacity:1}100%{opacity:0}}`;
let box = null, spot = Math.floor(Math.random() * 4); const css = c => new THREE.Color(c).getStyle();
/** 圖層放在按鈕和金額底下，不擋操作 */
function layer() { if (box) return box; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); box = document.createElement('div'); box.id = 'stains'; document.getElementById('cash').before(box); return box; }
/** 畫面角落沾到一小球；colors 是一種或多種顏色（取前兩種） */
export function stain(colors) {
  const l = [].concat(colors ?? []); if (!l.length) return; const S = HURT.stain, B = layer(), e = document.createElement('div'), w = rr(...S.size) * Math.min(innerWidth, innerHeight * .8), t = S.grow + S.fade; while (B.querySelectorAll('div').length >= S.max) B.querySelector('div').remove(); spot = (spot + 1) % 4;
  Object.assign(e.style, { width: w + 'px', height: w + 'px', [spot % 2 ? 'right' : 'left']: -w * .22 + 'px', top: (spot < 2 ? 13 : 40) + Math.random() * 6 + '%', color: css(l[0]), animationDuration: t + 'ms' });
  for (const [x, y, s] of [[50, 50, 62], [22, 34, 26], [80, 66, 22], [60, 88, 17], [38, 84, 13], [82, 26, 11]]) { const b = document.createElement('i'); Object.assign(b.style, { left: x - s / 2 + '%', top: y - s / 2 + '%', width: s + '%', height: s + '%' }); if (l[1] != null && s < 24) b.style.background = css(l[1]); e.append(b); } B.append(e); setTimeout(() => e.remove(), t);
}
/** 畫面邊緣變黑一下 */
export function darken(ms = HURT.dark) { const e = document.createElement('b'); e.style.animationDuration = ms + 'ms'; layer().append(e); setTimeout(() => e.remove(), ms); }
let safe = -1e9;
/** 自己往 dir（只看水平）退 dist 公尺；走路的碰撞照算，所以不會穿牆或穿櫃檯 */
export function push(game, dir, dist = HURT.knock) { const k = V(dir.x, 0, dir.z); if (k.lengthSq() < 1e-4) k.set(0, 0, 1); game.kick = k.setLength(dist / HURT.tau); game.shk = Math.min(.05, game.shk + HURT.shake); }
/** 自己被打到：o＝{dir, dist, colors, dark}。保護時間內只沾色、不再退 */
export function hurt(game, o) { const t = performance.now(), d = o.dist ?? HURT.knock; if (o.dir && d > 0 && (o.force || t - safe > HURT.safe)) { safe = t; push(game, o.dir, d); } stain(o.colors); if (o.dark) darken(o.dark === true ? undefined : o.dark); sfx.oof(); buzz(35); game.struck = (game.struck || 0) + 1; }
