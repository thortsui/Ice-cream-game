# 冰淇淋店專用模型（程式建模，造型函式來自「../3D Model/tools/kit.py」）。
# 建模座標：公尺、Z 朝上、正面 -Y；輸出 GLB 後是 Y 朝上、正面 +Z。怎麼重建看 tools/models/README.md。
# id 裡有「__」的是另一個獨立節點（例如 shake_machine__spindle），pack_assets.mjs 會接回主體。
MINT,MINT2='#a9bdb0','#8da598'; CREAM,CREAM2='#e9e0cd','#d9cdb6'; STEEL='#b9bec0'; DARK='#4b4a4c'; WOOD,WOOD2='#a98259','#8d6844'
O=(0,0,0)
def screw(r=.007,col='#8f9496'):return G(ball(r,col,'metal',10,sc=(1,.5,1)))
def knob(r,l,col,mat='plastic'):return cyl(r,l,n=18,bev=l*.35,col=col,mat=mat).rot(90,0,0) # 朝 -Y 凸出
def num(s,size,depth,col,mat='plastic'): # 數字牌：低面數立體字
    c=bpy.data.curves.new('t','FONT');c.body=s;c.size=size*2.1;c.extrude=depth/2;c.bevel_depth=depth*.12;c.bevel_resolution=0;c.resolution_u=2;c.align_x='CENTER';c.align_y='CENTER'
    c.font=bpy.data.fonts.load('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',check_existing=True)
    o=bpy.data.objects.new('t',c);_sc().collection.objects.link(o);p=_ev(o,col,mat);bpy.data.curves.remove(c);return p.center()
def mid(p): # XY 置中
    lo,hi=p.box_();return p.at(-(lo[0]+hi[0])/2,-(lo[1]+hi[1])/2,0)

# ---------- 奶昔機：杯子放在前方圓座，攪拌棒中心 y=-.075 ----------
SY=-.075
@M('shake_machine','復古奶昔機')
def shake_machine():
    g=G(loft([(0,.140,.182),(.012,.150,.192),(.034,.150,.192),(.050,.138,.180),(.056,.118,.160)],36,MINT2,'plastic',2,3.2).at(0,-.005,0))
    for x in(-1,1):
        for y in(-1,1):g.add(cyl(.018,.012,n=12,col=DARK,mat='rubber').at(x*.1,-.005+y*.14,-.008))
    g.add(cyl(.072,.012,n=32,col=STEEL,mat='metal').at(0,SY,.052),torus(.066,.0055,STEEL,'metal',32,8).at(0,SY,.065)) # 杯座
    g.add(loft([(.05,.082,.062,0,.108),(.10,.066,.050,0,.112),(.30,.058,.044,0,.116),(.46,.064,.050,0,.112),(.545,.080,.066,0,.098),(.625,.070,.060,0,.085)],28,MINT,'plastic',3,2.8)) # 立柱
    g.add(box(.074,.014,.27,.006,STEEL,'metal').at(0,.069,.16)) # 立柱正面金屬飾條
    # 機頭：圓潤的長形頭，前後都收圓
    H=loft([(-.185,.03,.03),(-.178,.062,.062),(-.155,.088,.084),(-.10,.104,.098),(0,.108,.104),(.09,.104,.100),(.15,.086,.084),(.172,.055,.055),(.178,.02,.02)],32,MINT,'plastic',2,2.3).rot(-90,0,0).at(0,-.005,.645)
    g.add(H)
    for y in(-.112,.095):g.add(torus(.1065,.0055,STEEL,'metal',36,8).rot(90,0,0).at(0,y,.645))
    for i in range(3):g.add(tube([(-.052,-.04+i*.032,.748-.012*0),(0,-.04+i*.032,.752),(.052,-.04+i*.032,.748)],.0042,8,MINT2,'plastic')) # 頂部散熱條
    g.add(cyl(.038,.03,.046,24,.006,STEEL,'metal').at(0,SY,.522),cyl(.028,.018,n=20,col=DARK,mat='rubber').at(0,SY,.508)) # 攪拌棒接頭
    # 正面奶油色圓牌＋奶昔圖案
    g.add(cyl(.045,.012,n=28,bev=.004,col=CREAM,mat='plastic').rot(90,0,0).at(0,-.182,.650))
    g.add(upright(prism([(-.014,-.020),(.014,-.020),(.020,.012),(-.020,.012)],.006,.0015,'#c4908a','plastic')).at(0,-.192,.646),ball(.0195,'#f3ecdf','plastic',14,sc=(1,.28,.72)).at(0,-.196,.661),tube([(.004,-.197,.668),(.013,-.197,.684)],.0028,6,MINT2,'plastic'))
    # 右側撥桿開關、左側銘牌
    g.add(knob(.017,.014,STEEL,'metal').rot(0,0,90).at(.103,-.02,.63),tube([(.115,-.02,.63),(.133,-.024,.648)],.0045,8,STEEL,'metal'),ball(.0105,'#b5655a','plastic',12).at(.136,-.025,.652))
    g.add(tube([(0,.165,.075),(0,.195,.055),(.02,.205,.02),(.055,.20,.006)],.0055,8,DARK,'rubber'))
    for z in(.24,.255,.27,.285):g.add(tube([(-.028,.1585,z),(.028,.1585,z)],.0035,6,MINT2,'plastic'))
    return g,dict(origin=(0,0,-.008),ao=.65,wob=.5)
