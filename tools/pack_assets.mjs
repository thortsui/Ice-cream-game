// 從素材庫「../3D Model」（唯讀）挑出冰淇淋店要用的模型，拆掉多餘零件、減面、壓縮成 assets/models/*.glb，並產生 manifest.json。
// 用法（套件裝在專案外的任意資料夾，用 MODTOOLS 指過去）：
//   npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions draco3dgltf meshoptimizer@0.22 sharp three@0.180.0
//   MODTOOLS=<資料夾> node tools/pack_assets.mjs [key…]
// 專案不在素材庫旁邊時（例如 git worktree），用 MODEL_LIB=<3D Model 資料夾> 指定。
// 想先試跑、不覆蓋遊戲正在用的檔案，加 OUT_DIR=<別的資料夾>。
// 只給部分 key 時，只重做那幾個，manifest 其他項目保留。
// 客人是貼圖臉版，來自 tools/models/raw/people/（重建方式同樣看 tools/models/README.md）；素材庫正式版換成貼圖臉後，拿掉 LIST 的 raw 就會直接用素材庫的。
// 素材庫沒有的（奶昔機、紙杯、錢、霜淇淋機…）來自 tools/models/raw/，重建方式看 tools/models/README.md。
import fs from 'fs'; import path from 'path'; import {createRequire} from 'module'; import {pathToFileURL} from 'url';
const ROOT=path.resolve(import.meta.dirname,'..'),LIB=process.env.MODEL_LIB?path.resolve(process.env.MODEL_LIB,'glb'):path.resolve(ROOT,'../3D Model/glb'),OUT=process.env.OUT_DIR?path.resolve(process.env.OUT_DIR):ROOT+'/assets/models',RAW=ROOT+'/tools/models/raw';
if(!process.env.MODTOOLS)throw new Error('請用環境變數 MODTOOLS 指向裝好套件的資料夾');
const req=createRequire(path.resolve(process.env.MODTOOLS)+'/package.json');
const imp=async n=>{const m=await import(pathToFileURL(req.resolve(n)));return m};
const {NodeIO}=await imp('@gltf-transform/core'),{ALL_EXTENSIONS}=await imp('@gltf-transform/extensions'),F=await imp('@gltf-transform/functions');
const draco=(await imp('draco3dgltf')).default,{MeshoptSimplifier,MeshoptEncoder}=await imp('meshoptimizer'),T=await imp('three'),sharp=(await imp('sharp')).default;
MeshoptSimplifier.useExperimentalFeatures=true;await MeshoptSimplifier.ready;await MeshoptEncoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.decoder':await draco.createDecoderModule(),'meshopt.encoder':MeshoptEncoder});

const DISH='菜單上沒有的餐點，放訂單板用。已經斜立朝正面（+Z），原點在底部中心，約 0.14–0.23 公尺寬、0.1–0.15 公尺高，無貼圖只有頂點色。';
const BIT='真實尺寸，原點在中心，無貼圖只有頂點色，給 InstancedMesh 用。';
const SPECIAL=/^(suit|thug)/,PERSON={person:1,target:6900,lod:1780,note:''},FACE=k=>`貼圖臉版：用素材庫 2026-12-26 的 kit 與分類檔加 _FT26 重建（tools/models/${SPECIAL.test(k)?'special':k==='staff'?'staff':'people_face'}.py），再減面、擺成自然站姿。`;
// drop(材質, 下界, 上界, 面數)：回傳 true 就拆掉這個零件。dropBones：拆掉掛在這些骨頭上的東西（手上的道具、地墊）。
const SUIT={src:'people_modern/people_modern_suit',target:5600,lod:1780,part:{skin:1.3,clay:1,tint:.85,tint2:1.2},lodPart:{tint2:2.6},err:1,clean:1,dropBones:/^$/,rename2:{paper:'tint',gloss:'tint2'},tints:{tint:'#3a4c8c',tint2:'#23242e'},hands:1,faces:['hurt','angry'],
  note:'西裝（外套、褲子）是材質 tint，墨鏡是材質 tint2，複製材質後設 color 就能各自換色，預設深藍西裝、黑墨鏡。預設是不耐煩的臉，faces 有 hurt（被砸到）、angry（暴怒、額頭有生氣記號）。骨架與客人相同。'};
