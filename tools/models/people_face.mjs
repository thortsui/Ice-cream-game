// 把 people_face.py 建好的原始檔（每個約 2 MB）壓成約 300 KB，放進 raw/people/。臉的貼圖不失真，其他貼圖轉 webp。
// 用法：MODTOOLS=<裝好套件的資料夾> node tools/models/people_face.mjs <工作資料夾> [staff|special]（staff＝店員 3 種表情，special＝特別客人各 3 種表情；其他字串＝只收檔名含這個字串的客人）
import fs from 'fs';import path from 'path';import {createRequire} from 'module';import {pathToFileURL} from 'url';
const req=createRequire(path.resolve(process.env.MODTOOLS)+'/package.json'),imp=n=>import(pathToFileURL(req.resolve(n)));
const {NodeIO}=await imp('@gltf-transform/core'),{ALL_EXTENSIONS}=await imp('@gltf-transform/extensions'),F=await imp('@gltf-transform/functions'),draco=(await imp('draco3dgltf')).default,sharp=(await imp('sharp')).default;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.encoder':await draco.createEncoderModule(),'draco3d.decoder':await draco.createDecoderModule()});
const W=process.argv[2],O=path.join(import.meta.dirname,'raw/people');fs.mkdirSync(O,{recursive:true});
const X={staff:['','_hurt','_happy'],special:['suit','suit_f','thug'].flatMap(k=>['','_hurt','_angry'].map(e=>k+e))}[process.argv[3]];
const L=X?X.map(x=>['','people_modern','people_modern_'+(process.argv[3]==='staff'?'staff':'')+x]):fs.readFileSync(path.join(import.meta.dirname,'../pack_assets.mjs'),'utf8').matchAll(/cust_\d+:\{[^\n]*?src:'(\w+)\/(\w+)'/g);
for(const [,c,i] of L){if(process.argv[3]&&!X&&!i.includes(process.argv[3]))continue; // 第二個參數也可以給檔名的一部分，只收那一個
  const d=await io.read(`${W}/_raw/${c}/${i}.glb`);
  const x=i.match(/(staff|suit|suit_f|thug)_(hurt|happy|angry)$/);if(x){const t=d.getRoot().listTextures().find(t=>/^face/.test(t.getName()));fs.writeFileSync(`${O}/${x[1]}_face_${x[2]}.webp`,await sharp(t.getImage()).webp({lossless:true}).toBuffer());continue} // 其他表情只要臉的貼圖
  await d.transform(F.textureCompress({encoder:sharp,targetFormat:'webp',lossless:true,pattern:/^face/}),F.textureCompress({encoder:sharp,targetFormat:'webp',quality:82,pattern:/^(?!face)/}),F.draco({method:'edgebreaker',encodeSpeed:3,decodeSpeed:5,quantizePosition:14,quantizeNormal:10,quantizeTexcoord:12,quantizeColor:10}));
  await io.write(`${O}/${i}.glb`,d);console.log(i,(fs.statSync(`${O}/${i}.glb`).size/1024|0)+'KB')}
