// 店裡一模一樣的東西（桌椅、配料盒、杯子…）合成一次畫完。原本的物件都還在，位置、材質、顯示照舊由它們決定
import * as THREE from 'three';
const deep = {};
/** 影子用的材質：三種畫法（一般用內建的、合批、骨架）各用自己的一份。共用同一份時，three 每遇到不同種類就要重新決定著色器 */
export function shadowKind(o) {
  if (!o.isInstancedMesh && !o.isSkinnedMesh) return; const g = o.geometry.morphAttributes, k = [!!o.isInstancedMesh, !!o.isSkinnedMesh, !!o.instanceColor, !!g.position, !!g.normal, !!g.color].join(); o.customDepthMaterial = deep[k] ||= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
}
/** 雙面的透明玻璃：three 每格把同一份材質改成背面、再改成正面，兩次都要重設。拆成背面、正面兩件，畫的順序和結果一樣 */
export function twoPass(root) {
  const l = []; root.traverse(o => { const m = o.material; if (o.isMesh && m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) l.push(o); });
  for (const o of l) { const f = o.clone(false), m = o.material; o.material = m.clone(); f.material = m.clone(); o.material.side = THREE.BackSide; f.material.side = THREE.FrontSide; o.material.shadowSide = f.material.shadowSide = THREE.DoubleSide; o.parent.add(f); }
}
const NONE = new THREE.Matrix4().makeScale(0, 0, 0), seen = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
export class Batch {
  /** scene 底下現有的東西；movers 是會被推動的（桌椅的群組） */
  constructor(scene, movers = [], min = 3) {
    this.sets = []; this.movers = movers.map(g => ({ g, k: new Float64Array(7).fill(NaN) })); const by = new Map();
    scene.traverse(m => { if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || Array.isArray(m.material) || m.material.transparent || m.morphTargetInfluences || m.userData.label || m.renderOrder || m.layers.mask !== 1 || !m.frustumCulled || !seen(m)) return; const k = [m.geometry.uuid, m.material.uuid, m.castShadow, m.receiveShadow].join(); by.has(k) ? by.get(k).push(m) : by.set(k, [m]); });
    for (const l of by.values()) {
      if (l.length < min) continue; const a = l[0], base = a.material, mt = base.clone(); mt.onBeforeCompile = base.onBeforeCompile; mt.customProgramCacheKey = base.customProgramCacheKey; const I = new THREE.InstancedMesh(a.geometry, mt, l.length); I.castShadow = a.castShadow; I.receiveShadow = a.receiveShadow; I.raycast = () => { }; I.name = 'batch'; shadowKind(I); scene.add(I);
      this.sets.push({ I, base, l: l.map(m => ({ m, on: null, w: new THREE.Matrix4() })) });
    }
    this.update();
  }
  /** 畫面更新前呼叫 */
  update() {
    for (const q of this.movers) { const p = q.g.position, r = q.g.quaternion, k = q.k; if (k[0] !== p.x || k[1] !== p.y || k[2] !== p.z || k[3] !== r.x || k[4] !== r.y || k[5] !== r.z || k[6] !== r.w) { k[0] = p.x; k[1] = p.y; k[2] = p.z; k[3] = r.x; k[4] = r.y; k[5] = r.z; k[6] = r.w; q.g.updateWorldMatrix(true, true); } }
    for (const s of this.sets) {
      let ch = false; for (let i = 0; i < s.l.length; i++) { const e = s.l[i], m = e.m, same = m.material === s.base, on = same && seen(m); if (on !== e.on) { e.on = on; m.layers.mask = same ? 2 : 1; /* 換了材質（還沒解鎖的黑色輪廓）就自己畫 */ e.w.copy(on ? m.matrixWorld : NONE); s.I.setMatrixAt(i, e.w); ch = true; } else if (on && !e.w.equals(m.matrixWorld)) { e.w.copy(m.matrixWorld); s.I.setMatrixAt(i, e.w); ch = true; } else if (!on) m.layers.mask = same ? 2 : 1; }
      if (ch) { s.I.instanceMatrix.needsUpdate = true; s.I.boundingSphere = null; s.I.visible = s.l.some(e => e.on); }
    }
  }
}
