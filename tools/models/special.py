# 特別客人（貼圖臉黏土人）：暴躁的西裝男女、爆炸頭大哥。做法和 staff.py 一樣，借用素材庫（唯讀）people_modern 的人物類別。
#   1. python -X utf8 tools/models/special.py <工作資料夾>      準備（例：D:/DevCache/tmp/icecream_staff_ws）；專案不在素材庫旁邊時加環境變數 MODEL_LIB=<3D Model 資料夾>
#   2. 用 Blender MCP 執行它印出來的程式（建模在遠端，不會動到開著的 Blender 場景）
#   3. MODTOOLS=<資料夾> node tools/models/people_face.mjs <工作資料夾> special     壓縮後放進 tools/models/raw/people/
# *_hurt、*_angry 只換臉，只留臉的貼圖（raw/people/<key>_face_*.webp）。手臂刺青的圖案在 tattoo.mjs，打包時才貼上。
SPECIAL=r'''
# ---------- 特別客人 ----------
def _dye(L,v):
    for x in L:
        for q in x.parts():q.dye=v
def _done(p,other='clay'): # dye 1＝paper（西裝，可換色）、2＝gloss（墨鏡，可換色）、字串＝指定材質；皮膚維持；其餘 clay
    R=p.done()
    for x in(R[0] if isinstance(R,tuple) else R).parts():
        d=getattr(x,'dye',0)
        if isinstance(d,str):x.m=d
        elif d:x.m='paper' if d==1 else 'gloss'
        elif type(x.m).__name__!='_Sk':x.m=other
    return R
def _face(p,face):
    f=dict(face);ow,mk=f.pop('ow',0),f.pop('mark',0);p.face(**f);L=p.cv.line
    if ow: # 痛：眼睛擠成 > <
        for sd in(1,-1):X,Y=256+sd*98,287;L([(X+sd*34,Y-27),(X-sd*26,Y+1),(X+sd*34,Y+29)],[15,17,15],'#3a2018')
    if mk: # 額頭的生氣記號
        X,Y=mk
        for a,b in((1,1),(1,-1),(-1,1),(-1,-1)):L([(X+a*9,Y+b*33),(X+a*12,Y+b*12),(X+a*33,Y+b*9)],[9,11,9],'#d8322c')
def _suit(face,fem):
    W='#ffffff';LA='#e9e9e9';SH='#fbf6ea'
    if fem:p=Q('#f2c7a0',k=1.0,hd=.94,w=.95,fem=1,hip=1.03,waist=.95,Lg='ease',L='down',R='down',cheek=.05)
    else:p=Q('#efb287',k=1.05,hd=.95,w=1.07,mus=1.05,belly=.12,Lg='ease',L='down',R='down',cheek=.08,jaw=.03)
    n=len(p.g.a);p.pants(W,th=1.12 if fem else 1.2);_dye(p.g.a[n:],1);p.shoes('#3a2622','shoe','#1f1614')
    p.panel(60,1.035,.62,SH,.012);n=len(p.g.a);p.jacket(W,None,17,.565,th=1.14 if fem else 1.2,lapel=LA,sl=1.0,close=.55,btn='#cfcfcf');_dye(p.g.a[n:],1)
    p.arms();p.collar(SH,'shirt',op=22)
    if fem:p.beads([(-32,1.0,0),(-18,.95,.006),(0,.925,.01),(18,.95,.006),(32,1.0,0)],.0115,('#fff2d8',),11,'gloss',off=.024)
    else: # 領帶用貼片，不加骨頭
        p.tpatch(lambda v:-lerp(2.6,6.2,v),lambda v:lerp(2.6,6.2,v),.985,.70,.010,'#d8343c','cloth',4,8,off=.026);p.tstick(ball(1,'#b8242e','cloth',9).sc((.020,.024,.013)),0,.992,.030)
    p.tpatch(38,54,.905,.882,.006,'#d8343c','cloth',3,1,off=.040) # 口袋巾
    _face(p,face)
    if fem:
        C='#5a2a20';p.hair(C,[(0,26),(24,30),(44,16),(60,-6),(76,-22),(96,-32),(120,-40),(180,-42)],.034,strand=18,amp=.16);bun(C,p,0,.10,.24,.092,(1.05,1.0,.92));p.earr('#f0c23a',.024,.02)
    else:C='#2e2320';p.side(C,60,-30,.030,top=17)
    n=len(p.hg.a);p.shades(W,'#dcdcdc',r=.050,w=.0085,sq=True);_dye(p.hg.a[n:],2)
    return _done(p)
def _thug(face):
    p=Q('#dca072',k=1.09,hd=.95,w=1.2,mus=1.26,belly=.10,waist=1.02,Lg='ease',L='down',R='down',cheek=.08,jaw=.09,st=.02);K='#26242c';GD='#ffc93a'
    p.pants('#34466e',th=1.12);p.shoes('#2a2226','shoe','#e8332c');p.panel(62,1.03,.605,'#fbf5e8',.014)
    n=len(p.g.a);p.jacket(K,None,30,.60,th=1.16,lapel=shade(K,.09),sl=.44,cuff=shade(K,.09));_dye(p.g.a[n:],'leather')
    n=len(p.g.a);p.arms()
    for i,x in enumerate(p.g.a[n:]):
        if i%2==0:_dye([x],'rubber') # 手臂（不含手掌）留給刺青貼圖
    n=len(p.g.a);p.belt('#1c1a20',.655,.040,None,off=.020);_dye(p.g.a[n:],'leather')
    n=len(p.g.a);p.tstick(prism(rrect2(.078,.056,.012),.016,.004,GD,'gold'),0,.655,.034,'hips')
    p.beads([(-180,1.035,.012),(-130,1.038,.014),(-90,1.035,.016),(-55,.995,.014),(-28,.925,.014),(0,.872,.018),(28,.925,.014),(55,.995,.014),(90,1.035,.016),(130,1.038,.014),(178,1.035,.012)],.0215,(GD,shade(GD,-.05)),32,'gold',off=.030)
    p.tstick(G(cyl(.046,.016,n=20,bev=.004,col=GD,mat='gold'),star(.030,shade(GD,-.12),.008,5,.5,'gold').at(0,0,.017)),0,.815,.040)
    for sd in(1,-1):p.tpath([(sd*37,.90),(sd*41,.80),(sd*42,.70)],.0052,GD,'gold',off=.042) # 拉鍊
    _dye(p.g.a[n:],'gold');_face(p,face)
    if not face.get('ow'):p.cv.line([(120,212),(150,258)],[5,7],'#b0603f')
    # 爆炸頭：大球＋一圈一圈的捲
    C='#241a1c';p.hair(C,[(0,36),(34,34),(52,16),(66,-8),(84,-22),(110,-36),(180,-42)],.03,strand=0)
    p.hg.add(blob(.275,.05,4,3,3,C,'fur').sc((1.12,.92,.96)).at(0,.085,.150))
    N=84
    for i in range(N):
        z=1-2*(i+.5)/N;a=i*2.39996;q=sqrt(1-z*z)
        if z<-.7 or(sin(a)*q<-.30 and z<.30):continue
        b=ball(.058,shade(C,.05*(i%3)),'fur',7).at(.292*q*cos(a),.085+.238*q*sin(a),.150+.255*z);b.crease=100;p.hg.add(b)
    p.hg.add(p.H.path([(-92,16,.062),(-60,27,.062),(-25,33,.058),(25,33,.058),(60,27,.062),(92,16,.062)],.021,'#e8332c','cloth',n=7,sm=2,flat=.7)) # 紅頭帶
    p.armt(.955,1.045,.047,'#1c1a20','cloth',g='L');p.armt(.955,1.045,.047,GD,'gold',g='R')
    return _done(p)
_SA=dict(eye='dot',brow='#33231e',mouth='frown',nose=1.15,blush=.6,bt=5)
_SF=dict(_SA,nose=.9,blush=.9,lash=True,lip='#d8324a')
_TA=dict(eye='white',brow='#1e1618',mouth='teeth',nose=1.5,blush=.7,bt=6,iris='#3a2418')
_HU=dict(eye='x',ow=1,mouth='o',bt=-4,blush=1.6);_AN=dict(mouth='teeth',bt=8,blush=1.9)
'''
for k,f,b in(('suit','_suit(dict(%s),0)','_SA'),('suit_f','_suit(dict(%s),1)','_SF'),('thug','_thug(dict(%s))','_TA')):
    for e,x in(('',b),('_hurt',b+',**_HU'),('_angry',b+',**_AN'+{'suit':',mark=(372,150)','suit_f':',mark=(256,172)','thug':',mark=(256,150)'}.get(k,''))):
        SPECIAL+=f"@M('people_modern_{k}{e}','特別客人 {k}{e}','特別客人')\ndef {k}{e}():return {f%x}\n"
