// 手與手臂：距離場建模、骨架手指、雙骨手臂反向運動
import * as THREE from 'three';
import { meshSDF, smin, capsule, box } from './sdf.js';
import { mat, V, damp } from './kit.js';

// 右手的骨架尺寸（公尺）。手指朝 -Z、掌心朝 -Y、拇指在 -X；左手把 X 反過來
const FING = [
  { p: [-.031, .001, -.083], fan: .13, l: [.036, .024, .02], r: [.0104, .0097, .0088] },
  { p: [-.0105, .003, -.088], fan: .03, l: [.040, .027, .021], r: [.0106, .0099, .009] },
  { p: [.0105, .002, -.085], fan: -.06, l: [.037, .025, .021], r: [.0102, .0095, .0087] },
  { p: [.0305, -.001, -.076], fan: -.17, l: [.029, .019, .018], r: [.0092, .0086, .008] }];
const TH = { p: [-.026, -.006, -.022], d: [-.62, -.22, -.75], to: [.75, -.62, -.1], l: [.040, .031, .025], r: [.0145, .0122, .0106] };

// 手勢：四指三節彎曲、拇指三節彎曲（後面兩個可省略：拇指根部往手指那邊、往掌心前面轉多少）
const f4 = (a, b, c, k = 0) => [0, 1, 2, 3].map(i => [a + k * i, b + k * i, c]);
export const POSE = {
  empty: { f: f4(.1, .2, .14, .05), t: [-.05, .1, .1] },
  open: { f: f4(.06, .1, .06, .02), t: [-.1, .05, .05] },
  scoop: { f: f4(.3, .36, .26), t: [.3, .15, .1] },
  cradle: { f: f4(.42, .4, .3), t: [.05, .15, .15] },
  // 下面每一種都照那樣東西的外形算出來：手指貼在外面，不會穿進去（tests/hands_mesh.mjs 會檢查）
  cone: { f: [[.44, .82, .07], [.89, .46, .41], [1, .28, .34], [1, .1, .31]], t: [-.32, .58, .38, -.7, .18] },
  cup: { f: [[.62, .37, .29], [.84, .3, .33], [.86, .23, .26], [.77, .2, .1]], t: [-.4, .3, .76, -.59, .06] },
  bowl: { f: [[.66, .1, .15], [.84, .1, .07], [.9, .1, .06], [.88, .09, .05]], t: [-.31, .3, .26, -.66, -.01] },
  round: { f: [[.57, .1, .16], [.55, .18, .16], [.55, .13, .12], [.62, .1, .06]], t: [.04, .05, .16, -.05, -.08] }, // 托著番茄
  drape: { f: [[.54, .45, .24], [.25, .31, .22], [.46, .27, .19], [.84, .27, .12]], t: [.05, .15, .17, -.02, .02] }, // 香蕉皮
  plate: { f: [[.49, .1, .12], [.49, .09, .11], [.44, .08, .06], [.45, .08, .05]], t: [.03, .05, .07, .08, .01] }, // 指尖頂著派盤
  tank: { f: [[1.27, .09, .05], [1.14, .09, .06], [1, .1, .16], [.56, .24, .37]], t: [.6, .04, .04, -.12, .01] }, // 滅火器的瓶身
  spoon: { f: [[1.01, 1.31, .68], [1.29, 1.28, .71], [1.35, 1.12, .79], [.65, 2.07, 1.14]], t: [.46, .91, .8, .57, .09] }, // 湯匙的細柄
  pole: { f: f4(1.18, 1.3, .8, .04), t: [.45, .9, .8, .6] }, // 拖把柄
  money: { f: f4(.02, .04, .03, .03), t: [-.15, .02, .02] },
  grip: { f: [[1.02, .42, .73], [1.28, .52, .66], [1.26, .43, .8], [1.32, .6, .8]], t: [-.25, .43, .73, .7, .43] }, // 水槍、油漆槍的握把
  club: { f: [[.89, 1.37, .5], [1.26, 1.12, .85], [1.24, .96, .86], [1.02, .69, .79]], t: [.34, .83, .69, .6] }, // 握逼逼槌：每根手指都貼著握柄（照骨架和柄的粗細算出來的）
};
const Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
// 手掌方向（右手，相對於身體面向）；左手取鏡像
export const ORI = {
  thumbUp: Q(.12, .12, -Math.PI / 2),    // 拇指朝上、掌心朝左
  hold: Q(.05, .25, -Math.PI / 2),
  bowl: Q(.037, .249, -1.661),           // 碗壁是斜的，手掌跟著斜
  dig: Q(-1.35, .1, .1),                 // 手指朝下插入
  palmUp: Q(.25, .15, -Math.PI + .15),   // 掌心轉向上
  spoon: Q(-.6, 0, 0).multiply(Q(.05, .25, -Math.PI / 2)),   // 握湯匙：拳頭往前傾，柄朝前上方
  reach: Q(-.25, .1, -.5),
};
export const mirrorQ = q => new THREE.Quaternion(q.x, -q.y, -q.z, q.w);

