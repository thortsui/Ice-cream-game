# 自製模型怎麼重建

`icecream_shop.py` 是這批模型的唯一正本（奶昔機、奶昔杯、紙杯、湯匙、玩具錢、垃圾桶、霜淇淋機、深桶、置物架、配料盒，以及刨冰店的刨冰機、紙碗、紙碗架、方形鐵盒、小湯勺、第二台收銀機、「冰」招牌、教學箭頭和 8 種單顆配料 `bit_*`）。
造型函式來自素材庫 `../3D Model/tools/kit.py`，素材庫只讀不改。

1. 把 `icecream_shop.py` 複製到暫存資料夾 `<WS>/cats/`，並建立空的 `<WS>/_raw`、`<WS>/lists`。
2. 透過 Blender MCP 執行（只轉送到建模主機，不會動到目前開著的場景）：
   ```python
   import importlib.util as U
   s=U.spec_from_file_location('icecream_run',r'<素材庫>\tools\run.py');m=U.module_from_spec(s);s.loader.exec_module(m)
   m.RT=r'<WS>'
   m.go('icecream_shop')          # 或 m.go('icecream_shop',['cup','spoon'])
   ```
3. `MODTOOLS=<套件資料夾> node tools/models/fetch_raw.mjs <WS>/_raw/icecream_shop`：收進 `tools/models/raw/`。
4. `MODTOOLS=<套件資料夾> node tools/pack_assets.mjs <key…>`：接上節點、壓縮成 `assets/models/`，並更新 `manifest.json`。

只改節點位置或壓縮設定時，從第 4 步開始就好。

## 客人（貼圖臉版）

`raw/people/` 的 8 個檔案不是用 `icecream_shop.py` 做的，而是用素材庫的分類檔加上貼圖臉設定另外建的（素材庫只讀不改）：

1. `python -X utf8 tools/models/people_face.py <工作資料夾>`：複製分類檔與工具，並印出要在 Blender MCP 執行的程式。
2. 在 Blender MCP 執行印出來的程式，一類做完再送下一類。
3. `MODTOOLS=<資料夾> node tools/models/people_face.mjs <工作資料夾>`：壓縮後放進 `raw/people/`。
4. `MODTOOLS=<資料夾> node tools/pack_assets.mjs cust_01 … cust_08`

素材庫正式換成貼圖臉後，拿掉 `pack_assets.mjs` 裡各客人的 `raw`，就會直接用素材庫的檔案。

## 店員（多人模式的別人）

`raw/people/people_modern_staff.glb` 和兩張表情貼圖 `staff_face_hurt.webp`、`staff_face_happy.webp` 由 `staff.py` 產生（同樣借用素材庫的人物類別，素材庫只讀不改）：

1. `python -X utf8 tools/models/staff.py <工作資料夾>`：準備檔案，並印出要在 Blender MCP 執行的程式。
2. 在 Blender MCP 執行印出來的程式。
3. `MODTOOLS=<資料夾> node tools/models/people_face.mjs <工作資料夾> staff`
4. `MODTOOLS=<資料夾> node tools/pack_assets.mjs staff`

圍裙和帽子是材質 `tint`（白底），程式改 `color` 就能換色。

## 遠景版（`<key>_lod.glb`）

店員和 8 位客人打包時會一起產生同骨架的低面數版，檔名記在 manifest 該筆的 `lod` 欄位、面數在 `lodTris`。
不另外開 key，因為遊戲用 `cust_` 開頭的 key 挑客人，多一個 key 就會多一位客人。
面數和各材質的分配在 `pack_assets.mjs` 的 `lod`、`lodPart`。
