// 店裡一模一樣的東西（桌椅、配料盒、杯子…）合成一次畫完。原本的物件都還在，位置、材質、顯示照舊由它們決定
import * as THREE from 'three';
const NONE = new THREE.Matrix4().makeScale(0, 0, 0), seen = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
export class Batch {
  /** scene 底下現有的東西；movers 是會被推動的（桌椅的群組） */
  constructor(scene, movers = [], min = 3) {
    this.sets = []; this.movers = movers.map(g => ({ g, k: '' })); const by = new Map();
    scene.traverse(m => { if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || Array.isArray(m.material) || m.material.transparent || m.morphTargetInfluences || m.userData.label || m.renderOrder || m.layers.mask !== 1 || !m.frustumCulled || !seen(m)) return; const k = [m.geometry.uuid, m.material.uuid, m.castShadow, m.receiveShadow].join(); by.has(k) ? by.get(k).push(m) : by.set(k, [m]); });
    for (const l of by.values()) {
      if (l.length < min) continue; const a = l[0], base = a.material, mt = base.clone(); mt.onBeforeCompile = base.onBeforeCompile; mt.customProgramCacheKey = base.customProgramCacheKey; const I = new THREE.InstancedMesh(a.geometry, mt, l.length); I.castShadow = a.castShadow; I.receiveShadow = a.receiveShadow; I.raycast = () => { }; I.name = 'batch'; scene.add(I);
      this.sets.push({ I, base, l: l.map(m => ({ m, on: null, w: new THREE.Matrix4() })) });
    }
    this.update();
  }
  /** 畫面更新前呼叫 */
  update() {
    for (const q of this.movers) { const p = q.g.position, r = q.g.quaternion, k = p.x + ',' + p.y + ',' + p.z + ',' + r.x + ',' + r.y + ',' + r.z + ',' + r.w; if (k !== q.k) { q.k = k; q.g.updateWorldMatrix(true, true); } }
    for (const s of this.sets) {
      let ch = false; s.l.forEach((e, i) => { const m = e.m, same = m.material === s.base, on = same && seen(m); if (on !== e.on) { e.on = on; m.layers.mask = same ? 2 : 1; /* 換了材質（還沒解鎖的黑色輪廓）就自己畫 */ e.w.copy(on ? m.matrixWorld : NONE); s.I.setMatrixAt(i, e.w); ch = true; } else if (on && !e.w.equals(m.matrixWorld)) { e.w.copy(m.matrixWorld); s.I.setMatrixAt(i, e.w); ch = true; } else if (!on) m.layers.mask = same ? 2 : 1; });
      if (ch) { s.I.instanceMatrix.needsUpdate = true; s.I.boundingSphere = null; s.I.visible = s.l.some(e => e.on); }
    }
  }
}
