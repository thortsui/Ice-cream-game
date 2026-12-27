// 店裡的小特效：客人開心、生氣、黑道發火、錢發亮、丟東西和衝刺的風……全部共用一個粒子系統，一次畫完
// 只看畫面上已經有的狀態（客人的評分、情緒、飛在半空的東西、手上的東西），所以多人時每支手機各自算，不多傳資料。只管好看，不影響玩法
import * as THREE from 'three';
import { V, clamp, FLAVOR } from './kit.js';

/* ---------- 可調整的數值 ---------- */
/** max：畫面上最多幾顆；far：超過幾公尺就不畫；slow：每格超過幾秒算跑得慢，數量減半 */
export const SPARK = {
  max: 260, far: 9.5, slow: 1 / 32,
  happy: { from: 70, burst: [9, 26], keep: 8, eat: 2.4 }, // 幾分以上算滿意；咬第一口噴幾顆（剛好滿意～滿分）；品嘗時、坐著吃時每秒幾顆
  steam: 14, flame: 46, // 生氣時每秒幾團蒸氣；黑道發火時每秒幾朵火
  gold: 14, // 地上、托盤上的錢每秒閃幾顆
  wind: { step: .3, side: [.1, .24], fast: 4.5 }, // 飛行中每隔幾公尺一條風線、離路線多遠；超過每秒幾公尺才有風
  dash: 260, // 衝刺時每秒幾條風線
};
/** 形狀編號，和著色器裡的順序一樣 */
const STAR = 0, HEART = 1, HALO = 2, PUFF = 3, VEIN = 4, LINE = 5, FLAME = 6, COIN = 7, RING = 8;
const GOLD = 0xffb91c, SUN = 0xffd95a, CORAL = 0xff6f7d, BLUE = 0x5b9bd0, SKY = 0x9cc9ea, STEAM = 0xf4f1ec, RED = 0xe5342b, FIRE = 0xff7a1a, SOOT = 0x5a3634, CREAM = 0xfff2cf;
const DOWN = new Set(['stagger', 'fall', 'slip']), GUST = [[.75, .34], [1.5, .5]];
const F = (a, b) => a + (b - a) * Math.random(), T = V(), D = V(), A = V(), UP = V(0, 1, 0), C = new THREE.Color();