const LIST={
  register:{src:'state_shop/state_shop_register_open',label:'黃銅收銀機',ratio:.6,close:{drawer:[0,0,-.17]},
    note:'抽屜是骨頭 drawer，預設已關上；打開＝drawer.position.z += 0.17（模型本地公尺）。搖把是骨頭 crank（繞 X）。金色偏亮，可把 plastic 材質調暗。'},
  table:{src:'furniture/fu_coffee_table',label:'小圓桌',ratio:.8,drop:(m,lo)=>lo[1]>.445,scale:[1,1.6,1],note:'原本是矮茶几，拆掉桌上的書、杯、花瓶，拉高到一般桌高。'},
  chair:{src:'street/st_barrel',label:'木桶椅',ratio:.6,drop:m=>m==='gold',scale:[.6,.56,.6],note:'用木桶縮成坐高，拆掉水龍頭；沒有椅背。'},
  chair_b:{src:'furniture/fu_stool',label:'圓板凳',ratio:.9,note:'備用的木板凳。'},
  window:{src:'home2/home2_mirror_window',label:'拱形窗',ratio:.7,drop:(m,lo,hi)=>m==='cloth'||m==='clay'||(m==='gloss'&&lo[0]>.15&&lo[2]>0),scale:[1.6,1.6,1.6],
    note:'原本是拱窗造型的鏡子，玻璃是不透明灰藍色（材質 gloss）；貼牆用，背面在 -Z。'},
  door:{src:'furniture/fu_door',label:'店門',ratio:.7,note:'含門框、花圈和地墊；整件一體，門片不能單獨打開。'},
  tray:{src:'shop/shop_bread_tongs',label:'木托盤',ratio:1,drop:(m,lo,hi)=>hi[0]-lo[0]<.3&&hi[2]-lo[2]<.25,scale:[.8,.8,.8],note:'拆掉麵包和夾子的空托盤。'},
  cone:{src:'food_sweet/fs_gelato_cone',label:'空甜筒',ratio:1,drop:(m,lo)=>m!=='bread'||lo[1]>.13,scale:[1.35,1.35,1.35],note:'從雙球甜筒拆出來的餅乾筒，上方是凹的；尖端在原點、開口朝 +Y。'},
  sink:{src:'state_furn2/state_furn2_sink_new',label:'農家陶瓷洗手台',ratio:.7,rename:{'knob.L':'tap','knob.R':'tap_2'},nodes:{water_out:[0,.985,-.077],basin:[0,.648,.045]},
    note:'龍頭把手是骨頭 tap（另一個是 tap_2），繞 Y 軸轉。水從 water_out 往下流到 basin（水槽底中央）。檯面高 0.84。'},
  deco_lamp:{src:'state_furn2/state_furn2_lamp_new',label:'鬱金香吊燈',ratio:.45,note:'天花板吊燈，頂端貼天花板。'},
  deco_walllamp:{src:'furniture/fu_lamp_wall',label:'壁燈',ratio:.6,note:'貼牆。'},
  deco_menu:{src:'street/st_shop_sign_board',label:'立地菜單黑板',ratio:.6,note:'寫著「今日特餐」和一個杯子。'},
  deco_plant:{src:'flower/flower_pot_fiddleleaf',label:'琴葉榕盆栽',ratio:.8},
  deco_hanging:{src:'flower/flower_pot_pothos',label:'編繩吊盆黃金葛',ratio:.5,note:'掛天花板，頂端是掛環。'},
  deco_pilea:{src:'flower/flower_pot_pilea',label:'笑臉陶盆鏡面草',ratio:.6,note:'放桌上的小盆栽。'},
  deco_shelf:{src:'storage/storage_shelf_wall',label:'牆上層板',ratio:.9,drop:(m,lo,hi)=>hi[2]<-.07||hi[0]-lo[0]>.8,note:'拆掉原本的牆板，直接貼牆；書和小物顏色偏鮮豔。'},
  deco_cone:{src:'food_sweet/fs_gelato_cone',label:'雙球冰淇淋模型',ratio:.7,note:'高彩度，可放大當招牌擺飾；當環境物件會搶過真的冰淇淋，請少量使用。'},
  cust_01:{...PERSON,vivid:1.3,src:'people_modern/people_modern_denim_vitiligo',raw:'people/people_modern_denim_vitiligo',label:'丹寧裙捲髮女士',lodPart:{fur:2.6,skin:1.7},part:{fur:1.5,skin:1},dropBones:/^bag/},
  cust_02:{...PERSON,vivid:1.3,src:'people_modern/people_modern_trash_uncle',raw:'people/people_modern_trash_uncle',label:'白汗衫大叔',tuck:[.548,.16],part:{fur:2},dropBones:/^bag/},
  cust_03:{...PERSON,vivid:1.3,warm:[1.03,.99,.92],src:'people_modern/people_modern_grocery_mom',raw:'people/people_modern_grocery_mom',label:'黃外套媽媽',dropBones:/^grc/},
  cust_04:{...PERSON,vivid:1.3,src:'people_modern/people_modern_sign_language',raw:'people/people_modern_sign_language',label:'綠外套青年',dropBones:/^$/},
  cust_05:{...PERSON,vivid:1.3,warm:[1.05,.98,.9],src:'people_modern/people_modern_chic_grandma',raw:'people/people_modern_chic_grandma',label:'銀髮奶奶',part:{gloss:2.2},dropBones:/^bag/,note:'外套是彩色拼布，彩度偏高。'},
  cust_06:{...PERSON,vivid:1.3,src:'people_elder/people_elder_netbag',raw:'people/people_elder_netbag',label:'吊帶褲爺爺',tuck:[.655,.14],part:{fur:1.5},dropBones:/^(leek|prop|net)/},
  cust_07:{...PERSON,vivid:1.3,src:'people_kid/people_kid_exam38',raw:'people/people_kid_exam38',label:'白上衣國中男生',tuck:[.65,.12],hem:.65,dropBones:/^prop/},
  cust_08:{...PERSON,vivid:1.3,warm:[1.05,.98,.9],src:'people_kid/people_kid_newglasses',raw:'people/people_kid_newglasses',label:'紅眼鏡女孩',tuck:[.448,.12],hem:.448,dropBones:/^(prop|stage)/},
  staff:{...PERSON,target:4480,src:'people_modern/people_modern_staff',raw:'people/people_modern_staff',label:'冰淇淋店店員',lod:1480,part:{skin:1.3,clay:.95,tint:.8},err:1,clean:1,dropBones:/^$/,rename2:{paper:'tint'},hands:1,faces:['hurt','happy'],
    note:'多人模式的別人。圍裙與船形帽是材質 tint（白底），把複製出來的 tint.color 設成玩家顏色即可，其他材質不受影響。骨架與客人相同，直接套 npc.js 的 pose／ik。hand_R、hand_L 是手掌中心的空節點，靜止時 Y 朝上、+Z 朝前。換表情：把 skin 材質的 map 換成 faces 裡的圖（flipY=false、SRGBColorSpace）。'},
  // 特別客人：key 不用 cust_ 開頭，免得被當成一般客人抽到
  suit:{...PERSON,...SUIT,raw:'people/people_modern_suit',label:'暴躁的西裝男'},
  suit_f:{...PERSON,...SUIT,raw:'people/people_modern_suit_f',label:'暴躁的西裝女'},
  thug:{...PERSON,target:6600,src:'people_modern/people_modern_thug',raw:'people/people_modern_thug',label:'爆炸頭大哥',lod:1780,part:{skin:1.3,skin_tattoo:1.5,fur:1,leather:.95,gold:1,clay:.8},lodPart:{skin_tattoo:1.6,gold:2.4,fur:1.2},err:1,clean:1,dropBones:/^$/,rename2:{rubber:'skin_tattoo'},tattoo:1,hands:1,faces:['hurt','angry'],
    note:'黑皮衣、金鏈子、手臂原創刺青（龍鱗、波浪、花，畫在材質 skin_tattoo 的貼圖）。預設是兇臉，faces 有 hurt（被打痛）、angry（要動手）。骨架與客人相同。'},
  // ---- 自製（own）：parts＝另外的獨立節點 {節點名:[原始檔,位置]}，nodes＝空節點 {名稱:[x,y,z] 或 [x,y,z,rx,ry,rz 角度]}，座標是 Y 朝上、正面 +Z ----
  shake_machine:{own:1,label:'復古奶昔機',parts:{spindle:['shake_machine__spindle',[0,.008,.075]]},nodes:{cup_anchor:[0,.072,.075]},note:'spindle 繞 Y 軸轉。奶昔杯的原點放到 cup_anchor，攪拌棒會剛好伸進杯裡。'},
  shake_cup:{own:1,label:'玻璃金屬奶昔杯',nodes:{inner_bottom:[0,.0255,0],inner_top:[0,.226,0]},alpha:.26,extra:{innerRadius:[.043,.0575]},note:'杯身玻璃半透明，看得到內容物；innerRadius 是內部底與頂的半徑。'},
  cup:{own:1,label:'空紙杯',nodes:{inner_bottom:[0,.0105,0],inner_top:[0,.154,0]},extra:{innerRadius:[.04,.055],nestStep:.03},note:'nestStep 是互相套疊時每個往上移的距離（模型公尺）。'},
  spoon:{own:1,label:'挖冰湯匙',nodes:{grip:[0,.0344,-.067],bowl:[0,.0034,.0893]},note:'2026-12-26 重做：柄直、匙面深凹。平放：匙面朝上，匙頭朝 +Z，握柄朝 -Z。bowl 在匙面凹底。'},
  trash_bin:{own:1,label:'木條垃圾桶',parts:{lid:['trash_bin__lid',[0,.735,-.205]]},nodes:{inner_bottom:[0,.036,0],inner_top:[0,.70,0]},extra:{innerRadius:[.172,.196],lidOpen:-1.35},note:'lid 轉軸在後方，lid.rotation.x＝lidOpen 就全開，0 是關。'},
  coin_50:{own:1,label:'玩具硬幣 50',tex:128,note:'平放，兩面都有數字。'},
  coin_10:{own:1,label:'玩具硬幣 10',tex:128,note:'平放，兩面都有數字。'},
  coin_5:{own:1,label:'玩具硬幣 5',tex:128,note:'平放，兩面都有數字。'},
  bill_100:{own:1,label:'玩具鈔票 100',tex:256,note:'平放，兩面都有數字，紙面微微起伏。'},
  softserve_machine:{own:1,label:'霜淇淋機',parts:{lever:['softserve_machine__lever',[0,.523,.40]]},nodes:{nozzle:[0,.299,.40]},note:'裝在 softserve_column 頂端。nozzle 是花嘴出口。lever 繞 X 轉：rotation.x 約 +0.6 是往前拉下出料，0 是關。'},
  softserve_column:{own:1,label:'升降柱',note:'長 1 公尺，scale.y＝需要的高度。'},
  softserve_drip:{own:1,label:'接水盤',note:'留在檯面，不跟機器升降。'},
  tub:{own:1,label:'銀色金屬深桶',nodes:{inner_bottom:[0,.026,0],inner_top:[0,1.0,0]},extra:{innerRadius:[.238,.252]},note:'開口朝上、內部中空。'},
  shelf_empty:{own:1,label:'空木貨架',nodes:{shelf_1:[0,.13,0],shelf_2:[0,.55,0],shelf_3:[0,.95,0],shelf_4:[0,1.33,0]},extra:{shelfInner:[1.09,.33],pitch:1.2},note:'shelf_1 是最下層，節點在層板上表面中央；shelfInner 是每層可放東西的寬×深。並排時每座間隔 pitch＝1.2。背面 z=-0.2 是平的，直接貼牆。'},
  topping_box:{own:1,label:'配料盒',nodes:{inner_bottom:[0,.010,0],inner_top:[0,.118,0],label:[0,.060,.1364]},extra:{inner:[.198,.238],pitch:.22,labelSize:[.116,.046]},note:'inner 是內部寬×深（圓角長方形，圓角約 .012）；inner_top 是前緣高度，盒口往後升到 .15。並排間隔 pitch＝.22。label 是標籤面中心，朝 +Z。'},
  topping_jam:{own:1,label:'敞口果醬罐',alpha:.26,nodes:{inner_bottom:[0,.014,0],inner_top:[0,.150,0],label:[0,.078,.1084]},extra:{innerRadius:[.088,.084],innerRadiusMid:.097,labelSize:[.098,.040]},note:'玻璃半透明，看得到果醬。innerRadius 是底與罐口半徑，中段（高 .03～.11）是 innerRadiusMid；果醬填到約 .12 最好看。label 是標籤面中心，朝 +Z。'},
  rack_cone:{own:1,label:'甜筒架',nodes:{slot:[0,.0465,0],slot_2:[-.125,.0465,0],slot_3:[.125,.0465,0]},note:'slot 是甜筒尖端（cone 的原點）位置。'},
  rack_cup:{own:1,label:'紙杯架',nodes:{slot:[0,.024,0]},note:'slot 是最下面那個紙杯的原點，往上用 nestStep 套疊。'},
  rack_spoon:{own:1,label:'湯匙罐',nodes:{slot:[0,.148,-.018,-90,180,0]},note:'slot 含旋轉：把 spoon 掛到這個節點下（位置、旋轉歸零）就會匙頭朝上插著。'},
  // ---- 刨冰店 ----
  ice_shaver:{own:1,label:'台式刨冰機',ratio:.65,alpha:.42,parts:{wheel:['ice_shaver__wheel',[.108,.568,-.138]],ice_block:['ice_shaver__ice',[0,.4695,.045]],press:['ice_shaver__press',[0,.6115,.045]]},nodes:{ice_out:[0,.374,.045],bowl_anchor:[0,.0665,.045]},extra:{iceHeight:.142,clearance:.3075},
    note:'wheel 繞 X 轉。ice_block 原點在底面：scale.y 縮小就是用掉，同時把 press.position.y 設成 .4695＋.142×scale.y，壓盤會貼著冰面下降（scale.y 最小約 .1）。碗的原點放 bowl_anchor，冰從 ice_out 往下掉，兩者相距 clearance。冰塊半透明。'},
  bowl:{own:1,label:'刨冰紙碗',nodes:{inner_bottom:[0,.010,0],inner_top:[0,.116,0]},extra:{innerRadius:[.0555,.0927],nestStep:.02},note:'nestStep 是互相套疊時每個往上移的距離（模型公尺）。寬口、薄荷色波浪帶，和直條紙杯區分。'},
  rack_bowl:{own:1,label:'紙碗架',nodes:{slot:[0,.024,0]},note:'slot 是最下面那個紙碗的原點，往上用 nestStep 套疊。'},
  topping_tin:{own:1,label:'方形調理鐵盒',nodes:{inner_bottom:[0,.008,0],inner_top:[0,.112,0],label:[0,.056,.1113]},extra:{inner:[.196,.196],pitch:.22,labelSize:[.126,.048]},note:'inner 是內部寬×深（圓角約 .019）。並排間隔 pitch＝.22。label 是標籤面中心，朝 +Z。'},
  ladle_small:{own:1,label:'配料小湯勺',nodes:{grip:[0,.0300,-.070],bowl:[0,.0030,.078]},extra:{bowlRadius:.031},note:'平放：勺面朝上，勺頭朝 +Z，握柄朝 -Z，和 spoon 同方向。bowl 在勺面凹底。'},
  register_b:{own:1,label:'薄荷綠復古收銀機',ratio:.62,err:.0024,parts:{drawer:['register_b__drawer',[0,.034,0]]},extra:{drawerOpen:.17},note:'drawer 是節點不是骨頭，預設關上；drawer.position.z＝drawerOpen 就打開，內有四格。'},
  sign_ice:{own:1,label:'「冰」小招牌',note:'背面 z=0 是平的，可貼牆；底部木座可立在檯面。正面朝 +Z。'},
  dish_fish:{own:1,label:'訂單圖示：烤魚',notex:1,target:590,err:1,note:DISH},
  dish_steak:{own:1,label:'訂單圖示：牛排',notex:1,target:590,err:1,note:DISH},
  dish_ramen:{own:1,label:'訂單圖示：拉麵',notex:1,target:590,err:1,note:DISH},
  dish_burger:{own:1,label:'訂單圖示：漢堡',notex:1,target:590,err:1,note:DISH},
  dish_sushi:{own:1,label:'訂單圖示：壽司',notex:1,target:590,err:1,note:DISH},
  dish_hotpot:{own:1,label:'訂單圖示：火鍋',notex:1,target:590,err:1,note:DISH},
  bill_wad:{own:1,label:'一疊鈔票',notex:1,target:560,err:1,note:'原點在中心，平放，兩面都有 100。給暴躁客人丟，也可以拿來撿。'},
  arrow_guide:{own:1,label:'教學箭頭',notex:1,note:'尖端在原點、往下指，可直接放到目標上方再上下浮動。'},
  bit_taro:{own:1,label:'芋頭塊',notex:1,note:BIT},
  bit_longan:{own:1,label:'桂圓乾',notex:1,note:BIT},
  bit_nata:{own:1,label:'椰果',notex:1,note:BIT},
  bit_redbean:{own:1,label:'紅豆',notex:1,note:BIT},
  bit_mungbean:{own:1,label:'綠豆',notex:1,note:BIT},
  bit_boba:{own:1,label:'粉圓',notex:1,note:BIT},
  bit_grassjelly:{own:1,label:'仙草',notex:1,note:BIT},
  // 員工休息室的道具（開始玩之後才在背景下載）；番茄、香蕉皮、奶油派、逼逼槌由 props.js 用程式捏
  prop_gun:{src:'gun_fantasy/gun_fantasy_water_pump',label:'抽壓式大水槍',ratio:.5,err:.006,notex:1,note:'水槍；油漆槍用同一個模型換色。槍口朝 +Z，握把在原點後下方。'},
  prop_ext:{src:'wear_tool/wt_extinguisher',label:'滅火器',ratio:.45,err:.006,notex:1,note:'把手在上方朝 +X，軟管在 -X。標籤只有線條，沒有文字。'},
  bit_tangyuan:{own:1,label:'湯圓',notex:1,note:BIT+'白色；粉紅湯圓用 instanceColor 染色。'},
};
const V=(a)=>new T.Vector3(...a),BONES=['hips','spine','chest','neck','head','shoulder','upperArm','lowerArm','hand','upperLeg','lowerLeg','foot'];

