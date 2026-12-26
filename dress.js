// 模型換色：素材的灰綠、米白、木色換成店裡的粉紅、天藍、白。改的是頂點色，不增加材質也不增加下載
import * as THREE from 'three';
const P = 0xff3d8f, B = 0x18a2e8, W = 0xfff4ec, N = 0x1467b8, K = 0x5a2c22;
/** 每個模型：g＝灰綠換成、c＝米白換成、w＝木色換成、a＝其他有顏色的部分換成（沒寫就保留原色） */
const MAP = {
  register: { w: P, c: W }, register_b: { g: B, c: W, w: W }, tray: { w: P, c: W }, cup: { a: P, c: W }, shake_cup: { g: P, c: W }, bowl: { g: B, c: W },
  shake_machine: { g: B, c: W }, softserve_machine: { g: P, c: W, w: P }, rack_cone: { w: B, c: W }, rack_cup: { w: P, c: W }, rack_spoon: { g: P, c: W, w: P }, rack_bowl: { w: B, c: W, g: B },
  sink: { g: P, c: W, w: B }, trash_bin: { g: P, c: W, w: B }, shelf_empty: { w: W, g: P, c: P }, topping_box: { w: P, g: P, c: W }, topping_jam: { w: P, g: P, c: W }, topping_tin: { w: B, c: W },
  ice_shaver: { g: B, c: W, w: W }, ladle_small: { g: B }, spoon: { w: P }, sign_ice: { g: B, c: W, w: B }, deco_menu: { w: P, g: N, c: W }, deco_plant: { c: P, w: W }, deco_pilea: { a: B },
};
const lum = c => .2126 * c.r + .7152 * c.g + .0722 * c.b, hsl = {}, c = new THREE.Color(), t = new THREE.Color();
/** 顏色屬於哪一類 */
function kind(m) { c.getHSL(hsl, THREE.SRGBColorSpace); const h = hsl.h * 360, s = hsl.s, l = hsl.l; if (l < .3 && s < .15) return ''; if (h >= 62 && h < 200 && s > .03) return 'g'; if (l > .58 && s < .5 && h > 15 && h < 62) return 'c'; if (h > 12 && h < 45 && s >= .15 && l < .66) return 'w'; return s > .12 && l > .25 ? 'a' : ''; }
const REF = { g: .32, c: .6, w: .16, a: .4 };
export function dress(models) {
  const seen = new Set();
  for (const k in models) {
    const map = MAP[k], cust = /^cust_/.test(k); if (!map && !cust) continue;
    models[k].scene.traverse(o => {
      if (!o.isMesh || seen.has(o.geometry)) return; seen.add(o.geometry); const a = o.geometry.attributes.color, m = o.material, name = m.name; if (!a || /^(metal|gold|glass|leaf|dirt|bark|rubber|skin)/.test(name) || (cust && /^fur/.test(name))) return;
      const n = a.count, q = new Float32Array(n * 3); let f = {}, top = {};
      if (!cust) for (let i = 0; i < n; i++) { c.setRGB(a.getX(i), a.getY(i), a.getZ(i)); const y = kind(name); if (map[y]) (top[y] ||= []).push(lum(c)); } for (const y in top) { top[y].sort((x, z) => x - z); f[y] = top[y][Math.floor(top[y].length * .8)]; }
      for (let i = 0; i < n; i++) {
        c.setRGB(a.getX(i), a.getY(i), a.getZ(i)); if (cust) { const L = lum(c); c.setRGB(Math.max(0, L + (c.r - L) * 1.35), Math.max(0, L + (c.g - L) * 1.35), Math.max(0, L + (c.b - L) * 1.35)); } // 客人衣服鮮明一點，皮膚和頭髮不動
        else { const y = kind(name); if (map[y]) { const l = Math.min(1.12, Math.max(.28, lum(c) / f[y])); c.copy(t.set(map[y])).multiplyScalar(l); } }
        q[i * 3] = c.r; q[i * 3 + 1] = c.g; q[i * 3 + 2] = c.b;
      }
      o.geometry.setAttribute('color', new THREE.BufferAttribute(q, 3));
    });
  }
}