@M('shake_machine__spindle','奶昔機攪拌棒')
def shake_spindle():
    g=G(cyl(.0075,.415,n=14,bev=.002,col=STEEL,mat='metal').at(0,0,.105),cyl(.0125,.03,n=16,col=STEEL,mat='metal').at(0,0,.49))
    f=lambda r,k:[((r+k*cos(a*6))*cos(a),(r+k*cos(a*6))*sin(a)) for a in[TAU*i/48 for i in range(48)]]
    for z,r in((.108,.024),(.165,.020)):g.add(prism(f(r,.004),.006,.0015,STEEL,'metal').bend(lambda V:np.c_[V[:,:2],V[:,2]+.0035*np.sin(3*np.arctan2(V[:,1],V[:,0]))]).at(0,0,z))
    g.add(ball(.011,STEEL,'metal',12).at(0,0,.107));return g,dict(origin=O,ground=False,ao=.4,wob=.1)

# ---------- 奶昔杯：玻璃杯身＋金屬底座與杯口圈，和紙杯一眼分得出來 ----------
@M('shake_cup','玻璃金屬奶昔杯')
def shake_cup():
    n=32;k=8
    def flute(V): # 杯身直條凹凸
        a=np.arctan2(V[:,1],V[:,0]);z=V[:,2];w=np.clip((z-.075)/.03,0,1)*np.clip((.200-z)/.03,0,1);q=1+.028*w*np.cos(a*k);return np.c_[V[:,0]*q,V[:,1]*q,z]
    glass=lathe([(.0445,.030),(.0465,.07),(.0495,.105),(.0535,.150),(.0572,.190),(.0600,.232)],n,'#cfe0dc','glass',2).bend(flute)
    foot=lathe([(0,.004),(.034,.004),(.038,0),(.047,0),(.0495,.004),(.0495,.010),(.043,.016),(.0425,.020),(.0475,.026),(.0490,.066),(.0505,.069),(.0505,.074),(.0478,.076),(.0452,.074),(.0440,.030),(.040,.0255),(0,.0245)],n,STEEL,'metal')
    rim=torus(.0600,.0032,STEEL,'metal',n,8).at(0,0,.2365)
    band=G(*[torus(.0494+i*.0004,.0014,'#8fa79b','plastic',n,6).at(0,0,.036+i*.006) for i in range(2)])
    return G(foot,rim,band,glass),dict(origin=O,ao=.5,wob=.08)
@M('cup','空紙杯')
def cup():
    n=36;C='#efe8da';S='#c9a79c'
    b=lathe([(0,.0085),(.0385,.0085),(.0392,.0005),(.0420,0),(.0422,.003),(.0452,.034),(.0480,.062),(.0498,.080),(.0528,.110),(.0576,.156),(.0555,.156),(.0507,.110),(.0477,.080),(.0432,.036),(.0404,.0125),(.0385,.0105),(0,.0105)],n,C,'paper')
    def col(x,y,z):
        r=math.hypot(x,y);out=r>.0420+.098*z-.0009
        if out and .036<z<.112:return S if int((atan2(y,x)/TAU+.5)*18+1e-6)%2 else C
        return C
    # 直條：另外貼一層薄片，邊緣才會乾淨
    g=G(b,torus(.0572,.0026,'#f4eee2','paper',n,8).at(0,0,.1565))
    for i in range(12):
        a0=TAU*i/12;w=TAU/24;V=[];F=[]
        for j in range(4):
            z=.030+.090*j/3
            for q in range(4):a=a0+w*q/3;r=.0420+.1*z+.0004;V.append((r*cos(a),r*sin(a),z))
        for j in range(3):
            for q in range(3):s=j*4+q;F.append((s,s+1,s+5,s+4))
        g.add(Part(V,F,S,'paper'))
    return g,dict(origin=O,ao=.6,wob=.0)

