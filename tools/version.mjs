// 替所有程式檔加上同一個版本參數，手機才不會新舊檔混用。改完程式後執行：node tools/version.mjs　（--check 只檢查）
import fs from 'fs'; import path from 'path'; import { createHash } from 'crypto';
const R = path.resolve(import.meta.dirname, '..'), H = path.join(R, 'index.html'), js = fs.readdirSync(R).filter(f => f.endsWith('.js')).sort(), h = createHash('sha1'); for (const f of js) h.update(f + '\0' + fs.readFileSync(path.join(R, f), 'utf8').replace(/\r\n/g, '\n'));
const v = h.digest('hex').slice(0, 8), old = fs.readFileSync(H, 'utf8'), map = JSON.parse(old.match(/<script type="importmap">(.*?)<\/script>/s)[1]); for (const k in map.imports) if (k.startsWith('./')) delete map.imports[k]; for (const f of js) map.imports['./' + f] = `./${f}?v=${v}`;
const s = old.replace(/<script type="importmap">.*?<\/script>/s, () => `<script type="importmap">${JSON.stringify(map)}</script>`).replace(/src="game\.js[^"]*"/, `src="game.js?v=${v}"`).replace(/window\.VER='[^']*'/, `window.VER='${v}'`);
if (process.argv.includes('--check')) { console.log(s === old ? '版本一致 ' + v : '版本過期，請執行 node tools/version.mjs'); process.exit(s === old ? 0 : 1); } fs.writeFileSync(H, s); console.log('版本 ' + v + '：' + js.join('、'));
