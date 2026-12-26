// 模型換色：素材的灰綠、米白、木色換成店裡的藍、米白、木色。改的是頂點色，不增加材質也不增加下載
import * as THREE from 'three';
const P = 0x3d74a5, N = 0x23446a, W = 0xf1e6d0, T = 0x9c6a3d, I = 0x94b4c8;
/** 每個模型：g＝灰綠換成、c＝米白換成、w＝木色換成、a＝其他有顏色的部分換成（沒寫就保留原色） */
const MAP = {
  register: { w: T, c: W }, register_b: { g: N, c: W, w: W }, tray: { w: T, c: W }, cup: { a: P, c: W }, shake_cup: { g: P, c: W }, bowl: { g: N, c: W },
  shake_machine: { g: N, c: W }, softserve_machine: { g: P, c: W, w: P }, rack_cone: { w: T, c: W }, rack_cup: { w: T, c: W }, rack_spoon: { g: P, c: W, w: P }, rack_bowl: { w: T, c: W, g: N },
  sink: { g: P, c: W, w: T }, trash_bin: { g: P, c: W, w: T }, shelf_empty: { w: T, g: N, c: N }, topping_box: { w: T, g: P, c: W }, topping_jam: { w: T, g: P, c: W }, topping_tin: { w: N, c: W },
  ice_shaver: { g: N, c: W, w: W }, ladle_small: { g: N }, spoon: { w: T }, cone: { w: 0xd99343, a: 0xd99343 }, sign_ice: { g: N, c: W, w: T }, deco_menu: { w: T, g: N, c: W }, deco_plant: { c: P, w: T }, deco_pilea: { a: P },
};
const lum = c => .2126 * c.r + .7152 * c.g + .0722 * c.b, hsl = {}, c = new THREE.Color(), t = new THREE.Color();
/** 顏色屬於哪一類 */
function kind(m) { c.getHSL(hsl, THREE.SRGBColorSpace); const h = hsl.h * 360, s = hsl.s, l = hsl.l; if (l < .3 && s < .15) return ''; if (h >= 62 && h < 200 && s > .03) return 'g'; if (l > .58 && s < .5 && h > 15 && h < 62) return 'c'; if (h > 12 && h < 45 && s >= .15 && l < .66) return 'w'; return s > .12 && l > .25 ? 'a' : ''; }
export function dress(models) {
  const seen = new Set();
  for (const k in models) {
    const map = MAP[k]; if (!map) continue;
    models[k].scene.traverse(o => {
      if (!o.isMesh || seen.has(o.geometry)) return; seen.add(o.geometry); const a = o.geometry.attributes.color, m = o.material, name = m.name; if (!a || /^(metal|gold|glass|leaf|dirt|bark|rubber)/.test(name)) return;
      const n = a.count, q = new Float32Array(n * 3); let f = {}, top = {};
      for (let i = 0; i < n; i++) { c.setRGB(a.getX(i), a.getY(i), a.getZ(i)); const y = kind(name); if (map[y]) (top[y] ||= []).push(lum(c)); } for (const y in top) { top[y].sort((x, z) => x - z); f[y] = top[y][Math.floor(top[y].length * .8)]; }
      for (let i = 0; i < n; i++) {
        c.setRGB(a.getX(i), a.getY(i), a.getZ(i)); const y = kind(name); if (map[y]) { const l = Math.min(1.12, Math.max(.28, lum(c) / f[y])); c.copy(t.set(map[y])).multiplyScalar(l); }
        q[i * 3] = c.r; q[i * 3 + 1] = c.g; q[i * 3 + 2] = c.b;
      }
      o.geometry.setAttribute('color', new THREE.BufferAttribute(q, 3));
    });
  }
}
