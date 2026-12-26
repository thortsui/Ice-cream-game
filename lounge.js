// 員工休息室：櫃檯背後的小房間（置物櫃、長凳、公告欄、道具架）。客人不會進來；門關著的時候整間不畫
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { V, mat, mesh, rbox, lathe, clamp, damp } from './kit.js';
import { ROOM, C } from './world.js';

/** 門：在櫃檯裡面、垃圾桶左邊的後牆。x 是中心、w 是半寬、h 是高 */
export const DOOR = { x: -1.5, w: .45, h: 2.02, near: 1.05 };
/** 房間內側的範圍；walk 是人站得到的範圍（扣掉靠牆的家具） */
export const LOUNGE = { x0: -3.05, x1: .05, z0: 1.7, z1: 4.6, h: 2.7, walk: [-2.28, -.68, 2, 3.82] };
/** 道具架六個（或更多）位置：[x, y]，z 都靠在最裡面的牆 */
export const RACK = { z: 4.28, row: { low: .8, high: 1.32 } };
/** 把後牆 [a, b] 在門的地方切開 */
export const cut = (a, b) => [[a, DOOR.x - DOOR.w], [DOOR.x + DOOR.w, b]];

/** 人（半徑 .25）只能站在店裡、門口、休息室三塊相連的地方。從 (ox, oz) 走到 p，分成小步夾在範圍內，速度再快也不會穿牆 */
export function hold(p, ox = p.x, oz = p.z, lug = false) { // lug：搬著桌椅，進不了休息室
  const Z = ROOM.z1 - .3, x0 = ROOM.x0 + .3, x1 = ROOM.x1 - .3; if ((p.z <= Z || lug) && oz <= Z) { p.x = clamp(p.x, x0, x1); p.z = clamp(p.z, ROOM.z0 + .3, Z); return; }
  const w = LOUNGE.walk, L = [[x0, x1, ROOM.z0 + .3, Z], [DOOR.x - DOOR.w + .25, DOOR.x + DOOR.w - .25, Z, w[2]], w], dx = p.x - ox, dz = p.z - oz, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .12)); let x = ox, z = oz;
  for (let i = 0; i < n; i++) { x += dx / n; z += dz / n; let b = null, bd = 1e9; for (const r of L) { const a = clamp(x, r[0], r[1]), c = clamp(z, r[2], r[3]), d = Math.hypot(a - x, c - z); if (d < bd) { bd = d; b = [a, c]; } } [x, z] = b; } p.x = x; p.z = z;
}
export const inside = p => p.z > ROOM.z1 - .25;

const text = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: .85 }); };
const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
/** 店裡看得到的部分：門框（併進店面的靜態模型，不多畫一次） */
export function doorFrame(st) {
  const m = mat('clay', C.white, { roughness: .38 }), z = ROOM.z1 + .1; for (const s of [-1, 1]) st.add(mesh(rbox(.1, DOOR.h + .1, .3, .02), m, DOOR.x + s * (DOOR.w + .05), (DOOR.h + .1) / 2, z)); st.add(mesh(rbox(DOOR.w * 2 + .2, .1, .3, .02), m, DOOR.x, DOOR.h + .05, z));
}

