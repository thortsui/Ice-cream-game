# 多人模式的店員（貼圖臉黏土人）：借用素材庫（唯讀）people_modern 分類檔的人物類別，在檔尾加上店員再建模。
#   1. python -X utf8 tools/models/staff.py <工作資料夾>      準備（例：D:/DevCache/tmp/icecream_staff_ws）
#   2. 用 Blender MCP 執行它印出來的程式（建模在遠端，不會動到開著的 Blender 場景）
#   3. MODTOOLS=<資料夾> node tools/models/people_face.mjs <工作資料夾> staff     壓縮後放進 tools/models/raw/people/
# staff＝平常表情；staff_hurt、staff_happy 只換臉，只留臉的貼圖（raw/people/staff_face_*.webp）。
STAFF=r'''
# ---------- 冰淇淋店店員 ----------
def _staff(face):
    p=Q('#f0c8a2',k=.99,hd=.96,w=.99,fem=.35,Lg='ease',L='down',R='down',cheek=.07);H=p.H;SH='#f3ead8';PT='#77706a';W='#ffffff';CR='#f6eedd';BR='#7d5a40'
    def T(n): # 之後加進來的零件都算「可換色」
        for x in p.g.a[n:]:
            for q in x.parts():q.dye=1
    p.pants(PT,th=1.22,cuff=shade(PT,-.05));p.shoes(BR,'shoe','#efe6d4');p.top(SH,sl=.5,hem=.575,th=1.34,hemoff=.016,cuff=shade(SH,-.07));p.arms();p.collar(SH,'shirt',op=20)
    # 圍裙：胸片、腰帶、下襬（下襬跟著大腿走，不用布料骨頭）
    n=len(p.g.a);p.tpatch(lambda v:-lerp(27,58,v**.8),lambda v:lerp(27,58,v**.8),.925,.655,.012,W,'paper',16,8,off=.020)
    for sd in(1,-1):p.tpath([(sd*22,.918),(sd*36,.99,.010),(sd*75,1.03,.013),(sd*140,1.035,.010),(180,1.03,.008)],.0115,W,'paper',flat=.6,skin=('chest',),off=.022)
    p.tpatch(0,360,.684,.652,.011,W,'paper',40,2,loop=True,off=.024)
    def f(u,v):
        w=66;a=lerp(-w,w,u);z=lerp(.67,.375,v);P,N=p.tf(a,max(z,.585));o=P+N*(.037+.026*v+.006*v*sin(u*19))*p.k;o[2]=p.Z(z);return tuple(o)
    p.g.add(sheet(f,22,8,.010*p.k,W,'paper').skin('hips','upperLeg.L','upperLeg.R'));q=p.tp(180,.668,.032)
    for sd in(1,-1):p.g.add(tube([q,q+v3(sd*.045,.02,.028)*p.k,q+v3(sd*.078,.02,0)*p.k,q+v3(sd*.04,.02,-.014)*p.k,q],.010*p.k,7,W,'paper',sm=3,flat=.6).skin('hips'),tube([q,q+v3(sd*.02,.02,-.05)*p.k,q+v3(sd*.04,.022,-.12)*p.k],.010*p.k,7,W,'paper',sm=3,flat=.6).skin('hips'))
    T(n)
    # 胸前小甜筒
    p.tstick(G(prism([(-.026,.004),(0,-.052),(.026,.004)],.012,.003,'#c98f55','cloth'),ball(1,'#fff4e2','cloth',14).sc((.031,.026,.013)).at(0,.020,.008),ball(1,'#e8788a','cloth',8).sc((.009,.009,.007)).at(.004,.046,.010)),0,.822,.030)
    ow=face.pop('ow',0);p.face(**face)
    if ow: # 被砸到：眼睛擠成 > <
        for sd in(1,-1):X,Y=256+sd*98,256+31;p.cv.line([(X+sd*34,Y-27),(X-sd*26,Y+1),(X+sd*34,Y+29)],[15,17,15],'#3a2018')
    C='#5b4436';p.hair(C,[(0,30),(28,24),(50,8),(66,-14),(78,-10),(90,6),(104,0),(118,-28),(180,-36)],.030,strand=16,amp=.22,hat=16)
    # 船形帽：前後長、左右窄的布帽，外翻一圈同色帽邊，上緣一條奶油色細邊（帽邊不做白色，紅色那頂才不會像聖誕帽）
    r=[(.070,.188,.190),(.110,.188,.203),(.160,.168,.208),(.198,.136,.205),(.219,.100,.198),(.227,.055,.184)];h=G(loft([(z,a,b,0,.004+.10*(z-.07)) for z,a,b in r],30,W,'paper',2,2.2))
    for x in h.parts():x.dye=1
    b=[(.052,.192,.194),(.056,.204,.210),(.120,.200,.223),(.128,.188,.212)]
    c=loft([(z,x,y,0,.004) for z,x,y in b],30,W,'paper',1,2.2);c.dye=1;e=loft([(z,x,y,0,.004) for z,x,y in((.112,.196,.216),(.114,.2035,.2265),(.127,.202,.226),(.129,.193,.215))],30,CR,'cloth',1,2.2)
    h.add(c,e,G(prism([(-.017,.003),(0,-.034),(.017,.003)],.010,.002,'#c98f55','cloth'),ball(1,'#e8788a','cloth',12).sc((.020,.017,.010)).at(0,.012,.006)).rot(90,0,0).at(0,-.217,.086))
    p.hg.add(h.rot(-7,0,5).at(0,.006,.026))
    R=p.done()
    for x in(R[0] if isinstance(R,tuple) else R).parts(): # 只留三種材質：skin（臉、手）、clay、paper（＝可換色）
        x.m='paper' if getattr(x,'dye',0) else 'clay' if type(x.m).__name__!='_Sk' else x.m
    return R
_FC=dict(eye='dot',brow='#4a3428',mouth='smile',nose=1.0,blush=1.1)
@M('people_modern_staff','冰淇淋店店員','店員')
def staff():return _staff(dict(_FC))
@M('people_modern_staff_hurt','店員：被砸到','店員')
def staff_hurt():return _staff({**_FC,'eye':'x','ow':1,'mouth':'o','bt':-1.6,'blush':1.5})
@M('people_modern_staff_happy','店員：開心','店員')
def staff_happy():return _staff({**_FC,'eye':'happy','mouth':'open','blush':1.4})
'''
import ast,json,os,shutil,sys
if __name__=='__main__':
    if len(sys.argv)<2:sys.exit('用法：python -X utf8 tools/models/staff.py <工作資料夾>')
    W=sys.argv[1].replace('\\','/').rstrip('/');G=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));L=os.path.join(os.path.dirname(G),'3D Model');c='people_modern'
    for d in('cats','tools','lists','_raw','jobs'):os.makedirs(f'{W}/{d}',exist_ok=True)
    for f in('run.py','kit.py','job.py'):shutil.copy2(f'{L}/tools/{f}',f'{W}/tools/{f}')
    s=open(f'{L}/cats/{c}.py',encoding='utf8').read().split('\n# ---------- 2D 貼圖臉 ----------')[0]
    line=json.load(open(L+'/docs/貼圖臉清單.json',encoding='utf8'))[c]['line']
    s+=STAFF+'\n# ---------- 2D 貼圖臉 ----------\n'+line+'\n';ast.parse(s);open(f'{W}/cats/{c}.py','w',encoding='utf8').write(s)
    if not os.path.exists(f'{W}/lists/{c}.json'):open(f'{W}/lists/{c}.json','w').write('{}')
    print(f"import importlib.util as U\ns=U.spec_from_file_location('icecream_staff_run',r'{W}/tools/run.py');m=U.module_from_spec(s);s.loader.exec_module(m);m.JD=r'{W}/jobs'")
    print(f"m.bg({c!r},['people_modern_staff','people_modern_staff_hurt','people_modern_staff_happy'],limit=350)")
