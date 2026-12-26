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

# ========== 刨冰店 ==========
# 刨冰機：放碗與出冰口中心 y=IY；冰塊、壓盤、手輪是分件
IY=-.045
@M('ice_shaver','台式刨冰機')
def ice_shaver():
    g=G(loft([(0,.150,.186),(.010,.160,.196),(.032,.160,.196),(.046,.148,.184),(.052,.130,.164)],32,MINT2,'plastic',1,3.4).at(0,.005,0))
    for x in(-1,1):
        for y in(-1,1):g.add(cyl(.020,.012,n=12,col=DARK,mat='rubber').at(x*.110,.005+y*.145,-.008))
    g.add(cyl(.112,.010,n=36,col=STEEL,mat='metal').at(0,IY,.048),torus(.108,.0050,STEEL,'metal',32,6).at(0,IY,.059)) # 接水圓盤
    for r in(.035,.065):g.add(torus(r,.0022,'#8f9496','metal',24,4).at(0,IY,.0585))
    g.add(loft([(.045,.082,.058,0,.135),(.10,.062,.046,0,.138),(.36,.056,.042,0,.138),(.52,.054,.042,0,.138),(.655,.058,.048,0,.132),(.690,.052,.042,0,.132),(.705,.022,.020,0,.132)],24,MINT,'plastic',2,2.8)) # 立柱
    g.add(box(.050,.010,.22,.004,CREAM,'plastic').at(0,.092,.12))
    # 圓形刨台：奶油色圓盤包金屬邊，下面接出冰漏斗
    g.add(lathe([(0,.405),(.070,.405),(.118,.418),(.128,.428),(.130,.446),(.124,.456),(0,.456)],40,CREAM,'plastic').at(0,IY,0),torus(.129,.0055,STEEL,'metal',40,8).at(0,IY,.437),cyl(.108,.007,n=36,col='#d3d8da',mat='metal').at(0,IY,.4545))
    g.add(box(.090,.110,.044,.012,MINT,'plastic').at(0,.075,.408))
    g.add(lathe([(0,.404),(.052,.402),(.0365,.378),(.0365,.366),(.040,.366),(.040,.378),(.060,.400),(.062,.410)],28,STEEL,'metal').at(0,IY,0))
    # 上臂：圓潤的橫梁，前端有奶油色圓牌寫「冰」
    g.add(loft([(-.128,.025,.025),(-.122,.046,.046),(-.105,.057,.056),(-.05,.060,.058),(.06,.060,.058),(.14,.056,.054),(.176,.042,.040),(.184,.018,.018)],28,MINT,'plastic',1,2.3).rot(-90,0,0).at(0,0,.692))
    g.add(cyl(.041,.012,n=30,bev=.004,col=CREAM,mat='plastic').rot(90,0,0).at(0,-.118,.692),torus(.0405,.0032,STEEL,'metal',30,8).rot(90,0,0).at(0,-.127,.692))
    g.add(num('冰',.052,.004,'#a8504a').rot(90,0,0).at(0,-.131,.692))
    g.add(cyl(.027,.016,.023,22,.004,STEEL,'metal').at(0,IY,.744),cyl(.024,.010,n=22,col=STEEL,mat='metal').at(0,IY,.628))
    g.add(cyl(.024,.014,n=20,bev=.004,col=STEEL,mat='metal').rot(0,90,0).at(.050,.138,.56),cyl(.010,.080,n=14,col=STEEL,mat='metal').rot(0,90,0).at(.060,.138,.56)) # 手輪軸
    return g,dict(origin=(0,0,-.008),ao=.6,wob=.3)
@M('ice_shaver__wheel','刨冰機手輪')
def ice_wheel(): # 軸心在原點，繞 X 轉
    g=G(torus(.108,.0085,MINT2,'plastic',32,8),cyl(.021,.026,n=20,bev=.005,col=STEEL,mat='metal').at(0,0,-.013))
    for i in range(5):
        a=TAU*i/5;g.add(tube([(.016*cos(a),.016*sin(a),0),(.060*cos(a+.10),.060*sin(a+.10),0),(.104*cos(a),.104*sin(a),0)],[.0072,.0055,.0068],8,MINT2,'plastic',3))
    g.add(cyl(.0055,.020,n=10,col=STEEL,mat='metal').at(.108,0,.004),loft([(.020,.009,.009),(.026,.0135,.0135),(.045,.0145,.0145),(.066,.012,.012),(.072,.007,.007)],16,WOOD,'wood',2).at(.108,0,0))
    return g.rot(0,90,0),dict(origin=O,ground=False,ao=.4,wob=.1)