# ---------- 挖冰湯匙：平放，匙面朝上、匙頭在正面。柄是直的，匙面深凹、裡面塗深一點，遠看也分得出正反 ----------
@M('spoon','挖冰湯匙')
def spoon():
    nu,nv=24,7;T=.0034;V=[];F=[];C=[]
    def p(i,j,o):
        a=TAU*i/nu;k=j/nv;x=.041*k*cos(a)*(1+.13*sin(a));y=.050*k*sin(a);d=.031*(1-k**2.3);return (x*(1+o*.06),y*(1+o*.06),-d-(T if o else 0)*(1-.3*k))
    for o in(0,1):
        c=len(V);V.append(p(0,0,o));C.append(0 if not o else 1)
        for j in range(1,nv+1):V+=[p(i,j,o) for i in range(nu)];C+=[j/nv if not o else 1]*nu
        for i in range(nu):
            q=(c,c+1+i,c+1+(i+1)%nu);F.append(q if not o else q[::-1])
            for j in range(nv-1):
                a=c+1+j*nu+i;b=c+1+j*nu+(i+1)%nu;q=(a,a+nu,b+nu,b);F.append(q if not o else q[::-1])
    A=1+(nv-1)*nu;B=(1+nv*nu)+A
    for i in range(nu):a,b=A+i,A+(i+1)%nu;F.append((a,a-A+B,b-A+B,b))
    bowl=Part(V,F,STEEL,'metal',crease=70);k=np.array(C)[:,None];bowl.C=bowl.C*(.66+.34*k**1.5);bowl.at(0,-.086,.0262)
    lip=tube([(.0418*cos(a)*(1+.13*sin(a)),.051*sin(a)-.086,.0258) for a in [TAU*i/24 for i in range(25)]],[.0021]*25,6,'#dfe3e4','metal',1)
    neck=tube([(0,-.0385,.0262),(0,-.022,.0262),(0,.000,.0262),(0,.018,.0262)],[.0095,.0066,.0062,.0082],12,STEEL,'metal',4,flat=.75)
    h=loft([(0,.0095,.0085),(.012,.0118,.0105),(.045,.0128,.0112),(.085,.0112,.0100),(.108,.0128,.0112),(.116,.0095,.0085)],18,WOOD,'wood',2).rot(-90,0,0).at(0,.012,.0262)
    r=torus(.0118,.0021,STEEL,'metal',18,6).rot(90,0,0).at(0,.020,.0262)
    hang=torus(.0075,.0018,STEEL,'metal',14,6).rot(0,90,0).at(0,.130,.0262)
    return G(bowl,lip,neck,h,r,hang).noise(.015),dict(origin=(0,.0033,-.0082),ao=.35,wob=.15)

# ---------- 玩具錢：只有數字和冰品圖案 ----------
def coin(R,s,col,hi,pic):
    t=.009;g=G(cyl(R,t,n=36,bev=.0018,col=col,mat='plastic'))
    for up in(1,0):
        f=G(torus(R-.0045,.0017,hi,'plastic',36,5),num(s,R*.86,.0032,hi).at(0,R*.12,0))
        f.add(ring(12,R-.0092,lambda i:ball(.0012,hi,'plastic',4)))
        f.add(pic(hi).sc(R/.035).at(0,-R*.56,0))
        g.add(f.at(0,0,t) if up else f.rot(0,180,0))
    return g,dict(ao=.35,wob=.05,tile=.08)
