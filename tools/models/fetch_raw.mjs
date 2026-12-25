// 把建模輸出的原始 GLB 收進 tools/models/raw/（貼圖轉成 webp，省空間）。
// 用法：MODTOOLS=<套件資料夾> node tools/models/fetch_raw.mjs <輸出資料夾>
import fs from 'fs';import path from 'path';import {createRequire} from 'module';import {pathToFileURL} from 'url';
const req=createRequire(path.resolve(process.env.MODTOOLS)+'/package.json'),imp=n=>import(pathToFileURL(req.resolve(n)));
const {NodeIO}=await imp('@gltf-transform/core'),{ALL_EXTENSIONS}=await imp('@gltf-transform/extensions'),F=await imp('@gltf-transform/functions'),sharp=(await imp('sharp')).default;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS),I=process.argv[2],O=import.meta.dirname+'/raw';fs.mkdirSync(O,{recursive:true});let t=0;
await Promise.all(fs.readdirSync(I).filter(f=>f.endsWith('.glb')).map(async f=>{const d=await io.read(I+'/'+f);await d.transform(F.textureCompress({encoder:sharp,targetFormat:'webp',quality:90}),F.quantize());const b=await io.writeBinary(d);t+=b.length;fs.writeFileSync(O+'/'+f,b)}));
console.log('raw 合計',(t/1048576).toFixed(2),'MB');
