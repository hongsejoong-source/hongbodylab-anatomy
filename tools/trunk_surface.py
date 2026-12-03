# 몸통 층별 깊이지도: 실제 BodyParts3D 뼈·근육 정점에서 높이 z별·방향 φ별 반지름을 구해 app/trunk_surface.js 로 저장
# 좌표: x=왼쪽+, y=앞쪽-, z=위+ (mm). φ: 0°=정면(-y), 90°=옆(+|x|), 180°=등(+y). 좌우는 |x|로 겹쳐 대칭으로 만든다.
# 층(바깥→안):  T=등세모근(안쪽 면)  >  U=넓은등근 아래 구조(뼈+심층·중간층 근육+배바깥빗근)  >  E=배바깥빗근(안쪽 면)  >  D=뼈+깊은 근육(배바깥빗근 제외)  >  B=뼈
import json,warnings,numpy as np
warnings.filterwarnings('ignore')
d=json.load(open('data/parts.json',encoding='utf-8'))
bins={}
def verts(p):
    if p['pk'] not in bins: bins[p['pk']]=open(f"data/{p['pk']}.bin",'rb').read()
    mn,mx=p['mn'],p['mx']
    q=np.frombuffer(bins[p['pk']],dtype=np.int16,count=p['vn']*3,offset=p['vo']).reshape(-1,3).astype(float)
    return (q+32768)/65535*np.array([(mx[i]-mn[i]) or 1 for i in range(3)])+np.array(mn)
Z0,Z1,DZ=760,1480,5; nz=(Z1-Z0)//DZ+1
DP=3; nph=180//DP+1
# 몸통 중심축 y(z): 척추뼈 몸통 앞쪽과 가슴·배 앞면의 가운데
def center(z): return -105.0 if z>1000 else -105.0+(1000-z)*0.12
CY=np.array([center(Z0+i*DZ) for i in range(nz)])
ARM=('humer','radius','ulna','clavicle','femur','patella')
EXC_U=('trapez','deltoid','pectoralis major','gluteus','tensor fasciae','latissimus')
def isArmMuscle(p):  # 팔·다리 근육: 몸통 중심에서 멀리 떨어진 것
    cx=(abs(p['mn'][0]+p['mx'][0]))/2; return cx>150 or (p['mn'][0]>130 and p['mx'][0]>170)
maps={k:np.full((nz,nph),np.nan) for k in('B','U','D','T','Ei','Eo','P')}
RIBS={}
IC=np.full(nph,np.nan); CM=np.full(nph,np.nan); SA=np.full(nz,np.nan); SP=np.full(nz,np.nan)        # φ별 엉덩뼈능선 꼭대기 z, 갈비활(갈비뼈 아래 가장자리) z
PX=3; npx=60//PX+1; PB=np.full((nz,npx),np.nan)       # 척추 뒷면(가시돌기·고리판·가로돌기) y: 행=z, 열=|x|
def polar(v):
    i=np.clip(np.rint((v[:,2]-Z0)/DZ).astype(int),0,nz-1); dy=v[:,1]-CY[i]; ax=np.abs(v[:,0])
    return i,np.rint(np.degrees(np.arctan2(ax,-dy))/DP).astype(int)
def acc(key,v,mode):
    v=v[(v[:,2]>=Z0)&(v[:,2]<=Z1)]
    if not len(v): return
    i=np.rint((v[:,2]-Z0)/DZ).astype(int); dy=v[:,1]-CY[i]; ax=np.abs(v[:,0])
    r=np.hypot(ax,dy); ph=np.degrees(np.arctan2(ax,-dy)); j=np.rint(ph/DP).astype(int)
    M=maps[key]
    for a,b,rr in zip(i,j,r):
        o=M[a,b]
        if np.isnan(o) or (rr>o if mode=='max' else rr<o): M[a,b]=rr