const VERT = `attribute vec3 iP;attribute vec4 iA;attribute vec4 iC;attribute vec3 iD;uniform float asp;varying vec2 u;varying vec4 c;varying float k;
void main(){u=position.xy;c=iC;k=iA.z;vec4 q=viewMatrix*vec4(iP,1.);float z=-q.z,s=iA.x;vec2 p=position.xy;
if(k>4.5&&k<5.5){vec4 e=viewMatrix*vec4(iP+iD,1.);if(e.z>-.08)e=mix(q,e,clamp((-.08-q.z)/(e.z-q.z),0.,1.));vec2 a=q.xy/max(.05,-q.z),b=e.xy/max(.05,-e.z),t=b-a;float l=length(t);t=l>1e-5?t/l:vec2(1.,0.);vec4 m=mix(q,e,p.x*.5+.5);m.xy+=vec2(-t.y,t.x)*p.y*s;q=m;}
else{float n=sin(iA.y),o=cos(iA.y);q.xy+=mat2(o,n,-n,o)*p*s;}
gl_Position=projectionMatrix*q;vec4 h=projectionMatrix*viewMatrix*vec4(iP,1.);vec2 m=h.xy/max(.01,h.w)*vec2(asp,1.);
c.a*=smoothstep(.22,.5,z)*mix(smoothstep(.05,.17,length(m)),1.,smoothstep(1.5,2.3,z));}`; // 貼到鏡頭前就淡掉；近的東西不蓋住畫面正中央
const FRAG = `varying vec2 u;varying vec4 c;varying float k;
float seg(vec2 p,vec2 a,vec2 b){p-=a;b-=a;return length(p-b*clamp(dot(p,b)/dot(b,b),0.,1.));}
void main(){vec2 p=u;float r=length(p),a=0.,g=0.;vec3 q=c.rgb;
if(k<.5){vec2 b=abs(p);float s=pow(b.x+.0001,.55)+pow(b.y+.0001,.55);a=smoothstep(1.,.86,s);q=mix(q,vec3(1.,.99,.9),smoothstep(.8,.35,s));float h=max(0.,1.-r);a=max(a,h*h*.4);g=.12;}
else if(k<1.5){vec2 h=vec2(abs(p.x),p.y*1.02+.12)*1.12;float d=h.x+h.y>1.?length(h-vec2(.25,.75))-.3536:min(length(h-vec2(0.,1.)),length(h-.5*max(h.x+h.y,0.)));d=h.x+h.y>1.?d:d*sign(h.x-h.y);a=smoothstep(.03,-.03,d-.02);h=p-vec2(-.34,.36);q=mix(q*(.86+.2*(p.y*.5+.5)),vec3(1.),smoothstep(.24,.1,length(h))*.75);}
else if(k<2.5){float h=max(0.,1.-r);a=h*h*(3.-2.*h);g=.25;}
else if(k<3.5){float w=.8+.07*sin(atan(p.y,p.x)*5.+c.g*30.);a=smoothstep(w,w-.22,r);q*=.84+.2*smoothstep(-.7,.6,p.y-p.x*.4);}
else if(k<4.5){vec2 b=abs(p);if(b.y>b.x)b=b.yx;float d=min(seg(b,vec2(.24,.24),vec2(.86,.2)),seg(abs(p).yx,vec2(.24,.24),vec2(.86,.2)));d=min(d,seg(abs(p),vec2(.24,.24),vec2(.86,.2)));a=smoothstep(.17,.11,d);q=mix(q,q*.7,smoothstep(.06,.14,d));}
else if(k<5.5){float x=p.x*.5+.5,w=sin(min(1.,x*1.15)*3.1416);w=max(0.,w);a=smoothstep(1.,.2,abs(p.y)/max(.05,w))*w;q=mix(q,vec3(1.),smoothstep(.55,.05,abs(p.y))*.55);}
else if(k<6.5){float y=p.y*.5+.5,w=.62*sqrt(max(0.,y*1.6))*pow(max(0.,1.-y),.75)*1.5;a=smoothstep(w,w-.13,abs(p.x));float i=smoothstep(w*.72,w*.2,abs(p.x))*smoothstep(.85,.25,y);q=mix(q,vec3(1.,.86,.3),i);g=.15;}
else if(k<7.5){a=smoothstep(.94,.86,r);q*=r>.68?.82:1.06;q=mix(q,vec3(1.,.98,.85),smoothstep(.3,.0,abs(p.x+p.y*.5+.1))*.55*step(r,.68));}
else{a=smoothstep(.12,.0,abs(r-.86))*(.45+.55*sin(atan(p.y,p.x)*3.+c.g*20.)*.5+.27);}
a*=c.a;if(a<.004)discard;gl_FragColor=vec4(q*a,a*(1.-g));}`;

