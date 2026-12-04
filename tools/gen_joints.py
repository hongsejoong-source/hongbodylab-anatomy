# 관절연골·반달연골·관절테두리·인대 도식을 실제 뼈 메시에서 계산해 data/joint.bin + parts.json(pk='joint')로 만든다.
#  - 관절연골: 맞닿는 두 뼈 표면 중 상대 뼈를 향하고 가까운 부분을 잘게 나눈 뒤 바깥으로 두께만큼 띄운 껍질(가장자리는 얇게)
#  - 인대: 뼈 표면에서 잰 랜드마크(위관절융기·복사뼈·부리돌기 등)를 잇는 띠/끈
# 다시 실행하면 기존 pk='joint' 부품을 지우고 새로 만든다.  실행: python tools/gen_joints.py
import json, os, struct, numpy as np
from scipy.spatial import cKDTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
P = json.load(open(ROOT + 'data/parts.json', encoding='utf-8'))
P = [p for p in P if p.get('pk') != 'joint']
BUF = {}
def buf(pk):
    if pk not in BUF: BUF[pk] = open(ROOT + f'data/{pk}.bin', 'rb').read()
    return BUF[pk]
BY = {}
for p in P:
    if p['cat'] in ('bone', 'cartilage') and p['en'] not in BY: BY[p['en']] = p

def nrm(v): v = np.asarray(v, float); return v / max(1e-9, np.linalg.norm(v))

class Bone:
    def __init__(s, n):
        p = BY[n]; b = buf(p['pk']); s.name = n
        q = np.frombuffer(b, dtype=np.int16, count=p['vn'] * 3, offset=p['vo']).reshape(-1, 3).astype(float)
        mn = np.array(p['mn']); mx = np.array(p['mx']); s.V = (q + 32768) / 65535 * (mx - mn) + mn
        s.F = np.frombuffer(b, dtype=np.uint32 if p['w'] else np.uint16, count=p['inn'], offset=p['io']).reshape(-1, 3).astype(np.int64)
        s.N = vnormals(s.V, s.F)
        c = s.V.mean(0)
        if (np.einsum('ij,ij->i', s.N, s.V - c) < 0).mean() > 0.5: s.N = -s.N
        s.mn = s.V.min(0); s.mx = s.V.max(0); s.c = (s.mn + s.mx) / 2
        cen = s.V[s.F].mean(1)
        fnn = np.cross(s.V[s.F[:, 1]] - s.V[s.F[:, 0]], s.V[s.F[:, 2]] - s.V[s.F[:, 0]]); fnn /= np.maximum(1e-9, np.linalg.norm(fnn, axis=1))[:, None]
        if (np.einsum('ij,ij->i', fnn, cen - c) < 0).mean() > 0.5: fnn = -fnn
        s.cloud = np.vstack([s.V, cen]); s.cloudN = np.vstack([s.N, fnn]); s.T = cKDTree(s.cloud)
    def sel(s, m): return s.V[m]
    def ext(s, m, d):
        """조건 m을 만족하는 정점 중 방향 d로 가장 튀어나온 점"""
        V = s.V[m]; return V[np.argmax(V @ nrm(d))]
_C = {}
def B(n):
    if n not in _C: _C[n] = Bone(n)
    return _C[n]

def vnormals(V, F):
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N = np.zeros_like(V)
    for k in range(3): np.add.at(N, F[:, k], fn)
    return N / np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]

def subdiv(V, N, F):
    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e.sort(1)
    ue, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel()
    m = len(F); nv = len(V)
    Vm = (V[ue[:, 0]] + V[ue[:, 1]]) / 2; Nm = N[ue[:, 0]] + N[ue[:, 1]]; Nm /= np.maximum(1e-9, np.linalg.norm(Nm, axis=1))[:, None]
    a, b, c = F[:, 0], F[:, 1], F[:, 2]
    ab, bc, ca = nv + inv[:m], nv + inv[m:2 * m], nv + inv[2 * m:]
    F2 = np.vstack([np.c_[a, ab, ca], np.c_[ab, b, bc], np.c_[ca, bc, c], np.c_[ab, bc, ca]])
    return np.vstack([V, Vm]), np.vstack([N, Nm]), F2

def compact(V, N, F, keepF):
    F = F[keepF]; used = np.unique(F); remap = -np.ones(len(V), np.int64); remap[used] = np.arange(len(used))
    return V[used], N[used], remap[F]

OUT = []   # (en, ko, cat, side, fn, V, F)
OPS = {}
def emit(en, ko, cat, side, fn, V, F, op=None):
    if len(F) == 0: print('  !! empty', en); return
    if op: OPS[len(OUT)] = op
    OUT.append((en, ko, cat, side, fn, np.asarray(V, float), np.asarray(F, np.int64)))

# ------------------------------------------------------------------ 관절연골(접촉면 껍질)
def cartilage(A, partners, thr, thick, face=0.15, extra=None, mask=None, lv=1):
    T = cKDTree(np.vstack([B(n).cloud for n in partners]))
    d0, _ = T.query(A.V)
    keep = (d0[A.F] < thr + 12).any(1)
    if mask is not None: keep &= mask[A.F].all(1)
    if extra is not None: keep |= extra[A.F].any(1)
    V, N, F = compact(A.V, A.N, A.F, keep)
    for _ in range(lv): V, N, F = subdiv(V, N, F)
    d, j = T.query(V); Q = T.data[j]
    dirp = (Q - V) / np.maximum(1e-6, d)[:, None]
    ok = (d < thr) & ((np.einsum('ij,ij->i', N, dirp) > face) | (d < 2.5))
    if extra is not None:
        dd, _ = cKDTree(A.V[extra]).query(V); ok |= dd < 4
    V, N, F = compact(V, N, F, ok[F].all(1))
    if len(F) == 0: return None
    # 작은 조각 제거(가장 큰 연결 성분들만)
    V, N, F = big_components(V, N, F, frac=0.12)
    # 가장자리 정점은 두께 0으로(얇게 사라지는 연골 가장자리)
    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e.sort(1)
    ue, cnt = np.unique(e, axis=0, return_counts=True); bnd = np.unique(ue[cnt == 1])
    # 가장자리 톱니 다듬기: 경계 정점을 경계 이웃 평균 쪽으로 여러 번 이동(표면 따라)
    be = ue[cnt == 1]
    nb = {}
    for a, c in be: nb.setdefault(a, []).append(c); nb.setdefault(c, []).append(a)
    for _ in range(6):
        V2 = V.copy()
        for a, ns in nb.items():
            if len(ns) == 2: V2[a] = V[a] * 0.4 + (V[ns[0]] + V[ns[1]]) * 0.3
        V = V2
    w = np.ones(len(V)); w[bnd] = 0
    # 경계에서 한 고리 안쪽은 0.5
    ring = np.isin(F, bnd).any(1); inner = np.setdiff1d(np.unique(F[ring]), bnd); w[inner] = 0.55
    out = V + N * (0.25 + thick * w)[:, None]; inn = V + N * 0.25
    n = len(V)
    return np.vstack([out, inn]), np.vstack([F, F[:, ::-1] + n])

def big_components(V, N, F, frac=0.1):
    n = len(V); par = np.arange(n)
    def find(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    for a, b, c in F:
        ra, rb, rc = find(a), find(b), find(c)
        par[rb] = ra; par[find(rc)] = ra
    root = np.array([find(i) for i in range(n)])
    lab, cnt = np.unique(root[F[:, 0]], return_counts=True)
    good = set(lab[cnt >= frac * cnt.max()])
    return compact(V, N, F, np.array([r in good for r in root[F[:, 0]]]))

# ------------------------------------------------------------------ 띠·끈 기하
def catmull(pts, step=3.0):
    P = np.array(pts, float)
    if len(P) == 2: L = np.linalg.norm(P[1] - P[0]); n = max(2, int(L / step)); return np.array([P[0] + (P[1] - P[0]) * t for t in np.linspace(0, 1, n)])
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(Q) - 2):
        p0, p1, p2, p3 = Q[i - 1], Q[i], Q[i + 1], Q[i + 2]
        n = max(2, int(np.linalg.norm(p2 - p1) / step))
        for t in np.linspace(0, 1, n, endpoint=(i == len(Q) - 3)):
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    return np.array(out)