for p in d:
    if p['mx'][2]<Z0 or p['mn'][2]>Z1: continue
    e=p['en']
    if p['pk'] in('bone','cartilage') and not any(k in e for k in ARM) and 'hyoid' not in e and 'larynge' not in e and 'thyroid' not in e and 'cricoid' not in e and 'arytenoid' not in e:
        v=verts(p)
        if p['pk']=='cartilage' and 'costal' not in e and 'rib' not in e and 'xiphoid' not in e: continue
        for k in('B','U','D'): acc(k,v,'max')
        if 'hip bone' in e:
            _,j=polar(v)
            for jj,zz in zip(j,v[:,2]):
                if np.isnan(IC[jj]) or zz>IC[jj]: IC[jj]=zz
        if (' rib' in e and p['pk']=='bone' and any(k in e for k in('seventh','eighth','ninth','tenth','eleventh','twelfth'))) or 'costal cartilage' in e:
            _,j=polar(v)
            for jj,zz in zip(j,v[:,2]):
                if np.isnan(CM[jj]) or zz<CM[jj]: CM[jj]=zz
        if p['pk']=='bone' and e.startswith('left ') and e.endswith(' rib'):   # 갈비뼈 아래 모서리(갈비밑고랑): φ별 가장 낮은 z와 그 높이의 반지름
            n=['first','second','third','fourth','fifth','sixth','seventh','eighth','ninth','tenth','eleventh','twelfth'].index(e.split()[1])+1
            ii=np.clip(np.rint((v[:,2]-Z0)/DZ).astype(int),0,nz-1); dy=v[:,1]-CY[ii]; r=np.hypot(np.abs(v[:,0]),dy); ph=np.degrees(np.arctan2(np.abs(v[:,0]),-dy))
            rows=[]
            for b0 in range(0,181,6):
                m=(ph>=b0-3)&(ph<b0+3)
                if m.sum()<3: continue
                zmin=v[m,2].min(); low=m&(v[:,2]<zmin+4)
                rows.append([b0,round(float(zmin),1),round(float(r[low].mean()),1)])
            RIBS[n]=rows
        if e=='sacrum':   # 엉치뼈 앞면(골반면)·뒷면 y: 앞엉치뼈구멍·엉치관 위치용
            w=v[(np.abs(v[:,0])>18)&(np.abs(v[:,0])<40)&(v[:,2]>=Z0)]
            a=np.rint((w[:,2]-Z0)/DZ).astype(int)
            for aa,yy in zip(a,w[:,1]):
                if np.isnan(SA[aa]) or yy<SA[aa]: SA[aa]=yy
                if np.isnan(SP[aa]) or yy>SP[aa]: SP[aa]=yy
        if 'vertebra' in e or e=='sacrum':
            w=v[(v[:,2]>=Z0)&(v[:,2]<=Z1)&(np.abs(v[:,0])<=60)]
            a=np.rint((w[:,2]-Z0)/DZ).astype(int); b=np.rint(np.abs(w[:,0])/PX).astype(int)
            for aa,bb,yy in zip(a,b,w[:,1]):
                if np.isnan(PB[aa,bb]) or yy>PB[aa,bb]: PB[aa,bb]=yy
    elif p['pk']=='muscle' and p['cat']=='muscle':
        if isArmMuscle(p): continue
        v=verts(p)
        if 'trapez' in e: acc('T',v,'min'); continue
        if 'pectoralis major' in e: acc('P',v,'min'); continue   # 큰가슴근 안쪽 면(배곧은근 윗끝을 그 아래로)
        if 'external oblique' in e: acc('Ei',v,'min'); acc('Eo',v,'max'); acc('U',v,'max'); continue
        if any(k in e for k in EXC_U): continue
        if any(k in e for k in('diaphragm','psoas','iliacus','transversus thoracis','innermost','levator ani','coccyg','pharyn','longus colli','longus capitis')): continue  # 몸통 안쪽 벽(바깥 층과 무관)
        for k in('U','D'): acc(k,v,'max')
# 빈칸 채우기(주변 평균) + 약한 평활
def fill(M,it=60,keep_nan=False):
    M=M.copy()
    for _ in range(it):
        m=np.isnan(M)
        if not m.any(): break
        pad=np.pad(M,1,constant_values=np.nan); st=np.stack([pad[a:a+nz,b:b+nph] for a in range(3) for b in range(3)])
        with np.errstate(all='ignore'): avg=np.nanmean(st,axis=0)
        M[m]=avg[m]
    return M
def smooth(M,n=1):
    for _ in range(n):
        pad=np.pad(M,1,mode='edge'); M=(pad[1:-1,1:-1]*4+pad[:-2,1:-1]+pad[2:,1:-1]+pad[1:-1,:-2]+pad[1:-1,2:])/8
    return M
def maxfill(M):  # 정점 사이 빈틈: 이웃 최댓값으로 메움(바깥 면이 안쪽으로 꺼지지 않게)
    pad=np.pad(M,1,constant_values=np.nan); st=np.stack([pad[a:a+nz,b:b+nph] for a in range(3) for b in range(3)])
    with np.errstate(all='ignore'): mx=np.nanmax(st,axis=0)
    return mx
out={}
for k in('U','D'):
    M=maxfill(maps[k]); M=fill(M); M=smooth(M,1); out[k]=M
