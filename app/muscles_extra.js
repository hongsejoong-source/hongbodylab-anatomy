// BodyParts3D에 없는 근육을 기시·정지(부착 부위) 기준으로 생성하는 도식 모듈.
import * as THREE from 'three';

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
    const pos = [], idx = [];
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
        pos.push(q.x, q.y, q.z);
      }
    }
    for (let i = 0; i < (closed ? rings : rings - 1); i++) for (let j = 0; j < seg; j++) {
      const i2 = (i + 1) % rings, j2 = (j + 1) % seg;
      const a = i * seg + j, b = i2 * seg + j, c = i2 * seg + j2, d = i * seg + j2;
      idx.push(a, b, d, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx); g.computeVertexNormals();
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
        for (let i = 0; i <= N; i++) { const u = i / N, th = (68 - u * 140) * Math.PI / 180; pts.push(ell(z0 + rise * u, th, 0.93, sg)); }
        gs.push(sweep(pts, { w: 24, th: 4, prof: 'flat', out: radial }));
      }
      E('internal_oblique', 'internal oblique', '배속빗근(내복사근)', '몸통을 돌리고 옆으로 굽히며 복압을 높임(배바깥빗근 아래층, 섬유가 반대 방향으로 비스듬히 주행)', 2, mkMerge(gs));
    });
    safe('transversus abdominis', () => {
      const gs = [];
      for (let k = 0; k < 6; k++) {
        const z = ctrunk.zb + (0.2 + 0.7 * k / 5) * ctrunk.dz; const pts = [];
        for (let i = 0; i <= 9; i++) { const th = (72 - i / 9 * 146) * Math.PI / 180; pts.push(ell(z, th, 0.86, sg)); }
        gs.push(sweep(pts, { w: 28, th: 3.5, prof: 'flat', out: radial }));
      }
      E('transversus_abdominis', 'transversus abdominis', '배가로근(복횡근)', '배를 가로로 감싸 조이는 가장 깊은 복근. 복압을 높이고 내장을 지지하며 허리를 안정시킴(코르셋 근육)', 3, mkMerge(gs));
    });
    // ---------- 넓은등근
    safe('latissimus dorsi', () => {
      const H = L('humerus').ax, hip = L('hip bone');
      const ins = add(H[0], [0, -12, 0], [-sg * 10, 0, 0], [0, 0, -34]);
      const sp = (n, dy = 40) => [X(6), ctr(n)[1] + 20 + dy, ctr(n)[2]];
      const hx = (f) => sg > 0 ? hip.mn[0] + f * (hip.mx[0] - hip.mn[0]) : hip.mx[0] - f * (hip.mx[0] - hip.mn[0]);
      const ors = [sp('eighth thoracic vertebra'), sp('tenth thoracic vertebra'), sp('twelfth thoracic vertebra'), sp('second lumbar vertebra'), sp('fourth lumbar vertebra', 34),
        [hx(0.3), hip.mx[1] - 8, hip.mx[2] - 4], [hx(0.62), hip.mn[1] + 0.8 * (hip.mx[1] - hip.mn[1]), hip.mx[2] - 4]];
      const gs = ors.map((o, i) => {
        const m = lerp(o, ins, 0.5), d = radial(m);
        const mid = [m[0] + d[0] * 26, m[1] + d[1] * 26, m[2] + 4];
        const q = lerp(o, ins, 0.82); const d2 = radial(q);
        return sweep([o, mid, [q[0] + d2[0] * 14, q[1] + d2[1] * 14, q[2]], ins], { w: 26, th: 5, prof: 'flat', out: radial });
      });
      E('latissimus_dorsi', 'latissimus dorsi', '넓은등근(광배근)', '팔을 뒤·아래로 당기고 안쪽으로 돌리는 등에서 가장 넓은 근육(턱걸이·노 젓기). 등허리 중앙과 엉덩뼈에서 시작해 위팔뼈에 붙음', 1, mkMerge(gs));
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
      const spin = (n) => { const c = ctr(n); return [X(5), c[1] + 20 + 32, c[2]]; };
      const trans = (n) => { const c = ctr(n); return [X(24), c[1] + 20 + 12, c[2]]; };
      const S = [X(22), ctr('fifth lumbar vertebra')[1] + 34, sacr.mx[2] - 24];
      const gs = [];
      for (let i = 0; i < lev.length - 1; i++) {
        const a = spin(lev[i]); const b = i + 2 < lev.length ? trans(lev[i + 2]) : S;
        gs.push(sweep([a, lerp(a, b, .5).map((v, k) => k === 1 ? v + 3 : v), b], { w: 11, th: 11, prof: 'fus', out: () => [0, 1, 0] }));
      }
      E('multifidus', 'multifidus', '뭇갈래근(다열근)', '척추 마디마디를 안정시키고 미세하게 회전·폄시키는 깊은 등 근육. 허리 안정성(코어)의 핵심', 3, mkMerge(gs));
    });

    // ============================================ 머리·얼굴
    safe('face muscles', () => {
      const fb = get('frontal bone'), mdb = get('mandible'), zy = L('zygomatic bone'), occ = get('occipital bone');
      const eye = ctr(`${sd} sclera`);
      const gU = get('gingiva of upper jaw'), gL = get('gingiva of lower jaw');
      const mouthZ = (gU.mn[2] + gL.mx[2]) / 2 + 2, mouthY = gU.mn[1] - 6;
      const corner = [X(26), mouthY + 17, mouthZ];
      const front = () => [0, -1, 0], lateral = () => [sg, 0, 0];
      // 눈둘레근
      const eyeY = L('sclera').mn[1] - 7, ring = [];
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; ring.push([eye[0] + 18 * Math.cos(a), eyeY + 4 * (1 - Math.cos(a) * sg) * 0 - 2 * Math.abs(Math.cos(a)), eye[2] + 13 * Math.sin(a)]); }
      E('orbicularis_oculi', 'orbicularis oculi', '눈둘레근(안륜근)', '눈을 감고 깜박이게 함(눈 주위를 둘러싼 고리 모양 근육). 안면신경마비 때 눈이 감기지 않음', 1, sweep(ring, { w: 9, th: 5, prof: 'flat', closed: true, out: front }));
      // 윗/아랫입술 위쪽 가지
      const lm = (x, z) => [X(x), mouthY + 18 * Math.pow(Math.abs(x) / 26, 2), z];
      E('zygomaticus_major', 'zygomaticus major', '큰광대근', '입꼬리를 위·바깥쪽으로 당겨 웃게 함', 1, sweep([[X(56), zy.mn[1] + 12, zy.mn[2] + 0.55 * (zy.mx[2] - zy.mn[2])], [X(40), (zy.mn[1] + corner[1]) / 2 - 3, (zy.mn[2] + corner[2]) / 2 + 8], corner], { w: 9, th: 5, prof: 'fus', out: front }));
      E('zygomaticus_minor', 'zygomaticus minor', '작은광대근', '윗입술을 위로 올려 미소·표정을 만듦', 1, sweep([[X(46), zy.mn[1] + 6, zy.mx[2] - 10], [X(30), mouthY + 10, mouthZ + 20], lm(13, mouthZ + 6)], { w: 6, th: 4, prof: 'fus', out: front }));
      E('levator_labii_superioris', 'levator labii superioris', '윗입술올림근', '윗입술과 콧방울을 올림(찡그림·경멸 표정)', 1, sweep([[X(34), zy.mn[1] + 4, mouthZ + 42], [X(22), mouthY + 6, mouthZ + 24], lm(11, mouthZ + 5)], { w: 8, th: 4, prof: 'fus', out: front }));
      E('depressor_anguli_oris', 'depressor anguli oris', '입꼬리내림근', '입꼬리를 아래로 당김(슬픈·찡그린 표정)', 1, sweep([[X(40), mdb.mn[1] + 14, mdb.mn[2] + 8], [X(32), mouthY + 14, mouthZ - 18], corner], { w: 12, th: 4, prof: 'fus', out: front }));
      E('depressor_labii_inferioris', 'depressor labii inferioris', '아랫입술내림근', '아랫입술을 아래로 당김', 1, sweep([[X(28), mdb.mn[1] + 8, mdb.mn[2] + 6], [X(18), mouthY + 6, mouthZ - 14], lm(9, mouthZ - 4)], { w: 12, th: 4, prof: 'fus', out: front }));
      E('mentalis', 'mentalis', '턱끝근(이근)', '아랫입술을 내밀고 턱에 주름을 만듦(삐죽 표정)', 1, sweep([[X(7), mdb.mn[1] + 4, mdb.mn[2] + 26], [X(7), mdb.mn[1] - 1, mdb.mn[2] + 8]], { w: 9, th: 6, prof: 'fus', out: front }));
      E('risorius', 'risorius', '입꼬리당김근(소근)', '입꼬리를 옆으로 당김(억지 웃음)', 1, sweep([[X(56), mouthY + 44, mouthZ - 2], [X(40), mouthY + 28, mouthZ], corner], { w: 7, th: 3.5, prof: 'fus', out: lateral }));
      E('buccinator', 'buccinator', '볼근(협근)', '볼을 안쪽으로 눌러 씹기·빨기·불기를 도움(나팔 부는 근육)', 2, sweep([[X(46), mouthY + 38, mouthZ + 4], [X(36), mouthY + 24, mouthZ + 2], corner], { w: 22, th: 6, prof: 'flat', out: lateral }));
      // 입둘레근
      const mring = []; for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; if (sg < 0) continue; const x = 24 * Math.cos(a), z = mouthZ + 8 * Math.sin(a); mring.push([x, mouthY + 17 * Math.pow(Math.abs(x) / 24, 2), z]); }
      if (sd === 'left') emit('orbicularis_oris', 'orbicularis oris', '입둘레근(구륜근)', '입술을 오므리고 닫음(휘파람·키스·발음·음식물 흘리지 않기)', 1, sweep(mring, { w: 11, th: 7, prof: 'flat', closed: true, out: front }), '');
      // 이마근 / 눈썹주름근 / 눈살근
      const fz = (t) => 1540 + t * 86, fy = (z) => fb.mn[1] + 38 * Math.pow(Math.max(0, z - 1540) / 90, 2) - 2;
      E('frontalis', 'frontalis', '이마근(전두근)', '눈썹을 올리고 이마에 가로 주름을 만듦(놀란 표정)', 1, sweep([0, .25, .55, .85, 1].map(t => [X(24), fy(fz(t)), fz(t)]), { w: 38, th: 4, prof: 'flat', out: front }));
      E('corrugator_supercilii', 'corrugator supercilii', '눈썹주름근', '눈썹을 안쪽·아래로 모아 미간 주름을 만듦(찡그림·걱정)', 1, sweep([[X(8), fb.mn[1] + 3, 1534], [X(30), fb.mn[1] + 3, 1540]], { w: 8, th: 4, prof: 'fus', out: front }));
      if (sd === 'left') emit('procerus', 'procerus', '눈살근(비근근)', '미간 피부를 아래로 당겨 콧등에 가로 주름을 만듦', 1, sweep([[0, get('left nasal bone').mn[1] - 1, 1514], [0, fb.mn[1] + 2, 1532]], { w: 8, th: 4, prof: 'fus', out: front }), '');
      E('occipitalis', 'occipitalis', '뒤통수근(후두근)', '두피를 뒤로 당김(이마근과 머리 힘줄막으로 연결)', 1, sweep([[X(30), occ.mx[1] - 2, 1506], [X(30), occ.mx[1] - 4, 1538], [X(28), occ.mx[1] - 18, 1568]], { w: 36, th: 4, prof: 'flat', out: () => [0, 1, 0] }));
      // 씹기근
      const ramusX = 46, cor = [X(ramusX), mdb.mn[1] + 0.58 * (mdb.mx[1] - mdb.mn[1]), mdb.mx[2] - 3];
      const orig = [[X(66), -122, 1540], [X(70), -108, 1556], [X(70), -92, 1562], [X(68), -78, 1550], [X(66), -70, 1532]];
      E('temporalis', 'temporalis', '관자근(측두근)', '턱을 올려 입을 다물고 뒤로 당기는 씹기근. 관자놀이 부근을 부채꼴로 덮음(이를 악물 때 만져짐)', 2, mkMerge(orig.map(o => sweep([o, [X(62), (o[1] + cor[1]) / 2, (o[2] + cor[2]) / 2 + 8], cor], { w: 14, th: 5, prof: 'fus', out: lateral }))));
      E('masseter', 'masseter', '깨물근(교근)', '턱을 힘껏 올려 음식을 씹는 가장 강한 씹기근(이를 악물면 볼 옆에서 만져짐). 광대활에서 아래턱뼈 각에 붙음', 1, sweep([[X(58), -140, 1490], [X(57), -122, 1462], [X(51), -104, 1434]], { w: 30, th: 9, prof: 'flat', out: lateral }));
      E('medial_pterygoid', 'medial pterygoid', '안쪽날개근(내측익돌근)', '턱을 올리고 앞으로 내밈(깨물근과 함께 턱을 U자 모양으로 감싸 안쪽에서 당김)', 3, sweep([[X(28), -130, 1496], [X(38), -118, 1468], [X(44), -106, 1442]], { w: 14, th: 8, prof: 'fus', out: lateral }));
      E('lateral_pterygoid', 'lateral pterygoid', '가쪽날개근(외측익돌근)', '입을 벌리고 턱을 앞·옆으로 움직임(턱관절 원판 조절)', 3, sweep([[X(30), -130, 1500], [X(38), -118, 1496], [X(44), -108, 1490]], { w: 11, th: 8, prof: 'fus', out: lateral }));
    });
  }
}