@M('ice_shaver__ice','方冰')
def ice_block(): # 原點在底面中央，往下縮就是用掉
    g=G(box(.142,.142,.142,.012,'#d3eaf0','glass',2),box(.078,.078,.090,.026,'#ffffff','glass',2).at(0,0,.024))
    return g,dict(origin=O,ground=False,ao=.1,wob=.35)
@M('ice_shaver__press','壓冰盤與螺桿')
def ice_press(): # 原點在壓盤底面
    g=G(cyl(.058,.010,n=30,col=STEEL,mat='metal'),cyl(.024,.012,.016,20,.003,STEEL,'metal').at(0,0,.009),cyl(.0115,.205,n=16,col=STEEL,mat='metal').at(0,0,.010))
    for i in range(9):g.add(torus(.0117,.0019,'#9da3a5','metal',12,4).at(0,0,.120+i*.0085))
    g.add(ball(.017,'#b5655a','plastic',14).at(0,0,.219));return g,dict(origin=O,ground=False,ao=.3,wob=0)

# 紙碗：和紙杯同一套奶油紙＋粉棕，換成寬口、薄荷色波浪帶
def bowlR(z):return .0588+.0342*z/.108
@M('bowl','刨冰紙碗')
def bowl():
    n=40;C='#efe8da';t=.0028
    b=lathe([(0,.0075),(.0545,.0075),(.0560,.0005),(.0585,0),(bowlR(.004),.004),(bowlR(.060),.060),(bowlR(.117),.117),(bowlR(.117)-t,.117),(bowlR(.060)-t,.060),(bowlR(.013)-t,.013),(.0555,.0100),(0,.0100)],n,C,'paper')
    g=G(b,torus(bowlR(.117)-.0006,.0030,'#f4eee2','paper',n,8).at(0,0,.1175))
    def band(lo,hi,c,k=3):
        V=[];F=[]
        for j in range(k+1):
            for i in range(n):a=TAU*i/n;z=lo(a)+(hi(a)-lo(a))*j/k;r=bowlR(z)+.0005;V.append((r*cos(a),r*sin(a),z))
        for j in range(k):
            for i in range(n):a,b=j*n+i,j*n+(i+1)%n;F.append((a,b,b+n,a+n))
        return Part(V,F,c,'paper')
    w=lambda a:.0075*cos(a*5)
    g.add(band(lambda a:.020,lambda a:.056+w(a),MINT),band(lambda a:.063+w(a),lambda a:.069+w(a),'#c9a79c',1),band(lambda a:.094,lambda a:.099,MINT2,1))
    return g,dict(origin=O,ao=.6,wob=0)
@M('rack_bowl','紙碗架')
def rack_bowl():
    g=G(cyl(.124,.020,n=40,bev=.005,col=WOOD,mat='wood'),cyl(.076,.005,n=32,col=CREAM,mat='plastic').at(0,0,.019),torus(.1165,.0032,STEEL,'metal',40,8).at(0,0,.100))
    for i in range(3):
        a=TAU*i/3+pi/2;g.add(cyl(.0048,.100,n=10,col=STEEL,mat='metal').at(.1165*cos(a),.1165*sin(a),.015),ball(.0078,MINT2,'plastic',10).at(.1165*cos(a),.1165*sin(a),.116))
    return g,dict(origin=O,ao=.5,wob=0)

def shell(L,col,mat): # 一圈圈相同點數的輪廓接成殼，頭尾封住
    m=len(L[0]);V=[p for q in L for p in q];F=[]
    for j in range(len(L)-1):
        for i in range(m):a,b=j*m+i,j*m+(i+1)%m;F.append((a,b,b+m,a+m))
    c=(len(L)-1)*m;return Part(V,F+[tuple(range(m))[::-1],tuple(range(c,c+m))],col,mat)