def sweep(pts, prof, facing=None, wf=None):
    """prof: 2D 단면 점(닫힌 다각형, (u,v)) — u는 폭 방향, v는 두께(facing) 방향. wf(t)->(sx,sy) 배율"""
    C = catmull(pts); n = len(C)
    T = np.gradient(C, axis=0); T /= np.maximum(1e-9, np.linalg.norm(T, axis=1))[:, None]
    V = []; m = len(prof)
    for i in range(n):
        t = i / (n - 1)
        f = nrm(facing(C[i], t) if callable(facing) else (facing if facing is not None else [0, 0, 1]))
        if abs(f @ T[i]) > 0.95: f = nrm(np.cross(T[i], [1, 0, 0]) if abs(T[i][0]) < 0.9 else np.cross(T[i], [0, 1, 0]))
        f = nrm(f - (f @ T[i]) * T[i]); u = np.cross(T[i], f)
        sx, sy = wf(t) if wf else (1, 1)
        for a, b in prof: V.append(C[i] + u * a * sx + f * b * sy)
    F = []
    for i in range(n - 1):
        for j in range(m):
            a, b, c, d = i * m + j, (i + 1) * m + j, (i + 1) * m + (j + 1) % m, i * m + (j + 1) % m
            F += [[a, b, d], [b, c, d]]
    V = np.array(V); c0 = len(V); V = np.vstack([V, C[0], C[-1]])
    for j in range(m): F += [[c0, (j + 1) % m, j], [c0 + 1, (n - 1) * m + j, (n - 1) * m + (j + 1) % m]]
    return V, np.array(F)

def band(pts, w, th=1.6, facing=None, taper=(1, 1)):
    k = 10; prof = [(w / 2 * np.cos(a), th / 2 * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 2 * k, endpoint=False)]
    prof = [(np.sign(x) * min(abs(x), w / 2 - th / 2) + (th / 2) * np.cos(a) * 0, y) if False else (x, y) for (x, y), a in zip(prof, np.linspace(0, 2 * np.pi, 2 * k, endpoint=False))]
    # 둥근 모서리 사각형 단면
    prof = []
    for a in np.linspace(0, 2 * np.pi, 14, endpoint=False):
        ca, sa = np.cos(a), np.sin(a)
        prof.append((np.sign(ca) * (abs(ca) ** 0.45) * w / 2, np.sign(sa) * (abs(sa) ** 0.8) * th / 2))
    ends = lambda t: 0.55 + 0.45 * min(1, min(t, 1 - t) / 0.12)            # 양 끝이 살짝 좁아지며 뼈에 붙음
    return sweep(pts, prof, facing, lambda t: ((taper[0] + (taper[1] - taper[0]) * t) * ends(t), 0.6 + 0.4 * min(1, min(t, 1 - t) / 0.12)))

def hugband(pts, bones, w, th=1.6, off=None, taper=(1, 1), maxd=22, smooth=3):
    """뼈 표면을 따라 붙어 가는 띠: 경로 각 점을 가장 가까운 뼈 표면으로 옮겨 법선 방향으로 띄우고, 띠 면도 표면을 향하게"""
    BB = [B(n) if isinstance(n, str) else n for n in bones]
    U = np.vstack([b.cloud for b in BB]); UN = np.vstack([b.cloudN for b in BB]); T = cKDTree(U)
    off = th / 2 + 0.9 if off is None else off
    C = catmull(pts, 2.0); out = []; nn = []
    for c in C:
        d, j = T.query(c)
        if d < maxd: out.append(U[j] + UN[j] * off); nn.append(UN[j])
        else: out.append(c); nn.append(None)
    for i in range(len(nn)):
        if nn[i] is None:
            k = min((abs(k - i), k) for k in range(len(nn)) if nn[k] is not None)[1] if any(x is not None for x in nn) else None
            nn[i] = nn[k] if k is not None else np.array([0, 0, 1.])
    out = np.array(out); nn = np.array(nn)
    for _ in range(smooth):
        out[1:-1] = (out[:-2] + 2 * out[1:-1] + out[2:]) / 4; nn[1:-1] = (nn[:-2] + 2 * nn[1:-1] + nn[2:]) / 4
    out = out[::2] if len(out) > 6 else out; nn = nn[::2] if len(nn) > 6 else nn
    n = len(out)
    return band(list(out), w, th, facing=lambda p, t: nn[min(n - 1, int(round(t * (n - 1))))], taper=taper)

def loft(ca, axa, ra, ea, cb, axb, rb, eb, m=32, rows=9, bulge=3.0, arc=(0, 2 * np.pi)):
    """두 고리(관절 소켓 가장자리 ↔ 뼈 목) 사이를 잇는 관절주머니 소매"""
    def frame(ax, e):
        a = nrm(ax); e = nrm(np.asarray(e, float) - (np.asarray(e, float) @ a) * a); return a, e, np.cross(a, e)
    A = frame(axa, ea); Bf = frame(axb, eb)
    ra = (ra, ra) if np.isscalar(ra) else ra; rb = (rb, rb) if np.isscalar(rb) else rb
    ts = np.linspace(arc[0], arc[1], m, endpoint=(arc[1] - arc[0] < 6.28))
    V = []
    for r in range(rows):
        t = r / (rows - 1)
        for th in ts:
            pa = ca + A[1] * ra[0] * np.cos(th) + A[2] * ra[1] * np.sin(th)
            pb = cb + Bf[1] * rb[0] * np.cos(th) + Bf[2] * rb[1] * np.sin(th)
            cc = ca + (cb - ca) * t; p = pa + (pb - pa) * t
            V.append(p + nrm(p - cc) * bulge * np.sin(np.pi * t))
    V = np.array(V); F = []; closed = arc[1] - arc[0] >= 6.28; mm = len(ts)
    for r in range(rows - 1):
        for j in range(mm if closed else mm - 1):
            a, b, c, d = r * mm + j, r * mm + (j + 1) % mm, (r + 1) * mm + (j + 1) % mm, (r + 1) * mm + j
            F += [[a, b, d], [b, c, d]]
    # 얇은 두께(바깥 면 0.8mm)
    n = len(V); cen = V.mean(0)
    Vo = V + np.array([nrm(v - cen) for v in V]) * 0.8
    F = np.array(F)
    return np.vstack([V, Vo]), np.vstack([F, F[:, ::-1] + n])

def cord(pts, r, r1=None):
    prof = [(r * np.cos(a), r * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 9, endpoint=False)]
    r1 = r if r1 is None else r1
    return sweep(pts, prof, None, lambda t: (1 + (r1 / r - 1) * t,) * 2)

def ring(center, axis, R, r, arc=(0, 2 * np.pi), ex=None, flat=1.0):
    a = nrm(axis); e1 = nrm(np.cross(a, [0, 0, 1]) if abs(a[2]) < 0.9 else np.cross(a, [1, 0, 0])) if ex is None else nrm(np.asarray(ex) - (np.asarray(ex) @ a) * a); e2 = np.cross(a, e1)
    Rx, Ry = (R, R) if np.isscalar(R) else R
    pts = [np.asarray(center) + e1 * Rx * np.cos(t) + e2 * Ry * np.sin(t) for t in np.linspace(arc[0], arc[1], 40)]
    prof = [(r * np.cos(q), r * flat * np.sin(q)) for q in np.linspace(0, 2 * np.pi, 10, endpoint=False)]
    return sweep(pts, prof, lambda p, t: a)

def merge(*gs):
    V = []; F = []; o = 0
    for v, f in gs:
        if v is None: continue
        V.append(v); F.append(f + o); o += len(v)
    return np.vstack(V), np.vstack(F)

# ------------------------------------------------------------------ 랜드마크 헬퍼
def zr(b, lo, hi):
    """뼈 높이(z) 비율 구간 [lo,hi] (0=아래 끝, 1=위 끝)"""
    z = b.V[:, 2]; L = b.mx[2] - b.mn[2]; return (z >= b.mn[2] + lo * L) & (z <= b.mn[2] + hi * L)
def near(b, p, r): return np.linalg.norm(b.V - np.asarray(p), axis=1) < r
def surf(b, p):
    """p에서 가장 가까운 뼈 표면 점"""
    d, j = b.T.query(p); return b.cloud[j]

SIDES = [('left', 1, 'L', '왼쪽'), ('right', -1, 'R', '오른쪽')]