export class Sparks {
  /** x：{ scene, cam, coins, W(), arm } */
  constructor(game, x) {
    this.game = game; this.x = x; const N = SPARK.max, g = new THREE.InstancedBufferGeometry(), at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.at = [at('iP', 3), at('iA', 4), at('iC', 4), at('iD', 3)]; g.instanceCount = 0;
    this.u = { asp: { value: 1 } }; const m = this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
    m.frustumCulled = false; m.renderOrder = 4; m.raycast = () => { }; m.name = 'sparks'; x.scene.add(m);
    /* 全部的粒子開店時就建好，之後只改數字 */ this.l = Array.from({ length: N }, () => ({ p: V(), v: V(), d: V(), on: null, k: 0, s: 0, s1: 0, t: 0, life: 1, a: 1, r: 0, w: 0, g: 0, drag: 0, c: new THREE.Color(), tag: '' })); this.n = 0; this.q = 1; this.lag = 0; this.stats = {}; this.peak = 0; this.prev = [0, 0]; this.gi = 0; this.gt = 0; this.dt0 = 0; this.hand = V(); this.last = {};
  }
  /** 新的一顆；滿了就換掉最舊的 */
  add(tag, k, p, o) {
    let e; if (this.n < SPARK.max) e = this.l[this.n++]; else { let b = 0; for (let i = 1; i < this.n; i++) if (this.l[i].t / this.l[i].life > this.l[b].t / this.l[b].life) b = i; e = this.l[b]; } this.stats[tag] = (this.stats[tag] || 0) + 1; if (this.n > this.peak) this.peak = this.n;
    e.tag = tag; e.k = k; e.p.copy(p); e.v.set(o.x || 0, o.y || 0, o.z || 0); e.on = o.on || null; if (e.on) e.p.sub(e.on); e.s = o.s; e.s1 = o.s1 ?? o.s; e.t = -(o.wait || 0); e.life = o.life; e.a = o.a ?? 1; e.r = o.r || 0; e.w = o.w || 0; e.g = o.g || 0; e.drag = o.drag || 0; e.c.set(o.c); /* 直接當畫面上的顏色，不再換算 */ e.c.convertLinearToSRGB(); if (o.d) e.d.copy(o.d); else e.d.set(0, 0, 0); return e;
  }
  /** 每秒 n 顆，換算成這一格要幾顆 */
  rate(n, dt) { const v = n * dt * this.q; return Math.floor(v) + (Math.random() < v % 1 ? 1 : 0); }
  far(p) { return p.distanceTo(this.x.cam.position) > SPARK.far; }
  /** 從 p 往鏡頭反方向退 k 公尺，躲在人的後面 */
  behind(p, k) { return A.copy(p).sub(this.x.cam.position).setY(0).normalize().multiplyScalar(k).add(p); }

  /** 把 T 往畫面的左邊或右邊移 k 公尺：從哪裡看都在身體兩側，不會被身體擋住 */
  side(p, k) { A.copy(p).sub(this.x.cam.position).setY(0).normalize(); T.x -= A.z * k; T.z += A.x * k; }