@M('topping_tin','方形調理鐵盒')
def topping_tin():
    r=lambda z,s,q:[(x,y,z) for x,y in rrect2(s,s,q,5)];H=.12
    g=G(shell([r(0,.196,.018),r(.004,.204,.022),r(.030,.206,.022),r(H-.012,.210,.022),r(H-.009,.2185,.024),r(H-.004,.2200,.024),r(H,.2175,.023),r(H,.2060,.020),r(H-.005,.2015,.019),r(.030,.1985,.019),r(.014,.196,.019),r(.008,.184,.014)],'#c3c8ca','metal'))
    g.add(tag(.140,.062).at(0,-.1045,.056))
    for x in(-.063,.063):g.add(ball(.0034,STEEL,'plastic',8,sc=(1,.6,1)).at(x,-.1112,.056))
    return g,dict(origin=O,ao=.5,wob=0)
@M('ladle_small','配料小湯勺')
def ladle_small(): # 慣例同湯匙：勺面朝上、勺頭朝 -Y、柄直
    R=.031;D=.027;t=.0022;P=[(R*sin(a),-D*cos(a)) for a in[pi/2*i/7 for i in range(8)]]
    b=lathe([(0,-D-t)]+[(x+t*sin(pi/2*i/7),z-t*cos(pi/2*i/7)) for i,(x,z) in enumerate(P)][1:]+P[::-1][:-1]+[(0,-D)],26,STEEL,'metal').grad('#8b9194','#d3d8d9')
    g=G(b,torus(R+.0011,.0019,'#dfe3e4','metal',26,6)).at(0,-.078,.030)
    g.add(tube([(0,-.0455,.030),(0,-.030,.030),(0,.02,.030),(0,.040,.030)],[.0075,.0050,.0048,.0060],10,STEEL,'metal',3,flat=.75))
    g.add(loft([(0,.0068,.0062),(.008,.0092,.0082),(.040,.0098,.0088),(.070,.0088,.0080),(.082,.0060,.0056)],16,MINT2,'plastic',2).rot(-90,0,0).at(0,.030,.030),torus(.0085,.0017,STEEL,'metal',16,6).rot(90,0,0).at(0,.036,.030),torus(.0065,.0016,STEEL,'metal',14,6).rot(0,90,0).at(0,.117,.030))
    return g,dict(origin=O,ao=.35,wob=.1)