M=maxfill(maps['B']); out['B']=np.nan_to_num(M,nan=0)          # 뼈는 있는 곳만
# L: 넓은등근이 덮는 면 — U의 오목한 틈(갈비뼈와 척주세움근 사이 등)을 메운 '닫힘' 면(φ ±18°, z ±10mm)
def closing(M,hp,hz):
    pad=np.pad(M,((hz,hz),(hp,hp)),mode='edge'); st=np.stack([pad[a:a+nz,b:b+nph] for a in range(2*hz+1) for b in range(2*hp+1)]); D_=st.max(0)
    pad=np.pad(D_,((hz,hz),(hp,hp)),mode='edge'); st=np.stack([pad[a:a+nz,b:b+nph] for a in range(2*hz+1) for b in range(2*hp+1)]); return st.min(0)
out['L']=smooth(np.maximum(closing(out['U'],6,2),out['U']),2)
# 척추 뒷면: 빈칸 채우고 평활
PB=fill(PB.copy()) if False else PB
def fill2(M,it=40):
    M=M.copy(); h,w=M.shape
    for _ in range(it):
        m=np.isnan(M)
        if not m.any(): break
        pad=np.pad(M,1,constant_values=np.nan); st=np.stack([pad[a:a+h,b:b+w] for a in range(3) for b in range(3)])
        avg=np.nanmean(st,axis=0); M[m]=avg[m]
    return M
PB=fill2(PB)
def fill1(a):
    idx=np.arange(len(a)); ok=~np.isnan(a); return np.interp(idx,idx[ok],a[ok])
IC_has=~np.isnan(IC); CM_has=~np.isnan(CM)
ICf=fill1(IC); CMf=fill1(CM)
ICf=np.convolve(np.pad(ICf,2,mode='edge'),np.ones(5)/5,'valid'); CMf=np.convolve(np.pad(CMf,2,mode='edge'),np.ones(5)/5,'valid')
# 등세모근·배바깥빗근은 있는 곳만(없으면 0)
for k in('T','Ei','Eo','P'):
    M=maps[k]; has=~np.isnan(M)
    pad=np.pad(has,1); grow=np.zeros_like(has)
    for a in range(3):
        for b in range(3): grow|=pad[a:a+nz,b:b+nph]
    F=fill(M,4); F=smooth(np.where(np.isnan(F),np.nanmean(M),F),1)
    out[k]=np.where(grow,F,0)
    if k=='Ei': out['EiF']=smooth(fill(np.where(has,M,np.nan),200),3)  # 배바깥빗근 안쪽 면을 없는 곳까지 연장(배속빗근 기준면)
js='// tools/trunk_surface.py 로 생성 — 몸통 층별 반지름(mm). 행=z, 열=φ(0 정면 → 180 등). 중심축 y=cy(z)\n'
js+='export const TRUNK={z0:%d,dz:%d,nz:%d,dp:%d,np:%d,cy:%s,\n'%(Z0,DZ,nz,DP,nph,json.dumps([round(float(v),1) for v in CY]))
js+=',\n'.join('%s:%s'%(k,json.dumps([round(float(v),1) for v in out[k].ravel()])) for k in('B','T','EiF','L','P'))   # 앱에서 쓰는 층만 내보냄(U·D·Ei·Eo는 계산용)
js+=',\nic:%s,icHas:%s,cm:%s,cmHas:%s,\npx:%d,npx:%d,pb:%s,\nsa:%s,sp:%s,\nribs:%s};\n'%(json.dumps([round(float(v),1) for v in ICf]),json.dumps([int(v) for v in IC_has]),json.dumps([round(float(v),1) for v in CMf]),json.dumps([int(v) for v in CM_has]),PX,npx,json.dumps([round(float(v),1) for v in PB.ravel()]),json.dumps([round(float(v),1) for v in fill1(SA)]),json.dumps([round(float(v),1) for v in fill1(SP)]),json.dumps(RIBS,separators=(',',':')))
print('IC',[round(v) for v in ICf[::5]],IC_has.astype(int).tolist()); print('CM',[round(v) for v in CMf[::5]],CM_has.astype(int).tolist())
open('app/trunk_surface.js','w',encoding='utf-8').write(js)
# 확인: 몇 높이에서 정면/옆/뒤 반지름
for z in(850,950,1050,1150,1250,1330):
    i=(z-Z0)//DZ; print(z,{k:[round(out[k][i,j]) for j in(0,30,45,60,50,55,58)] for k in('B','U','T','Ei')})