def p_cone(c):return G(prism([(-.0042,0),(0,-.0075),(.0042,0)],.0022,.0004,c,'plastic').at(0,0,-.0007),ball(.0046,c,'plastic',10,sc=(1,1,.5)).at(0,.0028,0))
def p_pop(c):return G(prism(rrect2(.007,.0098,.003,3),.0024,.0005,c,'plastic').at(0,.0012,-.0007),box(.0022,.0052,.002,None,c,'plastic',1).at(0,-.006,-.0007))
def p_star(c):return prism(star2(.0062,.0029),.0024,.0004,c,'plastic').at(0,0,-.0007)
@M('coin_50','玩具硬幣 50')
def c50():return coin(.035,'50','#c79f52','#e6c88a',p_cone)
@M('coin_10','玩具硬幣 10')
def c10():return coin(.030,'10','#a3a9ab','#d3d7d6',p_pop)
@M('coin_5','玩具硬幣 5')
def c5():return coin(.025,'5','#b07c5e','#d9ab8d',p_star)
@M('bill_100','玩具鈔票 100')
def bill():
    f=lambda x:.0045*math.cos(x*26)+.0045 # 微微起伏
    bf=lambda V:np.c_[V[:,:2],V[:,2]+.0045*np.cos(V[:,0]*26)+.0045];C='#a9c0ae';D='#5f7d6c'
    g=G(sheet(lambda u,v:((u-.5)*.2,(v-.5)*.1,0),14,4,.0024,C,'paper'))
    def frame(w,h,t,z):
        g=G()
        for y in(-1,1):g.add(sheet(lambda u,v:((u-.5)*w,y*(h/2-t/2)+(v-.5)*t,z),14,1,.001,D,'paper'))
        for x in(-1,1):g.add(sheet(lambda u,v:(x*(w/2-t/2)+(u-.5)*t,(v-.5)*(h-2*t),z),1,3,.001,D,'paper'))
        return g
    def face():
        q=G(frame(.186,.086,.0035,.0014),num('100',.046,.0022,D,'paper').at(-.022,0,.0016))
        q.add(cyl(.026,.0016,n=28,bev=.0004,col='#e6dfcc',mat='paper').at(.058,0,.0008))
        q.add(prism([(-.0095,.001),(0,-.0195),(.0095,.001)],.0018,.0004,'#bf9566','paper').at(.058,0,.0018),ball(.0112,'#c99a94','paper',14,sc=(1,1,.18)).at(.058,.0075,.0022))
        return q
    g.add(face(),face().rot(0,180,0));return g.bend(bf),dict(ao=.3,wob=.05,tile=.12)

# ---------- 霜淇淋機：主體裝在升降柱上；出口中心 y=-.40 ----------
NY=-.40
@M('softserve_machine','霜淇淋機')
def softserve_machine():
    g=G(box(.44,.42,.82,.055,CREAM,'plastic',3),box(.40,.385,.05,.02,MINT2,'plastic',3).at(0,0,.80))
    g.add(cyl(.125,.045,.115,28,.012,STEEL,'metal').at(0,.02,.84),cyl(.022,.022,n=16,col=DARK,mat='plastic').at(0,.02,.876)) # 料斗蓋
    g.add(box(.35,.02,.27,.02,MINT,'plastic',2).at(0,-.207,.51)) # 上方面板
    for i,c in enumerate(('#8fa79b','#c9b27e','#b5776c')):g.add(knob(.016,.014,c).at(-.105+i*.05,-.213,.735))
    g.add(knob(.034,.012,STEEL,'metal').at(.105,-.213,.715),knob(.027,.004,'#f0eadb').at(.105,-.224,.715),box(.003,.002,.021,None,'#a4574c','plastic',1).rot(0,35,0).at(.103,-.2285,.713)) # 溫度表
    # 面板上的霜淇淋圖樣（低彩度）
    s=G(*[torus(.030-.0085*i,.0095-.0012*i,'#efe7d6','plastic',18,6,flat=.9).at(0,0,.0+.0145*i) for i in range(3)],cone(.012,.026,12,.2,'#efe7d6','plastic').at(0,0,.036)).sc((1,.35,1))
    g.add(s.at(-.055,-.219,.630),upright(prism([(-.030,0),(0,-.062),(.030,0)],.010,.003,'#b08f66','plastic')).at(-.055,-.214,.622))
    # 出料頭：從機身往前伸、再往下
    g.add(box(.17,.05,.17,.03,STEEL,'metal',2).at(0,-.215,.315),cyl(.058,.165,.052,28,.01,STEEL,'metal').rot(90,0,0).at(0,-.225,.40))
    g.add(cyl(.060,.135,.060,30,.014,STEEL,'metal').at(0,NY,.335),lathe([(.024,.283),(.030,.283),(.036,.300),(.046,.325),(.050,.340),(.030,.342),(.024,.300),(.024,.283)],28,'#d8d4c8','plastic').at(0,NY,0))
    g.add(ring(6,.0225,lambda i:lowbox(.006,.008,.016,.002,'#c9c5b8','plastic')).at(0,NY,.281),cyl(.024,.004,n=24,col='#6e6a66',mat='plastic').at(0,NY,.306)) # 星形花嘴
    for x in(-1,1):g.add(box(.014,.04,.06,.005,STEEL,'metal').at(x*.024,NY,.462)) # 拉桿支座
    # 側面、背面
    for sx in(-1,1):
        for i in range(5):g.add(lowbox(.006,.17,.010,.0028,CREAM2,'plastic').at(sx*.2195,.02,.16+i*.026))
    g.add(box(.32,.008,.46,.004,CREAM2,'plastic').at(0,.209,.20));[g.add(lowbox(.24,.010,.010,.003,'#b9ad97','plastic').at(0,.213,.30+i*.03)) for i in range(7)]
    for x in(-1,1):
        for z in(.225,.635):g.add(screw().at(x*.145,.214,z))
    g.add(box(.36,.016,.012,.005,STEEL,'metal').at(0,-.209,.245))
    g.add(cyl(.105,.03,n=28,col=STEEL,mat='metal').at(0,0,-.018)) # 接升降柱的法蘭
    return g,dict(origin=(0,0,-.018),ao=.55,wob=.5)