def side_parts(sd, sg, S, K):
    lat = np.array([sg, 0, 0.]); med = -lat; ant = np.array([0, -1, 0.]); post = -ant; up = np.array([0, 0, 1.]); dn = -up
    L = lambda en, ko, cat, fn, g: emit(f'{sd} {en}', f'{K} {ko}', cat, S, fn, *g)
    b = lambda n: B(f'{sd} {n}')
    fem, tib, fib, pat = b('femur'), b('tibia'), b('fibula'), b('patella')
    hip, hum, sca, cla, uln, rad = b('hip bone'), b('humerus'), b('scapula'), b('clavicle'), b('ulna'), b('radius')
    tal, cal = b('talus'), b('calcaneus'); nav = B(f'navicular bone of {sd} foot'); cub = b('cuboid bone')
    C = lambda en, ko, fn, g: L(en, ko, 'cartilage', fn, g) if g is not None else print('  !! no cartilage', en)
    G = lambda en, ko, fn, g: L(en, ko, 'ligament', fn, g)
    AC = '관절연골(유리연골): 뼈끝을 덮는 매끈한 연골로 마찰을 줄이고 충격을 흡수. 혈관이 없어 한번 닳으면 회복이 느림 — 퇴행성 관절염에서 닳는 부분'
    # ================= 무릎
    C('articular cartilage of femoral condyles', '넙다리뼈 관절연골(무릎·무릎뼈면)', AC + ' — 넙다리뼈 안쪽·가쪽 관절융기와 무릎뼈가 미끄러지는 고랑', merge(cartilage(fem, [f'{sd} tibia'], 13, 2.6, face=0.25, lv=2), cartilage(fem, [f'{sd} patella'], 13, 2.6, lv=2)))
    C('articular cartilage of tibial plateau', '정강뼈 위관절면 연골', AC + ' — 정강뼈 고원(위면). 반달연골이 그 위에 얹혀 있음', cartilage(tib, [f'{sd} femur'], 13, 2.2, face=0.3, lv=2))
    C('articular cartilage of patella', '무릎뼈 뒷면 연골', AC + ' — 몸에서 가장 두꺼운 연골(최대 5mm). 무릎앞통증(연골연화증)의 자리', cartilage(pat, [f'{sd} femur'], 13, 3.4, lv=2))
    # 반달연골: 정강뼈 고원 안쪽·가쪽 칸 각각의 PCA 타원 둘레를 따라 쐐기꼴
    top = zr(tib, 0.9, 1.0) & (tib.N[:, 2] > 0.55)
    Vt = tib.V[top]; cx = np.median(Vt[:, 0])
    for nm, ko, m, open_side, fn in [('medial meniscus', '안쪽 반달연골(내측 반월판)', (Vt[:, 0] - cx) * sg < -3, 'lat', 'C자 모양, 안쪽 곁인대에 붙어 덜 움직여서 더 잘 찢어짐(비틀림 손상). 무릎 하중의 약 절반을 나눠 받음'),
                                     ('lateral meniscus', '가쪽 반달연골(외측 반월판)', (Vt[:, 0] - cx) * sg > 3, 'med', '거의 O자 모양, 더 작고 잘 움직임. 오금근이 붙어 뒤로 당겨줌')]:
        W = Vt[m]; c = W.mean(0); X = W[:, :2] - c[:2]; ev, evec = np.linalg.eigh(np.cov(X.T)); r = 2.0 * np.sqrt(ev)
        e_ap = np.r_[evec[:, 1], 0]; e_ml = np.r_[evec[:, 0], 0]
        if e_ap[1] > 0: e_ap = -e_ap
        if (e_ml[0] * sg > 0) != (open_side == 'lat'): e_ml = -e_ml   # e_ml → 열린 쪽(정강뼈 가운데 융기 쪽)
        gap = 0.45 if open_side == 'lat' else 0.18
        ts = np.linspace(gap * np.pi, (2 - gap) * np.pi, 36)
        zc = W[:, 2].max() + 1.2
        pts = [np.r_[c[:2], zc] + e_ml * np.cos(t) * r[0] * 0.86 + e_ap * np.sin(t) * r[1] * 0.86 for t in ts]
        prof = [(-4.5, -2.4), (4.5, -2.4), (4.5, 2.6), (-4.5, -1.2)]      # 바깥(+u) 두껍고 안쪽 얇은 쐐기
        prof = [(x, y) for x, y in prof]
        Vm, Fm = sweep(pts, prof, lambda p, t: up)
        # 바깥쪽이 둘레 바깥을 향하도록: 중심에서 멀어지는 방향과 u 비교
        if np.mean([(Vm[i * 4 + 1] - Vm[i * 4]) @ (pts[i] - np.r_[c[:2], zc]) for i in range(0, len(pts), 5)]) < 0:
            prof = [(-x, y) for x, y in prof]; Vm, Fm = sweep(pts, prof, lambda p, t: up)
        L(nm, ko, 'cartilage', '반달연골(섬유연골): 넙다리뼈와 정강뼈 사이의 쐐기 모양 완충 연골. ' + fn, (Vm, Fm))
    # 무릎 인대 랜드마크
    dist = zr(fem, 0, 0.12)
    mEpi = fem.ext(dist & zr(fem, 0.04, 0.12), med); lEpi = fem.ext(dist & zr(fem, 0.04, 0.12), lat)
    fz = fem.mn[2]; fy = fem.V[dist][:, 1]
    mcl_t = tib.ext(zr(tib, 0.80, 0.86), med + 0.3 * ant)
    fh = fib.ext(zr(fib, 0.95, 1.0), lat + 0.4 * post)
    G('medial collateral ligament', '안쪽 곁인대(내측측부인대, MCL)', '넙다리뼈 안쪽 위관절융기 → 정강뼈 안쪽(관절 아래 6–8cm). 무릎이 안으로 꺾이는(외반) 힘을 막음. 안쪽 반달연골과 붙어 있어 함께 다치기 쉬움(불행 3징후)',
      hugband([mEpi, (mEpi + mcl_t) / 2 + med * 3, mcl_t], [fem, tib], 11, 2.0, taper=(1, 0.8), maxd=16))
    G('lateral collateral ligament', '가쪽 곁인대(외측측부인대, LCL)', '넙다리뼈 가쪽 위관절융기 → 종아리뼈 머리. 연필 굵기의 둥근 끈. 무릎이 밖으로 꺾이는(내반) 힘을 막음',
      cord([lEpi + lat * 1.5, (lEpi + fh) / 2 + lat * 4, fh + lat * 1.0], 2.4))
    # 십자인대
    notch_y = np.percentile(fy, 70); ctrx = fem.V[dist][:, 0].mean()
    acl_f = np.array([ctrx + sg * 7, notch_y, fz + 26]); pcl_f = np.array([ctrx - sg * 7, np.percentile(fy, 45), fz + 24])
    tp = Vt.mean(0); tymin, tymax = Vt[:, 1].min(), Vt[:, 1].max()
    acl_t = np.array([cx - sg * 1, tymin + 0.32 * (tymax - tymin), Vt[:, 2].max() - 1]); pcl_t = np.array([cx, tymax - 3, Vt[:, 2].max() - 9])
    G('anterior cruciate ligament', '앞십자인대(전방십자인대, ACL)', '정강뼈 앞 융기사이 → 넙다리뼈 가쪽 관절융기 안쪽면(뒤위). 정강뼈가 앞으로 밀리는 것과 회전을 막음. 점프 착지·급정지 비틀림에서 끊어지는 대표 인대',
      cord([acl_t, (acl_t + acl_f) / 2 + lat * 1.5, acl_f], 3.4, 2.6))
    G('posterior cruciate ligament', '뒤십자인대(후방십자인대, PCL)', '정강뼈 뒤 융기사이 → 넙다리뼈 안쪽 관절융기 안쪽면(앞). ACL보다 굵고 강함. 정강뼈가 뒤로 밀리는 것을 막음(계기판 손상)',
      cord([pcl_t, (pcl_t + pcl_f) / 2 + post * 3, pcl_f], 3.8, 3.0))
    pb = pat.ext(zr(pat, 0, 0.2), dn + 0.3 * ant); tt = tib.ext(zr(tib, 0.80, 0.9), ant)
    G('patellar ligament', '무릎인대(슬개건)', '무릎뼈 아래끝 → 정강뼈 거친면. 넙다리네갈래근 힘을 정강뼈로 전달(무릎반사를 두드리는 곳). 점프 많이 하면 무릎인대염(점퍼스 니)',
      band([pb + ant * 2, (pb + tt) / 2 + ant * 4.5, tt + ant * 1.5], 22, 4.2, facing=ant, taper=(1.05, 0.95)))
    for nm, ko, side in [('medial patellar retinaculum', '안쪽 무릎뼈지지띠', med), ('lateral patellar retinaculum', '가쪽 무릎뼈지지띠', lat)]:
        pe = pat.ext(zr(pat, 0.3, 0.7), side); ep = (mEpi if side is med else lEpi)
        G(nm, ko, '무릎뼈 옆에서 넙다리뼈 위관절융기·정강뼈로 가는 얇은 띠. 무릎뼈가 옆으로 빠지지 않게 잡음(안쪽은 MPFL 포함)', hugband([pe, (pe + ep) / 2 + side * 4 + ant * 4, ep], [pat, fem], 14, 1.0, maxd=18))
    # ================= 엉덩관절
    head = fem.V[zr(fem, 0.9, 1.0)]; hc = None
    # 넙다리뼈머리 중심: 위 끝의 안쪽 구형부 — 볼기뼈와 가까운 정점들로 구 맞춤
    dH, _ = hip.T.query(fem.V); hv = fem.V[(dH < 9) & zr(fem, 0.85, 1.0)]
    A_ = np.c_[2 * hv, np.ones(len(hv))]; bb = (hv ** 2).sum(1); sol = np.linalg.lstsq(A_, bb, rcond=None)[0]; hc = sol[:3]; hr = np.sqrt(sol[3] + hc @ hc)
    print(f'  {sd} femoral head center {hc.round(1)} r={hr:.1f}')
    C('articular cartilage of femoral head', '넙다리뼈머리 연골', AC + ' — 넙다리뼈머리 거의 전체(머리오목 제외)를 덮음', cartilage(fem, [f'{sd} hip bone'], 10, 2.4, face=0.0, extra=np.linalg.norm(fem.V - hc, axis=1) < hr + 2.5))
    C('articular cartilage of acetabulum', '절구 반달면 연골', AC + ' — 절구(골반 소켓)의 말굽 모양 반달면', cartilage(hip, [f'{sd} femur'], 9, 2.0, face=0.2))
    hipc = (hip.V[(np.linalg.norm(hip.V - hc, axis=1) < hr + 9)]); ax_ = nrm(hc - hipc.mean(0))   # 절구가 열린 방향
    L('acetabular labrum', '절구테두리(관절순)', 'cartilage', '절구 가장자리를 둘러싸는 섬유연골 고리. 소켓을 깊게 해 넙다리뼈머리를 잡아줌. 고관절 충돌증후군(FAI)에서 찢어짐', ring(hc + ax_ * hr * 0.32, ax_, hr * 0.98, 2.6, flat=1.6))
    asis = hip.ext(zr(hip, 0.7, 0.95), ant + 0.25 * lat)
    gt = fem.ext(zr(fem, 0.88, 1.0), lat + 0.2 * up); lt = fem.ext(zr(fem, 0.76, 0.86), med + 0.6 * post)
    mid = (gt + lt) / 2; nd = nrm(mid - hc); nl = 0.8 * np.linalg.norm(mid - hc)
    emit(f'{sd} capsule of hip joint', f'{K} 엉덩관절 주머니(관절낭)', 'ligament', S, '절구 가장자리에서 넙다리뼈 목(앞은 돌기사이선, 뒤는 목 중간)까지 감싸는 질긴 섬유주머니. 안쪽 윤활막이 관절액을 만듦. Y·두덩넙다리·궁둥넙다리인대가 이 주머니를 두껍게 보강한 부분',
         *loft(hc + ax_ * hr * 0.3, ax_, hr * 1.12, up, hc + nd * nl, nd, (hr * 1.0, hr * 0.85), up, bulge=4.0), op=0.42)
    aiis = hip.ext(near(hip, hc + up * 38, 26), ant)
    gt = fem.ext(zr(fem, 0.88, 1.0), lat + 0.2 * up); lt = fem.ext(zr(fem, 0.76, 0.86), med + 0.6 * post)
    itl_u = surf(fem, gt + ant * 15 + med * 8 + dn * 8); itl_l = surf(fem, lt + ant * 12 + lat * 6 + up * 4)
    neck_a = hc + (gt - hc) * 0.5 + ant * hr * 0.9
    G('iliofemoral ligament', '엉덩넙다리인대(Y인대)', '아래앞엉덩뼈가시 → 넙다리뼈 돌기사이선. 몸에서 가장 강한 인대(뒤집힌 Y자). 엉덩관절이 뒤로 젖혀지는 것을 막아 서 있을 때 근육 힘 없이 버티게 함',
      merge(hugband([aiis, (aiis + itl_u) / 2, itl_u], [hip, fem], 15, 3.0, off=5.5, maxd=30), hugband([aiis + med * 3, (aiis + itl_l) / 2, itl_l], [hip, fem], 15, 3.0, off=5.5, maxd=30)))
    pub = hip.ext(near(hip, hc + med * 40 + dn * 6, 22), ant + 0.3 * up)
    G('pubofemoral ligament', '두덩넙다리인대', '두덩뼈 위가지 → 넙다리뼈 목 아래. 엉덩관절이 지나치게 벌어지는(외전) 것을 막음',
      hugband([pub, hc + ant * (hr + 3) + med * 6 + dn * 14, surf(fem, lt + up * 14 + lat * 6)], [hip, fem], 12, 2.4, off=5, maxd=30))
    isch = hip.ext(near(hip, hc + post * 30 + dn * 10, 22), post + 0.3 * lat)
    G('ischiofemoral ligament', '궁둥넙다리인대', '절구 뒤 궁둥뼈 → 넙다리뼈 목 뒤를 나선형으로 감아 큰돌기 안쪽. 안쪽돌림을 막음',
      hugband([isch, hc + post * (hr + 3) + up * 4, surf(fem, gt + med * 8 + post * 6)], [hip, fem], 13, 2.4, off=5, maxd=30))
    G('ligament of head of femur', '넙다리뼈머리인대(원인대)', '절구오목 → 넙다리뼈머리 오목. 안에 작은 동맥이 있어 어린이 넙다리뼈머리 혈액 공급에 기여',
      cord([hc - ax_ * hr * 0.6 + dn * 6, hc - ax_ * hr * 0.15 + dn * 4], 2.2))
    # 샅고랑인대: 위앞엉덩뼈가시 → 두덩결절
    ptub = hip.ext(zr(hip, 0.2, 0.5) & (hip.V[:, 0] * sg > 14) & (hip.V[:, 0] * sg < 34), ant + 0.4 * up)
    G('inguinal ligament', '샅고랑인대(서혜인대)', '위앞엉덩뼈가시 → 두덩결절. 배바깥빗근 널힘줄의 아래 모서리. 그 밑으로 넙다리동정맥·신경이 지나가고 위로 샅굴(탈장 자리)이 있음',
      band([asis + ant * 1, (asis + ptub) / 2 + ant * 8 + dn * 10, ptub + ant * 1], 6, 2.2, facing=ant + up))
    # 엉치결절·엉치가시 인대
    sac = B('sacrum'); it = hip.ext(zr(hip, 0, 0.12), dn + 0.5 * post); isp = hip.ext(near(hip, hc + post * 40 + med * 28 + dn * 12, 24), med + post)
    sl = sac.ext(zr(sac, 0.05, 0.4), lat + 0.5 * post); psis = hip.ext(zr(hip, 0.6, 0.85), post + 0.2 * med)
    G('sacrotuberous ligament', '엉치결절인대', '뒤위엉덩뼈가시·엉치뼈 가쪽 → 궁둥뼈결절. 엉치뼈가 앞으로 숙여지는 것(끄덕임)을 막음. 넙다리두갈래근 긴갈래와 이어짐(근막 연결의 예)',
      band([psis + post * 2, sl + post * 4, (sl + it) / 2 + post * 6, it + post * 2], 16, 3.0, facing=post + 0.5 * lat, taper=(1.2, 0.7)))
    G('sacrospinous ligament', '엉치가시인대', '엉치뼈·꼬리뼈 가쪽 → 궁둥뼈가시. 큰·작은궁둥구멍을 나눔(궁둥신경·궁둥구멍근이 위 구멍을 지남)',
      band([sac.ext(zr(sac, 0.02, 0.2), lat) + ant * 2, isp + ant * 2], 12, 2.2, facing=post, taper=(1.3, 0.6)))
    G('posterior sacroiliac ligaments', '뒤엉치엉덩인대', '엉치엉덩관절 뒤를 덮는 강한 인대들. 엉치뼈를 골반에 매달아 체중을 다리로 전달(SI관절 통증의 원인 부위)',
      merge(*[hugband([surf(sac, sac.ext(zr(sac, f, f + 0.1), lat + 0.8 * post)), surf(hip, psis + dn * (f * 40))], [sac, hip], 10, 2.4, maxd=25) for f in (0.45, 0.6, 0.75)]))
    sia = sac.ext(zr(sac, 0.6, 0.85), lat + ant)
    G('anterior sacroiliac ligament', '앞엉치엉덩인대', '엉치엉덩관절 앞(골반 안쪽)을 덮는 얇은 인대', hugband([sia, surf(hip, sia + lat * 22 + up * 4)], [B('sacrum'), hip], 20, 1.2, maxd=20))
    l5 = B('fifth lumbar vertebra'); l5t = l5.ext(np.ones(len(l5.V), bool), lat + 0.2 * post)
    crest = hip.ext(zr(hip, 0.82, 0.95), post + 0.6 * med)
    G('iliolumbar ligament', '엉덩허리인대', 'L5 가로돌기 → 엉덩뼈능선 뒤. 허리뼈 맨 아래를 골반에 고정. 허리 아래 통증의 흔한 원인 부위',
      band([l5t, (l5t + crest) / 2 + up * 3, crest + ant * 2], 10, 3.0, facing=up + post))
    C('sacroiliac joint cartilage', '엉치엉덩관절 연골', '엉치뼈(유리연골)와 엉덩뼈(섬유연골) 귀모양면. 거의 움직이지 않지만 출산·체중 이동 때 미세하게 움직임',
      cartilage(hip, ['sacrum'], 8, 1.6, face=0.2))
    # ================= 어깨
    dS, _ = sca.T.query(hum.V); hv = hum.V[(dS < 14) & zr(hum, 0.85, 1.0)]
    A_ = np.c_[2 * hv, np.ones(len(hv))]; sol = np.linalg.lstsq(A_, (hv ** 2).sum(1), rcond=None)[0]; hh = sol[:3]; hhr = np.sqrt(max(1, sol[3] + hh @ hh))
    hhr = min(hhr, 26); print(f'  {sd} humeral head {hh.round(1)} r={hhr:.1f}')
    C('articular cartilage of humeral head', '위팔뼈머리 연골', AC + ' — 공 모양 위팔뼈머리. 오목위팔관절은 공에 비해 소켓이 작아 운동 범위가 가장 넓지만 불안정',
      cartilage(hum, [f'{sd} scapula'], 16, 2.0, face=0.0, extra=(np.linalg.norm(hum.V - hh, axis=1) < hhr + 2) & ((hum.V - hh) @ med > -2)))
    gl = cartilage(sca, [f'{sd} humerus'], 10, 1.8, face=0.25, mask=np.linalg.norm(sca.V - hh, axis=1) < hhr + 14)
    C('articular cartilage of glenoid', '접시오목(관절와) 연골', AC + ' — 어깨뼈의 얕은 접시 모양 관절면', gl)
    dG, _ = hum.T.query(sca.V); gv = sca.V[dG < 9]; gc = gv.mean(0); ev, evec = np.linalg.eigh(np.cov((gv - gc).T)); gn = evec[:, 0]
    if gn @ (hh - gc) < 0: gn = -gn
    gR = (2.1 * np.sqrt(ev[2]), 2.1 * np.sqrt(ev[1]))
    L('glenoid labrum', '접시오목테두리(관절와순)', 'cartilage', '접시오목 둘레의 섬유연골 고리. 소켓을 50% 더 깊게 함. 탈구 때 앞아래가 찢어짐(Bankart), 던지기 동작에서 위쪽이 찢어짐(SLAP)',
      ring(gc + gn * 2.5, gn, gR, 2.4, ex=evec[:, 2], flat=1.5))
    hd = nrm(hh - gc)
    emit(f'{sd} capsule of shoulder joint', f'{K} 어깨관절 주머니(관절낭)', 'ligament', S, '접시오목 가장자리 → 위팔뼈 해부목을 감싸는 느슨한 주머니(팔을 내리면 아래가 주름처럼 늘어짐 — 겨드랑 오목). 넓은 운동범위를 허용하는 대신 앞아래가 약해 탈구가 잘 됨. 오십견에서 두꺼워지고 오그라듦',
         *loft(gc + gn * 1.5, gn, (gR[0] * 1.12, gR[1] * 1.12), up, hh + hd * hhr * 0.3, hd, hhr * 0.98, up, bulge=4.5), op=0.42)
    cor = sca.ext(zr(sca, 0.6, 1.0), ant + 0.25 * lat)                 # 부리돌기 끝
    acr = sca.ext(zr(sca, 0.8, 1.0), lat + 0.3 * up)                   # 봉우리 끝
    cl_l = cla.ext(np.ones(len(cla.V), bool), lat)
    cl_m = cla.ext(np.ones(len(cla.V), bool), med)
    span = cl_l - cl_m
    conoid = surf(cla, cl_m + span * 0.78 + dn * 10 + post * 4); trap = surf(cla, cl_m + span * 0.88 + dn * 10)
    cbase = surf(sca, cor + med * 14 + post * 16 + up * 4)
    G('coracoclavicular ligament (conoid & trapezoid)', '부리빗장인대(원뿔·마름모인대)', '부리돌기 → 빗장뼈 아랫면. 빗장뼈를 아래로 붙잡아 어깨뼈를 매다는 주 인대. 봉우리빗장관절 3–5도 탈구에서 끊어짐',
      merge(band([cbase + up * 1, conoid + dn * 1], 9, 3.0, facing=ant, taper=(0.6, 1.2)), band([cbase + lat * 6 + up * 1, trap + dn * 1], 12, 2.6, facing=ant + lat)))
    G('coracoacromial ligament', '부리봉우리인대', '부리돌기 → 봉우리. 어깨 위 지붕(아치)을 이루어 위팔뼈머리가 위로 빠지는 것을 막음. 이 아래로 가시위근 힘줄이 지나며 끼면 어깨 충돌증후군',
      band([surf(sca, cor + post * 6 + up * 4) + up * 1, surf(sca, acr + ant * 8 + med * 4) + dn * 1], 18, 2.0, facing=up, taper=(1.3, 0.7)))
    ac = (cl_l + surf(sca, cl_l)) / 2
    G('acromioclavicular ligament', '봉우리빗장인대', '빗장뼈 가쪽 끝과 봉우리를 위에서 잇는 관절주머니 인대. 어깨 위로 넘어질 때 가장 먼저 다침',
      hugband([cl_l + med * 7, ac + up * 3, surf(sca, cl_l + lat * 10)], [cla, sca], 14, 2.0))
    gt_h = hum.ext(zr(hum, 0.9, 1.0), lat + ant)
    G('coracohumeral ligament', '부리위팔인대', '부리돌기 바닥 → 위팔뼈 큰·작은결절. 회전근개 사이(돌림근띠 틈)를 메움. 오십견(유착관절낭염)에서 두꺼워지고 짧아짐',
      hugband([surf(sca, cor + post * 10 + up * 2), gt_h], [sca, hum], 12, 2.2, off=5, maxd=25))
    rim = lambda ang: gc + (evec[:, 2] * np.cos(ang) * gR[0] + evec[:, 1] * np.sin(ang) * gR[1])
    neck = lambda ang: hh + nrm(rim(ang) - hh) * (hhr + 2) + nrm(gc - hh) * 0 - nrm(gc - hh) * hhr * 0.55
    ghl = [hugband([rim(a), (rim(a) + neck(a)) / 2 + nrm(rim(a) - gc) * 4, neck(a)], [sca, hum], 7, 1.6, off=4.5, maxd=25) for a in (1.9, 2.6, 3.3)]
    G('glenohumeral ligaments & capsule', '오목위팔인대(관절주머니)', '접시오목 앞 가장자리 → 위팔뼈 해부목. 위·중간·아래 오목위팔인대가 관절주머니 앞을 보강. 아래 인대가 앞탈구를 막는 핵심', merge(*ghl))
    sc = B('manubrium')
    G('sternoclavicular ligaments', '복장빗장인대', '빗장뼈 안쪽 끝 ↔ 복장뼈자루. 팔과 몸통을 잇는 유일한 뼈 관절을 지지(안에 관절원판)',
      merge(hugband([cl_m + ant * 3 + up * 4, surf(sc, cl_m + med * 12)], [cla, sc], 10, 2.0), hugband([cl_m + post * 3 + up * 2, surf(sc, cl_m + med * 12 + post * 6)], [cla, sc], 10, 2.0)))
    C('acromioclavicular & sternoclavicular joint cartilage', '봉우리빗장·복장빗장관절 연골', '빗장뼈 양 끝의 관절면(섬유연골 원판 포함)', merge(cartilage(cla, [f'{sd} scapula'], 9, 1.6), cartilage(cla, ['manubrium'], 10, 1.8)))
    # ================= 팔꿈치
    dh = zr(hum, 0, 0.1)
    me = hum.ext(dh, med); le = hum.ext(dh, lat)
    C('articular cartilage of elbow (humerus)', '위팔뼈 도르래·작은머리 연골', AC + ' — 위팔뼈 아래 끝의 도르래(자뼈와)·작은머리(노뼈와)', cartilage(hum, [f'{sd} ulna', f'{sd} radius'], 11, 1.8, face=0.15))
    C('articular cartilage of elbow (ulna & radius)', '자뼈 도르래패임·노뼈머리 연골', AC + ' — 자뼈 도르래패임과 노뼈머리 오목·둘레(노자관절)', merge(cartilage(uln, [f'{sd} humerus', f'{sd} radius'], 10, 1.8, face=0.15), cartilage(rad, [f'{sd} humerus', f'{sd} ulna'], 10, 1.6, face=0.1)))
    cor_u = uln.ext(zr(uln, 0.85, 0.95), ant + 0.4 * med); olec = uln.ext(zr(uln, 0.9, 1.0), post + 0.3 * med)
    G('ulnar collateral ligament of elbow', '팔꿈치 자쪽 곁인대(내측측부인대, UCL)', '위팔뼈 안쪽 위관절융기 → 자뼈 갈고리돌기(앞다발)·팔꿈치머리(뒷다발). 던지기 동작에서 반복 손상 — 토미존 수술로 재건하는 인대',
      merge(hugband([me, (me + cor_u) / 2 + med * 3, cor_u], [hum, uln], 7, 2.2), hugband([me + post * 2, (me + olec) / 2 + med * 3, olec], [hum, uln], 9, 1.6)))
    rt = zr(rad, 0.94, 1.0); rh = rad.V[rt]; rhc = rh.mean(0); rhr = np.median(np.linalg.norm((rh - rhc)[:, :2], axis=1)) + 1.4
    to_u = nrm((uln.ext(zr(uln, 0.8, 0.95), lat) - rhc) * np.array([1, 1, 0]))
    ang0 = np.arctan2(to_u[1], to_u[0])
    G('annular ligament of radius', '노뼈 둘레인대(윤상인대)', '자뼈 노패임 앞뒤에 붙어 노뼈머리를 고리처럼 감쌈 — 노뼈가 돌 수 있게(엎침·뒤침) 함. 아이 팔을 잡아당기면 노뼈머리가 빠짐(팔꿈치 당김증)',
      ring(rhc + dn * 2, up, rhr + 1.0, 1.0, arc=(ang0 + 0.6, ang0 + 2 * np.pi - 0.6), ex=[1, 0, 0], flat=4.0))
    G('radial collateral ligament of elbow', '팔꿈치 노쪽 곁인대(외측측부인대)', '위팔뼈 가쪽 위관절융기 → 둘레인대로 부채꼴로 퍼짐. 팔꿈치 가쪽 안정. 테니스엘보 근처',
      hugband([le, rhc + lat * (rhr + 2) + up * 4], [hum, rad], 8, 1.8, taper=(0.7, 1.4)))
    # ================= 손목·손
    us = uln.ext(zr(uln, 0, 0.04), dn); rs = rad.ext(zr(rad, 0, 0.06), lat + dn)
    sca_ = b('scaphoid'); tri = b('triquetral'); lun = b('lunate'); cap = b('capitate'); pis = b('pisiform')
    C('articular cartilage of wrist', '손목관절 연골(노뼈 끝·손배뼈·반달뼈)', AC + ' — 노손목관절. 자뼈 끝과 손목뼈 사이에는 세모섬유연골복합체(TFCC)가 있음',
      merge(cartilage(rad, [f'{sd} scaphoid', f'{sd} lunate'], 9, 1.4, face=0.2), cartilage(sca_, [f'{sd} radius'], 8, 1.2), cartilage(lun, [f'{sd} radius'], 9, 1.2)))
    G('collateral ligaments of wrist', '손목 곁인대(노쪽·자쪽)', '노뼈 붓돌기 → 손배뼈, 자뼈 붓돌기 → 세모뼈·콩알뼈. 손목이 옆으로 꺾이는 것을 제한',
      merge(hugband([rs, sca_.ext(np.ones(len(sca_.V), bool), lat)], [rad, sca_], 6, 2.0), hugband([us, tri.ext(np.ones(len(tri.V), bool), med)], [uln, tri], 6, 2.0)))
    pr = (rad.ext(zr(rad, 0, 0.05), ant)); G('palmar radiocarpal ligament', '손바닥쪽 노손목인대', '노뼈 앞 끝 → 반달뼈·알머리뼈(손바닥쪽). 손목을 지탱하는 가장 강한 손목 인대',
      merge(hugband([pr, lun.ext(np.ones(len(lun.V), bool), ant)], [rad, lun], 8, 1.8), hugband([pr + lat * 6, cap.ext(np.ones(len(cap.V), bool), ant)], [rad, sca_, cap], 8, 1.8)))
    dr = rad.ext(zr(rad, 0, 0.05), post); G('dorsal radiocarpal ligament', '손등쪽 노손목인대', '노뼈 뒤 끝 → 반달뼈·세모뼈(손등쪽)',
      hugband([dr, (dr + tri.ext(np.ones(len(tri.V), bool), post)) / 2 + post * 3, tri.ext(np.ones(len(tri.V), bool), post)], [rad, lun, tri], 8, 1.6))
    # 손가락 관절: 연골 + 곁인대
    fing = ['thumb', 'index finger', 'middle finger', 'ring finger', 'little finger']; ordn = ['first', 'second', 'third', 'fourth', 'fifth']
    fcart = []; fcol = []
    for i, f in enumerate(fing):
        chain = [f'{sd} {ordn[i]} metacarpal bone', f'proximal phalanx of {sd} {f}'] + ([f'middle phalanx of {sd} {f}'] if i > 0 else []) + [f'distal phalanx of {sd} {f}']
        chain = [c for c in chain if c in BY]
        for a, c in zip(chain, chain[1:]):
            A1, A2 = B(a), B(c)
            g1 = cartilage(A1, [c], 6, 0.9, face=0.2); g2 = cartilage(A2, [a], 6, 0.9, face=0.2)
            fcart += [g for g in (g1, g2) if g is not None]
            fcol.append(collat(A1, A2, palm=np.array([0, 1., 0])))
    C('articular cartilage of finger joints', '손가락 관절 연골(손허리손가락·손가락뼈사이)', AC + ' — 손가락 마디 관절면. 류마티스·퇴행성 관절염(헤베르덴 결절)에서 닳음', merge(*fcart))
    G('collateral ligaments of finger joints', '손가락 곁인대', '각 손가락 마디 양옆의 곁인대. 손가락이 옆으로 꺾이지 않게 함. 엄지 손허리손가락 관절 자쪽 곁인대 손상 = 스키어 엄지', merge(*fcol))
    # ================= 발목·발
    lm = fib.ext(zr(fib, 0, 0.03), dn); mm = tib.ext(zr(tib, 0, 0.05), dn + 0.5 * med)
    C('articular cartilage of ankle (tibia & fibula)', '정강뼈·종아리뼈 발목 관절면 연골', AC + ' — 정강뼈 아래면(천장)과 두 복사뼈의 안쪽 면', merge(cartilage(tib, [f'{sd} talus'], 9, 1.8, face=0.2), cartilage(fib, [f'{sd} talus'], 9, 1.4, face=0.2)))
    C('articular cartilage of talus', '목말뼈 연골(도르래·발꿈치·발배 관절면)', AC + ' — 목말뼈는 몸에서 근육이 붙지 않는 뼈로 표면의 60%가 연골', cartilage(tal, [f'{sd} tibia', f'{sd} fibula', f'{sd} calcaneus', f'navicular bone of {sd} foot'], 9, 1.6, face=0.15))
    C('articular cartilage of calcaneus & navicular', '발꿈치뼈·발배뼈 관절면 연골', AC + ' — 목말밑관절(발 안쪽·바깥 기울기)과 목말발배관절', merge(cartilage(cal, [f'{sd} talus', f'{sd} cuboid bone'], 8, 1.4, face=0.15), cartilage(nav, [f'{sd} talus'], 8, 1.4, face=0.15)))
    tneck = tal.ext(zr(tal, 0.3, 0.8), ant + lat)
    calL = cal.ext(zr(cal, 0.3, 0.7), lat); tpost = tal.ext(zr(tal, 0.1, 0.6), post + 0.5 * lat)
    G('anterior talofibular ligament', '앞목말종아리인대(ATFL)', '가쪽 복사뼈 앞 → 목말뼈 목. 발목을 안으로 접질릴 때(내번 염좌) 가장 먼저, 가장 흔히 다치는 인대',
      hugband([lm + ant * 4 + up * 8, tneck], [fib, tal], 9, 2.0))
    G('calcaneofibular ligament', '발꿈치종아리인대(CFL)', '가쪽 복사뼈 끝 → 발꿈치뼈 가쪽면(아래뒤로). 심한 발목 염좌에서 ATFL 다음으로 다침',
      cord([lm + lat * 0.5, (lm + calL) / 2 + lat * 3, calL + lat * 1 + post * 2], 2.6))
    G('posterior talofibular ligament', '뒤목말종아리인대(PTFL)', '가쪽 복사뼈 안쪽 오목 → 목말뼈 뒤돌기. 가장 강한 가쪽 발목 인대로 잘 끊어지지 않음',
      hugband([lm + post * 4 + up * 6, tpost], [fib, tal], 8, 2.6))
    navt = nav.ext(np.ones(len(nav.V), bool), med + 0.3 * dn); sust = cal.ext(zr(cal, 0.5, 0.95), med)
    tmp = tal.ext(zr(tal, 0.1, 0.6), med + post)
    G('deltoid ligament', '세모인대(삼각인대, 안쪽 곁인대)', '안쪽 복사뼈 → 발배뼈·목말뼈 목·발꿈치뼈 목말받침돌기·목말뼈 뒤로 부채꼴. 매우 강해 발목이 밖으로 꺾이면 인대보다 복사뼈가 먼저 부러지기도 함',
      merge(*[hugband([mm + up * 6, (mm + t) / 2 + med * 3, t], [tib, tal, cal, nav], 9, 2.0) for t in (navt, surf(tal, mm + ant * 22 + dn * 10), sust, tmp)]))
    G('spring ligament (plantar calcaneonavicular)', '용수철인대(발바닥 발꿈치발배인대)', '발꿈치뼈 목말받침돌기 → 발배뼈 바닥. 목말뼈 머리를 받쳐 안쪽 세로활(발바닥 아치)을 지탱. 늘어나면 평발',
      hugband([sust, navt + lat * 8], [cal, nav, tal], 11, 2.6))
    # 발바닥널힘줄: 발꿈치뼈 결절 → 다섯 발허리뼈 머리
    ct = cal.ext(zr(cal, 0, 0.3), dn + 0.6 * post)
    mts = [b(f'{o} metatarsal bone') for o in ordn]
    heads = [m.ext(np.ones(len(m.V), bool), ant + 0.4 * dn) for m in mts]
    pf = [band([ct + dn * 2.5, (ct * 0.45 + h * 0.55) + dn * (6 + 2 * (k == 0)), h + dn * 3 + post * 6], 9 - k * 0.6, 1.4, facing=dn) for k, h in enumerate(heads)]
    G('plantar aponeurosis', '발바닥널힘줄(족저근막)', '발꿈치뼈 결절에서 다섯 발가락 쪽으로 부채꼴로 퍼지는 두꺼운 근막. 발 아치를 활시위처럼 받침(윈드라스 기전). 아침 첫걸음 발뒤꿈치 통증 = 족저근막염', merge(*pf))
    tcart = []; tcol = []
    toes = ['big toe', 'second toe', 'third toe', 'fourth toe', 'little toe']
    for i, f in enumerate(toes):
        chain = [f'{sd} {ordn[i]} metatarsal bone', f'proximal phalanx of {sd} {f}'] + ([f'middle phalanx of {sd} {f}'] if i > 0 else []) + [f'distal phalanx of {sd} {f}']
        chain = [c for c in chain if c in BY]
        for a, c in zip(chain, chain[1:]):
            A1, A2 = B(a), B(c)
            tcart += [g for g in (cartilage(A1, [c], 6, 0.9, face=0.2), cartilage(A2, [a], 6, 0.9, face=0.2)) if g is not None]
            tcol.append(collat(A1, A2, palm=np.array([0, 0, 1.])))
    C('articular cartilage of toe joints', '발가락 관절 연골', AC + ' — 엄지발가락 첫 관절(무지강직·무지외반)에서 잘 닳음', merge(*tcart))
    G('collateral ligaments of toe joints', '발가락 곁인대', '각 발가락 마디 양옆의 곁인대', merge(*tcol))
    # 턱관절
    if sg:
        tmp_b = b('temporal bone'); man = B('mandible')
        cond = man.ext(man.V[:, 0] * sg > 30, up)
        C('temporomandibular joint cartilage & disc', '턱관절 연골·관절원판', '아래턱뼈 관절돌기와 관자뼈 사이의 섬유연골 원판. 입을 벌릴 때 앞으로 미끄러짐 — 딸깍 소리·턱관절 장애(TMD)의 자리',
          merge(cartilage(man, [f'{sd} temporal bone'], 9, 1.6, face=0.1), cord([cond + up * 3 + post * 4, cond + up * 4.5, cond + up * 3 + ant * 6], 3.2)))

