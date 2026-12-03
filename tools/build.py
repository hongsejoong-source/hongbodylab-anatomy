import collections,json,re,struct,sys,os
from array import array
RAW=os.path.join(os.path.dirname(__file__),'..','raw')
OUT=os.path.join(os.path.dirname(__file__),'..','data')
rel=[l.rstrip('\n').split('\t') for l in open(RAW+'/isa_rel.txt',encoding='utf8') if not l.startswith('#')][1:]
par=collections.defaultdict(set);name={}
for pid,pn,cid,cn in rel:
    par[cid].add(pid);name[pid]=pn;name[cid]=cn
el=[l.rstrip('\n').split('\t') for l in open(RAW+'/isa_el.txt',encoding='utf8') if not l.startswith('#')][1:]
cnt=collections.Counter(e[0] for e in el)
best={}
for c,n,f in el:
    if f not in best or cnt[c]<cnt[best[f][0]]: best[f]=(c,n)
def anc(c):
    seen=set();st=[c]
    while st:
        x=st.pop()
        for p in par.get(x,()):
            if p not in seen: seen.add(p);st.append(p)
    return seen
def classify(c,n):
    A={name[a] for a in anc(c)}|{n}
    s=' | '.join(A)
    def has(*k): return any(x in s for x in k)
    if 'trapezius' in n or 'muscle' in n: return 'muscle'
    if re.search(r'sternum|xiphoid',n): return 'bone'
    if has('bone organ','bone tissue') and not has('muscle organ'): return 'bone'
    if has('cartilage'): return 'cartilage'
    if has('muscle organ','tendon','muscle of'): return 'muscle'
    if has('lymph','spleen','thymus'): return 'lymph'
    if has('artery','arterial'): return 'artery'
    if has('vein','venous','vena cava'): return 'vein'
    if has('nerve','ganglion','optic tract','optic chiasm') and 'amygdala' not in n and 'plexus' not in n: return 'nerve'
    if has('neuraxis','brain','spinal cord','cerebr','plexus','amygdala','ventric'): return 'cns'
    if has('ligament','fascia','joint capsule','aponeurosis','retinaculum','membrane'): return 'ligament'
    if has('organ'): return 'organ'
    return 'other'
ids=sorted(best)
meta=[];packs={}
def parse(path):
    v=[];f=[]
    for line in open(path,'r'):
        if line[0]=='v' and line[1]==' ':
            _,x,y,z=line.split(); v.append((float(x),float(y),float(z)))
        elif line[0]=='f':
            p=line.split()[1:]; f.append([int(t.split('/')[0])-1 for t in p])
    return v,f
for k,fid in enumerate(ids):
    c,n=best[fid]; cat=classify(c,n)
    v,f=parse(f'{RAW}/obj/isa_BP3D_4.0_obj_99/{fid}.obj')
    if not v or not f: continue
    mn=[min(p[i] for p in v) for i in range(3)]; mx=[max(p[i] for p in v) for i in range(3)]
    ext=[(mx[i]-mn[i]) or 1 for i in range(3)]
    pos=array('h')
    for p in v:
        for i in range(3):
            pos.append(int(round((p[i]-mn[i])/ext[i]*65535-32768)))
    tri=[]
    for t in f:
        for j in range(1,len(t)-1): tri.extend((t[0],t[j],t[j+1]))
    wide=len(v)>65535
    idx=array('I' if wide else 'H',tri)
    buf=packs.setdefault(cat,bytearray())
    vo=len(buf); buf+=pos.tobytes()
    while len(buf)%4: buf.append(0)
    io=len(buf); buf+=idx.tobytes()
    while len(buf)%4: buf.append(0)
    cen=[(mn[i]+mx[i])/2 for i in range(3)]
    m=re.search(r'(^|\W)(left|right)(\W|$)',n)
    meta.append(dict(id=fid,fma=c,en=n,cat=cat,side=(m.group(2)[0].upper() if m else ''),
        mn=[round(x,2) for x in mn],mx=[round(x,2) for x in mx],vo=vo,vn=len(v),io=io,inn=len(tri),w=int(wide)))
    if k%200==0: print(k,len(ids),file=sys.stderr)
for cat,b in packs.items():
    open(f'{OUT}/{cat}.bin','wb').write(b); print(cat,len(b)//1024,'KB')
json.dump(meta,open(OUT+'/parts.json','w'),separators=(',',':'))
print(collections.Counter(m['cat'] for m in meta))