  /* ---------- 客人 ---------- */
  /** 吃到第一口：越滿意越多，滿分還有柔光和一圈光 */
  happy(c, k) {
    const h = c.head.position, H = SPARK.happy, n = Math.round((H.burst[0] + (H.burst[1] - H.burst[0]) * k) * (this.q < 1 ? .6 : 1)), b = this.behind(h, .16), a0 = F(0, 6.28); T.copy(b).y -= .12; const q = this.behind(T, .1); this.add('happy', HALO, q, { on: h, s: .3, s1: .52 + .3 * k, life: 1.7, a: .42 + .3 * k, c: SUN }); if (k > .55) this.add('happy', RING, q, { on: h, s: .2, s1: .85, life: .6, a: .8, c: GOLD });
    for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283, f = F(.75, 1.15), heart = i % 3 === 0 && k > .15 || k > .8 && i % 2; T.copy(b); T.x += Math.cos(a) * .2; T.y += -.16 + F(-.1, .1); T.z += Math.sin(a) * .1; this.add('happy', heart ? HEART : STAR, T, { on: h, x: Math.cos(a) * .55 * f, y: F(.35, .95), z: Math.sin(a) * .3 * f, drag: 1.5, g: -.25, s: (heart ? F(.045, .07) : F(.06, .115)) * (.9 + .35 * k), life: F(1, 1.7), wait: i / n * .25, r: heart ? F(-.35, .35) : F(-.2, .2), w: heart ? 0 : F(-.8, .8), c: heart ? CORAL : i % 2 ? GOLD : SUN }); }
  }
  /** 之後走路、坐著吃的時候偶爾還會亮一下 */
  glow(c, k, n) {
    const h = c.head.position; for (; n > 0; n--) { const heart = Math.random() < .2 + .25 * k; T.copy(this.behind(h, .08)); this.side(h, F(.23, .4) * (Math.random() < .5 ? 1 : -1)); T.y += F(-.5, .14); this.add('happy', heart ? HEART : STAR, T, { on: h, y: F(.12, .28), s: heart ? .046 : F(.05, .09), life: F(.7, 1.1), r: F(-.3, .3), c: heart ? CORAL : GOLD }); }
  }
  /** 一般的生氣：頭頂兩邊噴白蒸氣、臉紅、冒青筋 */
  steam(c, n, big = 1) {
    const h = c.head.position; for (; n > 0; n--) { const s = Math.random() < .5 ? 1 : -1, y = c.yaw, x = Math.cos(y) * s, z = -Math.sin(y) * s; T.copy(h); T.x += x * .15; T.y += .12; T.z += z * .15; this.add('angry', PUFF, T, { on: h, x: x * F(.45, .8) * big, y: F(.25, .55), z: z * F(.45, .8) * big, drag: 2.4, g: -.5, s: .035, s1: F(.085, .13) * big, life: F(.5, .8), a: .92, r: F(0, 6), w: F(-1, 1), c: STEAM }); }
  }
  vein(c, tag = 'angry', col = RED) { const h = c.head.position, y = c.yaw, s = Math.random() < .5 ? 1 : -1; T.copy(h); T.x += Math.cos(y) * .2 * s; T.z -= Math.sin(y) * .2 * s; T.y += F(.12, .24); T.lerp(this.x.cam.position, .05); this.add(tag, VEIN, T, { on: h, x: Math.cos(y) * .1 * s, y: .16, s: .03, s1: .085, life: .8, r: F(-.3, .3), c: col }); }
  blush(c) { const h = c.head.position; T.copy(this.x.cam.position).sub(h).setLength(.21).add(h); T.y -= .04; this.add('angry', HALO, T, { on: h, s: .13, s1: .15, life: .55, a: .6, c: 0xff3a2e }); }
  /** 黑道發火：身上竄火、冒黑煙。被惹火（mad）之前不會叫到這裡 */
  fire(c, n) {
    const h = c.head.position, H = c.h || 1.6; for (; n > 0; n--) { const top = Math.random() < .5; T.copy(this.behind(h, .1)); this.side(h, top ? F(-.19, .19) : F(.27, .42) * (Math.random() < .5 ? 1 : -1)); T.y += top ? F(.12, .26) : -F(.12, H * .55); this.add('thug', FLAME, T, { on: h, y: F(.35, .75), s: F(.11, .18) * (top ? 1.2 : 1), s1: .03, life: F(.32, .55), a: .95, r: F(-.22, .22), c: Math.random() < .55 ? FIRE : RED }); }
  }
  soot(c, n) { const h = c.head.position; for (; n > 0; n--) { T.copy(this.behind(h, .12)); T.x += F(-.16, .16); T.y += .24; this.add('thug', PUFF, T, { on: h, x: F(-.12, .12), y: F(.4, .7), s: .05, s1: F(.12, .18), life: F(.7, 1), a: .5, r: F(0, 6), w: F(-1, 1), c: SOOT }); } }
  erupt(c) { const h = c.head.position; T.copy(this.behind(h, .2)).y -= .2; this.add('thug', RING, T, { on: h, s: .25, s1: .8, life: .45, a: .9, c: RED }); this.add('thug', HALO, T, { on: h, s: .4, s1: .8, life: .8, a: .6, c: FIRE }); this.fire(c, 14); this.soot(c, 4); for (let i = 0; i < 3; i++) this.vein(c, 'thug'); }
  /** 每位客人這一格的樣子。只看評分和情緒；黑道沒發火（mad）時走的路和一般客人一模一樣 */
  guest(c, dt) {
    const e = c.spark ||= { acc: null, mad: false, rage: 0, vein: 0 }, S = c.state, near = !this.far(c.head.position); if (c.acc !== undefined && c.acc !== e.acc) { e.acc = c.acc; if (near && S !== 'leave') { if (c.acc >= SPARK.happy.from) this.happy(c, (c.acc - SPARK.happy.from) / (100 - SPARK.happy.from)); else if (c.acc < 45) { this.steam(c, 4, .8); this.vein(c); } } }
    const mad = c.rough === 'thug' && !!c.mad, run = mad && c.hp <= 0; if (mad && !e.mad && near) this.erupt(c); e.mad = mad; const up = c.w.rage > e.rage + .3; e.rage = c.w.rage; if (!near) return;
    if (mad) { if (!run && S !== 'slip' && S !== 'fall') { this.fire(c, this.rate(SPARK.flame, dt)); this.soot(c, this.rate(5, dt)); if ((e.vein -= dt) <= 0) { e.vein = .9; this.vein(c, 'thug'); } } return; }
    const cross = S === 'angry' || S === 'aim' || S === 'storm' && !c.fear; if (cross) { this.steam(c, this.rate(SPARK.steam * (S === 'storm' ? .7 : 1), dt)); if ((e.vein -= dt) <= 0) { e.vein = .38; this.blush(c); if (Math.random() < .55) this.vein(c); } } else if (up) { this.steam(c, 5); this.vein(c); }
    else if (c.acc >= SPARK.happy.from && !c.wasHit && !c.fear && !DOWN.has(S)) { const k = (c.acc - 70) / 30, H = SPARK.happy; this.glow(c, k, this.rate((S === 'taste' || S === 'topay' || S === 'line' ? H.keep : H.eat) * (.5 + .5 * k), dt)); }
  }

  /* ---------- 錢 ---------- */
  /** 一把金光：出現、撿起、放進收銀機。on 給了就跟著它（拿在手上走路時不會拖著跑） */
  gold(p, n, o = {}) { const r = o.r || .1; if (this.far(p)) return; n = Math.ceil(n * (this.q < 1 ? .6 : 1)); this.add('money', HALO, p, { on: o.on, s: r, s1: r * 2.4, life: .55, a: .6, c: SUN }); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + F(-.2, .2), v = F(.5, 1.1) * (o.v || 1); T.copy(p); T.x += Math.cos(a) * r * .6; T.z += Math.sin(a) * r * .6; this.add('money', STAR, T, { on: o.on, x: Math.cos(a) * v * .6, y: F(.3, .95) * (o.v || 1), z: Math.sin(a) * v * .6, drag: 2.6, s: F(.035, .07) * (o.s || 1), life: F(.45, .85), w: F(-1, 1), c: i % 3 ? GOLD : SUN }); } }
  /** 收銀機進帳：金幣往上蹦 */
  till(p) { T.copy(p); D.copy(p).y += .1; this.gold(D, 12, { r: .14, v: 1.25 }); for (let i = 0; i < 7; i++) { T.copy(D); T.x += F(-.12, .12); this.add('till', COIN, T, { x: F(-.55, .55), y: F(1.3, 2.1), z: F(-.3, .3), g: 5, s: F(.028, .04), life: F(.6, .8), wait: i * .03, r: F(-.6, .6), w: F(-3, 3), c: GOLD }); } }
  money(dt) {
    const G = this.game, W = this.x.W(), L = this.x.coins; for (let i = 0; i < 2; i++) { const t = G.till[i]; if (t.v > this.prev[i]) { const q = W[i ? 'tray2' : 'tray']; D.copy(q.pos).y += .05; this.gold(D, 10, { r: .15 }); } this.prev[i] = t.v; }
    for (const c of L) if (!c.lit) { c.lit = 1; if (c.v) this.gold(c.g.position, 3, { r: .06, s: .9 }); } /* 地上和托盤上輪流亮 */ this.gt += dt * Math.min(SPARK.gold, (L.length + (G.till[0].v ? 2 : 0) + (G.till[1].v ? 2 : 0)) * 1.6) * this.q; while (this.gt >= 1) { this.gt--; const n = L.length + 2; for (let i = 0; i < n; i++) { const j = this.gi = (this.gi + 1) % n; let p = null, r = .06; if (j < L.length) p = L[j].g.position; else { const q = j - L.length; if (G.till[q].v) { p = W[q ? 'tray2' : 'tray'].pos; r = .13; } } if (!p || p.distanceTo(this.x.cam.position) > 7) continue; const a = F(0, 6.28); T.copy(p); T.x += Math.cos(a) * r; T.z += Math.sin(a) * r; T.y += .035; this.add('money', STAR, T, { y: .1, s: F(.045, .075), life: .6, w: F(-.6, .6), c: GOLD }); break; } }
    const P = G.purse, m = P && P.mesh; if (m) { m.updateWorldMatrix(true, false); this.hand.setFromMatrixPosition(m.matrixWorld); if (P.value !== this.last.purse) this.gold(this.hand, 9, { on: this.hand, r: .06, s: .62, v: .55 }); } this.last.purse = P ? P.value : 0;
    for (const f of G.mates.values()) { const h = f.purse && f.purse.mesh.position, e = f.spark ||= { purse: 0, h: V(), p: V(), n: -1, item: null }; if (h) { e.h.copy(h); if (!e.purse) this.gold(e.h, 8, { on: e.h, r: .08 }); } else if (e.purse) for (const r of [W.register, W.register2]) if (r && f.pos.distanceTo(r.pos) < 2.2) this.till(r.front); e.purse = h ? 1 : 0; }
  }

  /* ---------- 風 ---------- */
  /** 一條風線：從 p 沿著 d 的方向長 len 公尺 */
  line(tag, p, d, len, s, life, v = 0, a = .8) { D.copy(d).multiplyScalar(len); this.add(tag, LINE, p, { d: D, x: d.x * v, y: d.y * v, z: d.z * v, s, s1: s * .35, life, a, c: Math.random() < .72 ? BLUE : SKY }); }
  /** 以 d 為軸、離軸 r 公尺的一點，放進 T */
  round(p, d, r, a) { A.set(-d.z, 0, d.x); if (A.lengthSq() < 1e-4) A.set(1, 0, 0); A.normalize(); T.crossVectors(d, A).multiplyScalar(Math.sin(a) * r).addScaledVector(A, Math.cos(a) * r).add(p); return T; }
  /** 出手的瞬間：一圈往前衝的風和一個氣圈 */
  gust(p, d) { const n = this.q < 1 ? 6 : 13; for (const [k, r] of GUST) { A.copy(p).addScaledVector(d, k); this.add('wind', RING, A, { x: d.x * 1.5, y: d.y * 1.5, z: d.z * 1.5, s: r * .35, s1: r, life: .34, a: .8, c: k > 1 ? SKY : BLUE, r: F(0, 6), w: 3 }); } for (let i = 0; i < n; i++) { this.round(p, d, F(.17, .36), i / n * 6.283 + F(-.2, .2)); T.addScaledVector(d, F(.35, .8)); this.line('wind', T, d, F(.5, 1), F(.011, .019), F(.24, .36), F(4, 7), .95); } }
  /** o 是會飛的東西；p 是它現在的位置。照走過的距離畫，畫面快慢都一樣密 */
  trail(o, p, dt, big = 1) {
    const e = o.spark || (o.spark = { p: p.clone(), left: 0, on: false }), W = SPARK.wind; D.copy(p).sub(e.p); const L = D.length(); if (L < 1e-5) return; if (L > 4 || L / Math.max(dt, 1e-4) < W.fast) { e.p.copy(p); e.on = false; return; } const d = this.dir ||= V(); d.copy(D).divideScalar(L); if (!e.on) { e.on = 1; e.left = 0; } else if (e.on === 1) { e.on = 2; this.gust(e.p, d); } /* 第二格才知道真正的方向 */
    let n = 0; for (e.left += L; e.left > W.step && n < 7; e.left -= W.step, n++) { const q = this.pt ||= V(); q.copy(p).addScaledVector(d, -(e.left - W.step)); if (this.far(q)) continue; for (let i = this.q < 1 ? 1 : 0; i < 2; i++) { this.round(q, d, F(W.side[0], W.side[1]) * big, F(0, 6.28)); T.addScaledVector(d, -.55); this.line('wind', T, d, F(.6, 1), F(.013, .023) * big, F(.26, .42), 1.2, .95); } } e.p.copy(p);
  }
  wind(dt) {
    const G = this.game, W = this.x.W(); for (const f of G.flying) if (f.stuck == null) this.trail(f, f.g.position, dt); for (const w of G.rough.wads) this.trail(w, w.g.position, dt); for (const o of G.props.peels) if (o.t < 1) this.trail(o, o.m.position, dt); if (G.mopper.at === 'fly') this.trail(G.mopper, G.mopper.H, dt, 1.3); else if (G.mopper.spark) G.mopper.spark = null;
    for (const f of W.furniture) if (f.line || f.live) this.trail(f, f.g.position, dt, f.kind === 'table' ? 2.1 : 1.6); else if (f.spark) f.spark = null;
    if (G.dash) { const d = G.dash, e = this.x.cam.position; D.set(d.x, 0, d.z); const v = this.dir ||= V(); v.copy(D); for (let n = this.rate(SPARK.dash, dt); n > 0; n--) { this.round(e, v, F(.34, .85), F(0, 6.28)); if (T.y < .15) T.y = .15; T.addScaledVector(v, F(1.5, 3.4)); this.line('dash', T, v, -F(.7, 1.3), F(.016, .027), F(.2, .32), -5, 1); } }
    for (const m of G.mates.values()) { const e = m.spark; if (!e || !m.state) continue; D.copy(m.pos).sub(e.p); const L = D.length(), v = this.dir ||= V(); if (L > .001 && L < 1.6 && L / Math.max(dt, 1e-4) > 5) { v.copy(D).divideScalar(L); for (let n = this.rate(SPARK.dash * .6, dt); n > 0; n--) { A.copy(m.pos); A.y = F(.25, 1.5); T.copy(A); const s = F(-.32, .32); T.x += -v.z * s; T.z += v.x * s; T.addScaledVector(v, -.2); this.line('dash', T, v, -F(.45, .8), F(.012, .02), F(.22, .34), 0, .8); } } e.p.copy(m.pos); }
  }

  /* ---------- 小地方 ---------- */
  /** 手上多了一樣：挖冰濺碎屑、配料亮一下。自己和朋友都看手上的東西，不用另外通知 */
  held(e, h, near) {
    const n = h ? (h.items || h.lay || []).length : 0; if (h !== e.item) { e.item = h; e.n = n; return; } if (!h || n <= e.n) { e.n = n; return; } e.n = n; const it = (h.items || h.lay)[n - 1] || {}, p = h.root.position; D.copy(p).y += h.top || .12; if (this.far(D)) return; const ball = it.type === 'ball', k = near ? .7 : 1.2;
    if (ball) for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; T.copy(D); T.x += Math.cos(a) * .05; T.z += Math.sin(a) * .05; this.add('scoop', PUFF, T, { x: Math.cos(a) * F(.3, .6), y: F(.5, 1.05), z: Math.sin(a) * F(.3, .6), g: 4.5, s: F(.008, .015) * k, life: F(.35, .55), r: F(0, 6), c: FLAVOR[it.f] ? FLAVOR[it.f].color : STEAM }); } if (it.type === 'money') return;
    for (let i = 0; i < (ball ? 4 : 6); i++) { const a = F(0, 6.28); T.copy(D); T.x += Math.cos(a) * .09; T.z += Math.sin(a) * .09; T.y += F(-.04, .05); this.add(ball ? 'scoop' : 'sprinkle', STAR, T, { y: F(.1, .3), s: F(.022, .04) * k, life: F(.35, .6), wait: i * .03, c: i % 2 ? GOLD : ball ? SKY : CORAL }); }
  }
  /** 解鎖新東西：彩色黏土粒加金光 */
  unlock(p, size = 1) { const S = Math.min(1.8, size); this.add('unlock', HALO, p, { s: .25, s1: .75 * S, life: .8, a: .42, c: SUN }); /* 站得很近時圈會糊成一片，就不畫 */ if (p.distanceTo(this.x.cam.position) > 3) this.add('unlock', RING, p, { s: .2, s1: .8 * S, life: .55, a: .7, c: BLUE }); for (let i = 0; i < 34; i++) { const a = i * 2.4, v = F(.5, 1.5) * S, star = i % 3 === 0; T.copy(p); this.add('unlock', star ? STAR : PUFF, T, { x: Math.cos(a) * v, y: F(1, 2.3), z: Math.sin(a) * v, g: star ? 1.2 : 3.6, drag: 1, s: star ? F(.06, .11) : F(.018, .032), life: F(.8, 1.4), r: F(0, 6), w: F(-2, 2), c: star ? GOLD : [BLUE, CORAL, CREAM, SUN][i % 4] }); } }
  /** 擦乾淨的地方亮晶晶 */
  clean(p) { if (this.far(p)) return; for (let i = 0; i < 6; i++) { const a = F(0, 6.28), r = F(.04, .24); T.copy(p); T.x += Math.cos(a) * r; T.z += Math.sin(a) * r; T.y += .03; this.add('clean', STAR, T, { y: F(.12, .3), s: F(.05, .1), life: F(.5, .8), wait: i * .06, c: i % 2 ? BLUE : GOLD }); } }

  /** 每一格：dt 是店裡的時間 */
  update(dt) {
    this.lag += (dt - this.lag) * .04; this.q = this.lag > SPARK.slow ? .5 : 1; const G = this.game; if (dt > 0 && !G.menu) { for (const c of G.customers) this.guest(c, dt); this.money(dt); this.wind(dt); this.held(this.mine ||= { item: null, n: 0 }, G.hold, true); for (const m of G.mates.values()) if (m.spark && m.state) this.held(m.spark, m.item, false); }
    const [a, b, c, d] = this.at, P = a.array, B = b.array, K = c.array, E = d.array; for (let i = 0; i < this.n; i++) {
      const e = this.l[i]; e.t += dt; if (e.t >= e.life) { this.l[i] = this.l[--this.n]; this.l[this.n] = e; e.on = null; i--; continue; } if (e.t > 0) { e.v.y -= e.g * dt; if (e.drag) e.v.multiplyScalar(Math.exp(-e.drag * dt)); e.p.addScaledVector(e.v, dt); e.r += e.w * dt; } const t = Math.max(0, e.t / e.life), g = e.k === STAR ? Math.sin(Math.PI * Math.min(1, t * 1.05 + .05)) : e.s + (e.s1 - e.s) * (1 - (1 - t) * (1 - t)), s = e.k === STAR ? e.s * (.25 + .75 * g) : g, f = e.t < 0 ? 0 : e.a * clamp(e.t * 14 + .25, 0, 1) * clamp((1 - t) * 2.6, 0, 1), o = e.on;
      P[i * 3] = e.p.x + (o ? o.x : 0); P[i * 3 + 1] = e.p.y + (o ? o.y : 0); P[i * 3 + 2] = e.p.z + (o ? o.z : 0); B[i * 4] = s; B[i * 4 + 1] = e.r; B[i * 4 + 2] = e.k; K[i * 4] = e.c.r; K[i * 4 + 1] = e.c.g; K[i * 4 + 2] = e.c.b; K[i * 4 + 3] = f; E[i * 3] = e.d.x; E[i * 3 + 1] = e.d.y; E[i * 3 + 2] = e.d.z;
    }
    this.u.asp.value = this.x.cam.aspect; this.m.geometry.instanceCount = this.n; if (this.n) for (const q of this.at) { q.clearUpdateRanges(); q.addUpdateRange(0, this.n * q.itemSize); q.needsUpdate = true; }
  }
  /** 重新開始、換房間：全部拿掉 */
  reset() { for (let i = 0; i < this.n; i++) this.l[i].on = null; this.n = 0; this.m.geometry.instanceCount = 0; this.prev[0] = this.game.till[0].v; this.prev[1] = this.game.till[1].v; this.gt = 0; for (const c of this.x.coins) c.lit = 1; if (this.mine) this.mine.item = null; this.last.purse = this.game.purse ? this.game.purse.value : 0; }
}