def collat(A1, A2, palm):
    """두 마디뼈 사이 관절 양옆 곁인대(짧은 띠 2개)"""
    d1, j = A2.T.query(A1.V); p1 = A1.V[np.argsort(d1)[:12]].mean(0)
    d2, _ = A1.T.query(A2.V); p2 = A2.V[np.argsort(d2)[:12]].mean(0)
    jc = (p1 + p2) / 2; ax = nrm(A2.c - A1.c); s = nrm(np.cross(ax, palm))
    near1 = A1.V[np.linalg.norm(A1.V - jc, axis=1) < 14]
    w = np.abs((near1 - jc) @ s).max() if len(near1) else 5
    gs = []
    for sgn in (1, -1):
        a = jc - ax * 6 + s * sgn * (w + 0.4); c = jc + ax * 6 + s * sgn * (w * 0.85 + 0.4)
        gs.append(hugband([a, jc + s * sgn * (w + 0.9), c], [A1, A2], max(2.5, w * 0.7), 1.0, maxd=10))
    return merge(*gs)

def spine_parts():
    E = lambda en, ko, cat, fn, g: emit(en, ko, cat, '', fn, *g)
    ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth']
    V = ['atlas', 'axis'] + [f'{o} cervical vertebra' for o in ORD[2:7]] + [f'{o} thoracic vertebra' for o in ORD] + [f'{o} lumbar vertebra' for o in ORD[:5]]
    disks = [n for n in [f'intervertebral disk of {v}' for v in V[1:]] + ['intervertebral disk'] if n in BY]
    D = sorted([B(n) for n in disks], key=lambda b: -b.c[2])
    sac = B('sacrum'); ant = np.array([0, -1, 0.]); post = -ant
    front = [np.array([0, d.mn[1] + 1.0, d.c[2]]) for d in D]
    # 앞세로인대: 디스크 앞면 + 척추뼈몸통 앞(디스크 사이 중간점은 약간 뒤)
    pts = []
    for k, d in enumerate(D):
        pts.append(front[k])
        if k + 1 < len(D): pts.append((front[k] + front[k + 1]) / 2 + post * 1.2)
    sp = sac.ext(zr(sac, 0.85, 1.0), ant + 0.3 * np.array([0, 0, 1])); pts.append(sp + ant * 1)
    top = B('atlas').ext(np.abs(B('atlas').V[:, 0]) < 6, ant); pts = [top + ant * 1] + pts
    E('anterior longitudinal ligament', '앞세로인대', 'ligament', '척추뼈몸통·디스크 앞면을 따라 뒤통수뼈~엉치뼈까지 이어지는 넓은 띠. 허리가 뒤로 젖혀지는 것을 제한. 아래로 갈수록 넓어짐',
      band(pts, 12, 1.6, facing=ant, taper=(0.8, 2.0)))
    back = [np.array([0, d.mx[1] + 0.6, d.c[2]]) for d in D]
    E('posterior longitudinal ligament', '뒤세로인대', 'ligament', '척추관 앞벽(척추뼈몸통·디스크 뒷면)을 따라 이어짐. 디스크가 정가운데로 튀어나오는 것을 막아 대부분의 허리 디스크는 옆뒤쪽으로 탈출함. 허리에서 좁아짐',
      band(back, 9, 1.2, facing=post, taper=(1.1, 0.6)))
    # 가시끝인대·가시사이인대·황색인대
    sps = []; flav = []; inter = []
    VB = [B(n) for n in V[1:]]
    for k, vb in enumerate(VB):
        m = np.abs(vb.V[:, 0]) < 5
        tip = vb.V[m][np.argmax(vb.V[m][:, 1] - 0.15 * vb.V[m][:, 2])]
        sps.append(tip)
    sps = np.array(sps)
    E('supraspinous ligament', '가시끝인대(극상인대)', 'ligament', 'C7~엉치뼈 가시돌기 끝을 잇는 끈. 목에서는 목덜미인대로 이어짐. 허리를 앞으로 굽힐 때 늘어남',
      cord([p + post * 1.5 for p in sps[5:]], 1.6))
    for k in range(len(VB) - 1):
        a, c = VB[k], VB[k + 1]
        za, zc = a.mn[2], c.mx[2]
        # 가시사이: 두 가시돌기 사이 얇은 막
        pa, pc = sps[k], sps[k + 1]
        mid = lambda t: pa + (pc - pa) * t
        ya_ = a.mn[1] + 0.53 * (a.mx[1] - a.mn[1]) + 12; yc_ = c.mn[1] + 0.53 * (c.mx[1] - c.mn[1]) + 12
        qa = np.array([0, ya_, pa[2] + 0.35 * (a.c[2] - pa[2])]); qc = np.array([0, yc_, pc[2] + 0.35 * (c.c[2] - pc[2])])
        quad = [pa + np.array([0, -2, -3]), pc + np.array([0, -2, 3]), qc + np.array([0, 0, 3]), qa + np.array([0, 0, -3])]
        Vq = np.array([q + np.array([sx, 0, 0]) for sx in (1.0, -1.0) for q in quad]); Fq = np.array([[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 4, 5], [0, 5, 1], [1, 5, 6], [1, 6, 2], [2, 6, 7], [2, 7, 3], [3, 7, 4], [3, 4, 0]])
        inter.append((Vq, Fq))
        # 황색인대: 척추관 뒤벽 — 척추고리판 사이 (가운데에서 약간 양옆)
        ya = a.mn[1] + 0.53 * (a.mx[1] - a.mn[1]); yc = c.mn[1] + 0.53 * (c.mx[1] - c.mn[1])
        dz = abs(a.mn[2] - c.mx[2])
        for s in (1, -1):
            flav.append(band([np.array([s * 6, ya + 9, a.mn[2] + 6]), np.array([s * 6, yc + 9, c.mx[2] - 6])], 9, 2.4, facing=post))
    E('interspinous ligaments', '가시사이인대', 'ligament', '이웃한 가시돌기 사이를 채우는 얇은 막', merge(*inter))
    E('ligamenta flava', '황색인대', 'ligament', '이웃한 척추고리판을 잇는 노란 탄력 인대(엘라스틴 80%). 척추관 뒤벽. 나이 들면 두꺼워져 척추관 협착증의 원인', merge(*flav))
    occ = B('occipital bone'); eop = occ.ext(np.abs(occ.V[:, 0]) < 8, post + 0.2 * np.array([0, 0, -1]))
    c7 = sps[5]
    nuc_post = [eop + post * 2, (eop * 0.6 + c7 * 0.4) + post * 5, (eop * 0.25 + c7 * 0.75) + post * 4, c7 + post * 2]
    Vs = []; Fs = []
    edge = catmull(nuc_post, 3); inner = []
    for p in edge:
        k = np.argmin(np.abs(sps[:6, 2] - p[2])); z = p[2]
        # 깊은 가장자리: 같은 높이의 가시돌기 끝(또는 뒤통수뼈 가운데)
        if z > sps[0][2]: q = occ.ext((np.abs(occ.V[:, 0]) < 6) & (np.abs(occ.V[:, 2] - z) < 6), post) if ((np.abs(occ.V[:, 0]) < 6) & (np.abs(occ.V[:, 2] - z) < 6)).any() else p - post * 6
        else:
            i = np.searchsorted(-sps[:6, 2], -z); i = min(max(i, 1), 5); t = (sps[i - 1][2] - z) / max(1e-6, sps[i - 1][2] - sps[i][2]); q = sps[i - 1] + (sps[i] - sps[i - 1]) * t
        inner.append(q)
    inner = np.array(inner); n = len(edge)
    for side in (1.2, -1.2):
        Vs += [p + np.array([side, 0, 0]) for p in edge] + [q + np.array([side, 0, 0]) for q in inner]
    Vs = np.array(Vs)
    for o in (0, 2 * n):
        for i in range(n - 1):
            Fs += [[o + i, o + i + 1, o + n + i], [o + i + 1, o + n + i + 1, o + n + i]]
    for i in range(n - 1): Fs += [[i, 2 * n + i, i + 1], [i + 1, 2 * n + i, 2 * n + i + 1]]
    E('ligamentum nuchae', '목덜미인대(항인대)', 'ligament', '뒤통수뼈 바깥뒤통수융기 → C7 가시돌기까지 뻗은 세모꼴 막 인대. 머리 무게를 뒤에서 붙잡고 등세모근·널판근이 붙음', (Vs, np.array(Fs)))
    # 두덩결합
    C_ = lambda en, ko, fn, g: emit(en, ko, 'cartilage', '', fn, *g)
    C_('pubic symphysis disc', '두덩결합 원판(치골결합)', '좌우 두덩뼈 사이 섬유연골 원판. 임신 말기 호르몬으로 느슨해짐. 축구·달리기 선수의 두덩뼈 통증 자리',
       merge(cartilage(B('left hip bone'), ['right hip bone'], 9, 2.4, face=0.1), cartilage(B('right hip bone'), ['left hip bone'], 9, 2.4, face=0.1)))
    C_('facet joint cartilage', '척추 후관절(돌기사이관절) 연골', '위아래 척추뼈 관절돌기 사이의 작은 관절면 연골. 척추가 비틀리고 굽는 방향을 정함. 퇴행 시 후관절 증후군(허리 통증)',
       merge(*[g for g in [cartilage(VB[k], [V[1:][k + 1], V[1:][k - 1]], 6, 1.0, face=0.35, mask=(VB[k].V[:, 1] > VB[k].mn[1] + 0.62 * (VB[k].mx[1] - VB[k].mn[1])) & (np.abs(VB[k].V[:, 0]) > 7) & (VB[k].V[:, 1] < VB[k].mn[1] + 0.85 * (VB[k].mx[1] - VB[k].mn[1])), lv=0) for k in range(2, len(VB) - 1)] if g is not None]))