@M('softserve_machine__lever','霜淇淋機拉桿')
def softserve_lever(): # 以轉軸為原點
    return G(cyl(.013,.034,n=16,col=STEEL,mat='metal').at(0,0,-.017).rot(0,90,0),tube([(0,0,0),(0,-.022,.045),(0,-.055,.105),(0,-.075,.135)],.0085,10,STEEL,'metal'),loft([(0,.012,.012),(.012,.019,.019),(.05,.022,.022),(.075,.017,.017),(.082,.008,.008)],18,'#7b4f45','plastic',2).rot(34,0,0).at(0,-.071,.130)),dict(origin=O,ground=False,ao=.3,wob=.1)
@M('softserve_column','升降柱（1 公尺）')
def softserve_column():
    n=48;f=lambda V:np.c_[V[:,:2]*(1-.05*(np.cos(np.arctan2(V[:,1],V[:,0])*8)>.72))[:,None],V[:,2]]
    p=lathe([(0,0),(.075,0),*[(.075,i/10) for i in range(1,10)],(.075,1),(0,1)],n,STEEL,'metal').bend(f);p.crease=30;return p,dict(origin=O,ground=False,ao=.2,wob=0)
@M('softserve_drip','接水盤')
def softserve_drip():
    w,d=.34,.30
    def r(z,k,inset=0):return[(x*k,y*k,z) for x,y in rrect2(w-inset,d-inset,.045-inset*.3,6)]
    L=[r(0,.95),r(.004,.985),r(.030,1),r(.036,.995),r(.036,.96),r(.030,.945),r(.012,.93)];m=len(L[0]);V=[p for q in L for p in q];F=[]
    for j in range(len(L)-1):
        for i in range(m):a,b=j*m+i,j*m+(i+1)%m;F.append((a,b,b+m,a+m))
    F.append(tuple(range(m))[::-1]);c=(len(L)-1)*m;F.append(tuple(range(c,c+m)))
    g=G(Part(V,F,STEEL,'metal'))
    for i in range(9):x=-.128+i*.032;l=.265 if abs(x)<.12 else .235;g.add(box(.011,l,.007,.003,'#8d9294','metal',1).at(x,0,.026))
    for y in(-.08,.08):g.add(box(.29,.010,.006,.0025,'#8d9294','metal',1).at(0,y,.021))
    return g,dict(origin=O,ao=.5,wob=.2)

