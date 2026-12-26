// 診斷：網址加 ?debug=1 才會載入。看每秒格數、每格時間、像素比、手在畫面上的抖動，可以複製成文字
import * as THREE from 'three';
const N = 240, L = [], box = document.createElement('div'), G = window.__game, v = new THREE.Vector3();
box.style.cssText = 'position:absolute;left:50%;top:calc(10px + var(--t));transform:translateX(-50%);z-index:9;background:#000b;color:#fff;font:11px/1.45 ui-monospace,monospace;padding:6px 9px;border-radius:8px;white-space:pre;text-align:left';
const txt = document.createElement('div'), btn = document.createElement('button'); btn.textContent = '複製'; btn.style.cssText = 'font:12px sans-serif;margin-top:4px;padding:4px 12px;border:0;border-radius:6px'; box.append(txt, btn); document.body.append(box);
let moves = 0, seen = 0; addEventListener('pointermove', () => { moves++; }, true);
const spot = k => { const a = G.arms[k]; v.setFromMatrixPosition(a.grip.matrixWorld).project(G.cam); return [v.x * innerWidth / 2, v.y * innerHeight / 2]; }, f = (x, n = 1) => x.toFixed(n);
/** 每格和前後兩格的中點差幾像素：平順移動接近 0，來回抖就會變大 */
const jit = k => { let s = 0, m = 0, n = 0; for (let i = 1; i < L.length - 1; i++) { const a = L[i - 1][k], b = L[i][k], c = L[i + 1][k], d = Math.hypot(b[0] - (a[0] + c[0]) / 2, b[1] - (a[1] + c[1]) / 2); s += d * d; m = Math.max(m, d); n++; } return n ? `${f(Math.sqrt(s / n), 2)}／最大 ${f(m, 2)}` : '-'; };
let gpu = ''; try { const gl = G.renderer().getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); gpu = gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) + ` 深度${gl.getParameter(gl.DEPTH_BITS)} 抗鋸齒${gl.getParameter(gl.SAMPLES)} 精度${gl.getShaderPrecisionFormat(gl.VERTEX_SHADER, gl.HIGH_FLOAT).precision}`; } catch { }
function text() {
  const r = L.map(x => x.raw), s = r.slice().sort((a, b) => a - b), mid = s[s.length >> 1] || 0, t = r.reduce((a, b) => a + b, 0), m = [0, 0, 0]; for (const x of L) m[Math.min(2, x.m)]++; const g = G.game;
  return `版本 ${window.VER || '-'}　${f(1000 * r.length / t)} FPS\n每格毫秒 中位 ${f(mid)}　最短 ${f(s[0] || 0)}　最長 ${f(s.at(-1) || 0)}\n長格 ${r.filter(x => x > mid * 1.5).length}／${r.length}　程式 ${f(g.ms || 0)} 毫秒\n像素比 ${G.ratio()}／${devicePixelRatio}　${innerWidth}×${innerHeight}\n右手抖動 ${jit('R')} px\n左手抖動 ${jit('L')} px\n每格觸控 0次${m[0]} 1次${m[1]} 多次${m[2]}\n動作 ${g.act ? '有' : '無'}　手上 ${g.hold ? g.hold.items.map(i => i.type).join(',').slice(0, 24) : '空'}\n位置 ${f(g.player.x)},${f(g.player.z)}　走速 ${f(g.pace || 0)}`;
}
window.DBG = raw => { L.push({ raw, R: spot('R'), L: spot('L'), m: moves }); moves = 0; if (L.length > N) L.shift(); if (++seen % 20 === 0) txt.textContent = text(); };
btn.addEventListener('click', async () => { const s = text() + '\n' + gpu + '\n' + navigator.userAgent; let ok = false; try { await navigator.clipboard.writeText(s); ok = true; } catch { const a = document.createElement('textarea'); a.value = s; a.style.cssText = 'position:absolute;left:5%;top:30%;width:90%;height:40%;z-index:10;user-select:text;-webkit-user-select:text'; document.body.append(a); a.select(); a.addEventListener('blur', () => a.remove()); } btn.textContent = ok ? '已複製' : '請長按複製'; setTimeout(() => { btn.textContent = '複製'; }, 1500); });