function components(p){ // 用位置相同的頂點相連，切成一個個零件
  const P=p.getAttribute('POSITION'),I=p.getIndices().getArray(),n=P.getCount(),u=Int32Array.from({length:n},(_,i)=>i),f=x=>{while(u[x]!==x)x=u[x]=u[u[x]];return x},M=new Map(),q=[];
  for(let i=0;i<n;i++){const e=P.getElement(i,[]);q.push(e);const k=e.map(v=>Math.round(v*5e3)).join();M.has(k)?u[f(i)]=f(M.get(k)):M.set(k,i)}
  for(let i=0;i<I.length;i+=3){u[f(I[i])]=f(I[i+1]);u[f(I[i+2])]=f(I[i+1])}
  const C={};for(let i=0;i<n;i++){const c=C[f(i)]??={lo:[9,9,9],hi:[-9,-9,-9],t:0};for(let k=0;k<3;k++){c.lo[k]=Math.min(c.lo[k],q[i][k]);c.hi[k]=Math.max(c.hi[k],q[i][k])}}
  for(let i=0;i<I.length;i+=3)C[f(I[i])].t++;
  return i=>C[f(i)];
}
// 褲腰藏在上衣裡的那一段往內縮，彎腰、跌倒或減面後才不會從上衣穿出來。h＝開始縮的高度，k＝縮的比例
function tuck(d,h,k){for(const p of d.getRoot().listMeshes().flatMap(m=>m.listPrimitives())){if(p.getMaterial().getName()!=='cloth')continue;const c=components(p),P=p.getAttribute('POSITION'),S=new Map();
  for(let i=0;i<P.getCount();i++){const x=c(i);if(x.t<1200||x.lo[1]>.4||x.hi[1]>h+.2)continue;const v=P.getElement(i,[]);if(v[1]>h){const a=S.get(x)||[0,0,0];a[0]+=v[0];a[1]+=v[2];a[2]++;S.set(x,a)}}
  for(let i=0;i<P.getCount();i++){const a=S.get(c(i));if(!a)continue;const v=P.getElement(i,[]),t=Math.min(1,Math.max(0,(v[1]-h)/.035)),q=1-k*t*t*(3-2*t);v[0]=a[0]/a[2]+(v[0]-a[0]/a[2])*q;v[2]=a[1]/a[2]+(v[2]-a[1]/a[2])*q;P.setElement(i,v)}}}