for sd, sg, S, K in SIDES:
    print(sd); side_parts(sd, sg, S, K)
spine_parts()

# ------------------------------------------------------------------ 저장
blob = bytearray(); new = []
for i, (en, ko, cat, side, fn, V, F) in enumerate(OUT):
    mn = V.min(0); mx = V.max(0); ext = np.where(mx - mn > 1e-6, mx - mn, 1)
    q = np.clip(np.round((V - mn) / ext * 65535 - 32768), -32768, 32767).astype('<i2')
    while len(blob) % 4: blob += b'\0'
    vo = len(blob); blob += q.tobytes()
    while len(blob) % 4: blob += b'\0'
    w = 1 if len(V) > 65535 else 0
    io = len(blob); blob += F.astype('<u4' if w else '<u2').ravel().tobytes()
    new.append({'id': f'JT{i:03d}', 'fma': '', 'en': en, 'cat': cat, 'side': side, 'mn': [round(float(x), 2) for x in mn], 'mx': [round(float(x), 2) for x in mx],
                'vo': vo, 'vn': int(len(V)), 'io': io, 'inn': int(F.size), 'w': w, 'pk': 'joint', 'ko': ko, 'fn': fn, **({'op': OPS[i]} if i in OPS else {})})
open(ROOT + 'data/joint.bin', 'wb').write(bytes(blob))
json.dump(P + new, open(ROOT + 'data/parts.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(new), 'parts', len(blob) // 1024, 'KB')
for n in new: print(' ', n['cat'][:4], n['side'], n['vn'], n['en'])