# ---------- 垃圾桶：木條桶身、薄荷綠掀蓋；蓋子轉軸在後方 (y=+.205, z=.735) ----------
@M('trash_bin','木條垃圾桶')
def trash_bin():
    n=40;g=G(lathe([(0,.012),(.165,.012),(.170,0),(.186,0),(.192,.012),(.194,.05),(.200,.36),(.207,.69),(.1965,.69),(.190,.36),(.182,.06),(.172,.036),(0,.036)],n,DARK,'plastic')) # 內桶，真的中空
    for i in range(18):
        a=360*i/18;k=[0,.035,-.03,.015,-.015][i*7%5];q=box(.013,.0645,.600,.005,shade(WOOD,k),'wood',1).bend(lambda V:np.c_[V[:,0]+.196+.0135*V[:,2]/.6,V[:,1]*(1+.05*V[:,2]/.6),V[:,2]]);g.add(q.at(0,0,.055).rot(0,0,a))
    for z,R in((.135,.2125),(.560,.2220)):g.add(torus(R,.0085,STEEL,'metal',n,8,flat=1.5).at(0,0,z))
    g.add(cyl(.205,.052,.209,n,.012,MINT2,'plastic').at(0,0,0) if 0 else lathe([(.188,.0),(.206,0),(.212,.008),(.213,.050),(.207,.058),(.190,.058)],n,MINT2,'plastic'))
    g.add(lathe([(.196,.672),(.214,.672),(.222,.680),(.223,.708),(.216,.718),(.200,.718),(.195,.710),(.196,.672)],n,MINT2,'plastic')) # 桶口圈
    for x in(-.055,.055):g.add(box(.022,.030,.050,.006,STEEL,'metal',1).at(x,.226,.690))
    g.add(cyl(.050,.012,n=28,bev=.004,col=CREAM,mat='plastic').rot(90,0,0).at(0,-.214,.385)) # 正面圓牌：吃完的甜筒
    g.add(upright(prism([(-.019,.006),(0,-.032),(.019,.006)],.008,.002,'#b08f66','plastic')).at(0,-.222,.382),upright(prism([(-.022,.004),(-.022,.012),(-.012,.007),(-.004,.014),(.005,.007),(.013,.014),(.022,.010),(.022,.004)],.010,.0015,'#c4908a','plastic')).at(0,-.222,.384))
    return g,dict(origin=O,ao=.55,wob=.4)
@M('trash_bin__lid','垃圾桶蓋')
def trash_lid(): # 以轉軸為原點，圓心在 y=-.215
    c=-.215;g=G(lathe([(0,-.006),(.196,-.006),(.207,-.012),(.222,-.012),(.227,-.004),(.225,.010),(.200,.034),(.150,.054),(.080,.066),(0,.070)],40,MINT,'plastic',1).at(0,c,0))
    g.add(torus(.150,.0045,MINT2,'plastic',36,6).at(0,c,.0545),tube([(-.045,c,.062),(-.040,c,.092),(0,c,.102),(.040,c,.092),(.045,c,.062)],.0085,10,STEEL,'metal',3))
    g.add(cyl(.0085,.150,n=14,col=STEEL,mat='metal').at(0,0,-.075).rot(0,90,0),[box(.030,.040,.012,.004,STEEL,'metal',1).at(x,-.012,.000) for x in(-.028,.028)])
    return g,dict(origin=O,ground=False,ao=.4,wob=.3)

# ---------- 深桶、置物架 ----------
@M('tub','金屬深桶')
def tub():
    n=56;g=G(lathe([(0,.012),(.225,.012),(.236,0),(.248,0),(.258,.012),(.2615,.04),*[(.2625,z) for z in(.16,.28,.40)],*[(.2635,z) for z in(.52,.66,.80,.92)],(.2645,.985),(.2525,.985),*[(.2515,z) for z in(.90,.76,.62,.48,.34,.20)],(.2495,.07),(.238,.034),(.215,.026),(.10,.026),(0,.026)],n,STEEL,'metal'))
    g.add(torus(.2700,.0150,'#c6cacb','metal',n,12).at(0,0,1.015),lathe([(.2625,.975),(.268,.985),(.272,1.004)],n,STEEL,'metal'),lathe([(.262,1.004),(.254,.990),(.2525,.98)][::1],n,STEEL,'metal'))
    for z in(.30,.70):g.add(torus(.2635,.0065,'#a3a8aa','metal',n,8).at(0,0,z))
    return g,dict(origin=O,ao=.45,wob=.6)
@M('rack_cone','甜筒架')
def rack_cone():
    g=G(box(.40,.17,.022,.009,WOOD2,'wood',3),cut(box(.40,.15,.018,.007,WOOD,'wood',3),*[cyl(.0368,.1,n=28).at(x,0,-.04) for x in(-.125,0,.125)]).at(0,0,.150))
    for x in(-.18,.18):g.add(cyl(.0125,.134,n=16,col=WOOD2,mat='wood').at(x,.04,.018),cyl(.0125,.134,n=16,col=WOOD2,mat='wood').at(x,-.04,.018),ball(.015,CREAM,'plastic',12).at(x,.04,.172),ball(.015,CREAM,'plastic',12).at(x,-.04,.172))
    for x in(-.125,0,.125):g.add(torus(.0375,.0028,CREAM,'plastic',28,8).at(x,0,.1685))
    return g,dict(origin=O,ao=.55,wob=.3)