import ast,json,os,shutil,sys
if __name__=='__main__':
    if len(sys.argv)<2:sys.exit('用法：python -X utf8 tools/models/special.py <工作資料夾>')
    W=sys.argv[1].replace('\\','/').rstrip('/');G=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));L=os.environ.get('MODEL_LIB') or os.path.join(os.path.dirname(G),'3D Model');c='people_modern'
    for d in('cats','tools','lists','_raw','jobs'):os.makedirs(f'{W}/{d}',exist_ok=True)
    for f in('run.py','kit.py','job.py'):shutil.copy2(f'{L}/tools/{f}',f'{W}/tools/{f}')
    s=open(f'{L}/cats/{c}.py',encoding='utf8').read().split('\n# ---------- 2D 貼圖臉 ----------')[0]
    line=json.load(open(L+'/docs/貼圖臉清單.json',encoding='utf8'))[c]['line']
    s+=SPECIAL+'\n# ---------- 2D 貼圖臉 ----------\n'+line+'\n';ast.parse(s);open(f'{W}/cats/{c}.py','w',encoding='utf8').write(s)
    if not os.path.exists(f'{W}/lists/{c}.json'):open(f'{W}/lists/{c}.json','w').write('{}')
    I=[f'people_modern_{k}{e}' for k in('suit','suit_f','thug') for e in('','_hurt','_angry')]
    print(f"import importlib.util as U\ns=U.spec_from_file_location('icecream_special_run',r'{W}/tools/run.py');m=U.module_from_spec(s);s.loader.exec_module(m);m.JD=r'{W}/jobs'")
    print(f"m.bg({c!r},{I!r},limit=350)")