function buildHand(side) {
  const m = p => [p[0] * side, p[1], p[2]], bones = [], segs = [];
  const root = new THREE.Bone(); bones.push(root); segs.push({ palm: true });
  const fingers = FING.map((F, fi) => {
    const dir = V(-Math.sin(F.fan) * side, 0, -Math.cos(F.fan)), q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), F.fan * side), chain = []; let par = root, pos = V(...m(F.p));
    F.l.forEach((l, i) => { const b = new THREE.Bone(); if (i) b.position.set(0, 0, -F.l[i - 1]); else { b.position.copy(pos); b.quaternion.copy(q); } par.add(b); par = b; bones.push(b); chain.push(b); const e = pos.clone().addScaledVector(dir, l); segs.push({ f: fi, i, a: pos.toArray(), b: e.toArray(), ra: F.r[i], rb: F.r[i + 1] || F.r[i] * .9 }); pos = e; });
    return chain;
  });
  const td = V(...m(TH.d)).normalize(), tq = new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), td), axis = td.clone().cross(V(...m(TH.to))).normalize().applyQuaternion(tq.clone().invert()), thumb = [];
  { let par = root, pos = V(...m(TH.p)); TH.l.forEach((l, i) => { const b = new THREE.Bone(); if (i) b.position.set(0, 0, -TH.l[i - 1]); else { b.position.copy(pos); b.quaternion.copy(tq); } b.userData.q0 = b.quaternion.clone(); par.add(b); par = b; bones.push(b); thumb.push(b); const e = pos.clone().addScaledVector(td, l); segs.push({ f: 4, i, a: pos.toArray(), b: e.toArray(), ra: TH.r[i], rb: TH.r[i + 1] || TH.r[i] * .88 }); pos = e; }); }
  const palm = (x, y, z) => { let d = box(x, y, z, [0, 0, -.046], [.041, .0145, .043], .0135); d = smin(d, capsule(x, y, z, m([.028, -.004, -.02]), m([.03, -.005, -.055]), .0145, .013), .012); d = smin(d, capsule(x, y, z, m([-.018, -.006, -.02]), m([-.032, -.008, -.045]), .0155, .012), .014); return smin(d, capsule(x, y, z, [0, 0, -.01], [0, 0, .05], .024, .023), .02); };
  const fd = segs.slice(1), by = [0, 1, 2, 3, 4].map(k => fd.filter(s => s.f === k));
  const sdf = (x, y, z) => { let F = 1; for (const l of by) { let d = 1; for (const s of l) d = smin(d, capsule(x, y, z, s.a, s.b, s.ra, s.rb), .004); F = Math.min(F, d); } return smin(palm(x, y, z), F, .011); };
  // 框要包住整隻手：拇指尖到 x -.096、y -.037，中指尖到 z -.184、手腕到 z .073，框太小指尖會被切成破洞（tests/hands_mesh.mjs 會檢查）
  const g = meshSDF(sdf, side > 0 ? [-.1072, -.0492, -.1972] : [-.066, -.0492, -.1972], side > 0 ? [.066, .026, .0776] : [.1072, .026, .0776], .0038);
  const P = g.attributes.position, si = [], sw = [];
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let best = 0, bd = 1; fd.forEach(s => { const d = capsule(x, y, z, s.a, s.b, s.ra, s.rb); if (d < bd) { bd = d; best = s.f; } });
    const w = [[0, 1 / Math.pow(Math.max(palm(x, y, z), 0) + .003, 3)]];
    segs.forEach((s, k) => { if (s.f === best) w.push([k, 1 / Math.pow(Math.max(capsule(x, y, z, s.a, s.b, s.ra, s.rb), 0) + .003, 3)]); });
    w.sort((a, b) => b[1] - a[1]); const t = w.slice(0, 4), sum = t.reduce((a, b) => a + b[1], 0); for (let k = 0; k < 4; k++) { si.push(t[k] ? t[k][0] : 0); sw.push(t[k] ? t[k][1] / sum : 0); }
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  // 骨架不放進場景：矩陣只含手自己的小座標，走到店裡哪個角落精度都一樣，也不受移動影響
  const mesh = new THREE.SkinnedMesh(g, mat('clay', 0xf0bd98)); root.updateMatrixWorld(true); mesh.bindMode = THREE.DetachedBindMode; mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4()); mesh.frustumCulled = false;
  return { mesh, root, fingers, thumb, axis };
}
const L1 = .3, L2 = .27, X = V(1, 0, 0), UP = V(0, 1, 0), TQ = new THREE.Quaternion(), IQ = new THREE.Quaternion(), MX = new THREE.Matrix4(), FAN = [1, -1].map(s => FING.map(F => new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), F.fan * s)));
export class Arm {
  constructor(side, scene) {
    this.side = side; this.hand = buildHand(side); this.root = new THREE.Group(); scene.add(this.root); this.grip = new THREE.Group(); this.grip.add(this.hand.mesh); this.root.add(this.grip);
    const cloth = mat('clay', 0xe2cda4), up = meshSDF((x, y, z) => capsule(x, y, z, [0, 0, 0], [0, 0, -L1], .062, .052), [-.075, -.075, -L1 - .07], [.075, .075, .075], .013);
    const fo = meshSDF((x, y, z) => { const w = Math.sin(z * 90) * .0016 + Math.sin(z * 47 + x * 30) * .0016; return smin(capsule(x, y, z, [0, 0, 0], [0, 0, -L2 + .035], .053, .036) + w, capsule(x, y, z, [0, 0, -L2 + .045], [0, 0, -L2 + .025], .041, .041), .008); }, [-.066, -.066, -L2 - .03], [.066, .066, .066], .009);
    this.up = new THREE.Mesh(up, cloth); this.fo = new THREE.Mesh(fo, cloth); this.root.add(this.up, this.fo);
    for (const o of [this.up, this.fo]) o.frustumCulled = false;
    this.pos = V(); this.vel = V(); this.spin = V(); this.goal = new THREE.Quaternion(); this.fix = new THREE.Quaternion(); this.fv = [0, 1, 2, 3, 4].map(() => [0, 0, 0, 0, 0]); this.quat = new THREE.Quaternion(); this.cur = { f: f4(.3, .3, .2), t: [.1, .1, .1, 0, 0] };
  }
  /** 全部是身體座標（原點在眼睛、-Z 是正前方），root 每格跟著鏡頭走。位置和角度都用臨界阻尼：起步、轉向都是漸變，不會甩過頭 */
  update(dt, shoulder, target, quat, pose, k = 14) {
    { const w = k * 1.35, x = this.pos.sub(target), t = x.clone().multiplyScalar(w).add(this.vel).multiplyScalar(dt), e = Math.exp(-w * dt); this.vel.addScaledVector(t, -w).multiplyScalar(e); x.add(t).multiplyScalar(e).add(target); }
    { // 角度：走最短的方向；快到 180 度時維持原本的方向，不會中途反轉
      const w = Math.min(22, k * 1.2); quat = this.goal.slerp(quat, 1 - Math.exp(-15 * dt)); const q = TQ.copy(this.quat).multiply(IQ.copy(quat).invert()), x = V(q.x, q.y, q.z), s = x.length(); let a = 2 * Math.atan2(s, q.w); if (a > Math.PI) a -= Math.PI * 2; if (s > 1e-6) x.multiplyScalar(a / s); if (Math.abs(a) > 2.6 && x.dot(this.spin) > 0 && this.spin.length() > 1) x.multiplyScalar(1 - Math.PI * 2 / Math.abs(a));
      const t = x.clone().multiplyScalar(w).add(this.spin).multiplyScalar(dt), e = Math.exp(-w * dt); this.spin.addScaledVector(t, -w).multiplyScalar(e); x.add(t).multiplyScalar(e); const l = x.length(); this.quat.copy(quat); if (l > 1e-7) this.quat.premultiply(TQ.setFromAxisAngle(x.divideScalar(l), l)); this.quat.normalize();
    }
    this.grip.position.copy(this.pos); this.grip.quaternion.copy(this.quat);
    const w = V(0, 0, .035).applyQuaternion(this.quat).add(this.pos), s = shoulder.clone(), d = w.clone().sub(s), len = d.length(), max = (L1 + L2) * .985;
    if (len > max) s.addScaledVector(d.normalize(), len - max);
    d.copy(w).sub(s); const L = Math.max(d.length(), .06); d.normalize();
    const a = (L1 * L1 - L2 * L2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    // 手肘固定朝身體外側下方，手掌只能把它稍微帶偏，所以不會翻面
    const pole = V(this.side * .75, -.75, .3); pole.addScaledVector(d, -pole.dot(d)).normalize(); const hz = V(0, 0, 1).applyQuaternion(this.quat); hz.addScaledVector(d, -hz.dot(d)); pole.addScaledVector(hz, .62).normalize();
    const e = s.clone().addScaledVector(d, a).addScaledVector(pole, h), top = V(0, 1, 0).applyQuaternion(this.quat);
    const aim = (o, p, q, up) => { o.position.copy(p); const z = p.clone().sub(q).normalize(), x = up.clone().cross(z).normalize(); o.quaternion.setFromRotationMatrix(MX.makeBasis(x, z.clone().cross(x), z)); };
    aim(this.up, shoulder, e, pole); this.up.scale.z = Math.max(1, shoulder.distanceTo(e) / L1); const f = w.clone().sub(e).normalize(); top.addScaledVector(f, -top.dot(f)); aim(this.fo, e, w, pole.clone().addScaledVector(f, -pole.dot(f)).normalize().addScaledVector(top, .5)); { // 手腕最多彎到約 75 度，超過的部分讓手掌順著前臂
      const n = V(0, 0, -1).applyQuaternion(this.quat), b = n.angleTo(f), m = b < 1.05 ? b : 1.05 + .27 * (1 - Math.exp(-(b - 1.05) / .27)); TQ.identity(); if (b - m > 1e-4) TQ.setFromAxisAngle(n.clone().cross(f).normalize(), b - m); this.fix.slerp(TQ, 1 - Math.exp(-16 * dt)); this.grip.quaternion.premultiply(this.fix); this.wristBend = n.applyQuaternion(this.fix).angleTo(f); } // 前臂分擔一部分手腕的旋轉
    { // 做到一半被打飛、衝刺經過目標：手腕最多每秒轉 830 度，加速、追上都是漸變。一般動作碰不到這個上限
      const q = this.grip.quaternion, S = this.shown ||= q.clone(), d = S.angleTo(q), m = Math.min(14.5, (this.tw || 0) + 4) * dt; if (d > m) this.ease = .4; else this.ease = Math.min(1, (this.ease ?? 1) + dt * 4); const l = Math.min(m, Math.max(d * this.ease, Math.min(d, ((this.tw || 0) - 4) * dt))); if (dt > 0) this.tw = l / dt; if (d - l > 1e-4) q.copy(S.rotateTowards(q, l)); else S.copy(q); }
    const c = this.cur, H = this.hand, W = 20, E = Math.exp(-W * dt), to = (arr, v, j, g) => { const x = arr[j] - g, t = (v[j] + W * x) * dt; v[j] = (v[j] - W * t) * E; arr[j] = g + (x + t) * E; };
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { to(c.f[i], this.fv[i], j, pose.f[i][j]); const b = H.fingers[i][j]; b.quaternion.setFromAxisAngle(X, -c.f[i][j]); if (!j) b.quaternion.premultiply(FAN[this.side > 0 ? 0 : 1][i]); }
    for (let j = 0; j < 3; j++) { to(c.t, this.fv[4], j, pose.t[j]); H.thumb[j].quaternion.copy(H.thumb[j].userData.q0).multiply(TQ.setFromAxisAngle(H.axis, c.t[j])); }
    for (const j of [3, 4]) { to(c.t, this.fv[4], j, pose.t[j] || 0); if (c.t[j]) H.thumb[0].quaternion.premultiply(TQ.setFromAxisAngle(j > 3 ? X : UP, c.t[j] * (j > 3 ? 1 : this.side))); } // 第四個數字：拇指根部往手指那邊繞，握細柄用；第五個：往掌心前面繞，握杯子、甜筒用
    H.root.updateMatrixWorld(true);
  }
}