@M('rack_cup','紙杯架')
def rack_cup():
    g=G(cyl(.092,.020,n=36,bev=.007,col=WOOD2,mat='wood'),cyl(.074,.006,n=32,bev=.002,col=CREAM,mat='plastic').at(0,0,.018))
    for a in(45,135,225,315):
        c,s=cos(math.radians(a)),sin(math.radians(a));g.add(tube([(c*.074,s*.074,.012),(c*.074,s*.074,.12),(c*.074,s*.074,.235),(c*.080,s*.080,.252)],.0042,10,STEEL,'metal',3),ball(.0085,CREAM,'plastic',12).at(c*.081,s*.081,.257))
    for z in(.10,.20):g.add(torus(.0785,.0032,STEEL,'metal',40,8).at(0,0,z))
    return g,dict(origin=O,ao=.5,wob=.2)
@M('rack_spoon','湯匙罐')
def rack_spoon():
    g=G(lathe([(0,.003),(.040,.003),(.044,0),(.050,.002),(.054,.012),(.0565,.045),(.055,.085),(.0525,.108),(.0555,.122),(.0545,.127),(.0505,.127),(.0475,.112),(.0495,.085),(.0505,.045),(.048,.016),(.040,.010),(0,.010)],36,CREAM,'gloss',2))
    for z in(.030,.092):g.add(torus(.0562 if z<.05 else .0545,.0022,MINT2,'gloss',36,8).at(0,0,z))
    def b(sx):return ball(.0088,MINT2,'gloss',12,sc=(1,.35,.8))
    g.add(ball(.010,'#b08f66','gloss',12,sc=(1,.3,1.6)).at(0,-.0563,.056),ball(.0125,MINT2,'gloss',14,sc=(1.15,.35,1)).at(0,-.0560,.074))
    return g,dict(origin=O,ao=.5,wob=.3)

# ---------- 空貨架：寬剛好 1.2、背面是平的 (y=+.2)，左右側板是平面，可以一座接一座排 ----------
SHZ=(.13,.55,.95,1.33) # 每層檯面高度
@M('shelf_empty','空木貨架')
def shelf_empty():
    g=G()
    for s in(-1,1):
        g.add(box(.034,.385,1.66,.008,WOOD2,'wood',1).at(s*.583,.0075,0)) # 側板
        g.add(box(.050,.030,1.60,.009,WOOD,'wood',1).at(s*.575,-.183,.02)) # 正面直框
    for i in range(8):g.add(lowbox(.1425,.014,1.62,.003,shade(WOOD,[0,.03,-.025,.012,-.012][i*3%5]),'wood').at((i-3.5)*.1415,.192,.05)) # 背板木條
    g.add(box(1.14,.020,.105,.006,WOOD2,'wood',1).at(0,-.172,0)) # 踢腳
    for z in SHZ:
        g.add(box(1.134,.352,.026,.006,shade(WOOD,.02),'wood',1).at(0,.008,z-.026),box(1.10,.018,.044,.007,MINT,'plastic',1).at(0,-.186,z-.036)) # 層板、薄荷綠前緣
        for s in(-1,1):g.add(upright(prism([(0,0),(s*.055,0),(s*.018,-.018),(0,-.055)],.018,.003,WOOD2,'wood')).at(s*-.565,-.10,z-.027)) if z>.2 else None
    # 頂部：平頂板＋波浪簷板（每座剛好 6 個半圓，並排時接得起來）
    g.add(box(1.20,.376,.030,.006,WOOD2,'wood',1).at(0,.012,1.655))
    n=10;P=[(-.6,.115),(-.6,.03)]
    for k in range(6):
        x0=-.6+.2*k;P+=[(x0+.1-.1*cos(pi*i/n),.03-.052*sin(pi*i/n)) for i in range(1,n)]+([(x0+.2,.03)])
    P+=[(.6,.115)]
    g.add(upright(prism(P,.018,.0035,CREAM,'plastic')).at(0,-.182,1.635),box(1.20,.034,.026,.008,MINT2,'plastic',1).at(0,-.183,1.735))
    for k in range(6):g.add(ball(.011,MINT2,'plastic',8,sc=(1,.5,1)).at(-.5+.2*k,-.201,1.640))
    # 頂端中央小招牌：甜筒（只裝飾，不寫字）
    g.add(upright(prism([(-.115,0),(.115,0),(.105,.035),(.060,.062),(0,.075),(-.060,.062),(-.105,.035)],.022,.005,MINT,'plastic')).at(0,-.170,1.755))
    g.add(upright(prism([(-.017,0),(0,-.034),(.017,0)],.010,.002,'#b08f66','plastic')).at(0,-.190,1.793),ball(.0185,'#efe3d2','plastic',12,sc=(1,.45,.85)).at(0,-.195,1.801))
    return g,dict(origin=O,ao=.55,wob=0)