// 上衣分成上下兩片時，下片藏在裡面的那段烘得很暗，彎腰就露出黑邊；改成和外面同色。h＝上片下緣的高度
function hem(d,h){for(const p of d.getRoot().listMeshes().flatMap(m=>m.listPrimitives())){if(p.getMaterial().getName()!=='cloth')continue;const c=components(p),P=p.getAttribute('POSITION'),C=p.getAttribute('COLOR_0'),ok=x=>x.t>700&&x.lo[1]>.4&&x.lo[1]<h-.01&&x.hi[1]<h+.2,s=[0,0,0,0];
  for(let i=0;i<P.getCount();i++){const y=P.getElement(i,[])[1];if(ok(c(i))&&y<h-.005&&y>h-.03){C.getElement(i,[]).slice(0,3).forEach((v,k)=>s[k]+=v);s[3]++}}
  for(let i=0;i<P.getCount();i++){if(!s[3]||!ok(c(i)))continue;const y=P.getElement(i,[])[1],t=Math.min(1,Math.max(0,(y-h+.02)/.02)),v=C.getElement(i,[]);for(let k=0;k<3;k++)v[k]+=(Math.max(v[k],s[k]/s[3])-v[k])*t;C.setElement(i,v)}}}
function strip(d,keep){for(const m of d.getRoot().listMeshes())for(const p of m.listPrimitives()){const k=keep(p),I=p.getIndices().getArray(),o=[];
  for(let i=0;i<I.length;i+=3)if(k(I[i],I[i+1],I[i+2]))o.push(I[i],I[i+1],I[i+2]);
  if(!o.length){m.removePrimitive(p);p.dispose()}else p.setIndices(d.createAccessor().setType('SCALAR').setArray(new Uint32Array(o)).setBuffer(d.getRoot().listBuffers()[0]))}}
const world=n=>new T.Matrix4().fromArray(n.getWorldMatrix());
const wpos=n=>new T.Vector3().setFromMatrixPosition(world(n)),wquat=n=>{const q=new T.Quaternion();world(n).decompose(new T.Vector3(),q,new T.Vector3());return q};
function setWorldQuat(n,q){const p=n.getParentNode();n.setRotation((p?wquat(p).invert().multiply(q):q).normalize().toArray())}
function aim(n,child,dir){const a=wpos(n),b=wpos(child);setWorldQuat(n,new T.Quaternion().setFromUnitVectors(b.sub(a).normalize(),dir.normalize()).multiply(wquat(n)))}
function neutral(B){ // 擺成自然站姿：手臂下垂、手肘微彎、腿打直、腳掌維持原本的水平角度
  for(const s of ['L','R']){const x=Math.sign(wpos(B['upperArm.'+s]).x-wpos(B.hips).x)||1;
    aim(B['upperArm.'+s],B['lowerArm.'+s],V([x*.3,-1,.02]));aim(B['lowerArm.'+s],B['hand.'+s],V([x*.1,-1,.22]));
    const f=B['foot.'+s],fq=wquat(f);aim(B['upperLeg.'+s],B['lowerLeg.'+s],V([x*.05,-1,.02]));aim(B['lowerLeg.'+s],f,V([x*.02,-1,-.02]));setWorldQuat(f,fq)}
}
function bounds(d){const lo=[9e9,9e9,9e9],hi=[-9e9,-9e9,-9e9],v=new T.Vector3(),r=new T.Vector3(),t=new T.Vector3();
  for(const n of d.getRoot().listNodes()){const m=n.getMesh();if(!m)continue;const s=n.getSkin(),W=world(n);let J;
    if(s){const ib=s.getInverseBindMatrices();J=s.listJoints().map((j,i)=>world(j).multiply(new T.Matrix4().fromArray(ib.getElement(i,[]))))}
    for(const p of m.listPrimitives()){const P=p.getAttribute('POSITION'),ji=p.getAttribute('JOINTS_0'),wi=p.getAttribute('WEIGHTS_0'),used=new Set(p.getIndices().getArray());
      for(const i of used){v.fromArray(P.getElement(i,[]));if(s){const a=ji.getElement(i,[]),w=wi.getElement(i,[]);r.set(0,0,0);let sum=0;for(let k=0;k<4;k++)if(w[k]){r.addScaledVector(t.copy(v).applyMatrix4(J[a[k]]),w[k]);sum+=w[k]}r.divideScalar(sum)}else r.copy(v).applyMatrix4(W);
        [r.x,r.y,r.z].forEach((c,k)=>{lo[k]=Math.min(lo[k],c);hi[k]=Math.max(hi[k],c)})}}}
  return {lo,hi}}

// 減面：把法線、頂點色和貼圖座標一起算進誤差。貼圖臉（材質 skin）五官畫在貼圖上，座標不歪就不會糊，所以不必鎖住整顆頭。
// 客人給 target（總面數）：頭上的小零件（眼鏡、助聽器、鼻子、耳朵）近看最明顯，分到比較多面，衣服分少一點；part 可逐件指定各材質的比重。
function simplify(d,ratio,error,skin,target,part={},far){
  const L=d.getRoot().listMeshes().flatMap(m=>m.listPrimitives()),J=skin&&target?skin.listJoints().findIndex(j=>j.getName()==='head'):-1;
  const T0=L.map(p=>p.getIndices().getCount()/3),hw=L.map(p=>{const n=p.getAttribute('POSITION').getCount(),h=new Uint8Array(n);if(J<0||/^fur/.test(p.getMaterial().getName()))return h;const a=p.getAttribute('JOINTS_0'),w=p.getAttribute('WEIGHTS_0');for(let i=0;i<n;i++){const b=a.getElement(i,[]),c=w.getElement(i,[]);if(b.some((x,k)=>x===J&&c[k]>.5))h[i]=1}return h});
  const f=L.map((p,k)=>part[p.getMaterial().getName()]??(/^skin/.test(p.getMaterial().getName())?1.3:hw[k].reduce((x,y)=>x+y,0)>hw[k].length*.3?1.9:/^fur/.test(p.getMaterial().getName())?1:.75));
  const run=(p,k,r)=>{const P=p.getAttribute('POSITION'),N=p.getAttribute('NORMAL'),C=p.getAttribute('COLOR_0'),U=J>=0&&/^skin/.test(p.getMaterial().getName())?p.getAttribute('TEXCOORD_0'):null,n=P.getCount(),q=U?8:6,pos=new Float32Array(n*3),at=new Float32Array(n*q),I=new Uint32Array(p.getIndices().getArray());
    for(let i=0;i<n;i++){pos.set(P.getElement(i,[]),i*3);const h=hw[k][i]?2.5:1;if(N)at.set(N.getElement(i,[]).map(v=>v*h),i*q);if(C)at.set(C.getElement(i,[]).slice(0,3),i*q+3);if(U)at.set(U.getElement(i,[]).map(v=>v*h),i*q+6)}
    return MeshoptSimplifier.simplifyWithAttributes(I,pos,3,at,q,(far?[.12,.12,.12,.8,.8,.8,.6,.6]:[.4,.4,.4,1,1,1,1,1]).slice(0,q),null,Math.max(3,Math.floor(I.length*r/3)*3),error,far?['Prune']:[])[0]};
  let R=T0.map(()=>ratio),out;const sum=o=>o.reduce((a,b)=>a+b.length/3,0);
  if(target){const all=T0.reduce((a,b)=>a+b,0);let k=target/all;for(let i=0;i<8;i++){R=f.map(x=>Math.min(1,x*k));out=L.map((p,j)=>run(p,j,R[j]));const s=sum(out);if(s<=target&&s>target*.985)break;k*=target/s}}else out=L.map((p,j)=>run(p,j,R[j]));
  L.forEach((p,j)=>{if(out[j].length)p.setIndices(d.createAccessor().setType('SCALAR').setArray(new Uint32Array(out[j])).setBuffer(d.getRoot().listBuffers()[0]));F.compactPrimitive(p)})}

