// BodyParts3D에 없는 근육을 기시·정지(부착 부위) 기준으로 생성하는 도식 모듈.
import * as THREE from 'three';
import { FACE } from './face_surface.js';

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export function buildExtraMuscles({ get, ctr, push, merge }) {
  const safe = (label, fn) => { try { fn(); } catch (e) { console.warn('muscle skipped:', label, e.message); } };
  const KO = { left: '왼쪽', right: '오른쪽' };
  const add = (a, ...ds) => { const r = a.slice(); for (const d of ds) for (let i = 0; i < 3; i++) r[i] += d[i]; return r; };
  const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  // ----- 곡선을 따라 타원 단면을 훑어 만드는 근육 형상
  // opts: w(폭) th(두께) prof('fus' 방추형 | 'flat' 띠) closed out(바깥 방향 함수) bow(바깥으로 휘는 정도)
  function sweep(pts, o = {}) {
    const { w = 14, th = 8, prof = 'fus', closed = false, seg = 14, n = 28 } = o;
    let P = pts.map(V);
    if (o.bow && P.length === 2) { const m = P[0].clone().lerp(P[1], .5); const d = (o.out ? V(o.out(m.toArray())) : new THREE.Vector3(0, -1, 0)); m.addScaledVector(d, o.bow); P = [P[0], m, P[1]]; }
    const curve = new THREE.CatmullRomCurve3(P, closed, 'centripetal');
    const pos = [], idx = [], fibA = [], endA = [];
    const rings = closed ? n : n + 1;
    const up = new THREE.Vector3();
    for (let i = 0; i < rings; i++) {
      const t = closed ? i / n : i / n;
      const c = curve.getPointAt(t % 1), T = curve.getTangentAt(t % 1).normalize();
      const out = o.out ? V(o.out(c.toArray())) : new THREE.Vector3(0, -1, 0);
      // 두께 방향 = 바깥 방향에서 접선 성분을 뺀 것, 폭 방향 = 접선 × 두께방향
      const Tn = out.clone().addScaledVector(T, -out.dot(T)); if (Tn.lengthSq() < 1e-6) Tn.set(0, 0, 1); Tn.normalize();
      const Wd = new THREE.Vector3().crossVectors(T, Tn).normalize();
      let s = 1;
      if (prof === 'fus') s = 0.28 + 0.72 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.65);
      else if (prof === 'flat') s = closed ? 1 : 0.55 + 0.45 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.4);
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        const q = c.clone().addScaledVector(Wd, Math.cos(a) * w / 2 * s).addScaledVector(Tn, Math.sin(a) * th / 2 * s);
        pos.push(q.x, q.y, q.z); fibA.push(T.x, T.y, T.z); endA.push(closed || o.tend === false ? 0 : Math.abs(2 * t - 1));
      }
    }
    for (let i = 0; i < (closed ? rings : rings - 1); i++) for (let j = 0; j < seg; j++) {
      const i2 = (i + 1) % rings, j2 = (j + 1) % seg;
      const a = i * seg + j, b = i2 * seg + j, c = i2 * seg + j2, d = i * seg + j2;
      idx.push(a, b, d, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('aFib', new THREE.BufferAttribute(new Float32Array(fibA), 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(new Float32Array(endA), 1));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
    // 표면에 붙는 두께 있는 판(닫힌 껍질)
    function shell(fn, nu = 10, nv = 10, tendU = false) {
      const pos = [], F = (nu + 1) * (nv + 1);
      const fr = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const r = fn(i / nu, j / nv); fr.push(r); }
      for (const r of fr) pos.push(r[0], r[1], r[2]);
      for (const r of fr) pos.push(r[3], r[4], r[5]);
      const id = (i, j) => j * (nu + 1) + i, idx = [];
      const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { quad(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)); quad(F + id(i, j + 1), F + id(i + 1, j + 1), F + id(i + 1, j), F + id(i, j)); }
      const side = (p, q) => quad(q, p, F + p, F + q);
      for (let i = 0; i < nu; i++) { side(id(i, 0), id(i + 1, 0)); side(id(i + 1, nv), id(i, nv)); }
      for (let j = 0; j < nv; j++) { side(id(nu, j), id(nu, j + 1)); side(id(0, j + 1), id(0, j)); }
      let vol = 0; for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3; vol += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]); }
      if (vol < 0) for (let t = 0; t < idx.length; t += 3) { const x = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = x; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals();
      const fib = new Float32Array(F * 6), end = new Float32Array(F * 2);
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const a0 = fr[Math.max(0, j - 1) * (nu + 1) + i], a1 = fr[Math.min(nv, j + 1) * (nu + 1) + i];
        let dx = a1[0] - a0[0], dy = a1[1] - a0[1], dz = a1[2] - a0[2]; const l = Math.hypot(dx, dy, dz) || 1;
        const k = j * (nu + 1) + i, e = tendU ? Math.abs(2 * i / nu - 1) : Math.abs(2 * j / nv - 1);
        for (const base of [0, F]) { fib.set([dx / l, dy / l, dz / l], (base + k) * 3); end[base + k] = e; }
      }
      g.setAttribute('aFib', new THREE.BufferAttribute(fib, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
      return g;
    }

  const mkMerge = (gs) => { for (const g of gs) { if (!g.index) throw new Error('no index'); } return merge(gs); };
  const emit = (key, en, ko, fn, tier, geo, sd) => push(`M_${key}${sd ? '_' + sd : ''}`, sd ? `${sd} ${en}` : en, sd ? `${KO[sd]} ${ko}` : ko, 'muscle', fn, geo, sd || '', { tier });
  const norm2 = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l, 0]; };

  // ============================================ 몸통 기준점
  const ctrunk = {};
  safe('trunk landmarks', () => {
    const eo = get('left external oblique'), r12 = get('left twelfth rib');
    ctrunk.front = eo.mn[1] + 6; ctrunk.back = r12.mx[1] + 10; ctrunk.cy = (ctrunk.front + ctrunk.back) / 2; ctrunk.b = (ctrunk.back - ctrunk.front) / 2;
    ctrunk.zb = eo.mn[2]; ctrunk.zt = eo.mx[2]; ctrunk.dz = ctrunk.zt - ctrunk.zb;
  });
  const radial = (c) => norm2(c[0], c[1] - (ctrunk.cy ?? -120));
  const aAt = (z) => { // 높이별 몸통 반폭(허리는 좁고 골반·가슴은 넓음)
    const t = (z - ctrunk.zb) / ctrunk.dz;
    return 118 + 22 * Math.cos(Math.min(1, Math.max(0, t)) * Math.PI * 2 - Math.PI * 0.35) * 0.9 - 18 * Math.sin(Math.PI * t);
  };
  const ell = (z, th, k, sg) => [sg * aAt(z) * k * Math.cos(th), ctrunk.cy + ctrunk.b * k * Math.sin(th), z];

  for (const sd of ['left', 'right']) {
    const sg = sd === 'left' ? 1 : -1;
    const X = (v) => sg * v;
    const L = (n) => get(`${sd} ${n}`);
    const E = (key, en, ko, fn, tier, geo) => emit(key, en, ko, fn, tier, geo, sd);

    // ---------- 배곧은근
    safe('rectus abdominis', () => {
      const hip = L('hip bone'), st = get('body of sternum');
      const zp = hip.mn[2] + 0.30 * (hip.mx[2] - hip.mn[2]), zt = st.mn[2] + 10, H = zt - zp;
      const sm = (t) => t * t * (3 - 2 * t);
      // 높이(t:0~1)별 앞면 y — 아랫배는 몸통 앞면, 윗부분은 가슴우리 앞면으로 이어짐
      const yFront = (t) => ctrunk.front + (st.mn[1] - ctrunk.front) * sm(Math.max(0, (t - 0.45) / 0.55)) - 1;
      const ySurf = (x, t) => { const a = aAt(zp + t * H) * 0.95; const r = Math.min(0.97, Math.abs(x) / a); return yFront(t) + ctrunk.b * (1 - Math.sqrt(1 - r * r)); };
      // 힘줄끝(건획)으로 나뉜 마디: 아래 긴 마디 1개 + 위 3개 → "식스팩" 모양
      const cuts = [0, 0.40, 0.60, 0.79, 1];
      const inner = (t) => 5 + 5 * t, outer = (t) => inner(t) + 26 + 52 * Math.pow(t, 1.15);
      const gs = [];
      for (let k = 0; k < 4; k++) {
        const t0 = cuts[k] + (k ? 0.012 : 0), t1 = cuts[k + 1] - (k < 3 ? 0.012 : 0);
        const NV = 10, SEG = 16, pos = [], idx = [];
        for (let i = 0; i <= NV; i++) {
          const v = i / NV, t = t0 + (t1 - t0) * v, z = zp + t * H;
          const xin = inner(t), xo = outer(t), xc = (xin + xo) / 2;
          const wsc = (0.80 + 0.20 * Math.pow(Math.sin(Math.PI * v), 0.5)) * (0.5 + 0.5 * sm(Math.min(1, t / 0.18)));
          const hw = (xo - xin) / 2 * wsc;
          const belly = 0.42 + 0.58 * Math.pow(Math.sin(Math.PI * v), 0.55); // 마디 가운데가 볼록
          const thk = (k === 0 ? 9 : 12) * belly;
          for (let j = 0; j < SEG; j++) {
            const a = (j / SEG) * Math.PI * 2, x = xc + Math.cos(a) * hw * (0.82 + 0.18 * belly);
            const ys = ySurf(x, t), s = Math.sin(a);
            pos.push(X(x), s > 0 ? ys - thk * s * (1 - 0.35 * Math.abs(Math.cos(a)) ** 3) : ys - 3 * s, z);
          }
        }
        for (let i = 0; i < NV; i++) for (let j = 0; j < SEG; j++) {
          const j2 = (j + 1) % SEG, a = i * SEG + j, b = (i + 1) * SEG + j, c = (i + 1) * SEG + j2, d = i * SEG + j2;
          if (sg > 0) idx.push(a, b, d, b, c, d); else idx.push(a, d, b, b, d, c);
        }
        for (const [ring, up] of [[0, 0], [NV, 1]]) { // 끝 마개
          const cIdx = pos.length / 3; let sx = 0, sy = 0, sz = 0;
          for (let j = 0; j < SEG; j++) { sx += pos[(ring * SEG + j) * 3]; sy += pos[(ring * SEG + j) * 3 + 1]; sz += pos[(ring * SEG + j) * 3 + 2]; }
          pos.push(sx / SEG, sy / SEG, sz / SEG);
          for (let j = 0; j < SEG; j++) { const p = ring * SEG + j, q = ring * SEG + (j + 1) % SEG; if ((up ? 1 : 0) ^ (sg > 0 ? 0 : 1)) idx.push(p, q, cIdx); else idx.push(q, p, cIdx); }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
        g.setIndex(idx); g.computeVertexNormals(); gs.push(g);
      }
      E('rectus_abdominis', 'rectus abdominis', '배곧은근(복직근)', '몸통을 앞으로 굽히고(윗몸일으키기) 복압을 유지하는 "식스팩" 근육. 두덩뼈에서 시작해 갈비연골·칼돌기에 붙고, 힘줄끝(건획)이 가로로 나눔', 1, mkMerge(gs));
    });
    // ---------- 배속빗근 / 배가로근 (타원 띠의 부채꼴)
    safe('internal oblique', () => {
      const gs = [];
      for (let k = 0; k < 7; k++) {
        const f = k / 6, z0 = ctrunk.zb + (0.12 + 0.42 * f) * ctrunk.dz, rise = (0.26 - 0.1 * f) * ctrunk.dz;
        const pts = []; const N = 9;
        for (let i = 0; i <= N; i++) { const u = i / N, th = (50 - u * 122) * Math.PI / 180; pts.push(ell(z0 + rise * u, th, 0.93, sg)); }
        gs.push(sweep(pts, { w: 24, th: 4, prof: 'flat', out: radial }));
      }
      E('internal_oblique', 'internal oblique', '배속빗근(내복사근)', '몸통을 돌리고 옆으로 굽히며 복압을 높임(배바깥빗근 아래층, 섬유가 반대 방향으로 비스듬히 주행)', 2, mkMerge(gs));
    });
    safe('transversus abdominis', () => {
      const gs = [];
      for (let k = 0; k < 6; k++) {
        const z = ctrunk.zb + (0.2 + 0.7 * k / 5) * ctrunk.dz; const pts = [];
        for (let i = 0; i <= 9; i++) { const th = (52 - i / 9 * 126) * Math.PI / 180; pts.push(ell(z, th, 0.86, sg)); }
        gs.push(sweep(pts, { w: 28, th: 3.5, prof: 'flat', out: radial }));
      }
      E('transversus_abdominis', 'transversus abdominis', '배가로근(복횡근)', '배를 가로로 감싸 조이는 가장 깊은 복근. 복압을 높이고 내장을 지지하며 허리를 안정시킴(코르셋 근육)', 3, mkMerge(gs));
    });
    // ---------- 넓은등근
    safe('latissimus dorsi', () => {
      const H = L('humerus').ax, hip = L('hip bone');
      const ins = add(H[0], [0, -12, 0], [-sg * 10, 0, 0], [0, 0, -34]);
      const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      const hx = (f) => sg > 0 ? hip.mn[0] + f * (hip.mx[0] - hip.mn[0]) : hip.mx[0] - f * (hip.mx[0] - hip.mn[0]);
      const spn = (n) => { const g = get(n); return [X(7), g.mx[1] + 3, (g.mn[2] + g.mx[2]) / 2]; };   // 가시돌기 끝(등허리근막)
      const rib = (n) => { const g = L(n), z = (g.mn[2] + g.mx[2]) / 2; return ell(z, 40 * Math.PI / 180, 1.0, sg); };            // 아래 갈비뼈 뒤가쪽
      // 시작점 곡선: 가슴등뼈 7번 → 허리뼈 5번(척추선) → 엉덩뼈능선 → 아래 갈비뼈(뒤가쪽 톱니)
      const O = [spn('seventh thoracic vertebra'), spn('ninth thoracic vertebra'), spn('eleventh thoracic vertebra'), spn('first lumbar vertebra'), spn('third lumbar vertebra'), spn('fifth lumbar vertebra'),
        [hx(0.28), hip.mx[1] - 6, hip.mx[2] - 6], [hx(0.55), hip.mn[1] + 0.82 * (hip.mx[1] - hip.mn[1]), hip.mx[2] - 4], [hx(0.8), hip.mn[1] + 0.55 * (hip.mx[1] - hip.mn[1]), hip.mx[2] - 8],
        rib('twelfth rib'), rib('eleventh rib'), rib('tenth rib')];
      const oc = new THREE.CatmullRomCurve3(O.map(V), false, 'centripetal');
      const proj = (c) => { // 몸통 타원 표면으로 투영(등·옆구리에 밀착)
        const dx = c[0], dy = c[1] - ctrunk.cy, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
        const A = aAt(c[2]) * 1.02, B = ctrunk.b * 1.02, r = 1 / Math.sqrt((ux / A) ** 2 + (uy / B) ** 2);
        return [ux * r, ctrunk.cy + uy * r, c[2], ux, uy];
      };
      const geo = shell((u, v) => {
        const o = oc.getPointAt(u).toArray();
        const ii = [ins[0], ins[1] + (u - 0.5) * 4, ins[2] + (0.5 - u) * 22]; // 힘줄이 위팔뼈 고랑에 납작하게 붙음
        const ch = [o[0] + (ii[0] - o[0]) * v, o[1] + (ii[1] - o[1]) * v, o[2] + (ii[2] - o[2]) * v];
        const pj = proj(ch), w = sm(0.5, 0.92, v);
        const px = pj[0] + (ch[0] - pj[0]) * w, py = pj[1] + (ch[1] - pj[1]) * w, pz = ch[2];
        const d = norm2(px, py - ctrunk.cy);
        // 두께: 시작부는 얇은 힘줄막(등허리근막), 가운데 근복은 두껍고, 위팔 쪽은 다시 납작한 힘줄
        const th = 6.5 * (0.22 + 0.78 * sm(0.04, 0.45, v) * (1 - 0.7 * sm(0.78, 1, v))) * (0.55 + 0.45 * Math.pow(Math.sin(Math.PI * Math.min(0.999, Math.max(0.001, u))), 0.4));
        return [px + d[0] * th, py + d[1] * th, pz, px - d[0] * 0.5, py - d[1] * 0.5, pz];
      }, 28, 26, false);
      // 시작부(등허리근막)와 위팔 힘줄은 희게
      E('latissimus_dorsi', 'latissimus dorsi', '넓은등근(광배근)', '팔을 뒤·아래로 당기고 안쪽으로 돌리는 등에서 가장 넓은 근육(턱걸이·노 젓기). 등허리근막·엉덩뼈능선·아래 갈비뼈에서 시작해 어깨뼈 아래각을 덮고 위팔뼈 앞쪽 고랑에 붙음', 1, geo);
    });
    // ---------- 허리네모근(요방형근)
    safe('quadratus lumborum', () => {
      const hip = L('hip bone'), r12 = L('twelfth rib'), l3 = ctr('third lumbar vertebra'), l4 = ctr('fourth lumbar vertebra');
      const pts = [[X(56), l4[1] + 14, hip.mx[2] - 12], [X(42), l3[1] + 16, (hip.mx[2] + r12.mx[2]) / 2 - 4], [X(36), r12.mx[1] - 12, r12.mx[2] - 6]];
      E('quadratus_lumborum', 'quadratus lumborum', '허리네모근(요방형근)', '12번째 갈비뼈를 고정하고 허리를 옆으로 굽히며 척추를 안정시킴. 만성 요통의 흔한 원인이 되는 허리 깊은 곳의 근육', 3, sweep(pts, { w: 26, th: 10, prof: 'fus', out: () => [0, 1, 0] }));
    });
    // ---------- 뭇갈래근(다열근)
    safe('multifidus', () => {
      const lev = ['axis', 'third cervical vertebra', 'fourth cervical vertebra', 'fifth cervical vertebra', 'sixth cervical vertebra', 'seventh cervical vertebra',
        ...['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'].map(o => `${o} thoracic vertebra`),
        ...['first', 'second', 'third', 'fourth', 'fifth'].map(o => `${o} lumbar vertebra`)];
      const sacr = get('sacrum');
      // 척추뼈 뒤쪽 면(가시돌기 뿌리·층판) 가까이에 붙여 깊은 층에 놓음(표층·중간층 근육 아래)
      const spin = (n) => { const g = get(n); return [X(7), g.mx[1] - 17, (g.mn[2] + g.mx[2]) / 2]; };
      const trans = (n) => { const g = get(n); return [X(20), g.mx[1] - 27, (g.mn[2] + g.mx[2]) / 2]; };
      const S = [X(18), get('fifth lumbar vertebra').mx[1] - 22, sacr.mx[2] - 24];
      const gs = [];
      for (let i = 0; i < lev.length - 1; i++) {
        const a = spin(lev[i]); const b = i + 2 < lev.length ? trans(lev[i + 2]) : S;
        gs.push(sweep([a, lerp(a, b, .5).map((v, k) => k === 1 ? v + 3 : v), b], { w: 10, th: 9, prof: 'fus', out: () => [0, 1, 0] }));
      }
      E('multifidus', 'multifidus', '뭇갈래근(다열근)', '척추 마디마디를 안정시키고 미세하게 회전·폄시키는 깊은 등 근육. 허리 안정성(코어)의 핵심', 3, mkMerge(gs));
    });

    // ============================================ 머리·얼굴
    safe('face muscles', () => {
      const mdb = get('mandible'), occ = get('occipital bone');
      // 얼굴 표면 높이지도(뼈·연골·눈·치아 정점에서 계산)에서 근육을 표면 위에 얹는다.
      const bil = (arr, w, h, gx, gy) => { gx = Math.min(w - 1.001, Math.max(0, gx)); gy = Math.min(h - 1.001, Math.max(0, gy)); const i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j; const a = arr[j * w + i], b = arr[j * w + i + 1], c = arr[(j + 1) * w + i], d = arr[(j + 1) * w + i + 1]; return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy; };
      const FY = (x, z) => bil(FACE.y, FACE.nx, FACE.nz, (Math.abs(x) - FACE.x0) / FACE.dx, (z - FACE.z0) / FACE.dz);   // 앞면 y
      const LX = (y, z) => bil(FACE.lat, FACE.ny, FACE.nz, (y - FACE.y0) / FACE.dy, (z - FACE.z0) / FACE.dz);          // 옆면 x(왼쪽 기준)
      const TZ = (x, y) => bil(FACE.top, FACE.tnx, FACE.tny, Math.abs(x) / 4, (y - FACE.ty0) / 4);   // 머리 윗면 z
      const sf = (x, z, off = 3) => [X(x), FY(x, z) - off, z];           // 앞면 위 점
      const lt = (y, z, off = 3) => [X(LX(y, z) + off), y, z];           // 옆면 위 점
      const front = () => [0, -1, 0], lateral = () => [sg, 0, 0];
      const bump = (u, v, floor = 0.4) => floor + (1 - floor) * Math.pow(Math.sin(Math.PI * u) * Math.sin(Math.PI * v), 0.5);
      // 앞면 판: (x범위 함수, z범위) / 옆면 판: (y범위 함수, z범위)
      const fpatch = (xa, xb, z0, z1, T, off = 1.5) => shell((u, v) => { const z = z0 + (z1 - z0) * v, x = xa(v) + (xb(v) - xa(v)) * u, y = FY(x, z) - off, th = T * bump(u, v); return [X(x), y - th, z, X(x), y + 0.5, z]; });
      const lpatch = (ya, yb, z0, z1, T, off = 1.5) => shell((u, v) => { const z = z0 + (z1 - z0) * v, y = ya(v) + (yb(v) - ya(v)) * u, x = LX(y, z) + off, th = T * bump(u, v); return [X(x + th), y, z, X(x - 0.5), y, z]; });
      const ln = (a, b, t) => a + (b - a) * t;
      const MZ = 1465, K = sf(26, MZ, 4);               // 입꼬리(모디올러스): 여러 근육이 모이는 점
      const mz = (x, z, o) => sf(x, z, o);

      // ---- 눈둘레근: 눈확(안와) 테두리를 감싸는 고리, 안쪽은 코쪽 인대에 붙음
      const OC = [31, 1518], ring = [], lid = [];
      for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2; ring.push(sf(OC[0] + 23 * Math.cos(a), OC[1] + 20.5 * Math.sin(a), 2.2)); lid.push(sf(OC[0] + 13 * Math.cos(a), OC[1] + 6.5 * Math.sin(a), 1.2)); }
      E('orbicularis_oculi', 'orbicularis oculi', '눈둘레근(안륜근)', '눈을 감고 깜박이게 함. 눈확 테두리를 두르는 넓은 고리(눈확부)와 눈꺼풀 속의 얇은 고리(눈꺼풀부)로 이루어짐. 안면신경마비 때 눈이 감기지 않음', 1, mkMerge([sweep(ring, { w: 17, th: 3.2, prof: 'flat', closed: true, seg: 10, n: 40, out: front }), sweep(lid, { w: 8, th: 2.6, prof: 'flat', closed: true, seg: 8, n: 32, out: front })]));
      // ---- 이마근: 눈썹 피부에서 시작해 이마를 덮고 위로 머리 힘줄막으로 이어짐
      E('frontalis', 'frontalis', '이마근(전두근)', '눈썹을 올리고 이마에 가로 주름을 만듦(놀란 표정)', 1, fpatch(() => 1.2, (v) => 36 + 22 * Math.sin(Math.min(1, v * 1.15) * Math.PI / 2) - 8 * v * v, 1541, 1606, 3.6));
      // ---- 눈살근 / 눈썹주름근: 콧뼈·눈썹활에서 미간 피부로, 이마근·눈둘레근과 맞닿음
      E('procerus', 'procerus', '눈살근(비근근)', '미간 피부를 아래로 당겨 콧등에 가로 주름을 만듦. 콧뼈에서 미간으로 올라가며 이마근과 이어짐', 1, fpatch(() => 0.8, (v) => 2.5 + 8 * v, 1512, 1543, 3.2, 1.5));
      E('corrugator_supercilii', 'corrugator supercilii', '눈썹주름근', '눈썹을 안쪽·아래로 모아 미간 주름을 만듦(찡그림·걱정)', 1, sweep([sf(7, 1535, 2.5), sf(20, 1543, 3), sf(34, 1547, 3)], { w: 8, th: 4, prof: 'flat', out: front }));
      // ---- 코 주변
      E('nasalis', 'nasalis', '코근(비근)', '콧구멍(콧방울)을 넓히거나 좁힘(숨을 크게 들이쉴 때 콧방울이 벌어짐)', 1, sweep([sf(18, 1484, 3), sf(10, 1494, 3.5), sf(3, 1503, 3)], { w: 9, th: 3.5, prof: 'flat', out: front }));
      E('levator_labii_superioris_alaeque_nasi', 'levator labii superioris alaeque nasi', '위입술콧방울올림근', '윗입술과 콧방울을 함께 올림(코 옆 주름). 눈 안쪽 모서리에서 코 옆을 따라 내려옴', 1, sweep([sf(12, 1514, 3), sf(13.5, 1496, 3.5), sf(15, 1478, 4), sf(14, 1468, 5)], { w: 7, th: 4, prof: 'flat', out: front }));
      // ---- 윗입술·볼 위쪽 근육 (광대뼈·위턱뼈 → 윗입술/입꼬리)
      E('levator_labii_superioris', 'levator labii superioris', '윗입술올림근', '윗입술을 올림(찡그림·경멸 표정). 눈 아래 테두리에서 시작', 1, sweep([sf(28, 1500, 3), sf(23, 1485, 4), sf(17, 1470, 5)], { w: 12, th: 4, prof: 'flat', out: front }));
      E('zygomaticus_minor', 'zygomaticus minor', '작은광대근', '윗입술을 위로 올려 미소·표정을 만듦', 1, sweep([sf(41, 1497, 3), sf(31, 1482, 4.5), sf(20, 1469, 5.5)], { w: 6, th: 3.5, prof: 'flat', out: front }));
      E('zygomaticus_major', 'zygomaticus major', '큰광대근', '입꼬리를 위·바깥쪽으로 당겨 웃게 함. 광대뼈에서 입꼬리까지 비스듬히 이어짐', 1, sweep([sf(54, 1494, 3), sf(41, 1481, 4.5), K], { w: 9, th: 4.5, prof: 'flat', out: front }));
      E('risorius', 'risorius', '입꼬리당김근(소근)', '입꼬리를 옆으로 당김(억지 웃음). 볼 옆 깨물근 막에서 입꼬리로', 1, sweep([sf(60, 1468, 3), sf(44, 1466, 4), K], { w: 7, th: 3.5, prof: 'flat', out: front }));
      E('levator_anguli_oris', 'levator anguli oris', '입꼬리올림근(견치근)', '입꼬리를 위로 올림. 송곳니오목에서 시작해 입꼬리로 모이며 윗입술올림근·작은광대근 아래에 놓임', 2, sweep([sf(24, 1490, 2.6), sf(25, 1477, 3.4), K], { w: 9, th: 3.6, prof: 'flat', out: front }));
      // ---- 모자힘줄막(머리 힘줄막): 이마근 위쪽과 뒤통수근을 머리 윗면에서 이어 줌
      E('galea_aponeurotica', 'galea aponeurotica', '모자힘줄막(모상건막)', '이마근과 뒤통수근을 머리 위에서 이어주는 넓고 얇은 힘줄 막. 두피를 단단히 잡아 줌', 1, (() => {
        const geo = shell((u, v) => { const x = (1.5 + 58 * Math.pow(u, 0.9)) * (0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.08))), y = -139 + 150 * v, z = TZ(x, y) + 2.2; return [X(x), y, z + 1.8, X(x), y, z]; }, 14, 26, true);
        return geo;
      })());
      // ---- 귀근육: 귓바퀴를 둘러싼 작은 부채꼴 근육 셋
      const EAR = (y, z, o) => lt(y, z, o);
      E('auricularis_anterior', 'auricularis anterior', '앞귀근(전이개근)', '귓바퀴를 앞위로 당김(퇴화한 작은 근육). 관자근막에서 귓바퀴 앞으로', 1, sweep([EAR(-108, 1536, 1.5), EAR(-86, 1520, 2), EAR(-70, 1512, 2.5)], { w: 8, th: 2.5, prof: 'fus', out: lateral }));
      E('auricularis_superior', 'auricularis superior', '위귀근(상이개근)', '귓바퀴를 위로 당김. 모자힘줄막에서 귓바퀴 위쪽으로 부채꼴로 모임', 1, sweep([EAR(-72, 1558, 1.5), EAR(-67, 1537, 2), EAR(-63, 1520, 2.5)], { w: 14, th: 2.5, prof: 'fus', out: lateral }));
      E('auricularis_posterior', 'auricularis posterior', '뒤귀근(후이개근)', '귓바퀴를 뒤로 당김. 꼭지돌기(유양돌기)에서 귓바퀴 뒤로', 1, sweep([EAR(-34, 1502, 1.5), EAR(-46, 1511, 2), EAR(-56, 1517, 2.5)], { w: 8, th: 2.5, prof: 'fus', out: lateral }));
      // ---- 아래쪽: 아래턱뼈 → 입꼬리/아랫입술
      E('depressor_anguli_oris', 'depressor anguli oris', '입꼬리내림근', '입꼬리를 아래로 당김(슬픈·찡그린 표정). 턱 옆에서 입꼬리로 모임', 1, sweep([sf(38, 1434, 3), sf(31, 1450, 4), K], { w: 15, th: 4, prof: 'flat', out: front }));
      E('depressor_labii_inferioris', 'depressor labii inferioris', '아랫입술내림근', '아랫입술을 아래로 당김', 1, sweep([sf(24, 1434, 3), sf(15, 1446, 4), sf(8, 1458, 5)], { w: 13, th: 4, prof: 'flat', out: front }));
      E('mentalis', 'mentalis', '턱끝근(이근)', '아랫입술을 내밀고 턱에 주름을 만듦(삐죽 표정)', 1, sweep([sf(5, 1447, 3), sf(5.5, 1437, 5), sf(5, 1428, 5)], { w: 9, th: 6, prof: 'fus', out: front }));
      // ---- 입둘레근: 입꼬리에서 위·아랫입술을 한 바퀴 돌며 다른 근육과 얽힘
      const mring = [];
      if (sd === 'left') for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, x = 26 * Math.cos(a); mring.push(sf(x, MZ + 8.5 * Math.sin(a) * (1 - 0.25 * Math.abs(Math.cos(a))), 6)); }
      if (sd === 'left') emit('orbicularis_oris', 'orbicularis oris', '입둘레근(구륜근)', '입술을 오므리고 닫음(휘파람·키스·발음·음식물 흘리지 않기). 입꼬리에서 다른 표정근과 얽힘', 1, sweep(mring, { w: 12, th: 7, prof: 'flat', closed: true, out: front }), '');
      // ---- 볼근: 위·아래턱뼈와 날개턱 솔기에서 입꼬리로 모이는 볼 벽
      const BK = [K[0] * 0 + X(26.5), K[1] + 3, MZ];
      E('buccinator', 'buccinator', '볼근(협근)', '볼을 안쪽으로 눌러 씹기·빨기·불기를 도움(나팔 부는 근육). 입꼬리로 모임', 2, sweep([[X(LX(-112, MZ) - 4), -112, MZ + 1], [X(40), -138, MZ + 1], [X(33), -156, MZ], BK], { w: 27, th: 5, prof: 'flat', out: lateral }));
      // ---- 씹기근: 옆머리·광대활·아래턱뼈의 실제 옆면에 얹음
      E('temporalis', 'temporalis', '관자근(측두근)', '턱을 올려 입을 다물고 뒤로 당기는 씹기근. 관자놀이를 부채꼴로 덮고 광대활 안쪽을 지나 아래턱뼈 갈고리돌기에 붙음(이를 악물 때 만져짐)', 1, (() => {
        const org = [[-142, 1530], [-148, 1553], [-136, 1577], [-110, 1591], [-84, 1585], [-69, 1562], [-66, 1534], [-71, 1512]], ins = [43, -100, 1507], gs = [];
        for (const [y, z] of org) {
          const o = lt(y, z, 2.5), m0 = [(o[0] + X(ins[0])) / 2, (y + ins[1]) / 2, (z + ins[2]) / 2], mm = [X(Math.max(Math.abs(m0[0]), LX(m0[1], m0[2]) + 2.5)), m0[1], m0[2]];
          gs.push(sweep([o, mm, [X(ins[0]), ins[1], ins[2]]], { w: 27, th: 4.5, prof: 'flat', out: lateral }));
        }
        return mkMerge(gs);
      })());
      E('masseter', 'masseter', '깨물근(교근)', '턱을 힘껏 올려 음식을 씹는 가장 강한 씹기근(이를 악물면 볼 옆에서 만져짐). 광대활에서 아래턱뼈 각에 붙음', 1, lpatch((v) => ln(-142, -123, v), (v) => ln(-106, -99, v), 1445, 1497, 9));
      E('medial_pterygoid', 'medial pterygoid', '안쪽날개근(내측익돌근)', '턱을 올리고 앞으로 내밈(깨물근과 함께 턱을 U자 모양으로 감싸 안쪽에서 당김)', 3, sweep([[X(27), -122, 1494], [X(34), -114, 1470], [X(38), -108, 1447]], { w: 14, th: 8, prof: 'flat', out: lateral }));
      E('lateral_pterygoid', 'lateral pterygoid', '가쪽날개근(외측익돌근)', '입을 벌리고 턱을 앞·옆으로 움직임(턱관절 원판 조절)', 3, sweep([[X(28), -122, 1499], [X(36), -110, 1497], [X(43), -98, 1495]], { w: 11, th: 8, prof: 'fus', out: lateral }));
      // ---- 뒤통수근
      E('occipitalis', 'occipitalis', '뒤통수근(후두근)', '두피를 뒤로 당김(이마근과 머리 힘줄막으로 연결)', 1, sweep([[X(30), occ.mx[1] - 2, 1506], [X(30), occ.mx[1] - 4, 1538], [X(28), occ.mx[1] - 18, 1568]], { w: 36, th: 4, prof: 'flat', out: () => [0, 1, 0] }));
    });
  }
}