# 第二台收銀機：薄荷綠琺瑯、奶油按鍵，抽屜是分件（往 -Y 拉出）
@M('register_b','薄荷綠復古收銀機')
def register_b():
    W,D=.42,.38;side=lambda P,w,c,b=.006,m='plastic':upright(prism(P,w,b,c,m)).rot(0,0,90)
    g=G(box(W,D,.018,.006,MINT2,'plastic'),box(W,D,.020,.007,MINT2,'plastic').at(0,0,.108),box(W,.016,.110,.005,MINT2,'plastic').at(0,D/2-.008,.009))
    for x in(-1,1):
        g.add(box(.018,D,.110,.006,MINT2,'plastic').at(x*(W/2-.009),0,.009))
        for y in(-1,1):g.add(cyl(.016,.010,n=12,col=DARK,mat='rubber').at(x*.17,y*.15,-.007))
    # 機身：側面輪廓往左右拉伸，前面是斜的按鍵面
    B=side([(-.165,.124),(.170,.124),(.170,.300),(.150,.318),(.020,.318),(-.004,.300),(-.150,.182),(-.165,.165)],.37,MINT,.010);lo,hi=B.box_();B.at(-(lo[0]+hi[0])/2,0,0);g.add(B)
    a=math.degrees(math.atan2(.118,.146));u=(cos(math.radians(a)),math.sin(math.radians(a)))
    on=lambda p,x,k,h:p.rot(a,0,0).at(x,-.150+u[0]*k-u[1]*h,.182+u[1]*k+u[0]*h)
    g.add(on(box(.315,.158,.006,.003,CREAM,'plastic'),0,.096,.0085))
    for i in range(6):
        for j in range(4):
            c='#b5655a' if i==5 and j<2 else '#7f9fae' if i==5 else '#f6f0e2' if i<4 else MINT2
            g.add(on(cyl(.0145,.013,.0120,12,.003,c,'plastic'),-.125+i*.05,.040+j*.037,.0135))
    # 顯示窗：拱形奶油外框，黑底三格數字牌
    n=14;P=[(-.150,0),(.150,0)]+[(.150*cos(pi*i/n),.085+.045*sin(pi*i/n)) for i in range(n+1)]
    g.add(upright(prism(P,.100,.010,CREAM,'plastic')).at(0,.145,.306),upright(prism(rrect2(.215,.066,.010,4),.008,.002,DARK,'plastic')).at(0,.047,.360))
    for i in range(3):g.add(upright(prism(rrect2(.054,.050,.005,3),.005,.001,'#f6f0e2','plastic')).at(-.064+i*.064,.040,.360),num('$00'[i],.044,.003,'#5b5a5c').rot(90,0,0).at(-.064+i*.064,.034,.360))
    g.add(ball(.016,STEEL,'metal',14).at(0,.095,.446),box(.36,.012,.007,.003,STEEL,'metal').at(0,-.166,.130))
    g.add(cyl(.026,.016,n=20,bev=.004,col=STEEL,mat='metal').rot(0,90,0).at(.180,.06,.235),tube([(.194,.06,.235),(.204,.045,.262),(.204,.020,.300)],.0055,8,STEEL,'metal'),ball(.0135,'#b5655a','plastic',12).at(.204,.017,.306))
    return g,dict(origin=(0,0,-.007),ao=.55,wob=.15)
@M('register_b__drawer','收銀機抽屜')
def register_drawer(): # 原點在關上時的機身中心、抽屜底面
    w,d,h=.376,.335,.070;c='#d8c9aa';g=G(lowbox(w,d,.008,.003,c,'wood').at(0,.005,0))
    for x in(-1,1):g.add(lowbox(.008,d,h,.003,c,'wood').at(x*(w/2-.004),.005,0))
    g.add(lowbox(w,.008,h,.003,c,'wood').at(0,.005+d/2-.004,0),lowbox(w,.007,.050,.002,c,'wood').at(0,-.020,.006))
    for i in range(3):g.add(lowbox(.006,d-.02,.050,.002,c,'wood').at(-.094+i*.094,.005,.006))
    g.add(lowbox(.380,.020,.086,.007,CREAM,'plastic').at(0,-.180,-.004),cyl(.013,.006,n=16,col=STEEL,mat='metal').rot(90,0,0).at(0,-.189,.060))
    g.add(tube([(-.045,-.188,.028),(-.042,-.206,.026),(.042,-.206,.026),(.045,-.188,.028)],.0055,8,STEEL,'metal'))
    return g,dict(origin=O,ground=False,ao=.5,wob=.1)

@M('sign_ice','刨冰小招牌')
def sign_ice(): # 背面 y=0 是平的，可貼牆；底下木座可立在檯面
    g=G(upright(prism(rrect2(.300,.300,.045,6),.026,.006,MINT,'plastic')).at(0,-.013,.185),upright(prism(rrect2(.262,.262,.032,6),.008,.002,'#f6f0e2','plastic')).at(0,-.0375,.185))
    n=24;P=[(-.131+.262*i/n,-.075+.012*math.sin(TAU*3*i/n)) for i in range(n+1)][::-1];q=[(x,y) for x,y in rrect2(.262,.262,.032,6) if y<-.092]
    q.sort(key=lambda p:atan2(p[1]+.05,p[0]));g.add(upright(prism(q+P,.004,.001,'#8fb7c4','plastic')).at(0,-.0450,.185))
    g.add(num('冰',.190,.012,'#b5483f').rot(90,0,0).at(0,-.049,.203))
    # 頂端一球刨冰：雪白冰山淋糖漿
    g.add(lathe([(0,0),(.074,0),(.080,.010),(.066,.034),(.041,.060),(.019,.078),(0,.084)],26,'#fbfaf5','clay').sc((1,.34,1)).noise(.05).at(0,-.026,.328))
    def drip(V):a=np.arctan2(V[:,1],V[:,0]);q=np.clip((np.hypot(V[:,0],V[:,1])-.045)/.02,0,1);return np.c_[V[:,:2],V[:,2]-q*.013*(.5+.5*np.cos(a*6))]
    g.add(lathe([(0,.030),(.060,.032),(.0705,.034),(.0690,.040),(.0445,.064),(.0225,.083),(0,.090)],36,'#8f4f2c','gloss').bend(drip).sc((1,.37,1)).at(0,-.026,.328))
    g.add(box(.230,.075,.036,.010,WOOD,'wood').at(0,-.0375,0))
    lo,hi=g.box_();return g.at(0,-hi[1],0),dict(origin=O,ao=.4,wob=.1)