# ---------- 配料盒：寬剛好 .22、左右是平面可緊密並排；前緣較低，看得到裡面 ----------
def tag(w,h): # 空白標籤牌：背面 y=0、牌面朝 -Y，牌面在 y=-.0068
    return G(upright(prism(rrect2(w,h,.010,4),.0055,.0015,'#a98259','wood')),upright(prism(rrect2(w-.012,h-.012,.006,4),.0030,.0008,'#f3ecdc','plastic')).at(0,-.0038,0))
@M('topping_box','配料盒')
def topping_box():
    W,D,H=.22,.26,.15;n=5;F=[];V=[]
    def r(z,ins,top=0):
        w,d=W-2*ins,D-2*ins;return[(x,y,z-(.030*(.5-y/D) if top else 0)) for x,y in rrect2(w,d,max(.006,.020-ins),n)]
    L=[r(0,.004),r(.004,0),r(.05,0),r(H-.024,0,1),r(H-.024,.0085,1),r(.05,.0085),r(.017,.0085),r(.010,.0155)];m=len(L[0]);V=[p for q in L for p in q]
    for j in range(len(L)-1):
        for i in range(m):a,b=j*m+i,j*m+(i+1)%m;F.append((a,b,b+m,a+m))
    F.append(tuple(range(m))[::-1]);c=(len(L)-1)*m;F.append(tuple(range(c,c+m)))
    g=G(Part(V,F,CREAM,'gloss'))
    # 薄荷綠琺瑯口緣：沿著盒口走一圈的圓邊，外側不超出寬度
    Q=[r(H-.026,0,1),r(H-.006,0,1),r(H-.001,.0015,1),r(H,.0050,1),r(H-.001,.0095,1),r(H-.006,.0110,1),r(H-.026,.0110,1)];V=[p for q in Q for p in q];F=[]
    for j in range(len(Q)):
        for i in range(m):a,b=j*m+i,j*m+(i+1)%m;k=(j+1)%len(Q)*m;F.append((a,b,k+(i+1)%m,k+i))
    g.add(Part(V,F,MINT2,'gloss'))
    g.add(tag(.130,.060).at(0,-.1295,.060))
    for x in(-.058,.058):g.add(ball(.0036,STEEL,'plastic',8,sc=(1,.6,1)).at(x,-.1362,.060))
    return g,dict(origin=O,ao=.5,wob=0)
@M('topping_jam','敞口果醬罐')
def topping_jam():
    n=36
    glass=lathe([(.0950,.020),(.0985,.030),(.1000,.050),(.1000,.110),(.0975,.128),(.0900,.142),(.0880,.150),(.0880,.164)],n,'#cfe0dc','glass',1)
    base=lathe([(0,0),(.090,0),(.098,.004),(.1015,.012),(.1010,.024),(.0985,.029),(.0955,.027),(.0930,.018),(.088,.014),(0,.014)],n,CREAM,'gloss')
    rim=lathe([(.0855,.158),(.0895,.156),(.0935,.160),(.0945,.170),(.0920,.178),(.0880,.180),(.0850,.177),(.0840,.168),(.0855,.158)],n,MINT2,'gloss')
    cord=torus(.0905,.0026,'#b99a72','plastic',n,6).at(0,0,.1465) # 頸部麻繩，掛著標籤牌
    g=G(base,rim,cord,glass,tag(.112,.054).at(0,-.1015,.078))
    for s in(-1,1):g.add(tube([(s*.020,-.0893,.1450),(s*.030,-.0985,.124),(s*.040,-.1050,.099)],.0016,6,'#b99a72','plastic',3),ball(.0036,STEEL,'plastic',8,sc=(1,.6,1)).at(s*.040,-.1083,.097))
    return g,dict(origin=O,ao=.5,wob=.05)
