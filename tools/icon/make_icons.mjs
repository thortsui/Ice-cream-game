// 產生主畫面圖示的全部尺寸
// 用法：node tools/icon/make_icons.mjs　（造型與打光在 scenes.js）
import fs from 'fs'; import path from 'path'; import { studio } from './render.mjs';
const out = path.resolve(import.meta.dirname, '../../assets/icons'); fs.mkdirSync(out, { recursive: true }); const s = await studio();
// 圓形遮罩會切掉四角，所以 maskable 不放大
for (const [n, px, z] of [['icon-512', 512, 1.14], ['icon-maskable-512', 512, 1], ['icon-192', 192, 1.14], ['apple-touch-icon', 180, 1.14], ['favicon-48', 48, 1.22]]) { const b = await s.shot(px, z); fs.writeFileSync(path.join(out, n + '.png'), b); console.log(`${n}.png　${px}×${px}　${(b.length / 1024).toFixed(0)} KB`); }
await s.close(); if (s.log.length) { console.error(s.log.join('\n')); process.exit(1); }