@M('arrow_guide','教學箭頭')
def arrow_guide(): # 尖端在原點，往下指
    P=[(0,0),(.115,.125),(.050,.125),(.050,.300),(-.050,.300),(-.050,.125),(-.115,.125)];n=len(P);Q=[]
    for i in range(n): # 圓角
        p=np.array(P[i]);a=np.array(P[i-1])-p;b=np.array(P[(i+1)%n])-p;k=.016;a=p+a/np.linalg.norm(a)*k;b=p+b/np.linalg.norm(b)*k
        for t in(0,.5,1):Q.append(tuple((1-t)**2*a+2*t*(1-t)*p+t*t*b))
    g=upright(prism(Q,.060,.012,'#ffc400','clay'));lo,_=g.box_();return g.at(0,0,-lo[2]),dict(origin=O,ao=.15,wob=0)

# 單顆配料：原點在中心、真實尺寸，給 instancing 用
B0=dict(origin=O,ground=False,ao=.12,wob=0)
def egg(a,b,c,col,n=8,m=6,mat='gloss',f=None):
    V=[(0,0,-c)];F=[]
    for j in range(1,m):
        for i in range(n):t=pi*j/m;p=TAU*i/n;V.append((a*sin(t)*cos(p),b*sin(t)*sin(p),-c*cos(t)))
    V.append((0,0,c));e=len(V)-1
    for i in range(n):
        k=(i+1)%n;F.append((0,1+k,1+i));F.append((e,1+(m-2)*n+i,1+(m-2)*n+k))
        for j in range(m-2):q=1+j*n;F.append((q+i,q+k,q+n+k,q+n+i))
    if f:V=[f(*v) for v in V]
    return Part(V,F,col,mat)
def cube(w,d,h,col,mat,r,dx=0):return lowbox(w,d,h,r,col,mat).at(0,0,-h/2).bend(lambda V:np.c_[V[:,0]+dx*V[:,2],V[:,1]*(1+dx*V[:,0]/w*.8),V[:,2]])
@M('bit_taro','芋頭塊')
def bit_taro():return cube(.0165,.0150,.0140,'#b79acb','clay',.0022,.16),B0
@M('bit_longan','桂圓乾')
def bit_longan():return egg(.0085,.0075,.0048,'#6e3a1c',9,6,'gloss',lambda x,y,z:(x*(1+.13*sin(y*900+1)),y*(1+.14*sin(x*800)),z*(1+.2*cos(x*600))-.9*max(0,z)*max(0,1-(x*x+y*y)/.00004)*1.1)),B0
@M('bit_nata','椰果')
def bit_nata():return cube(.0130,.0115,.0105,'#f3f8f4','gloss',.0012),B0
@M('bit_redbean','紅豆')
def bit_redbean():return egg(.0052,.0037,.0036,'#7c2224',8,6,'gloss',lambda x,y,z:(x,y-.0007*(1-(x/.0052)**2),z)),B0
@M('bit_mungbean','綠豆')
def bit_mungbean():return egg(.0032,.0024,.0024,'#8f9d3f',7,5),B0
@M('bit_boba','粉圓')
def bit_boba():return egg(.0047,.0047,.0045,'#3a1d12',9,6),B0
@M('bit_grassjelly','仙草')
def bit_grassjelly():return cube(.0185,.0150,.0095,'#22261f','gloss',.0014,.10),B0
@M('bit_tangyuan','湯圓')
def bit_tangyuan():return egg(.0085,.0085,.0074,'#fbf1ea',10,6,'clay'),B0

