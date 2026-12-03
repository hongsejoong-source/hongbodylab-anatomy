# 팔다리 층별 깊이지도: 팔다리뼈 축 둘레(원통 좌표)로 근육 바깥면(M)과 뼈 바깥면(B) 반지름을 재서 app/limb_surface.js 로 저장
# 축 t: 0=몸쪽 끝 → 1=먼쪽 끝, 각 a: 앞(-y)을 0°로 하는 축 둘레 각도. 피부신경을 피부밑(근막 위)에, 줄기신경을 뼈 밖에 놓는 데 쓴다.
import json,warnings,numpy as np
warnings.filterwarnings('ignore')
d=json.load(open('data/parts.json',encoding='utf-8'))
by={p['en']:p for p in d}
bins={}
def verts(p):
    if p['pk'] not in bins: bins[p['pk']]=open(f"data/{p['pk']}.bin",'rb').read()
    mn,mx=p['mn'],p['mx']; q=np.frombuffer(bins[p['pk']],dtype=np.int16,count=p['vn']*3,offset=p['vo']).reshape(-1,3).astype(float)
    v=(q+32768)/65535*np.array([(mx[i]-mn[i]) or 1 for i in range(3)])+np.array(mn)
    # 메시가 성기므로 삼각형 안쪽 점(무게중심·변 중점·1/4점)도 함께 써서 촘촘하게
    ix=np.frombuffer(bins[p['pk']],dtype=np.uint32 if p.get('w') else np.uint16,count=p['inn'],offset=p['io']).reshape(-1,3).astype(int)
    a,b,c=v[ix[:,0]],v[ix[:,1]],v[ix[:,2]]
    return np.vstack([v,(a+b+c)/3,(a+b)/2,(b+c)/2,(c+a)/2,(2*a+b+c)/4,(a+2*b+c)/4,(a+b+2*c)/4])
NT,NA=30,48
SEG={'arm':(['humerus'],70),'forearm':(['radius','ulna'],55),'thigh':(['femur'],105),'leg':(['tibia','fibula'],70)}
cand=[p for p in d if p['pk'] in('bone','muscle') and p['cat'] in('bone','muscle')]
V={p['id']:None for p in cand}
out={}
for sd in('left','right'):
    for seg,(bn,RMAX) in SEG.items():
        ax=[np.array(by[f'{sd} {b}']['ax']) for b in bn]; A=np.mean([a[0] for a in ax],0); B=np.mean([a[1] for a in ax],0)
        L=np.linalg.norm(B-A); u=(B-A)/L
        e1=np.array([0,-1,0.0]); e1=e1-u*np.dot(e1,u); e1/=np.linalg.norm(e1); e2=np.cross(u,e1)
        M=np.full((NT,NA),np.nan); Bm=np.full((NT,NA),np.nan)
        lo=np.minimum(A,B)-RMAX; hi=np.maximum(A,B)+RMAX
        for p in cand:
            if any(p['mn'][i]>hi[i] or p['mx'][i]<lo[i] for i in range(3)): continue
            if (p['mn'][0]+p['mx'][0])*(1 if sd=='left' else -1)<-20: continue      # 반대쪽
            c=(np.array(p['mn'])+np.array(p['mx']))/2; tc=(c-A)@u/L; dc=np.linalg.norm((c-A)-u*((c-A)@u))
            if p['pk']=='bone' and not any(f'{sd} {b}'==p['en'] for b in bn) and not (seg in('forearm','leg') and dc<RMAX*0.5 and -0.2<tc<1.2): continue   # 몸통뼈 제외
            if p['pk']=='muscle' and (dc>RMAX*0.75 or tc<-0.35 or tc>1.35): continue      # 이 분절의 근육만(가슴·배 근육 제외)
            if V[p['id']] is None: V[p['id']]=verts(p)
            v=V[p['id']]; w=v-A; t=w@u/L; rr=w-np.outer(w@u,u); r=np.linalg.norm(rr,axis=1)
            ok=(t>=-0.02)&(t<=1.02)&(r<RMAX)
            if not ok.any(): continue
            ti=np.clip(np.rint(t[ok]*(NT-1)).astype(int),0,NT-1); ang=np.degrees(np.arctan2(rr[ok]@e2,rr[ok]@e1))%360; ai=np.rint(ang/(360/NA)).astype(int)%NA
            for T in ([M,Bm] if p['pk']=='bone' else [M]):
                np.fmax.at(T,(ti,ai),r[ok]) if False else None
                for a_,b_,c_ in zip(ti,ai,r[ok]):
                    if np.isnan(T[a_,b_]) or c_>T[a_,b_]: T[a_,b_]=c_
        def fill(M):
            M=M.copy()
            pad=np.pad(M,((1,1),(0,0)),mode='edge'); pad=np.concatenate([pad[:,-1:],pad,pad[:,:1]],1)
            mx=np.nanmax(np.stack([pad[a:a+NT,b:b+NA] for a in range(3) for b in range(3)]),0); M=np.where(np.isnan(M),mx,M)
            for _ in range(60):
                m=np.isnan(M)
                if not m.any(): break
                pad=np.pad(M,((1,1),(0,0)),mode='edge'); pad=np.concatenate([pad[:,-1:],pad,pad[:,:1]],1)
                st=np.stack([pad[a:a+NT,b:b+NA] for a in range(3) for b in range(3)]); avg=np.nanmean(st,0); M[m]=avg[m]
            return M
        def sm(M):
            pad=np.pad(M,((1,1),(0,0)),mode='edge'); pad=np.concatenate([pad[:,-1:],pad,pad[:,:1]],1)
            return (pad[1:-1,1:-1]*4+pad[:-2,1:-1]+pad[2:,1:-1]+pad[1:-1,:-2]+pad[1:-1,2:])/8
        out[f'{sd}_{seg}']={'A':A.round(1).tolist(),'B':B.round(1).tolist(),'e1':e1.round(4).tolist(),'e2':e2.round(4).tolist(),'rmax':RMAX,
            'M':[round(float(x),1) for x in sm(fill(M)).ravel()],'Bo':[round(float(x),1) for x in sm(fill(Bm)).ravel()]}
        print(sd,seg,'L=%.0f'%L,'M',[round(float(x)) for x in fill(M)[NT//2,::4]],'B',[round(float(x)) for x in fill(Bm)[NT//2,::4]])
open('app/limb_surface.js','w',encoding='utf-8').write('// tools/limb_surface.py 로 생성 — 팔다리 축 둘레 반지름(mm): M=근육 바깥면, Bo=뼈 바깥면. 행=t(%d), 열=각(%d)\nexport const LIMB=%s;\nexport const LIMB_NT=%d, LIMB_NA=%d;\n'%(NT,NA,json.dumps(out,separators=(',',':')),NT,NA))
