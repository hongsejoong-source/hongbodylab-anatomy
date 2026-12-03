# 얼굴 앞면 높이지도: 머리 뼈·연골·눈·치아 정점에서 (x,z)별 가장 앞쪽(y 최소) 값을 구해 app/face_surface.js 로 저장
import json,struct,numpy as np,sys
d=json.load(open('data/parts.json',encoding='utf-8'))
bins={}
def pack(pk):
    if pk not in bins: bins[pk]=open(f'data/{pk}.bin','rb').read()
    return bins[pk]
X0,X1,DX=-80,80,4; Z0,Z1,DZ=1400,1650,4
nx=(X1-X0)//DX+1; nz=(Z1-Z0)//DZ+1
env=np.full((nz,nx),np.nan)
names=[]
TX1=80; tnx=TX1//4+1; TY0,TY1=-190,50; tny=(TY1-TY0)//4+1
top=np.full((tny,tnx),np.nan)
Y0,Y1,DY=-190,-30,4; ny=(Y1-Y0)//DY+1
lat=np.full((nz,ny),np.nan)
for p in d:
    mn,mx=p['mn'],p['mx']
    if mx[2]<Z0 or mn[2]>Z1 or mn[1]>-60 or mx[1]<-250: continue
    if p['pk'] not in('bone','cartilage','organ','ligament'): continue
    if mx[1]-mn[1]>400 or mx[2]-mn[2]>500: continue
    q=np.frombuffer(pack(p['pk']),dtype=np.int16,count=p['vn']*3,offset=p['vo']).reshape(-1,3).astype(float)
    v=(q+32768)/65535*np.array([(mx[i]-mn[i]) or 1 for i in range(3)])+np.array(mn)
    # 성긴 메시: 삼각형 안쪽 점도 함께 써서 볼록한 뼈 표면(눈썹활·광대뼈·꼭지돌기)을 놓치지 않게
    ix=np.frombuffer(pack(p['pk']),dtype=np.uint32 if p.get('w') else np.uint16,count=p['inn'],offset=p['io']).reshape(-1,3).astype(int)
    A_,B_,C_=v[ix[:,0]],v[ix[:,1]],v[ix[:,2]]
    v=np.vstack([v,(A_+B_+C_)/3,(A_+B_)/2,(B_+C_)/2,(C_+A_)/2])
    sel=(v[:,2]>=Z0)&(v[:,2]<=Z1)&(v[:,1]<-30)&(abs(v[:,0])<=X1+40)
    if not sel.any(): continue
    # 두개골 내부 장기(뇌 등)는 제외: 얼굴 앞쪽 표면을 정의하는 부위만
    if p['pk']=='organ' and not any(k in p['en'] for k in('sclera','gingiva','tooth','nose','nasal','lip','eye','cornea','tongue','eyebrow','tarsal','eyelid','conjunctiva')): continue
    names.append(p['en'])
    if p['pk']=='bone':
        for x,y,z in v:
            if z>1450 and TY0<=y<=TY1:
                a=int((y-TY0)/4+.5); b=int(abs(x)/4+.5)
                if b<tnx and (np.isnan(top[a,b]) or z>top[a,b]): top[a,b]=z
    for x,y,z in v[sel]:
        i=int((z-Z0)/DZ+.5); j=int((x-X0)/DX+.5)
        if y>-100: j=-1
        if 0<=i<nz and 0<=j<nx and (np.isnan(env[i,j]) or y<env[i,j]): env[i,j]=y
        if x>0:
            k=int((y-Y0)/DY+.5)
            if 0<=i<nz and 0<=k<ny and (np.isnan(lat[i,k]) or x>lat[i,k]): lat[i,k]=x
print(len(names),'parts; filled',np.isfinite(env).mean())
# 빈칸 보간(가까운 값 평균 반복) + 가벼운 평활
for _ in range(60):
    m=np.isnan(env)
    if not m.any(): break
    pad=np.pad(env,1,constant_values=np.nan); st=np.stack([pad[a:a+nz,b:b+nx] for a in range(3) for b in range(3)])
    avg=np.nanmean(st,axis=0); env[m]=avg[m]
for _ in range(80):
    m=np.isnan(lat)
    if not m.any(): break
    pad=np.pad(lat,1,constant_values=np.nan); st=np.stack([pad[a:a+nz,b:b+ny] for a in range(3) for b in range(3)])
    avg=np.nanmean(st,axis=0); lat[m]=avg[m]
lat=np.nan_to_num(lat,nan=40)
for _ in range(80):
    m=np.isnan(top)
    if not m.any(): break
    pad=np.pad(top,1,constant_values=np.nan); st=np.stack([pad[a:a+tny,b:b+tnx] for a in range(3) for b in range(3)])
    avg=np.nanmean(st,axis=0); top[m]=avg[m]
top=np.nan_to_num(top,nan=1500)
pad=np.pad(top,1,mode='edge'); top=np.max(np.stack([pad[a:a+tny,b:b+tnx] for a in range(3) for b in range(3)]),axis=0)
pad=np.pad(top,1,mode='edge'); top=(pad[1:-1,1:-1]*4+pad[:-2,1:-1]+pad[2:,1:-1]+pad[1:-1,:-2]+pad[1:-1,2:])/8
pad=np.pad(lat,1,mode='edge'); lat=np.max(np.stack([pad[a:a+nz,b:b+ny] for a in range(3) for b in range(3)]),axis=0)
for _ in range(1):
    pad=np.pad(lat,1,mode='edge'); lat=(pad[1:-1,1:-1]*4+pad[:-2,1:-1]+pad[2:,1:-1]+pad[1:-1,:-2]+pad[1:-1,2:])/8
pad=np.pad(env,1,mode='edge'); env=np.min(np.stack([pad[a:a+nz,b:b+nx] for a in range(3) for b in range(3)]),axis=0)
for _ in range(2):
    pad=np.pad(env,1,mode='edge'); env=(pad[1:-1,1:-1]*4+pad[:-2,1:-1]+pad[2:,1:-1]+pad[1:-1,:-2]+pad[1:-1,2:])/8
open('app/face_surface.js','w',encoding='utf-8').write('// tools/face_surface.py 로 생성 — 얼굴 높이지도(mm). y: 행=z,열=x(앞면 y) / lat: 행=z,열=y(옆면 x) / top: 행=y,열=x(머리 윗면 z)\nexport const FACE={x0:%d,dx:%d,z0:%d,dz:%d,nx:%d,nz:%d,y:%s,\ny0:%d,dy:%d,ny:%d,lat:%s,\ntx1:%d,ty0:%d,tnx:%d,tny:%d,top:%s};\n'%(X0,DX,Z0,DZ,nx,nz,json.dumps([round(float(v),1) for v in env.ravel()]),Y0,DY,ny,json.dumps([round(float(v),1) for v in lat.ravel()]),TX1,TY0,tnx,tny,json.dumps([round(float(v),1) for v in top.ravel()])))
# 미리보기: 몇 줄 출력
for z in (1620,1560,1520,1500,1480,1460,1440,1420):
    i=(z-Z0)//DZ; print(z,[round(env[i,(x-X0)//DX]) for x in(-60,-40,-20,0,20,40,60)])