# ---------- 菜單上沒有的餐點：訂單板上的小圖示（盤子朝觀眾斜立，原點在底部中心，600 面內，只用頂點色） ----------
DI=dict(origin=O,ao=.2,wob=0)
def show(g,a=52): # 斜立起來，讓正面看得到盤子裡的東西；再把底部中心移到原點
    g=G(g.rot(a,0,0));lo,hi=g.box_();return g.at(-(lo[0]+hi[0])/2,-(lo[1]+hi[1])/2,-lo[2])
def turn(P,n,c):return lathe(P,n,c,'clay',sm=0)
def disc(r,h,c,n=12):return turn([(0,0),(r,0),(r,h),(0,h)],n,c)
def bar(w,d,h,c):return prism([(-w/2,-d/2),(w/2,-d/2),(w/2,d/2),(-w/2,d/2)],h,0,c,'clay') # 12 面的方塊
def dish(r,c,rim,h=.016,n=18):return G(turn([(0,0),(r*.6,0),(r*.94,h),(r*.62,.005),(0,.005)],n,c),turn([(r*.93,h-.002),(r*1.02,h),(r*1.02,h+.005),(r*.90,h+.003)],n,rim))
def bowl(r,h,c,rim,n=16):return G(turn([(0,0),(r*.5,0),(r*.86,h*.45),(r*.98,h*.92)],n,c),turn([(r*.97,h*.9),(r*1.03,h*.9),(r*1.03,h),(r*.90,h),(r*.80,h*.62)],n,rim))
def dot(a,b,c,col,x,y,z,n=6):return egg(a,b,c,col,n,4,'clay').at(x,y,z)
def stick(P,r,c,n=4):return tube(P,r,n,c,'clay',sm=0)
@M('dish_fish','烤魚')
def dish_fish():
    g=dish(.088,'#2f74c8','#fff8ea');S='#d9812c';B='#5a2510';F='#b25a1c'
    g.add(loft([(-.054,.007,.005),(-.044,.018,.011),(-.014,.031,.017),(.020,.027,.015),(.044,.011,.007),(.052,.007,.005)],10,S,'clay',0).rot(0,-90,0).at(.004,0,.022))
    g.add(prism([(-.044,0),(-.076,-.030),(-.066,0),(-.076,.030)],.009,0,F,'clay').at(.004,0,.018),prism([(-.012,.024),(.018,.026),(-.004,.046)],.008,0,F,'clay').at(.004,0,.018))
    for x in(-.022,-.004,.014):g.add(stick([(x-.007,-.021,.033),(x,0,.0405),(x+.007,.021,.033)],.0034,B)) # 烤痕
    g.add(dot(.0080,.0080,.0055,'#ffffff',.040,-.006,.036,7),dot(.0040,.0040,.0040,'#1c1412',.041,-.0075,.0402))
    g.add(disc(.021,.007,'#ffd21f').at(.044,-.048,.011),disc(.0155,.0015,'#fff3a0').at(.044,-.048,.018));return show(g),DI
@M('dish_steak','牛排')
def dish_steak():
    g=G(prism([(.098*cos(t),.070*sin(t)) for t in np.linspace(0,TAU,21)[:-1]],.013,.003,'#2f2e38','clay',1))
    for s in(1,-1):g.add(bar(.024,.032,.011,'#b8763c').at(s*.104,0,.001))
    P=[(-.060,.006),(-.050,.028),(-.030,.040),(.000,.038),(.024,.030),(.044,.034),(.058,.014),(.048,-.012),(.018,-.026),(-.020,-.034),(-.048,-.024)];g.add(prism(P,.020,.004,'#7d3018','clay',1).at(0,.006,.012),prism([(x*.82,y*.78) for x,y in P],.003,0,'#b4552c','clay').at(0,.006,.031))
    for i in(-1,0,1):g.add(stick([(i*.026-.014,-.018,.0355),(i*.026+.012,.030,.0355)],.0036,'#3a180b'))
    g.add(bar(.021,.018,.011,'#ffe26a').at(.004,.012,.035)) # 奶油
    g.add(*[dot(.012,.012,.011,'#37a544',-.062+.013*i,-.040-.008*(i%2),.022) for i in range(3)],stick([(.028,-.047,.019),(.068,-.030,.019)],.0085,'#ff8a1e',6));return show(g),DI
