# 客人的貼圖臉版：從素材庫（唯讀）複製分類檔到自己的工作資料夾，檔尾加上貼圖臉那一行，再用素材庫的工具建模。
# 素材庫的檔案完全不改。分三步：
#   1. python -X utf8 tools/models/people_face.py <工作資料夾>        準備（例：D:/DevCache/tmp/icecream_face_ws）
#   2. 用 Blender MCP 執行它印出來的程式（建模在遠端，不會動到開著的 Blender 場景），一類做完再送下一類
#   3. MODTOOLS=<資料夾> node tools/models/people_face.mjs <工作資料夾>   壓縮後放進 tools/models/raw/people/
import ast,json,os,re,shutil,sys
if len(sys.argv)<2:sys.exit(__doc__ or '用法：python -X utf8 tools/models/people_face.py <工作資料夾>')
W=sys.argv[1].replace('\\','/').rstrip('/');G=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));L=os.environ.get('MODEL_LIB') or os.path.join(os.path.dirname(G),'3D Model')
C={}
for c,i in re.findall(r"cust_\d+:\{[^\n]*?src:'(\w+)/(\w+)'",open(G+'/tools/pack_assets.mjs',encoding='utf8').read()):C.setdefault(c,[]).append(i)
line=json.load(open(L+'/docs/貼圖臉清單.json',encoding='utf8'))
for d in('cats','tools','lists','_raw','jobs'):os.makedirs(f'{W}/{d}',exist_ok=True)
for f in('run.py','kit.py','job.py'):shutil.copy2(f'{L}/tools/{f}',f'{W}/tools/{f}')
for c in C:
    s=open(f'{L}/cats/{c}.py',encoding='utf8').read()
    if '_FT26=' not in s:s+='\n# ---------- 2D 貼圖臉 ----------\n'+line[c]['line']+'\n'
    if c=='people_modern': # 丹寧裙女士原本是白斑造型（膚色一塊深一塊淺），遊戲裡看起來像出錯，改成全身均勻的深棕色
        assert s.count("p.spots(5,6,'#efc8ac');")==1;s=s.replace("p.spots(5,6,'#efc8ac');",'')
    ast.parse(s);open(f'{W}/cats/{c}.py','w',encoding='utf8').write(s)
    if not os.path.exists(f'{W}/lists/{c}.json'):open(f'{W}/lists/{c}.json','w').write('{}')
print(f"import importlib.util as U\ns=U.spec_from_file_location('icecream_face_run',r'{W}/tools/run.py');m=U.module_from_spec(s);s.loader.exec_module(m);m.JD=r'{W}/jobs'")
for c,i in C.items():print(f'm.bg({c!r},{i!r},limit=350)  # 看 {W}/jobs/{c}.log 出現「=== 結束」再送下一類')