async function packOwn(key,o){ // 自製模型：原點、比例在建模時就定好，只接節點與壓縮
  const {Logger}=await imp('@gltf-transform/core'),d=await io.read(`${RAW}/${key}.glb`),r=d.getRoot(),sc=r.listScenes()[0];d.setLogger(new Logger(Logger.Verbosity.ERROR));
  for(const [n,[f,t]] of Object.entries(o.parts||{})){const q=await io.read(`${RAW}/${f}.glb`),old=new Set(r.listScenes());F.mergeDocuments(d,q);
    const s2=r.listScenes().find(s=>!old.has(s)),nd=d.createNode(n).setTranslation(t);for(const c of s2.listChildren()){s2.removeChild(c);nd.addChild(c)}s2.dispose();sc.addChild(nd)}
  for(const [n,a] of Object.entries(o.nodes||{})){const nd=d.createNode(n).setTranslation(a.slice(0,3));if(a.length>3)nd.setRotation(new T.Quaternion().setFromEuler(new T.Euler(...a.slice(3).map(x=>x*Math.PI/180),'YXZ')).toArray());sc.addChild(nd)}
  if(o.alpha)for(const m of r.listMaterials())if(m.getAlphaMode()==='BLEND'){const c=m.getBaseColorFactor();c[3]=o.alpha;m.setBaseColorFactor(c)}
  const B=r.listBuffers();for(const a of r.listAccessors())a.setBuffer(B[0]);B.slice(1).forEach(b=>b.dispose());
  const b=bounds(d);
  if(o.notex){for(const m of r.listMaterials())m.setBaseColorTexture(null).setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null).setEmissiveTexture(null);for(const p of r.listMeshes().flatMap(m=>m.listPrimitives()))for(const k of ['TEXCOORD_0','TANGENT'])p.setAttribute(k,null)} // 只留頂點色
  if(o.ratio||o.target){await d.transform(F.prune({keepLeaves:true}),F.weld());simplify(d,o.ratio,o.err||.0015,null,o.target)}
  await d.transform(F.dedup({keepUniqueNames:false}),F.prune({keepLeaves:true}),F.weld(),F.textureCompress({encoder:sharp,targetFormat:'webp',quality:80,resize:[o.tex||256,o.tex||256]}),F.meshopt({encoder:MeshoptEncoder,level:'medium',quantizeTexcoord:12}));
  const buf=await io.writeBinary(d);fs.writeFileSync(`${OUT}/${key}.tmp`,buf);fs.renameSync(`${OUT}/${key}.tmp`,`${OUT}/${key}.glb`);total+=buf.length;
  const tris=r.listMeshes().flatMap(m=>m.listPrimitives()).reduce((a,p)=>a+p.getIndices().getCount()/3,0);
  man[key]={file:key+'.glb',source:'tools/models/icecream_shop.py',label:o.label,size:b.hi.map((h,i)=>+(h-b.lo[i]).toFixed(3)),rotY:0,tris,nodes:[...Object.keys(o.parts||{}),...Object.keys(o.nodes||{})],...o.extra,note:o.note||''};done.push(key);
  console.log(key.padEnd(18),(buf.length/1024).toFixed(0)+'KB',tris+'面',man[key].size.join('×'),r.listMaterials().length+'材質');
}
// 遠景版（同骨架）：拿掉布紋與凹凸，把底圖平均色乘進頂點色，臉以外的不透明材質合成一個 body；臉的貼圖縮成 256
async function flat(d,keep){const joins=[],r=d.getRoot(),body=d.createMaterial('body').setRoughnessFactor(.85).setMetallicFactor(0),avg=new Map(),lin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4,acc=(t,a)=>d.createAccessor().setType(t).setArray(a).setBuffer(r.listBuffers()[0]);
  for(const m of r.listMaterials()){m.setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null);const t=m.getBaseColorTexture();if(!t||/^face/.test(t.getName()))continue;const b=await sharp(t.getImage()).removeAlpha().raw().toBuffer(),q=[0,0,0];for(let i=0;i<b.length;i++)q[i%3]+=lin(b[i]/255);avg.set(m,q.map(x=>x*3/b.length));m.setBaseColorTexture(null)}
  for(const M of r.listMeshes()){const J=[];for(const p of M.listPrimitives()){const m=p.getMaterial(),k=avg.get(m)||[1,1,1],n=p.getAttribute('POSITION').getCount(),e=[];if(!m.getBaseColorTexture())p.setAttribute('TEXCOORD_0',null);p.setAttribute('TANGENT',null);
      const get=(s,C,w,f=x=>x)=>{const a=p.getAttribute(s),o=new C(n*w);for(let i=0;i<n;i++)o.set(f(a.getElement(i,e)).slice(0,w),i*w);return o},fc=m.getBaseColorFactor();
      p.setAttribute('COLOR_0',acc('VEC3',get('COLOR_0',Float32Array,3,v=>v.slice(0,3).map((x,i)=>x*k[i]*fc[i]))));p.setAttribute('POSITION',acc('VEC3',get('POSITION',Float32Array,3)));p.setAttribute('NORMAL',acc('VEC3',get('NORMAL',Float32Array,3)));p.setAttribute('JOINTS_0',acc('VEC4',get('JOINTS_0',Uint8Array,4)));p.setAttribute('WEIGHTS_0',acc('VEC4',get('WEIGHTS_0',Float32Array,4)));m.setBaseColorFactor([1,1,1,fc[3]]);
      if(!m.getBaseColorTexture()&&m.getAlphaMode()==='OPAQUE'&&!keep.includes(m.getName())){J.push(p)}}
    joins.push(()=>{const K=J.filter(p=>p.getIndices().getCount());for(const p of K)p.setMaterial(body);if(K.length>1){const j=F.joinPrimitives(K);for(const p of K){M.removePrimitive(p);p.dispose()}M.addPrimitive(j)}})}return()=>joins.forEach(f=>f())}
// 遠景版減面前：同位置（臉還要同貼圖座標）的點併成一個，法線和顏色取平均，才減得下去
function weldPos(d){for(const p of d.getRoot().listMeshes().flatMap(m=>m.listPrimitives())){const n=p.getAttribute('POSITION').getCount(),I=p.getIndices().getArray(),P=p.getAttribute('POSITION'),U=p.getAttribute('TEXCOORD_0'),N=p.getAttribute('NORMAL'),C=p.getAttribute('COLOR_0'),M=new Map(),to=new Uint32Array(n),S=[];
  for(let i=0;i<n;i++){const k=P.getElement(i,[]).map(v=>Math.round(v*2e4)).join()+(U?'|'+U.getElement(i,[]).map(v=>Math.round(v*2e3)).join():'');let j=M.get(k);if(j===undefined){M.set(k,j=i);S[i]=[0,0,0,0,0,0,0]}to[i]=j;const q=S[j],a=N.getElement(i,[]),b=C.getElement(i,[]);for(let t=0;t<3;t++){q[t]+=a[t];q[3+t]+=b[t]}q[6]++}
  for(const j of M.values()){const q=S[j],l=Math.hypot(q[0],q[1],q[2])||1;N.setElement(j,[q[0]/l,q[1]/l,q[2]/l]);C.setElement(j,[q[3]/q[6],q[4]/q[6],q[5]/q[6]])}
  const o=[];for(let i=0;i<I.length;i+=3){const a=to[I[i]],b=to[I[i+1]],c=to[I[i+2]];if(a!==b&&b!==c&&a!==c)o.push(a,b,c)}p.setIndices(d.createAccessor().setType('SCALAR').setArray(new Uint32Array(o)).setBuffer(d.getRoot().listBuffers()[0]));F.compactPrimitive(p)}}
