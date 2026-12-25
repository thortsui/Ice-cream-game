# 自製模型怎麼重建

`icecream_shop.py` 是這批模型的唯一正本（奶昔機、奶昔杯、紙杯、湯匙、玩具錢、垃圾桶、霜淇淋機、深桶、置物架）。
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