@M('dish_ramen','拉麵')
def dish_ramen():
    g=bowl(.080,.058,'#e02f28','#fff6e4');g.add(disc(.070,.003,'#e8a03c',16).at(0,0,.041))
    for i in range(4):y=-.034+.015*i;w=(.060**2-y*y)**.5*.95;g.add(stick([(-w,y,.047),(-w*.35,y+.008,.050),(w*.35,y-.007,.050),(w,y,.047)],.0056,'#ffe382'))
    g.add(dot(.022,.018,.010,'#ffffff',-.028,.022,.052,9),dot(.0115,.0105,.008,'#ff9412',-.028,.022,.0575,7)) # 蛋
    g.add(disc(.021,.007,'#ffffff').at(.024,.022,.050),disc(.0125,.0015,'#ff5f97',9).at(.024,.022,.057),disc(.006,.0015,'#ffffff',6).at(.024,.022,.0583)) # 魚板
    g.add(bar(.042,.0035,.036,'#17452f').at(.000,.056,.044),dot(.021,.014,.006,'#c9603c',.020,-.022,.053,8),*[dot(.0045,.0045,.0035,'#3fb52e',-.026+.014*i,-.020+.010*(i%2),.055,5) for i in range(2)])
    for s in(0,1):g.add(stick([(.050+.014*s,-.060,.070),(-.004+.010*s,.100,.074)],.0038,'#8a4420'))
    return show(g,46),DI
@M('dish_burger','漢堡')
def dish_burger():
    n=16;g=G(turn([(0,0),(.054,0),(.060,.008),(.058,.020)],n,'#d9862f'),turn([(.050,.020),(.061,.020),(.064,.027),(.060,.034),(.05,.034)],n,'#5f2612')) # 底、肉排
    g.add(prism([(.066,0),(0,.066),(-.066,0),(0,-.066)],.004,0,'#ffc21a','clay').at(0,0,.034),prism([(-.022,0),(0,-.021),(.022,0)],.004,0,'#ffc21a','clay').rot(90,0,0).at(0,-.062,.037)) # 起司
    g.add(turn([(.04,.038),(.059,.038),(.059,.047),(.04,.047)],n,'#ea2f26'))
    def f(k,z):return [((.066+.006*(i%2)*1.0)*cos(i*TAU/20)*k,(.066+.006*(i%2))*sin(i*TAU/20)*k,z+.005*(i%2)) for i in range(20)]
    V=f(1,.045)+f(.8,.051);g.add(Part(V+[(x,y,z+.004) for x,y,z in V],[q for i in range(20) for k in((i+1)%20,) for q in((i,20+i,20+k,k),(40+i,40+k,60+k,60+i),(i,k,40+k,40+i))],'#55c93c','clay')) # 生菜
    g.add(turn([(.05,.053),(.060,.053),(.063,.062),(.055,.081),(.036,.095),(0,.101)],n,'#eb9a3a'))
    for x,z in((-.024,.083),(.0,.090),(.024,.083),(-.012,.072),(.014,.072),(-.040,.068),(.040,.068)):
        y=-(max(0,.0615**2-x*x)**.5)*(1-((z-.056)/.050)**2)**.5;g.add(dot(.0050,.0036,.0036,'#fff4cc',x,y-.0005,z,5))
    return show(g,14),DI