// 刪掉從任何角度都看不到的面（頭髮底下的頭皮、衣服裡的身體），把面數留給看得到的地方。站姿、抬手邁步兩種姿勢都算，再多留一圈鄰居
function seen(d,B,skin){const W=320,L=d.getRoot().listMeshes().flatMap(m=>m.listPrimitives()),ib=skin.getInverseBindMatrices(),old=Object.values(B).map(b=>[b,b.getRotation()]),keep=L.map(p=>new Uint8Array(p.getIndices().getCount()/3)),poses=[()=>{},()=>{for(const s of ['L','R']){const x=s==='L'?1:-1;aim(B['upperArm.'+s],B['lowerArm.'+s],V([x*.8,.1,.7]));aim(B['lowerArm.'+s],B['hand.'+s],V([x*.3,.3,1]));aim(B['upperLeg.'+s],B['lowerLeg.'+s],V([x*.1,-1,x*.45]))}},()=>{for(const s of ['L','R']){const x=s==='L'?1:-1;aim(B['upperArm.'+s],B['lowerArm.'+s],V([x*.7,.9,-.2]));aim(B['upperLeg.'+s],B['lowerLeg.'+s],V([x*.25,-1,-x*.45]))}}];
  for(const f of poses){f();const J=skin.listJoints().map((j,i)=>world(j).multiply(new T.Matrix4().fromArray(ib.getElement(i,[])))),X=[],v=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
    for(const p of L){const P=p.getAttribute('POSITION'),j=p.getAttribute('JOINTS_0'),w=p.getAttribute('WEIGHTS_0'),o=new Float32Array(P.getCount()*3);for(let i=0;i<P.getCount();i++){v.fromArray(P.getElement(i,[]));const J4=j.getElement(i,[]),W4=w.getElement(i,[]);b.set(0,0,0);let sm=0;for(let k=0;k<4;k++)if(W4[k]){b.addScaledVector(a.copy(v).applyMatrix4(J[J4[k]]),W4[k]);sm+=W4[k]}b.divideScalar(sm);b.toArray(o,i*3)}X.push(o)}
    for(const e of [-.9,-.35,.1,.55,1.2])for(let t=0;t<10;t++){const h=t*.6283+e,F=V([Math.sin(h)*Math.cos(e),Math.sin(e),Math.cos(h)*Math.cos(e)]),R=V([Math.cos(h),0,-Math.sin(h)]),U=F.clone().cross(R),Z=new Float32Array(W*W).fill(-1e9),id=new Int32Array(W*W).fill(-1);let base=0;
      L.forEach((p,q)=>{const I=p.getIndices().getArray(),o=X[q],n=o.length/3,S=new Float32Array(n*3);for(let i=0;i<n;i++){const x=o[i*3],y=o[i*3+1]-.8,z=o[i*3+2];S[i*3]=(x*R.x+z*R.z)*W/2.2+W/2;S[i*3+1]=(x*U.x+y*U.y+z*U.z)*W/2.2+W/2;S[i*3+2]=x*F.x+y*F.y+z*F.z}
        for(let i=0;i<I.length;i+=3){const A=I[i]*3,C=I[i+1]*3,D=I[i+2]*3,ax=S[A],ay=S[A+1],bx=S[C],by=S[C+1],cx=S[D],cy=S[D+1],ar=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);if(ar<=1e-9)continue;let hit=0;const set=(x,y,z)=>{const g=y*W+x;if(z>Z[g]){Z[g]=z;id[g]=base+i/3}};
          for(let y=Math.max(0,Math.ceil(Math.min(ay,by,cy)));y<=Math.min(W-1,Math.max(ay,by,cy));y++)for(let x=Math.max(0,Math.ceil(Math.min(ax,bx,cx)));x<=Math.min(W-1,Math.max(ax,bx,cx));x++){const u=((bx-x)*(cy-y)-(cx-x)*(by-y))/ar,w=((cx-x)*(ay-y)-(ax-x)*(cy-y))/ar,k=1-u-w;if(u<0||w<0||k<0)continue;hit=1;set(x,y,u*S[A+2]+w*S[C+2]+k*S[D+2])}
          if(!hit){const x=Math.round((ax+bx+cx)/3),y=Math.round((ay+by+cy)/3);if(x>=0&&y>=0&&x<W&&y<W)set(x,y,(S[A+2]+S[C+2]+S[D+2])/3+.004)}}
        base+=I.length/3});
      for(const g of id)if(g>=0){let q=0,k=g;while(k>=keep[q].length)k-=keep[q++].length;keep[q][k]=1}}
    for(const [b0,q] of old)b0.setRotation(q)}
  L.forEach((p,q)=>{const I=p.getIndices().getArray(),P=p.getAttribute('POSITION'),K=keep[q],key=i=>P.getElement(i,[]).map(v=>Math.round(v*2e4)).join(),S=new Set(),o=[];for(let i=0;i<I.length;i+=3)if(K[i/3])for(let k=0;k<3;k++)S.add(key(I[i+k]));for(let i=0;i<I.length;i+=3)if(K[i/3]||S.has(key(I[i]))||S.has(key(I[i+1]))||S.has(key(I[i+2])))o.push(I[i],I[i+1],I[i+2]);
    p.setIndices(d.createAccessor().setType('SCALAR').setArray(new Uint32Array(o)).setBuffer(d.getRoot().listBuffers()[0]));if(o.length)F.compactPrimitive(p)})}
// 布紋、黏土紋的座標：減面後依面的朝向重新攤平（和素材庫一樣是方塊投影，每 tile 公尺重複一次）
function boxUV(d,tile=.65){const B0=d.getRoot().listBuffers()[0];for(const p of d.getRoot().listMeshes().flatMap(m=>m.listPrimitives())){const t=p.getMaterial().getBaseColorTexture();if(!t||/^face/.test(t.getName()))continue;const I=p.getIndices().getArray(),P=p.getAttribute('POSITION'),M=new Map(),src=[],uv=[],o=[],a=V([0,0,0]),b=a.clone(),c=a.clone();
  for(let i=0;i<I.length;i+=3){a.fromArray(P.getElement(I[i],[]));b.fromArray(P.getElement(I[i+1],[]));c.fromArray(P.getElement(I[i+2],[]));const n=b.clone().sub(a).cross(c.clone().sub(a)),x=Math.abs(n.x),y=Math.abs(n.y),z=Math.abs(n.z),k=x>y&&x>z?0:y>z?1:2;[a,b,c].forEach((v,j)=>{const key=I[i+j]*3+k;let q=M.get(key);if(q===undefined){M.set(key,q=src.length);src.push(I[i+j]);uv.push(...(k===0?[v.z,v.y]:k===1?[v.x,v.z]:[v.x,v.y]).map(x=>x/tile))}o.push(q)})}
  for(const s of p.listSemantics()){if(s==='TEXCOORD_0')continue;const A=p.getAttribute(s),w=A.getElementSize(),r=new Float32Array(src.length*w);src.forEach((i,j)=>r.set(A.getElement(i,[]),j*w));const arr=s==='JOINTS_0'?new Uint8Array(r):r;p.setAttribute(s,d.createAccessor().setType(A.getType()).setArray(arr).setBuffer(B0))}
  p.setAttribute('TEXCOORD_0',d.createAccessor().setType('VEC2').setArray(new Float32Array(uv)).setBuffer(B0));p.setIndices(d.createAccessor().setType('SCALAR').setArray(new Uint32Array(o)).setBuffer(B0))}}