/** 蓋房間；names：架上的名牌 [[文字, x, y], ...] */
export function buildLounge(W, scene, bake, names) {
  const L = LOUNGE, g = new THREE.Group(), st = new THREE.Group(), cx = (L.x0 + L.x1) / 2, cz = (L.z0 + L.z1) / 2, w = L.x1 - L.x0, d = L.z1 - L.z0, gl = { roughness: .4 }, wall = mat('clay', C.wall, { map: null, normalScale: new THREE.Vector2(.45, .45) }), navy = mat('clay', C.navy, gl), blue = mat('clay', C.blue, gl), white = mat('clay', C.white, gl), wood = mat('clay', C.wood, { roughness: .55 }), brass = mat('metal', C.brass);
  const box = (a, b, c, m, x, y, z, r) => { const o = mesh(rbox(a, b, c, r), m, x, y, z); st.add(o); return o; }, slab = (a, b, c, m, x, y, z) => st.add(mesh(new THREE.BoxGeometry(a, b, c), m, x, y, z));
  // 地板、天花板、四面牆，腰板和店裡同一套
  slab(w, .06, d + .2, mat('clay', C.mist, { map: null, roughness: .5 }), cx, -.03, cz - .1); slab(w, .1, d, white, cx, L.h + .05, cz); slab(.1, L.h, d, wall, L.x0 - .05, L.h / 2, cz); slab(.1, L.h, d, wall, L.x1 + .05, L.h / 2, cz); slab(w + .2, L.h, .1, wall, cx, L.h / 2, L.z1 + .05); box(1.5, .02, 1, navy, cx, .012, 2.9, .01); box(1.34, .026, .84, white, cx, .012, 2.9, .01);
  for (const [a, b] of [[L.x0, DOOR.x - DOOR.w - .1], [DOOR.x + DOOR.w + .1, L.x1]]) box(b - a, .1, .04, white, (a + b) / 2, .05, L.z0 + .02);
  // 左邊：四格置物櫃；右邊：長凳與公告欄
  for (let i = 0; i < 4; i++) { const z = 2.32 + i * .47, x = L.x0 + .22, m = i % 2 ? white : blue; box(.42, 1.85, .455, navy, x, .95, z, .02); box(.03, 1.72, .4, m, x + .215, .96, z, .02); for (const y of [1.5, 1.56, 1.62]) box(.012, .02, .22, navy, x + .232, y, z, .004); box(.03, .09, .025, brass, x + .24, 1, z + .14, .008); }
  box(.34, .05, 1.5, wood, L.x1 - .22, .45, 3, .02); for (const z of [2.42, 3.58]) for (const x of [-.34, -.1]) box(.05, .43, .05, navy, L.x1 + x, .215, z, .012); box(.3, .09, .42, blue, L.x1 - .22, .52, 2.6, .04);
  box(.04, .86, 1.24, wood, L.x1 - .02, 1.5, 3, .015); const note = mesh(new THREE.PlaneGeometry(1.14, .76), text(684, 456, (c, W0, H) => {
    c.fillStyle = '#d8b27a'; c.fillRect(0, 0, W0, H); const card = (x, y, a, b, bg, r, l) => { c.save(); c.translate(x, y); c.rotate(r); c.fillStyle = '#0002'; c.fillRect(-a / 2 + 5, -b / 2 + 6, a, b); c.fillStyle = bg; c.fillRect(-a / 2, -b / 2, a, b); c.fillStyle = '#ad4e3b'; c.beginPath(); c.arc(0, -b / 2 + 14, 9, 0, 7); c.fill(); c.fillStyle = '#22324a'; c.textAlign = 'center'; l.forEach(([s, f], i) => { c.font = `900 ${f}px ${FONT}`; c.fillText(s, 0, -b / 2 + 58 + i * 46); }); c.restore(); };
    card(178, 128, 292, 190, '#fff9ec', -.05, [['員工守則', 42], ['道具用完', 34], ['請放回架上', 34]]); card(510, 130, 270, 176, '#cfe2ef', .04, [['今日打掃', 40], ['香蕉皮：你', 34]]); card(190, 340, 280, 160, '#f6d98a', .03, [['黑道來了？', 38], ['打中三次就跑', 34]]); card(514, 334, 280, 176, '#fff9ec', -.03, [['禁止', 44], ['丟老闆', 44]]);
  }), L.x1 - .045, 1.5, 3, false); note.rotation.y = -Math.PI / 2; g.add(note);
  // 道具架：藍色洞洞板、兩排
  box(2.3, 1.72, .05, blue, cx, 1.32, L.z1 - .03, .02); box(2.42, .07, .09, wood, cx, 2.2, L.z1 - .05, .02); box(2.3, .05, .5, wood, cx, .78, L.z1 - .27, .015); for (const x of [-1.08, 0, 1.08]) box(.05, .76, .44, navy, cx + x, .38, L.z1 - .27, .012); box(2.2, .04, .42, wood, cx, .3, L.z1 - .27, .012);
  const holes = []; for (let i = -9; i <= 9; i++) for (let j = 0; j < 11; j++) holes.push(new THREE.CircleGeometry(.011, 6).rotateY(Math.PI).translate(cx + i * .118, .92 + j * .12, L.z1 - .0565)); for (const h of holes) st.add(mesh(h, navy, 0, 0, 0, false));
  // 名牌：全部畫在同一張圖，合成一個網格
  { const n = names.length, m = text(512, 96 * n, (c, W0) => { names.forEach(([s], i) => { c.fillStyle = '#fff9ec'; c.fillRect(0, i * 96, W0, 96); c.fillStyle = '#22324a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 72px ${FONT}`; c.fillText(s, 256, i * 96 + 50); }); }); names.forEach(([, x, y, z], i) => { const q = new THREE.PlaneGeometry(.3, .056), u = q.attributes.uv; for (let k = 0; k < 4; k++) u.setY(k, 1 - (i + 1 - u.getY(k)) / n); q.rotateY(Math.PI); st.add(mesh(q, m, x, y, z, false)); }); }
  { const lamp = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: .75, roughness: .4 }); st.add(mesh(new THREE.SphereGeometry(.12, 18, 12), lamp, cx, L.h - .3, 3), mesh(lathe([[.24, 0], [.25, .012], [.2, .12], [.05, .2], [.001, .2]], 24), navy, cx, L.h - .27, 3), mesh(new THREE.CylinderGeometry(.01, .01, .2, 6), navy, cx, L.h - .06, 3)); }
  g.add(bake(st)); g.traverse(o => { if (o.isMesh) o.castShadow = false; }); scene.add(g);
  // 門片（往休息室裡開）與門上的牌子；店裡平常只多畫這兩樣
  const leaf = new THREE.Group(), DW = DOOR.w * 2 - .03; { const s = new THREE.Group(); s.add(mesh(rbox(DW, DOOR.h - .02, .045, .012), navy, DW / 2, DOOR.h / 2, 0)); for (const [y, h] of [[.5, .72], [1.42, .86]]) s.add(mesh(rbox(DW - .22, h, .06, .02), blue, DW / 2, y, 0)); for (const z of [-.05, .05]) s.add(mesh(new THREE.SphereGeometry(.032, 14, 10), brass, DW - .08, 1, z)); leaf.add(bake(s)); } leaf.position.set(DOOR.x - DOOR.w + .015, 0, ROOM.z1 + .12); scene.add(leaf);
  const sign = mesh(new THREE.PlaneGeometry(.86, .215), text(512, 128, (c, W0, H) => { c.fillStyle = '#23446a'; c.fillRect(0, 0, W0, H); c.strokeStyle = '#c99a42'; c.lineWidth = 8; c.strokeRect(8, 8, W0 - 16, H - 16); c.fillStyle = '#fff9ec'; c.font = `900 72px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('員工休息室', W0 / 2, H / 2 + 5); }), DOOR.x, DOOR.h + .24, ROOM.z1 - .012, false); sign.rotation.y = Math.PI; scene.add(sign);
  // 撞擊與物理：牆、地板；門關著時擋住東西
  const solid = (a, b, c, x, y, z, tag = 'wall') => { const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, c)); m.position.set(x, y, z); m.updateMatrixWorld(true); m.userData.tag = tag; W.solids.push(m); const p = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(a / 2, b / 2, c / 2)) }); p.position.set(x, y, z); W.phys.addBody(p); return { m, p, y }; };
  solid(w + 1, .5, d + .7, cx, -.25, cz + .15, 'floor'); solid(w + 1, .5, d + .5, cx, L.h + .25, cz + .3); solid(.5, 3, d + .4, L.x0 - .25, 1.5, cz); solid(.5, 3, d + .4, L.x1 + .25, 1.5, cz); solid(w + 1, 3, .5, cx, 1.5, L.z1 + .25); solid(.42, 1.86, 1.9, L.x0 + .22, .93, 3.02); solid(.34, .47, 1.5, L.x1 - .22, .235, 3); solid(2.3, .8, .5, cx, .4, L.z1 - .27);
  const shut = solid(DOOR.w * 2, DOOR.h, .1, DOOR.x, DOOR.h / 2, ROOM.z1 + .1); let on = null;
  return {
    g, leaf, open: 0, cx,
    /** 靠近就自動打開。warm：載入時先畫一次，第一次走進去才不會頓 */
    update(dt, folks, warm) {
      const want = folks.some(p => inside(p) || Math.hypot(p.x - DOOR.x, p.z - ROOM.z1) < DOOR.near); this.open = damp(this.open, want ? 1 : 0, 6, dt); if (!want && this.open < .01) this.open = 0; leaf.rotation.y = -this.open * 1.75; g.visible = warm || this.open > 0;
      const o = this.open > .25; if (o !== on) { on = o; shut.m.position.y = shut.p.position.y = o ? -50 : shut.y; shut.m.updateMatrixWorld(true); }
    },
  };
}
