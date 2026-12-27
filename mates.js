// 多人模式：其他玩家的樣子（穿圍裙的店員）、名牌、手上的東西
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { models, V, clamp, damp, mat, mesh, rbox } from './kit.js';
import { Customer, FAR, cadence, farSkins, ik, share, tread, wp } from './npc.js';
import { makeSpoon, SPOON } from './world.js';

/** 六位玩家的顏色：圍裙、帽子、名牌、名單都用同一個 */
export const COLORS = [, '#4f9d7c', '#d9694f', '#4a86c5', '#d9a032', '#8d66b5', '#d678a0'];
const UP = V(0, 1, 0), q1 = new THREE.Quaternion(), headG = new THREE.SphereGeometry(.17, 12, 10), tagG = new THREE.PlaneGeometry(.42, .13);
const faces = {}; const face = k => faces[k] ||= (() => { const t = new THREE.TextureLoader().load(`assets/models/staff_face_${k}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; return t; })();
function plain() { // 店員模型下載失敗時的簡單造型
  const g = new THREE.Group(), B = {}, bone = (n, p, x, y, z) => { const b = new THREE.Bone(); b.name = n; b.position.set(x, y, z); p.add(b); return B[n] = b; }, sk = mat('clay', 0xe8b997), t = new THREE.MeshStandardMaterial({ name: 'tint', color: 0xffffff, roughness: .8 }), limb = (p, r, l, m) => p.add(mesh(new THREE.CapsuleGeometry(r, l, 6, 12), m, 0, -l / 2 - r * .4, 0));
  bone('hips', g, 0, .78, 0); bone('spine', B.hips, 0, .12, 0); bone('chest', B.spine, 0, .18, 0); bone('neck', B.chest, 0, .2, 0); bone('head', B.neck, 0, .08, 0); B.spine.add(mesh(new THREE.CapsuleGeometry(.16, .28, 8, 18), t, 0, .1, 0)); B.head.add(mesh(new THREE.SphereGeometry(.15, 24, 18), sk, 0, .12, 0), mesh(rbox(.24, .1, .24, .04), t, 0, .28, 0));
  for (const [s, x] of [['L', 1], ['R', -1]]) { bone('shoulder' + s, B.chest, x * .08, .14, 0); bone('upperArm' + s, B['shoulder' + s], x * .12, 0, 0); bone('lowerArm' + s, B['upperArm' + s], 0, -.24, 0); bone('hand' + s, B['lowerArm' + s], 0, -.22, 0); limb(B['upperArm' + s], .05, .16, sk); limb(B['lowerArm' + s], .042, .15, sk); bone('upperLeg' + s, B.hips, x * .09, -.02, 0); bone('lowerLeg' + s, B['upperLeg' + s], 0, -.35, 0); bone('foot' + s, B['lowerLeg' + s], 0, -.34, 0); limb(B['upperLeg' + s], .07, .24, sk); limb(B['lowerLeg' + s], .058, .24, sk); } return g;
}
export class Mate {
  /** hold：第一人稱握東西的位置（各種容器在手掌上的偏移） */
  constructor(game, id, palm) {
    this.game = game; this.id = id; this.palm = palm; const M = models.staff, g = this.g = new THREE.Group(); this.body = M ? clone(M.scene) : plain(); g.add(this.body); game.scene.add(g); this.B = {}; this.skins = []; this.own = []; this.state = null; this.speed = 0; this.ph = id; this.ouch = 0; this.item = this.purse = null; this.hurtT = 0;
    this.body.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.isSkinnedMesh) { o.frustumCulled = false; o.boundingBox = o.boundingSphere = null; } this.skins.push(o); } if (o.isBone) this.B[o.name.replace(/\./g, '')] = o; }); this.far = farSkins(M && M.far, this.B, this.body); share([...this.skins, ...this.far]); this.farAt = FAR.at;
    for (const s of [...this.skins, ...this.far]) { const m = s.material = s.material.clone(); this.own.push(m); if (/tint/.test(m.name)) m.color.set(COLORS[id]); if (/face/i.test(m.name) && m.map) this.face = [m, m.map]; }
    g.updateMatrixWorld(true); this.rest = new Map(); for (const b of Object.values(this.B)) this.rest.set(b, [b.position.clone(), b.quaternion.clone()]); const B = this.B, y = n => wp(B[n]).y; this.h = M ? M.size[1] : 1.55; this.dim = { foot: y('footL'), chest: y('chest'), leg: wp(B.upperLegL).distanceTo(wp(B.lowerLegL)) + wp(B.lowerLegL).distanceTo(wp(B.footL)), fx: Math.abs(wp(B.upperLegL).x - wp(B.upperLegR).x) / 2 };
    this.head = new THREE.Mesh(headG); this.torso = new THREE.Mesh(new THREE.CapsuleGeometry(.21, this.h * .42, 4, 12)); for (const p of [this.head, this.torso]) { p.visible = false; p.userData.mate = id; game.scene.add(p); }
    const c = document.createElement('canvas'); c.width = 256; c.height = 80; const k = c.getContext('2d'); k.fillStyle = COLORS[id]; k.beginPath(); k.roundRect ? k.roundRect(8, 6, 240, 68, 32) : k.rect(8, 6, 240, 68); k.fill(); k.fillStyle = '#fff'; k.font = '900 44px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('玩家 ' + id, 128, 43); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.tag = new THREE.Mesh(tagG, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); this.tag.renderOrder = 4; game.scene.add(this.tag);
    this.tool = null; this.low = 0; this.spoon = makeSpoon(); this.spoon.visible = false; game.scene.add(this.spoon); g.visible = this.tag.visible = false;
  }
  get pos() { return this.g.position; }
  get yaw() { return this.state ? this.state.yaw : 0; }
  hand(s) { return wp(this.B['hand' + s]); }
  boneNear(p) { return Customer.prototype.boneNear.call(this, p); }
  /** 斷線中：半透明 */
  away(v) { this.off = v; for (const m of this.own) { m.transparent = v; m.opacity = v ? .45 : 1; m.needsUpdate = true; } }
  /** 被砸到：縮一下，換成痛的表情 */
  hurt() { this.ouch = 1; this.hurtT = 1.1; if (this.face) this.face[0].map = face('hurt'); }
  /** s：這一刻的身體（已經內插好） */
  update(dt, s, eye) {
    if (!s) return; const g = this.g, B = this.B, D = this.dim, first = !this.state; this.state = s; const ox = g.position.x, oz = g.position.z; g.position.set(s.x, 0, s.z); g.rotation.y = s.yaw + Math.PI; if (first) { g.visible = this.tag.visible = true; } else if (dt > 0) this.speed = damp(this.speed, Math.min(3.4, Math.hypot(s.x - ox, s.z - oz) / dt), 9, dt); this.ph += cadence(this.speed, this.dim.leg) * dt;
    this.ouch = damp(this.ouch, 0, 4, dt); this.jolt = this.jolt > .001 ? damp(this.jolt, 0, 4.5, dt) : 0; if (this.hurtT > 0 && (this.hurtT -= dt) <= 0 && this.face) this.face[0].map = this.face[1];
    for (const [b, [p, q]] of this.rest) { b.position.copy(p); b.quaternion.copy(q); } const mv = clamp(this.speed / .9, 0, 1), rot = (b, x, y = 0, z = 0) => b.quaternion.premultiply(q1.setFromEuler(new THREE.Euler(x, y, z))); B.hips.position.y += Math.abs(Math.sin(this.ph)) * .02 * mv - (.02 + tread(0, this.speed, D.leg).down) * mv; rot(B.spine, .05 * mv + clamp(-s.pitch, 0, 1) * .16 - this.ouch * .3 - this.jolt * .4); rot(B.head, clamp(-s.pitch, -.5, .7) * .7 - this.ouch * .3 - this.jolt * .2); this.low = damp(this.low, s.flags & 64 ? 1 : 0, 11, dt); if (this.low > .01) { B.hips.position.y -= (D.foot + .42) * this.low; B.hips.position.z -= .12 * this.low; rot(B.spine, -.35 * this.low); } /* 被打倒：坐在地上 */ g.updateMatrixWorld(true);
    const L = (x, y, z) => g.localToWorld(V(x, y, z)), fw = V(0, 0, 1).transformDirection(g.matrixWorld), bk = fw.clone().negate(), yq = new THREE.Quaternion().setFromAxisAngle(UP, s.yaw), at = {};
    for (const [k, x, o] of [['L', 1, 0], ['R', -1, Math.PI]]) {
      const a = this.ph + o, st = tread(a, this.speed, D.leg); ik(B['upperLeg' + k], B['lowerLeg' + k], B['foot' + k], L(x * D.fx * 1.05, D.foot + st.y * mv, st.z * mv + .42 * this.low), fw);
      const h = s[k], p = V(...h.p).applyQuaternion(yq).add(V(s.x, 1.6, s.z)); ik(B['upperArm' + k], B['lowerArm' + k], B['hand' + k], p, bk.clone().add(V(x * .5, -.7, 0).applyQuaternion(g.quaternion))); at[k] = [this.hand(k), yq.clone().multiply(q1.fromArray(h.q))];
    }
    this.carry(dt, at, s); const lit = !!(s.flags & 2); this.spoon.visible = lit; if (lit) { this.spoon.position.copy(at.L[0]).add(V(0, -.05, 0)).addScaledVector(fw, .06); this.spoon.quaternion.copy(yq); }
    const hp = wp(B.head); this.head.position.copy(hp).y += .09; const c = wp(B.chest), u = wp(B.hips); this.torso.quaternion.setFromUnitVectors(UP, c.clone().sub(u).normalize()); this.torso.position.copy(c.lerp(u, .55)); this.head.updateMatrixWorld(); this.torso.updateMatrixWorld();
    const T = this.tag; T.position.set(hp.x, hp.y + .52, hp.z); T.rotation.set(0, Math.atan2(eye.x - hp.x, eye.z - hp.z), 0); T.scale.setScalar(clamp(.7 + T.position.distanceTo(eye) * .12, .8, 1.9));
  }
  /** 手上的東西：位置跟著手，彎曲用對方傳來的，不自己模擬 */
  carry(dt, at, s) {
    const h = this.item, y = s.yaw; if (h) {
      const t = h.base ? h.hand : 'shake', o = this.palm[t] || this.palm.cone, p = o.clone().applyQuaternion(at.R[1]).add(at.R[0]).add(V(0, .01, -.03).applyAxisAngle(UP, y)); h.root.position.copy(p).add(V(0, -(h.grip || 0), t === 'spoon' ? -SPOON.back : 0).applyAxisAngle(UP, y)); h.root.rotation.set(0, y, 0); look(h, dt, s);
    }
    if (this.tool) { const t = this.tool; t.m.quaternion.copy(at.R[1]).multiply(t.q); t.m.position.copy(t.p).applyQuaternion(at.R[1]).add(at.R[0]); t.m.visible = this.g.visible; }
    if (this.purse) { const m = this.purse.mesh; if (m.parent !== this.game.scene) this.game.scene.add(m); m.position.copy(at.L[0]).add(V(0, .045, -.05).applyAxisAngle(UP, y)); m.rotation.set(0, y, 0); }
  }
  dispose() { if (this.tool) this.tool.m.removeFromParent(); this.game.scene.remove(this.g, this.head, this.torso, this.tag, this.spoon); this.torso.geometry.dispose(); this.tag.material.map.dispose(); this.tag.material.dispose(); for (const m of this.own) m.dispose(); for (const s of [...this.skins, ...this.far]) s.skeleton && s.skeleton.dispose(); }
}
/** 別人手上那疊：更新配料、霜淇淋、彎曲 */
export function look(h, dt, s) {
  if (!h.bend) { h.update(dt, !!(s.flags & 8)); return; }
  for (const i of h.items) { if (i.heap) i.heap.update(dt); if (i.pop < 1) i.pop = Math.min(1, i.pop + dt * 5); if (i.type === 'soft' && !i.eaten) { i.soft.settle(dt); h.top = Math.max(i.base, i.soft.top, h.top); } }
  const b = h.bend.value, k = 1 - Math.exp(-18 * dt); b.x += (s.bx - b.x) * k; b.y += (s.bz - b.y) * k; h.place();
}