// 人物調色：衣服彩度乘 vivid；皮膚被烘得太暗的地方提亮（保留色相），再乘 warm 修掉偏灰。近景、遠景都從這裡出來，顏色才一致
function tone(d,o){for(const p of d.getRoot().listMeshes().flatMap(m=>m.listPrimitives())){const n=p.getMaterial().getName(),C=p.getAttribute('COLOR_0');if(!C||/^(fur|metal|gold|glass|leather)/.test(n))continue;const sk=/^(skin|wax)/.test(n),w=o.warm||[1,1,1],s=o.vivid||1;if(!sk&&s===1)continue;
  const out=new Float32Array(C.getCount()*3);for(let i=0;i<C.getCount();i++){const v=C.getElement(i,[]).slice(0,3);let q;if(sk){const k=Math.max(.05,...v)**-.38;q=v.map((x,j)=>Math.min(1,x*k*w[j]))}else{const L=v[0]*.2126+v[1]*.7152+v[2]*.0722;q=v.map(x=>Math.min(1,Math.max(0,L+(x-L)*s)))}out.set(q,i*3)}
  p.setAttribute('COLOR_0',d.createAccessor().setType('VEC3').setArray(out).setBuffer(d.getRoot().listBuffers()[0]))}}
// 刺青：把手臂（材質 skin_tattoo）沿骨頭攤開成 [繞一圈, 肩到手腕]，換上自己畫的圖。底色取手掌皮膚的實際顏色，手腕才接得起來
async function tattoo(d,B,skin){const {tattooSVG}=await import(pathToFileURL(ROOT+'/tools/models/tattoo.mjs')),r=d.getRoot(),B0=r.listBuffers()[0],ib=skin.getInverseBindMatrices(),J=skin.listJoints(),bind=J.map((j,i)=>new T.Matrix4().fromArray(ib.getElement(i,[])).invert()),at=n=>new T.Vector3().setFromMatrixPosition(bind[J.findIndex(j=>j.getName()===n)]);
  const m=r.listMaterials().find(m=>m.getName()==='skin_tattoo'),sk=r.listMaterials().find(m=>m.getName()==='skin'),L=r.listMeshes().flatMap(m=>m.listPrimitives());
  m.setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null).setRoughnessFactor(sk.getRoughnessFactor()).setMetallicFactor(0).setBaseColorFactor([1,1,1,1]);
  // 手掌底色（貼圖 × 頂點色，線性）；手臂的頂點色只留明暗
  const lin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4,srgb=v=>v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055,img=await sharp(sk.getBaseColorTexture().getImage()).removeAlpha().raw().toBuffer({resolveWithObject:true}),ps=L.find(p=>p.getMaterial()===sk),pa=L.find(p=>p.getMaterial()===m),hi=J.findIndex(j=>j.getName()==='hand.R'),px=(u,v)=>{const w=img.info.width,h=img.info.height,k=(Math.min(h-1,Math.max(0,v*h|0))*w+Math.min(w-1,Math.max(0,u*w|0)))*3;return [0,1,2].map(i=>lin(img.data[k+i]/255))},med=a=>a.sort((x,y)=>x-y)[a.length>>1];
  const H=[[],[],[]];for(let i=0;i<ps.getAttribute('POSITION').getCount();i++){const a=ps.getAttribute('JOINTS_0').getElement(i,[]),w=ps.getAttribute('WEIGHTS_0').getElement(i,[]);if(!a.some((x,k)=>x===hi&&w[k]>.9))continue;const c=px(...ps.getAttribute('TEXCOORD_0').getElement(i,[])),v=ps.getAttribute('COLOR_0').getElement(i,[]);for(let k=0;k<3;k++)H[k].push(c[k]*v[k])}
  const C=pa.getAttribute('COLOR_0'),A=[[],[],[]];for(let i=0;i<C.getCount();i++){const v=C.getElement(i,[]);for(let k=0;k<3;k++)A[k].push(v[k])}
  const hand=H.map(med),arm=A.map(med),base=hand.map(v=>Math.round(srgb(v)*255));for(let i=0;i<C.getCount();i++){const v=C.getElement(i,[]);for(let k=0;k<3;k++)v[k]=Math.min(1,v[k]/arm[k]);C.setElement(i,v)}
  const P=pa.getAttribute('POSITION'),I=pa.getIndices().getArray(),src=[],uv=[],o=[],M=new Map(),S={};for(const s of ['L','R'])S[s]=[at('upperArm.'+s),at('lowerArm.'+s),at('hand.'+s)];
  const uvOf=(i)=>{const v=new T.Vector3().fromArray(P.getElement(i,[]));const s=v.distanceTo(S.L[1])<v.distanceTo(S.R[1])?'L':'R',[a,b,c]=S[s],la=a.distanceTo(b),lb=b.distanceTo(c);let best;for(const [p,q,o0,l] of [[a,b,0,la],[b,c,la,lb]]){const e=q.clone().sub(p).normalize(),t=v.clone().sub(p).dot(e),tc=Math.min(l+(p===b?.05:0),Math.max(p===a?-.05:0,t)),w=v.clone().sub(p).addScaledVector(e,-tc),k=w.length();if(!best||k<best.k)best={k,t:(o0+tc)/(la+lb),e,w}}
    const f=V([0,0,1]);f.addScaledVector(best.e,-f.dot(best.e)).normalize();const g=best.e.clone().cross(f),x=s==='L'?1:-1;return [Math.atan2(best.w.dot(g)*x,best.w.dot(f))/(2*Math.PI)*.5+(s==='L'?.25:.75),Math.min(.999,Math.max(.001,best.t)),s]};
  const U=Array.from({length:P.getCount()},(_,i)=>uvOf(i));
  for(let i=0;i<I.length;i+=3){const t=[I[i],I[i+1],I[i+2]].map(k=>[k,U[k][0]]),lo=Math.min(...t.map(x=>x[1])),wrap=Math.max(...t.map(x=>x[1]))-lo>.25;for(const [k,u] of t){const c=U[k][2]==='L'?.25:.75,uu=wrap?(u<c?c+.25:Math.min(u,c+.25)):u,key=k+'|'+uu.toFixed(4);let q=M.get(key);if(q===undefined){M.set(key,q=src.length);src.push(k);uv.push(uu,U[k][1])}o.push(q)}}
  for(const s of pa.listSemantics()){if(s==='TEXCOORD_0')continue;const A=pa.getAttribute(s),w=A.getElementSize(),q=new Float32Array(src.length*w);src.forEach((i,j)=>q.set(A.getElement(i,[]),j*w));pa.setAttribute(s,d.createAccessor().setType(A.getType()).setArray(s==='JOINTS_0'?new Uint8Array(q):q).setBuffer(B0))}
  pa.setAttribute('TEXCOORD_0',d.createAccessor().setType('VEC2').setArray(new Float32Array(uv)).setBuffer(B0));pa.setIndices(d.createAccessor().setType('SCALAR').setArray(new Uint32Array(o)).setBuffer(B0));
  m.setBaseColorTexture(d.createTexture('face_tattoo').setMimeType('image/png').setImage(await sharp(Buffer.from(tattooSVG('rgb('+base.join()+')'))).png().toBuffer()));console.log('  刺青底色',base.join())}