@M('dish_sushi','壽司')
def dish_sushi():
    g=G(prism(rrect2(.180,.088,.008,2),.010,.0015,'#b06a2c','clay',1),*[bar(.018,.080,.012,'#7d4a20').at(s*.055,0,-.012) for s in(1,-1)])
    for x,c,d in((-.044,'#ff7430','#ffdcb8'),(.040,'#ea2c3a','#ffa8a0')):
        g.add(loft([(.010,.024,.034,x,0),(.030,.026,.036,x,0)],10,'#ffffff','clay',0,2.6),loft([(.030,.028,.040,x,0),(.041,.029,.041,x,0),(.048,.018,.030,x,0)],10,c,'clay',0,2.6))
        for y in((-.020,.002,.024) if x<0 else (-.027,.027)):g.add(stick([(x-.018,y-.006,.0460),(x,y+.002,.0485),(x+.018,y+.006,.0460)],.0026,d))
    g.add(bar(.062,.016,.041,'#14402c').at(.040,0,.0102),dot(.011,.011,.009,'#6fc63c',-.002,-.030,.015));return show(g,48),DI
@M('dish_hotpot','火鍋')
def dish_hotpot():
    g=bowl(.084,.050,'#b98a24','#f2cf52',18)
    for s in(1,-1):g.add(stick([(s*.080,-.020,.044),(s*.106,-.013,.048),(s*.106,.013,.048),(s*.080,.020,.044)],.0055,'#6a4a18'))
    T=np.linspace(-pi/2,pi/2,10);g.add(prism([(.074*cos(t),.074*sin(t)) for t in T],.004,0,'#e8281a','clay').at(0,0,.038),prism([(-.074*cos(t),-.074*sin(t)) for t in T],.004,0,'#ffefc4','clay').at(0,0,.038),bar(.007,.150,.014,'#f2cf52').at(0,0,.036)) # 鴛鴦鍋
    g.add(*[dot(.014,.014,.011,c,x,y,.046,7) for x,y,c in((.024,.034,'#ffb27c'),(.050,.012,'#ffb27c'),(-.026,-.034,'#ffffff'),(-.052,-.010,'#ffffff'))])
    g.add(*[dot(.007,.017,.006,'#7d0f0c',x,y,.045,5) for x,y in((.024,-.012),(.044,-.030))],dot(.023,.017,.013,'#45b033',-.032,.034,.046,7),disc(.015,.009,'#a5622e',9).at(-.026,.002,.044),bar(.020,.004,.0015,'#fff0d4').at(-.026,.002,.0528),bar(.004,.020,.0015,'#fff0d4').at(-.026,.002,.0528))
    return show(g,46),DI
# 一疊鈔票：暴躁客人丟出來的。原點在中心，樣式同 bill_100，數字改用方塊拼，面數才低
@M('bill_wad','一疊鈔票')
def bill_wad():
    D='#2f8a52';g=G();R=random.Random(4);H=.036
    for i in range(6):g.add(bar(.2,.1,H/6-.0006,('#7fc890','#a8e0b0')[i%2]).rot(0,0,R.uniform(-2.2,2.2) if i<5 else 0).at(R.uniform(-.003,.003),R.uniform(-.002,.002),-H/2+H*i/6))
    for s in(1,-1):
        q=G(*[bar(.180,.005,.0016,D).at(0,y*.040,0) for y in(-1,1)],*[bar(.005,.075,.0016,D).at(x*.0875,0,0) for x in(-1,1)],bar(.009,.044,.0020,D).at(-.070,0,0))
        for x in(-.044,-.014):q.add(*[bar(.0075,.044,.0020,D).at(x+e*.0085,0,0) for e in(-1,1)],*[bar(.0095,.008,.0020,D).at(x,e*.018,0) for e in(-1,1)])
        q.add(disc(.023,.0016,'#fff4dc',14).at(.060,0,0),prism([(-.0095,.001),(0,-.0185),(.0095,.001)],.0018,0,'#d98f35','clay').at(.060,0,.0014),dot(.0112,.0112,.0026,'#ff5f9c',.060,.0065,.0026,8))
        g.add(q.at(0,0,H/2-.0008) if s>0 else q.rot(180,0,0).at(0,0,-H/2+.0002))
    g.add(bar(.024,.1045,H+.0050,'#fff4dc').at(.014,0,-H/2-.0025));return g,dict(origin=O,ground=False,ao=.2,wob=0)
