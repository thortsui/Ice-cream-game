// 玩家被打到：小擊退、畫面角落沾色、邊緣變黑。單人和多人共用；多人時由 coop.js 轉送給被打的那一位
import * as THREE from 'three';
import { V, rr, sfx, buzz } from './kit.js';
/** 擊退距離（公尺）、停下的時間常數（秒）、多久內不再擊退（毫秒）、鏡頭晃動；沾色：出現與淡出毫秒、最多疊幾次、中間多久清乾淨；閃光至少隔幾毫秒（每秒不超過 3 次）；邊緣最多幾顆星星；變黑毫秒 */
export const HURT = { knock: .42, tau: .07, safe: 600, shake: .008, stain: { grow: 300, fade: 1500, max: 3, mid: 700 }, flash: 360, stars: 7, dark: 700 };
const CSS = `#stains{position:absolute;inset:0;pointer-events:none;overflow:hidden}#stains div{position:absolute;inset:0;animation:stain linear both;will-change:transform,opacity}#stains i{position:absolute;border-radius:50%;background:currentColor;box-shadow:inset -3px -6px 9px #0002,inset 3px 5px 7px #fff8}#stains i.d{border-radius:99px;transform-origin:50% 0;animation:drip ease-in both}#stains i.m{animation:mid ease-in both}#stains b{position:absolute;inset:0;background:radial-gradient(ellipse at center,#0000 48%,#120c0a99 82%,#120c0ae0 100%);animation:dark ease-out both}#stains u{position:absolute;inset:0;background:radial-gradient(ellipse at center,#0000 46%,currentColor 104%);animation:dark ease-out both}#stains s{position:absolute;animation:star cubic-bezier(.2,.9,.4,1) both;background:currentColor;clip-path:polygon(50% 0,63% 32%,98% 35%,71% 57%,80% 92%,50% 73%,20% 92%,29% 57%,2% 35%,37% 32%)}
@keyframes stain{0%{opacity:0;transform:scale(1.25)}8%{opacity:.97;transform:scale(.985)}14%{transform:scale(1)}55%{opacity:.95;transform:scale(1.02)}100%{opacity:0;transform:scale(1.16) translateY(5%)}}@keyframes drip{0%,12%{transform:scaleY(.12)}100%{transform:scaleY(1)}}@keyframes mid{0%{transform:scale(1)}30%{transform:scale(.9)}100%{transform:scale(0) translateY(60%)}}@keyframes dark{0%{opacity:0}16%{opacity:1}100%{opacity:0}}@keyframes star{0%{transform:scale(.1) rotate(0)}35%{transform:scale(1.1) rotate(var(--r));opacity:1}70%{transform:scale(1) rotate(var(--r));opacity:1}100%{transform:scale(.2) rotate(calc(var(--r)*2));opacity:0}}`;
let box = null, spot = Math.floor(Math.random() * 4), flashed = -1e9; const css = c => new THREE.Color(c).getStyle(), el = (t, o, p, c) => { const e = document.createElement(t); if (c) e.className = c; Object.assign(e.style, o); p.append(e); return e; };
/** 圖層放在按鈕和金額底下，不擋操作 */
function layer() { if (box) return box; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); box = document.createElement('div'); box.id = 'stains'; document.getElementById('cash').before(box); return box; }
/** 冰砸到臉上：整圈邊緣沾滿，往下流；中間只有幾小滴、很快就清掉，準心一直看得到。colors 是一種或多種顏色 */
export function stain(colors) {
  const l = [].concat(colors ?? []); if (!l.length) return; const S = HURT.stain, B = layer(), W = innerWidth, H = innerHeight, u = Math.min(W, H * .8), t = S.grow + S.fade, c = i => css(l[i % l.length]); while (B.querySelectorAll('div').length >= S.max) B.querySelector('div').remove(); spot = (spot + 1) % 4;
  const e = el('div', { color: c(0), animationDuration: t + 'ms' }, B), dot = (x, y, d, col, k) => el('i', { left: x - d / 2 + 'px', top: y - d / 2 + 'px', width: d + 'px', height: d * rr(.88, 1.1) + 'px', background: col }, e, k), drip = (x, y, w, h, col) => el('i', { left: x - w / 2 + 'px', top: y + 'px', width: w + 'px', height: h + 'px', background: col, animationDuration: t * .75 + 'ms' }, e, 'd');
  const cx = spot % 2 ? W : 0, cy = H * (spot < 2 ? .12 : .5), s = spot % 2 ? -1 : 1, big = c(0), two = c(1); // 主要砸中的那一角最大坨
  for (const [x, y] of [[.02, .02], [.2, .26], [-.02, .42]]) drip(cx + s * x * u + s * .04 * u, cy + y * u, u * rr(.07, .1), u * rr(.34, .5), big); for (const [x, y, d] of [[.0, .0, .5], [.17, .17, .27], [.03, .36, .32], [.24, -.02, .15], [.3, .14, .08]]) dot(cx + s * x * u, cy + y * u, d * u, d < .2 ? two : big);
  const n = 9; for (let i = 0; i < n; i++) { const a = (i + rr(-.25, .25)) / n * 6.283, x = W / 2 + Math.cos(a) * W * .54, y = H / 2 + Math.sin(a) * H * .53, d = u * rr(.13, .27); dot(x, y, d, i % 3 ? big : two); if (y < H * .6 && i % 2) drip(x + (x < W / 2 ? .02 : -.02) * u, y, d * .3, d * rr(1, 1.7), i % 3 ? big : two); }
  for (let i = 0; i < 4; i++) { const a = rr(0, 6.283); dot(W / 2 + Math.cos(a) * W * .3, H / 2 + Math.sin(a) * H * .24, u * rr(.05, .1), i % 2 ? two : big, 'm').style.animationDuration = S.mid + 'ms'; } setTimeout(() => e.remove(), t);
}
/** 被打中的瞬間：畫面邊緣閃一下，邊上跳出幾顆星星。太密就不閃 */
export function bang(colors, stars = 6) {
  const B = layer(), now = performance.now(); if (now - flashed >= HURT.flash) { flashed = now; B.querySelector('u')?.remove(); const f = el('u', { color: css(colors[0]), animationDuration: '320ms' }, B); setTimeout(() => f.remove(), 320); }
  const n = Math.min(HURT.stars, Math.ceil(stars * .8)); while (B.querySelectorAll('s').length > HURT.stars - n) B.querySelector('s').remove(); const u = Math.min(innerWidth, innerHeight), a0 = Math.random() * 6.283; for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283, d = u * rr(.08, .14), s = el('s', { left: innerWidth * (.5 + Math.cos(a) * .4) - d / 2 + 'px', top: innerHeight * (.5 + Math.sin(a) * .37) - d / 2 + 'px', width: d + 'px', height: d + 'px', color: i % 3 === 2 ? '#fff6d8' : '#ffd02e', animationDuration: 420 + i * 25 + 'ms' }, B); s.style.setProperty('--r', rr(-50, 50) + 'deg'); setTimeout(() => s.remove(), 640); }
}
/** 畫面上沾到的全部拿掉 */
export function unstain() { if (box) box.replaceChildren(); }
/** 畫面邊緣變黑一下 */
export function darken(ms = HURT.dark) { const e = document.createElement('b'); e.style.animationDuration = ms + 'ms'; layer().append(e); setTimeout(() => e.remove(), ms); }
/** 載入畫面還蓋著時，先用幾乎看不見的濃度畫一次：瀏覽器第一次畫這些漸層和陰影要準備 0.1 秒以上，不能等到真的被打才做 */
export function primeHurt(ms = 500) { const B = layer(), n = flashed; B.style.opacity = .004; stain([0xf6f2e6, 0xf08a9a]); flashed = -1e9; bang([0xfff0c0]); darken(); flashed = n; setTimeout(() => { B.replaceChildren(); B.style.opacity = ''; }, ms); }
let safe = -1e9;
/** 自己往 dir（只看水平）退 dist 公尺；走路的碰撞照算，所以不會穿牆或穿櫃檯 */
export function push(game, dir, dist = HURT.knock) { const k = V(dir.x, 0, dir.z); if (k.lengthSq() < 1e-4) k.set(0, 0, 1); game.kick = k.setLength(dist / HURT.tau); game.shk = Math.min(.05, game.shk + HURT.shake); }
/** 自己被打到：o＝{dir, dist, colors, dark}。保護時間內只沾色、不再退 */
export function hurt(game, o) { const t = performance.now(), d = o.dist ?? HURT.knock; if (o.dir && d > 0 && (o.force || t - safe > HURT.safe)) { safe = t; push(game, o.dir, d); } stain(o.colors); if (o.dark) darken(o.dark === true ? undefined : o.dark); sfx.ow(); buzz(35); game.struck = (game.struck || 0) + 1; }