const only=process.argv.slice(2),mf=OUT+'/manifest.json',done=[],man=only.length&&fs.existsSync(mf)?JSON.parse(fs.readFileSync(mf)):{};
fs.mkdirSync(OUT,{recursive:true});let total=0;const pivots={};
for(const [key,o] of Object.entries(LIST).flatMap(([k,o])=>o.lod?[[k,o],[k+'_lod',{...o,of:k,target:o.lod}]]:[[k,o]])){
  if(only.length&&!only.includes(o.of||key))continue;
  if(o.own){await packOwn(key,o);continue}
  const {Logger}=await imp('@gltf-transform/core'),d=await io.read(o.raw?`${RAW}/${o.raw}.glb`:`${LIB}/${o.src}.glb`),r=d.getRoot();d.setLogger(new Logger(Logger.Verbosity.ERROR));
  r.listExtensionsUsed().filter(e=>/draco/i.test(e.extensionName)).forEach(e=>e.dispose());
  if(o.drop)strip(d,p=>{const c=components(p),m=p.getMaterial().getName();return i=>{const x=c(i);return !o.drop(m,x.lo,x.hi,x.t)}});
  const skin=r.listSkins()[0],B={};if(skin)for(const j of skin.listJoints())B[j.getName()]=j;
  if(o.dropBones)strip(d,p=>{const j=p.getAttribute('JOINTS_0'),w=p.getAttribute('WEIGHTS_0'),J=skin.listJoints();const bad=i=>{const a=j.getElement(i,[]),b=w.getElement(i,[]);let k=0;for(let q=1;q<4;q++)if(b[q]>b[k])k=q;return o.dropBones.test(J[a[k]].getName())};return (a,b,c)=>!(bad(a)&&bad(b)&&bad(c))});
  if(o.tuck)tuck(d,...o.tuck);if(o.hem)hem(d,o.hem);
  if(o.close)for(const [b,t] of Object.entries(o.close))B[b].setTranslation(B[b].getTranslation().map((x,i)=>x+t[i]));
  if(o.person)neutral(B);
  for(const [a,b] of Object.entries(o.rename||{}))B[a].setName(b);
  await d.transform(F.prune({keepLeaves:true}),F.weld());
  const count=()=>r.listMeshes().flatMap(m=>m.listPrimitives()).reduce((a,p)=>a+p.getIndices().getCount()/3,0);
  for(const m of r.listMaterials())if(o.rename2?.[m.getName()])m.setName(o.rename2[m.getName()]);
  if(o.person)tone(d,o);
  if(o.tattoo)await tattoo(d,B,skin);
  if(o.of||o.clean)seen(d,B,skin);
  if(o.clean&&!o.of){for(const p of r.listMeshes().flatMap(m=>m.listPrimitives()))if(!/^face/.test(p.getMaterial().getBaseColorTexture()?.getName()))p.setAttribute('TEXCOORD_0',null);weldPos(d)}
  const join=o.of?await flat(d,['tint','tint2']):null;if(join)weldPos(d); // 先分材質減面，再合併
  simplify(d,o.ratio,o.of?1:o.err||(o.person?.15:.004),skin,o.target,o.of?{skin:1.6,tint:.9,...o.lodPart}:o.part,!!(o.of||o.clean));if(join)join();if(o.tints)for(const m of r.listMaterials())if(o.tints[m.getName()])m.setBaseColorFactor([...new T.Color(o.tints[m.getName()]).toArray(),1]);if(o.clean&&!o.of)boxUV(d);await d.transform(F.prune({keepLeaves:true}));
  if(o.hands)for(const s of ['L','R']){ // 手掌中心的空節點
    const h=B['hand.'+s],c=new T.Vector3(),J=skin.listJoints(),ib=skin.getInverseBindMatrices(),hi=J.indexOf(h),M=world(h).multiply(new T.Matrix4().fromArray(ib.getElement(hi,[])));let n=0;
    for(const p of r.listMeshes().flatMap(m=>m.listPrimitives())){const P=p.getAttribute('POSITION'),j=p.getAttribute('JOINTS_0'),w=p.getAttribute('WEIGHTS_0');for(let i=0;i<P.getCount();i++){const a=j.getElement(i,[]),b=w.getElement(i,[]);if(a.some((x,k)=>x===hi&&b[k]>.9)){c.add(new T.Vector3().fromArray(P.getElement(i,[])).applyMatrix4(M));n++}}}
    const L=world(h).invert().multiply(new T.Matrix4().makeTranslation(c.divideScalar(n))),t=new T.Vector3(),q=new T.Quaternion(),z=new T.Vector3();L.decompose(t,q,z);h.addChild(d.createNode('hand_'+s).setTranslation(t.toArray()).setRotation(q.toArray()))}
  // 縮放並把原點移到底部中心：外面包一層節點，骨架才不會壞
  if(o.notex){for(const m of r.listMaterials())m.setBaseColorTexture(null).setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null);for(const p of r.listMeshes().flatMap(m=>m.listPrimitives()))p.setAttribute('TEXCOORD_0',null)} // 只留頂點色
  const b=bounds(d),s=o.scale||[1,1,1],sc=r.getDefaultScene()||r.listScenes()[0],pivot=d.createNode('pivot').setScale(s);
  const cx=o.person?wpos(B.hips).x:(b.lo[0]+b.hi[0])/2,cz=o.person?wpos(B.hips).z:(b.lo[2]+b.hi[2])/2;
  pivot.setTranslation(o.of?pivots[o.of]:pivots[key]=[-cx*s[0],-b.lo[1]*s[1],-cz*s[2]]); // 遠景版和近景版站在完全相同的位置
  for(const c of sc.listChildren()){sc.removeChild(c);pivot.addChild(c)}sc.addChild(pivot);
  for(const [n,t] of Object.entries(o.nodes||{}))pivot.addChild(d.createNode(n).setTranslation(t));
  await d.transform(F.prune({keepLeaves:true}),...(o.person?[F.textureCompress({encoder:sharp,targetFormat:'webp',quality:92,pattern:/^face/,...(o.of?{resize:[256,256]}:{})}),F.textureCompress({encoder:sharp,targetFormat:'webp',quality:80,pattern:/^(?!face)/})]:[F.textureCompress({encoder:sharp,targetFormat:'webp',quality:82})]),F.meshopt({encoder:MeshoptEncoder,level:'medium',quantizeTexcoord:12}));
  const buf=await io.writeBinary(d);fs.writeFileSync(`${OUT}/${key}.glb`,buf);total+=buf.length;
  const tris=count();
  if(o.of){man[o.of].lod=key+'.glb';man[o.of].lodTris=tris;console.log(key.padEnd(14),(buf.length/1024|0)+'KB',tris+'面',r.listMaterials().map(m=>m.getName()).join());continue} // 不另開 key，免得遊戲把遠景版當成另一位客人
  const e={file:key+'.glb',source:o.src,label:o.label,size:b.hi.map((h,i)=>+((h-b.lo[i])*s[i]).toFixed(3)),rotY:o.rotY||0,tris};
  if(o.person){e.bones={};for(const n of BONES)for(const k of B[n]?[n]:[n+'.L',n+'.R'])if(B[k])e.bones[k.replace('.','')]=k}
  else if(skin)e.joints=skin.listJoints().map(j=>j.getName());
  if(o.hands)e.nodes=['hand_L','hand_R'];
  if(o.faces){e.faces={};for(const f of o.faces){const b=await sharp(`${RAW}/people/${key}_face_${f}.webp`).webp({quality:92}).toBuffer();fs.writeFileSync(`${OUT}/${key}_face_${f}.webp`,b);total+=b.length;e.faces[f]=`${key}_face_${f}.webp`}}
  if(o.nodes)e.nodes=[...Object.values(o.rename||{}),...Object.keys(o.nodes)];
  e.note=(o.raw?FACE(key):'')+(o.note||'');man[key]=e;done.push(key);
  console.log(key.padEnd(14),(buf.length/1024|0)+'KB',tris+'面',e.size.join('×'),r.listMaterials().length+'材質');
}
// 寫入前重讀一次，只更新這次做的 key，避免蓋掉別人剛改的；先寫暫存檔再改名
const fin=fs.existsSync(mf)?JSON.parse(fs.readFileSync(mf)):{};for(const k of done)fin[k]=man[k];
fs.writeFileSync(mf+'.tmp',JSON.stringify(fin,null,1)+'\n');fs.renameSync(mf+'.tmp',mf);console.log('合計',(total/1048576).toFixed(2),'MB');
