// 解鎖的外觀：黑色剪影、「錢幣 3/10」數字牌、解鎖動畫，以及教學用的箭頭
import * as THREE from 'three';
import { V, clamp, damp, ease, models, mat, mesh } from './kit.js';
import { LOCKS } from './progress.js';

/** 剪影材質：正面近黑，輪廓有一圈細亮邊，暗處也看得出形狀 */
let cap; function silMat() {
  if (!cap) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, '#0d0c10'); q.addColorStop(.62, '#141218'); q.addColorStop(.84, '#2b2833'); q.addColorStop(.94, '#9d94a8'); q.addColorStop(1, '#efe6f2'); g.fillStyle = '#efe6f2'; g.fillRect(0, 0, 128, 128); g.fillStyle = q; g.beginPath(); g.arc(64, 64, 64, 0, 7); g.fill(); cap = new THREE.CanvasTexture(c); cap.colorSpace = THREE.SRGBColorSpace; }
  return new THREE.MeshMatcapMaterial({ matcap: cap });
}
const coinArt = (g, x, y, r) => { g.fillStyle = '#8f6a1c'; g.beginPath(); g.arc(x, y + r * .08, r, 0, 7); g.fill(); g.fillStyle = '#f2bf3b'; g.beginPath(); g.arc(x, y - r * .03, r * .97, 0, 7); g.fill(); g.lineWidth = r * .12; g.strokeStyle = '#c8922a'; g.beginPath(); g.arc(x, y - r * .03, r * .72, 0, 7); g.stroke(); g.fillStyle = '#9a6c17'; g.font = `900 ${r * 1.12}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', x, y + r * .02); };
let signGeo;
/** 數字牌：左邊錢幣，右邊「目前／需要」，永遠面向玩家 */
class Sign {
  constructor(scene, pos, size, need) {
    this.need = need; this.c = document.createElement('canvas'); this.c.width = 384; this.c.height = 128; this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4; this.m = new THREE.Mesh(signGeo ||= new THREE.PlaneGeometry(.33, .11), new THREE.MeshBasicMaterial({ map: this.t, transparent: true, depthWrite: false, toneMapped: false })); this.m.position.copy(pos); this.m.scale.setScalar(size); this.m.renderOrder = 4; this.size = size; this.base = pos.clone(); scene.add(this.m); this.set(0);
  }
  set(v) {
    v = Math.min(this.need, Math.floor(v)); if (v === this.v) return; this.v = v; const g = this.c.getContext('2d'), s = `${v}/${this.need}`; g.clearRect(0, 0, 384, 128); let f = 78; g.font = `900 ${f}px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif`; while (g.measureText(s).width > 250) g.font = `900 ${--f}px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif`; const tw = g.measureText(s).width, w = tw + 126, x = (384 - w) / 2;
    g.fillStyle = '#fff9ec'; g.strokeStyle = '#23446a'; g.lineWidth = 6; g.beginPath(); g.roundRect ? g.roundRect(x, 10, w, 104, 46) : g.rect(x, 10, w, 104); g.fill(); g.stroke(); const font = g.font; coinArt(g, x + 56, 62, 36); g.font = font; g.fillStyle = '#22324a'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(s, x + 102, 66); this.t.needsUpdate = true;
  }
  face(cam, t) { const p = this.m.position, d = Math.hypot(cam.x - p.x, cam.z - p.z); this.m.rotation.set(-Math.atan2(cam.y - p.y, d) * .7, Math.atan2(cam.x - p.x, cam.z - p.z), 0, 'YXZ'); p.y = this.base.y + Math.sin(t * 1.6 + this.need) * .008 * this.size; }
  dispose() { this.m.removeFromParent(); this.t.dispose(); this.m.material.dispose(); }
}
/** 所有要解鎖的東西。open 是已經打開的；到門檻後一個接一個播解鎖動畫 */
export class Locks {
  /** T：解鎖表；道具架用自己的一份（props.js） */
  constructor(world, scene, T = LOCKS) { this.T = T; this.W = world; this.scene = scene; this.open = new Set(); this.wait = []; this.now = null; this.L = {}; for (const id in T) { const z = world.locks[id]; if (z) this.L[id] = { id, z, at: T[id].at, dark: false }; } }
  has(id) { return !this.T[id] || this.open.has(id); }
  /** 塗黑或恢復原本的材質 */
  paint(l, dark) {
    if (l.dark === dark) return; l.dark = dark; if (dark && !l.sil) l.sil = silMat();
    l.z.g.traverse(o => { if (!o.isMesh) return; const u = o.userData; if (dark) { u.lit = o.material; u.vis = o.visible; if (u.fine) o.visible = false; else if (u.label) { u.dim ||= (() => { const m = o.material.clone(); m.color.setScalar(.3); m.emissiveIntensity = .05; return m; })(); o.material = u.dim; } else o.material = l.sil; } else if (u.lit) { o.material = u.lit; o.visible = u.vis; u.lit = null; } });
    if (dark && !l.z.row) l.sign ||= new Sign(this.scene, l.z.sign, l.z.size, l.at); else if (l.sign) { l.sign.dispose(); l.sign = null; }
  }
  /** 一排靠得很近的（z.row）：只有下一個要開的掛數字牌，其他只留剪影；z.after 還沒開時整排都不掛 */
  signs(v) {
    const next = {}; for (const l of Object.values(this.L)) { const r = l.z.row; if (r && !this.open.has(l.id) && (!l.z.after || this.open.has(l.z.after)) && !(next[r] && next[r].at <= l.at)) next[r] = l; }
    for (const l of Object.values(this.L)) if (l.z.row) { if (next[l.z.row] === l) { l.sign ||= new Sign(this.scene, l.z.sign, l.z.size, l.at); l.sign.set(v); } else if (l.sign) { l.sign.dispose(); l.sign = null; } } this.sum = v;
  }
  /** 依總額直接設定（讀檔、重新開始、測試用），不播動畫 */
  reset(total, all) { this.wait = []; this.now = null; this.open.clear(); for (const l of Object.values(this.L)) { const on = all || total >= l.at; if (on) this.open.add(l.id); this.paint(l, !on); if (l.sign) l.sign.set(total); } this.signs(total); }
  /** 總額變了：更新數字，把剛到門檻的排進去 */
  total(v) { for (const l of Object.values(this.L)) if (!this.open.has(l.id)) { if (l.sign) l.sign.set(v); if (v >= l.at && !this.wait.includes(l) && this.now !== l) this.wait.push(l); } this.signs(v); }
  update(dt, cam, time, done) {
    for (const l of Object.values(this.L)) if (l.sign) l.sign.face(cam, time); if (!this.now && this.wait.length) { this.now = this.wait.shift(); this.t = 0; this.hit = false; } const l = this.now; if (!l) return; this.t += dt;
    if (!this.hit) { const k = clamp(this.t / .4, 0, 1); l.sil.color.setScalar(1 + k * k * 9); if (l.sign) l.sign.m.scale.setScalar(l.z.size * (1 + .35 * ease(k))); if (k >= 1) { this.hit = true; this.open.add(l.id); l.sil.color.setScalar(1); this.paint(l, false); this.signs(this.sum); done(l.id, l.z.sign, l.z.size); } } else if (this.t > .95) this.now = null;
  }
}
/** 教學箭頭：浮在目標上方；目標在畫面外時，畫面邊緣的箭頭指出方向 */
export class Guide {
  constructor(scene, skip) { const m = models.arrow_guide; this.g = new THREE.Group(); if (m) this.g.add(m.scene.clone()); else { const c = mat('clay', 0xf08a3c), h = mesh(new THREE.ConeGeometry(.1, .14, 20).rotateX(Math.PI), c, 0, .07, 0, false); this.g.add(h, mesh(new THREE.CylinderGeometry(.045, .045, .15, 16), c, 0, .21, 0, false)); } this.g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.renderOrder = 5; } }); this.g.visible = false; scene.add(this.g); this.p = V(); this.k = 0; this.edge = document.getElementById('way'); this.txt = document.getElementById('step'); this.skip = document.getElementById('skip'); this.skip.addEventListener('pointerdown', e => e.stopPropagation()); this.skip.addEventListener('click', () => { this.skip.blur(); skip(); }); }
  /** to：{pos, text, skip} 或 null；沒有 pos 就只顯示短句，skip 會多一顆「略過教學」 */
  update(dt, to, cam, time) {
    const say = !!to, show = say && !!to.pos; this.k = damp(this.k, show ? 1 : 0, 10, dt); this.g.visible = this.k > .02 && (show || this.k > .1); if (show) { if (!this.on) this.p.copy(to.pos); else this.p.lerp(to.pos, 1 - Math.exp(-7 * dt)); } this.on = show;
    this.g.position.copy(this.p).y += .03 + Math.abs(Math.sin(time * 3.2)) * .07; const d = Math.hypot(cam.position.x - this.p.x, cam.position.z - this.p.z); this.g.rotation.y = Math.atan2(cam.position.x - this.p.x, cam.position.z - this.p.z); this.g.scale.setScalar(Math.max(.001, this.k * clamp(.45 + d * .22, .5, 1.3)));
    const t = say ? to.text : ''; if (this.txt.textContent !== t && t) { this.txt.textContent = t; this.txt.classList.remove('new'); void this.txt.offsetWidth; this.txt.classList.add('new'); } this.txt.classList.toggle('on', say); this.skip.classList.toggle('on', say && !!to.skip);
    let side = ''; if (show) { const v = to.pos.clone().applyMatrix4(cam.matrixWorldInverse), a = Math.atan2(v.x, -v.z), h = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect) * .92; side = Math.abs(a) > h ? a > 0 ? 'r' : 'l' : ''; } this.edge.className = side;
  }
}
