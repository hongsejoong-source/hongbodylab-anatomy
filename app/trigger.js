// 트리거 포인트(TP) 표시: 근육 위의 TP 표식 + 연관통(방사통) 영역(진한 빨강 = 주 통증, 빨간 점묘 = 퍼지는 통증) + TP에서 통증 영역으로 흐르는 화살표 곡선
import * as THREE from 'three';
import { TRIGGERS, TP_GROUPS } from './trigger_data.js';
import { LIMB, LIMB_NT, LIMB_NA } from './limb_surface.js';
import { TRUNK } from './trunk_surface.js';

const D2R = Math.PI / 180;
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export function initTrigger({ root, meshes, partById, PARTS, select, markDirty, flyTo, camera, controls, ensure, getSelected, setHighlight }) {
  const group = new THREE.Group(); group.name = 'trigger'; root.add(group);   // 모델 좌표(mm)
  const ovGroup = new THREE.Group(); const selGroup = new THREE.Group(); group.add(ovGroup, selGroup);
  const byEn = new Map(PARTS.map(p => [p.en, p]));
  const partToTP = new Map();   // part id -> trigger entry
  for (const T of TRIGGERS) {
    T.ids = { L: [], R: [] };
    for (const [S, sd] of [['L', 'left'], ['R', 'right']]) for (const tpl of T.parts) {
      const p = byEn.get(tpl.replace('{s}', sd));
      if (p) { T.ids[S].push(p.id); partToTP.set(p.id, T); }
      else console.warn('[TP] 구조 없음:', tpl, sd);
    }
  }

  // ------------------------------------------------------------------ 좌표 틀
  const F = {};
  for (const k in LIMB) {
    const S = LIMB[k], A = V(S.A), u = V(S.B).sub(A), L = u.length(); u.normalize();
    F[k] = { A, u, L, e1: V(S.e1), e2: V(S.e2), M: S.M };
  }
  const bone = (en) => partById.get((byEn.get(en) || {}).id);
  const center = (p) => V(p.mn).add(V(p.mx)).multiplyScalar(0.5);
  for (const [S, sd] of [['L', 'left'], ['R', 'right']]) {
    // 손: 손목(노뼈·자뼈 먼쪽 끝) → 가운데손가락 끝, 0°=손바닥
    const r = bone(`${sd} radius`), ul = bone(`${sd} ulna`), tip = bone(`distal phalanx of ${sd} middle finger`);
    if (r && ul && tip) {
      const A = V(r.ax[1]).add(V(ul.ax[1])).multiplyScalar(0.5), u = center(tip).sub(A), L = u.length(); u.normalize();
      const e1 = new THREE.Vector3(0, -1, 0).addScaledVector(u, u.y).normalize();
      F[`${sd}_hand`] = { A, u, L, e1, e2: new THREE.Vector3().crossVectors(u, e1) };
    }
    // 발: 발꿈치 뒤 → 둘째발가락 끝, 0°=발등
    const ca = bone(`${sd} calcaneus`), toe = bone(`distal phalanx of ${sd} second toe`);
    if (ca && toe) {
      const A = new THREE.Vector3((ca.mn[0] + ca.mx[0]) / 2, ca.mx[1], (ca.mn[2] + ca.mx[2]) / 2 + 6), u = center(toe).sub(A), L = u.length(); u.normalize();
      const e1 = new THREE.Vector3(0, 0, 1).addScaledVector(u, -u.z).normalize();
      F[`${sd}_foot`] = { A, u, L, e1, e2: new THREE.Vector3().crossVectors(u, e1) };
    }
  }
  const cyAt = (z) => { const x = Math.min(TRUNK.nz - 1.001, Math.max(0, (z - TRUNK.z0) / TRUNK.dz)), i = Math.floor(x); return TRUNK.cy[i] + (TRUNK.cy[i + 1] - TRUNK.cy[i]) * (x - i); };
  const sampleM = (S, t, a) => {
    if (!S.M) return null;
    const gt = Math.min(LIMB_NT - 1.001, Math.max(0, t * (LIMB_NT - 1))), ga = (((a % 360) + 360) % 360) / (360 / LIMB_NA);
    const i = Math.floor(gt), j = Math.floor(ga) % LIMB_NA;
    return S.M[i * LIMB_NA + j];
  };

  // 위치 표기 → { at(x,y): [원점, 안쪽 방향] (mm, 모델 좌표), dir: 바깥 방향 }
  function frame(spec, S) {
    const sg = S === 'L' ? 1 : -1, sd = S === 'L' ? 'left' : 'right';
    if (spec.seg) {
      const f = F[`${sd}_${spec.seg}`]; if (!f) return null;
      // 가쪽(엄지·새끼발가락 쪽) 방향을 몸 바깥으로 맞춤
      const lat = f.e2.clone(); if (lat.x * sg < 0) lat.negate();
      const R0 = sampleM(f, spec.t, spec.a) || (spec.seg === 'hand' ? 18 : 28);
      const pt = (dt, da) => {
        const t = spec.t + dt / f.L, a = (spec.a * D2R) + da / R0;
        const dir = f.e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(lat, Math.sin(a)).normalize();
        const c = f.A.clone().addScaledVector(f.u, t * f.L);
        return [c.addScaledVector(dir, R0 + 120), dir.negate()];
      };
      const [o, d] = pt(0, 0);
      const a0 = spec.a * D2R, w = new THREE.Vector3(), rv = new THREE.Vector3();
      const rLim = spec.seg === 'hand' || spec.seg === 'foot' ? 70 : R0 + 45;
      // 원통 좌표 투영: x=둘레 방향 거리, y=축 방향 거리, h=축에서의 반지름(클수록 바깥)
      const proj = (p) => {
        w.copy(p).sub(f.A); const tt = w.dot(f.u); rv.copy(w).addScaledVector(f.u, -tt); const r = rv.length();
        if (r > rLim) return null;
        let da = Math.atan2(rv.dot(lat), rv.dot(f.e1)) - a0; da = Math.atan2(Math.sin(da), Math.cos(da));
        return [da * R0, tt - spec.t * f.L, r];
      };
      const unproj = (x, y, h) => {
        const a = a0 + x / R0, dir = f.e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(lat, Math.sin(a));
        return f.A.clone().addScaledVector(f.u, spec.t * f.L + y).addScaledVector(dir, h);
      };
      return { at: pt, dir: d.clone().negate(), o, proj, unproj, hMax: rLim };
    }
    let c = spec.c ? V(spec.c) : new THREE.Vector3(0, cyAt(spec.z), spec.z);
    c.x *= sg;
    const ph = (spec.ph || 0) * D2R, el = (spec.el || 0) * D2R;
    const dir = new THREE.Vector3(sg * Math.sin(ph) * Math.cos(el), -Math.cos(ph) * Math.cos(el), Math.sin(el)).normalize();
    // 접평면: tu=수평(앞→가쪽→뒤 방향), tv=위쪽
    let tu = new THREE.Vector3(0, 0, 1).cross(dir); if (tu.lengthSq() < 1e-4) tu.set(1, 0, 0); tu.normalize();
    const tv = new THREE.Vector3().crossVectors(dir, tu).normalize();
    if (tv.z < 0) tv.negate();
    const pt = (dx, dy) => [c.clone().addScaledVector(tu, dx).addScaledVector(tv, dy).addScaledVector(dir, 120), dir.clone().negate()];
    const w = new THREE.Vector3();
    const proj = (p) => { w.copy(p).sub(c); return [w.dot(tu), w.dot(tv), w.dot(dir)]; };
    const unproj = (x, y, h) => c.clone().addScaledVector(tu, x).addScaledVector(tv, y).addScaledVector(dir, h);
    return { at: pt, dir, o: pt(0, 0)[0], proj, unproj, hMax: 75, trunk: true };
  }

  // ------------------------------------------------------------------ 광선 (모델 좌표 mm ↔ 월드)
  const ray = new THREE.Raycaster();
  const wO = new THREE.Vector3(), wD = new THREE.Vector3();
  const inv = new THREE.Matrix4();
  function cast(o, d, objs, far = 260) {
    root.updateMatrixWorld(true);
    wO.copy(o).applyMatrix4(root.matrixWorld);
    wD.copy(d).transformDirection(root.matrixWorld);
    ray.set(wO, wD); ray.near = 0; ray.far = far * 0.01;
    const h = ray.intersectObjects(objs, false)[0];
    if (!h) return null;
    inv.copy(root.matrixWorld).invert();
    return h.point.clone().applyMatrix4(inv);
  }
  // 근육 메시에서 광선에 가장 가까운 정점(광선이 근육을 비껴갈 때 대체)
  function nearestOnLine(o, d, objs) {
    let best = null, bs = Infinity; const v = new THREE.Vector3(), w = new THREE.Vector3();
    for (const m of objs) {
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 2) {
        v.fromBufferAttribute(pos, i).add(m.position);
        w.copy(v).sub(o); const along = w.dot(d); const perp = w.addScaledVector(d, -along).length();
        const s = perp + along * 0.04;
        if (s < bs) { bs = s; best = v.clone(); }
      }
    }
    return best;
  }
  const surfaceMeshes = () => [...meshes.values()].filter(m => { const p = partById.get(m.userData.id); return p && (p.cat === 'muscle' || p.cat === 'bone'); });

  // ------------------------------------------------------------------ 재질
  const dotTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,.55)'); gr.addColorStop(0.62, 'rgba(255,255,255,.9)'); gr.addColorStop(0.75, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  })();
  const U = { time: { value: 0 } };
  const zoneMat = (kind) => new THREE.ShaderMaterial({
    uniforms: { time: U.time, kind: { value: kind } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: `attribute vec2 e; attribute vec2 mm; varying vec2 vE; varying vec2 vMM; void main(){ vE=e; vMM=mm; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float time; uniform float kind; varying vec2 vE; varying vec2 vMM;
      void main(){
        float r=length(vE); if(r>1.0) discard;
        float edge=smoothstep(1.0,0.72,r);
        if(kind<0.5){ // 주 통증: 진한 빨강
          float pulse=0.86+0.14*sin(time*3.0-r*4.0);
          gl_FragColor=vec4(0.86,0.05,0.07,0.80*edge*pulse);
        } else {      // 퍼지는 통증: 점묘
          vec2 g=fract(vMM/4.2)-0.5; float d=smoothstep(0.30,0.18,length(g));
          gl_FragColor=vec4(0.95,0.12,0.12,0.92*d*edge);
          if(gl_FragColor.a<0.02) discard;
        }
      }`,
  });
  const arcMat = (strength) => new THREE.ShaderMaterial({
    uniforms: { time: U.time, s: { value: strength } }, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float time; uniform float s; varying vec2 vUv;
      void main(){
        float f=fract(vUv.x*5.0-time*0.9); float head=pow(f,4.0);
        float fade=smoothstep(0.0,0.06,vUv.x)*smoothstep(1.0,0.9,vUv.x);
        vec3 col=mix(vec3(1.0,0.55,0.2),vec3(1.0,0.12,0.1),vUv.x);
        gl_FragColor=vec4(col,(0.28+0.72*head)*fade*s);
      }`,
  });
  const tpGeo = new THREE.SphereGeometry(4.2, 16, 12);
  const tpMat = new THREE.MeshBasicMaterial({ color: 0xff1a1a, depthTest: false, transparent: true });
  const tpRim = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, side: THREE.BackSide });
  const ovMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b });
  const ovGeo = new THREE.SphereGeometry(3.2, 10, 8);
  const haloMat = new THREE.SpriteMaterial({ map: dotTex, color: 0xff3030, depthTest: false, transparent: true });
  const arrowGeo = new THREE.ConeGeometry(3.2, 9, 12);

  // ------------------------------------------------------------------ TP 위치 계산(캐시)
  const tpCache = new Map();
  function tpPoints(T, S) {
    const k = T.key + S; if (tpCache.has(k)) return tpCache.get(k);
    const objs = T.ids[S].map(id => meshes.get(id)).filter(Boolean);
    if (!objs.length) return [];
    const out = [];
    for (const spec of T.tps) {
      const f = frame(spec, S); if (!f) continue;
      const [o, d] = f.at(0, 0);
      let p = cast(o, d, objs, 400) || nearestOnLine(o, d, objs);
      if (p) out.push({ p, dir: f.dir });
    }
    tpCache.set(k, out); return out;
  }

  // 메시별 삼각형 공간 격자(30mm 칸, 무게중심 기준) — 영역 주변 삼각형만 빠르게 꺼냄
  const CS = 30, triIdx = new WeakMap();
  function meshGrid(m) {
    let G = triIdx.get(m); if (G) return G;
    const pos = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : pos.count;
    const P = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { P[3 * i] = pos.getX(i) + m.position.x; P[3 * i + 1] = pos.getY(i) + m.position.y; P[3 * i + 2] = pos.getZ(i) + m.position.z; }
    const T = new Uint32Array(n); for (let k = 0; k < n; k++) T[k] = ix ? ix.getX(k) : k;
    const cells = new Map();
    for (let k = 0; k < n; k += 3) {
      const a = T[k] * 3, b = T[k + 1] * 3, c = T[k + 2] * 3;
      const key = Math.floor((P[a] + P[b] + P[c]) / 3 / CS) + ',' + Math.floor((P[a + 1] + P[b + 1] + P[c + 1]) / 3 / CS) + ',' + Math.floor((P[a + 2] + P[b + 2] + P[c + 2]) / 3 / CS);
      let L = cells.get(key); if (!L) cells.set(key, L = []); L.push(k);
    }
    G = { P, T, cells }; triIdx.set(m, G); return G;
  }
  // 통증 영역: 격자 광선으로 몸 바깥면에 붙는 패치를 만듦
  const zoneCache = new Map();
  function zoneMesh(spec, S, kind, surf) {
    const k = JSON.stringify(spec) + S + kind;
    if (zoneCache.has(k)) return zoneCache.get(k);
    const f = frame(spec, S); if (!f) return null;
    // 후보 메시: 영역 주변 상자와 겹치는 것만
    const bx = new THREE.Box3(), hs = f.trunk ? [-35, 75] : [0, f.hMax];
    for (const x of [-1, 0, 1]) for (const y of [-1, 1]) for (const h of hs) bx.expandByPoint(f.unproj(x * spec.rx * 1.05, y * spec.ry * 1.05, h));
    const objs = surf.filter(m => m.userData.srcBox.intersectsBox(bx));
    const N = Math.max(11, Math.min(25, Math.round(Math.max(spec.rx, spec.ry) / 2.5) + 7));
    const sx = spec.rx * 1.02, sy = spec.ry * 1.02, H = new Float32Array(N * N).fill(-Infinity);
    const cell = (x, y) => [(x / sx + 1) / 2 * (N - 1), (y / sy + 1) / 2 * (N - 1)];
    const q0 = new THREE.Vector3(), q1 = new THREE.Vector3(), q2 = new THREE.Vector3();
    // 바깥면 깊이지도: 후보 메시의 삼각형을 영역 격자에 투영해 칸마다 가장 바깥(h 최대) 값을 기록
    bx.expandByScalar(10);
    const c0 = [bx.min.x, bx.min.y, bx.min.z].map(v => Math.floor(v / CS)), c1 = [bx.max.x, bx.max.y, bx.max.z].map(v => Math.floor(v / CS));
    for (const m of objs) {
      const G = meshGrid(m), pr = new Map();
      const P3 = (i) => { let r = pr.get(i); if (r === undefined) { q0.set(G.P[3 * i], G.P[3 * i + 1], G.P[3 * i + 2]); const p = f.proj(q0); r = p && p[2] <= f.hMax && p[2] > (f.trunk ? -35 : -200) ? [...cell(p[0], p[1]), p[2]] : null; pr.set(i, r); } return r; };
      for (let X = c0[0]; X <= c1[0]; X++) for (let Y = c0[1]; Y <= c1[1]; Y++) for (let Z = c0[2]; Z <= c1[2]; Z++) {
        const list = G.cells.get(X + ',' + Y + ',' + Z); if (!list) continue;
        for (const k of list) {
        const A = P3(G.T[k]), B = P3(G.T[k + 1]), C = P3(G.T[k + 2]);
        if (!A || !B || !C) continue;
        const x0 = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]) - 0.5)), x1 = Math.min(N - 1, Math.floor(Math.max(A[0], B[0], C[0]) + 0.5));
        const y0 = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]) - 0.5)), y1 = Math.min(N - 1, Math.floor(Math.max(A[1], B[1], C[1]) + 0.5));
        if (x0 > x1 || y0 > y1) continue;
        const den = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]);
        for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
          let h;
          if (Math.abs(den) > 1e-9) {
            let l1 = ((B[1] - C[1]) * (gx - C[0]) + (C[0] - B[0]) * (gy - C[1])) / den, l2 = ((C[1] - A[1]) * (gx - C[0]) + (A[0] - C[0]) * (gy - C[1])) / den, l3 = 1 - l1 - l2;
            if (l1 < -0.35 || l2 < -0.35 || l3 < -0.35) continue;      // 칸 크기만큼 여유(작은 삼각형도 칸을 채움)
            l1 = Math.max(0, l1); l2 = Math.max(0, l2); l3 = Math.max(0, l3); const sm = l1 + l2 + l3;
            h = (A[2] * l1 + B[2] * l2 + C[2] * l3) / sm;
          } else h = Math.max(A[2], B[2], C[2]);
          const id = gy * N + gx; if (h > H[id]) H[id] = h;
        }
        }
      }
    }
    for (let pass = 0; pass < 3; pass++) {           // 빈 칸 메우기
      const H2 = H.slice();
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        if (H[j * N + i] > -Infinity) continue; let sum = 0, c = 0;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < N && b < N && H[b * N + a] > -Infinity) { sum += H[b * N + a]; c++; } }
        if (c >= 3) H2[j * N + i] = sum / c;
      }
      H.set(H2);
    }
    const P = [], ok = [], E = [], MM = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const ex = (i / (N - 1)) * 2 - 1, ey = (j / (N - 1)) * 2 - 1, h = H[j * N + i];
      const p = h > -Infinity ? f.unproj(ex * sx, ey * sy, h + 1.6) : null;   // 표면 바로 바깥
      P.push(p); ok.push(!!p); E.push(ex, ey); MM.push(ex * spec.rx, ey * spec.ry);
    }
    // 격자 삼각형 — 이웃 사이가 튀는 곳(다른 면에 맞은 광선)은 버림
    const lim = (Math.max(spec.rx, spec.ry) * 2 / (N - 1)) * 3.2 + 6;
    const pos = [], eA = [], mA = [], idx = [];
    const vid = new Map();
    const add = (n) => { if (!vid.has(n)) { vid.set(n, pos.length / 3); pos.push(P[n].x, P[n].y, P[n].z); eA.push(E[2 * n], E[2 * n + 1]); mA.push(MM[2 * n], MM[2 * n + 1]); } return vid.get(n); };
    const good = (a, b, c) => ok[a] && ok[b] && ok[c] && P[a].distanceTo(P[b]) < lim && P[b].distanceTo(P[c]) < lim && P[a].distanceTo(P[c]) < lim * 1.5;
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
      if (good(a, b, d)) idx.push(add(a), add(b), add(d));
      if (good(a, d, c)) idx.push(add(a), add(d), add(c));
    }
    if (!idx.length) { zoneCache.set(k, null); return null; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('e', new THREE.Float32BufferAttribute(eA, 2));
    g.setAttribute('mm', new THREE.Float32BufferAttribute(mA, 2));
    g.setIndex(idx);
    const ctr = P[Math.floor(N / 2) * N + Math.floor(N / 2)] || P.find(Boolean);
    const res = { g, ctr: ctr.clone(), dir: f.dir.clone() };
    zoneCache.set(k, res); return res;
  }

  // ------------------------------------------------------------------ 개요 표식(모든 근육의 TP)
  let open = false, sideMode = 'B', cur = null; // cur = { T, sides }
  // adhoc: 섹션을 열지 않고 정보창 버튼으로 켠 상태, offer: 정보창에 '보기' 버튼을 띄울 근육
  let adhoc = false, offer = null;
  const on = () => open || adhoc;
  const halos = [];
  function clear(g) { while (g.children.length) { const c = g.children.pop(); if (c.geometry && c.geometry !== tpGeo && c.geometry !== ovGeo && c.geometry !== arrowGeo && !c.userData.keepGeo) c.geometry.dispose(); if (c.material && c.material.isShaderMaterial) c.material.dispose(); } }
  const sidesFor = () => sideMode === 'B' ? ['L', 'R'] : [sideMode];
  function buildOverview() {
    clear(ovGroup);
    if (!open) return;
    for (const T of TRIGGERS) for (const S of sidesFor()) for (const { p } of tpPoints(T, S)) {
      const m = new THREE.Mesh(ovGeo, ovMat); m.position.copy(p); m.userData.tp = { key: T.key, S }; ovGroup.add(m);
    }
  }

  // ------------------------------------------------------------------ 선택된 근육: TP + 통증 영역 + 흐르는 곡선
  function buildSelected() {
    clear(selGroup); halos.length = 0;
    ovGroup.visible = !cur;
    setHighlight(on() && cur ? cur.sides.flatMap(S => cur.T.ids[S]) : null);
    if (!on() || !cur) { markDirty(); return null; }
    const surf = surfaceMeshes();
    const box = new THREE.Box3(), dirSum = new THREE.Vector3();
    for (const S of cur.sides) {
      const tps = tpPoints(cur.T, S);
      for (const { p, dir } of tps) {
        const m = new THREE.Mesh(tpGeo, tpMat); m.position.copy(p); m.renderOrder = 22; selGroup.add(m);
        const rim = new THREE.Mesh(tpGeo, tpRim); rim.position.copy(p); rim.scale.setScalar(1.35); rim.renderOrder = 21; selGroup.add(rim);
        const h = new THREE.Sprite(haloMat.clone()); h.position.copy(p); h.renderOrder = 20; h.userData.keepGeo = true; selGroup.add(h); halos.push(h);
        box.expandByPoint(p); dirSum.add(dir);
      }
      const zones = [];
      for (const [kind, list] of [[0, cur.T.core], [1, cur.T.spill]]) for (const z of list) {
        const r = zoneMesh(z, S, kind, surf); if (!r) continue;
        const mesh = new THREE.Mesh(r.g, zoneMat(kind)); mesh.renderOrder = 5 + kind; mesh.userData.keepGeo = true; selGroup.add(mesh);
        zones.push({ ...r, kind }); box.expandByPoint(r.ctr); dirSum.add(r.dir.clone().multiplyScalar(0.6));
      }
      // TP → 각 통증 영역: 바깥으로 휘는 곡선 + 끝 화살촉 (영역마다 가장 가까운 TP에서 출발)
      for (const z of zones) {
        if (!tps.length) break;
        let src = tps[0]; for (const t of tps) if (t.p.distanceTo(z.ctr) < src.p.distanceTo(z.ctr)) src = t;
        const a = src.p, b = z.ctr, L = a.distanceTo(b);
        if (L < 14) continue;
        const out = src.dir.clone().add(z.dir).normalize();
        const mid = a.clone().add(b).multiplyScalar(0.5).addScaledVector(out, Math.min(90, L * 0.35 + 12));
        const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(16, Math.round(L / 6)), z.kind ? 0.9 : 1.3, 6, false), arcMat(z.kind ? 0.6 : 1));
        tube.renderOrder = 18; selGroup.add(tube);
        const tip = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: z.kind ? 0xff6a4a : 0xff2a1a, depthTest: false, transparent: true, opacity: z.kind ? 0.7 : 1 }));
        const tg = curve.getTangent(0.97); tip.position.copy(curve.getPoint(0.95)); tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tg); tip.renderOrder = 19; selGroup.add(tip);
      }
    }
    markDirty();
    return { box, dir: dirSum };
  }
  function focusView(res) {
    if (!res || res.box.isEmpty()) return;
    root.updateMatrixWorld(true);
    const wb = new THREE.Box3();
    for (const x of [res.box.min.x, res.box.max.x]) for (const y of [res.box.min.y, res.box.max.y]) for (const z of [res.box.min.z, res.box.max.z]) wb.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(root.matrixWorld));
    const c = wb.getCenter(new THREE.Vector3()), rad = wb.getSize(new THREE.Vector3()).length() / 2;
    let d = res.dir.clone(); if (cur.sides.length === 2) { d.x = 0; if (d.lengthSq() < 1e-3) d.set(0, -1, 0); }
    d.transformDirection(root.matrixWorld); d.y *= 0.4; d.normalize();
    // 경계구가 화면(세로·가로 중 좁은 쪽)에 들어오도록 거리 결정
    const fv = camera.fov * D2R / 2, fh = Math.atan(Math.tan(fv) * camera.aspect * 0.72);   // 오른쪽 정보창만큼 가로를 덜 씀
    const dist = Math.max(2.6, rad / Math.sin(Math.min(fv, fh)) * 1.25 + 0.6);
    const tgt = c.clone();   // 왼쪽 메뉴와 오른쪽 정보창 사이 가운데 ≈ 화면 가운데
    flyTo(tgt.clone().addScaledVector(d, dist), tgt, 800);
  }

  // ------------------------------------------------------------------ UI
  const $ = (id) => document.getElementById(id);
  const info = $('iTP');
  function renderInfo() {
    if (!cur || !on()) {
      if (!open && offer) {
        info.classList.remove('hidden');
        info.innerHTML = `<button class="tpBtn">🎯 트리거 포인트·연관통 보기</button>`;
        const T = offer; info.querySelector('.tpBtn').onclick = () => activate(T);
      } else { info.innerHTML = ''; info.classList.add('hidden'); }
      return;
    }
    const T = cur.T;
    info.classList.remove('hidden');
    info.innerHTML = (adhoc && !open ? `<button class="tpBtn off">✕ 트리거 포인트 숨기기</button>` : '') + `<div class="tpHead">🎯 트리거 포인트 <small>${T.en}</small></div>
      <div class="tpLeg"><span><i class="lx"></i>트리거 포인트</span><span><i class="lc"></i>주 통증</span><span><i class="ls"></i>퍼지는 통증</span></div>
      <dl><dt>위치</dt><dd>${T.tp}</dd><dt>연관통(방사통)</dt><dd>${T.pain}</dd><dt>흔한 증상·원인</dt><dd>${T.note}</dd></dl>
      <div class="tpSrc">참고: Travell &amp; Simons, Myofascial Pain and Dysfunction: The Trigger Point Manual — 대표적 패턴의 개략도이며 개인차가 있습니다.</div>`;
    const off = info.querySelector('.tpBtn.off');
    if (off) off.onclick = () => { adhoc = false; cur = null; const sel = getSelected(); offer = sel ? partToTP.get(sel) || null : null; buildSelected(); renderInfo(); syncList(); markDirty(); };
  }
  // 정보창 버튼: 섹션을 열지 않고 선택한 근육의 TP·연관통 표시
  async function activate(T) {
    const id = getSelected(), S = (id && partById.get(id).side) || 'L';
    for (const x of [...T.ids.L, ...T.ids.R]) if (!meshes.has(x)) await ensure(x);
    adhoc = true; offer = null;
    focusView(show(T, S));
  }
  function syncList() {
    document.querySelectorAll('#tpList .tpItem').forEach(el => el.classList.toggle('on', !!cur && el.dataset.key === cur.T.key));
    document.querySelectorAll('#tpSide button').forEach(b => b.classList.toggle('on', b.dataset.s === sideMode));
  }
  function show(T, S0) {
    const sides = open && sideMode === 'B' ? ['L', 'R'] : [S0 || sideMode];
    cur = { T, sides };
    renderInfo(); syncList();
    return buildSelected();
  }
  // 앱의 선택이 바뀔 때마다 호출됨
  let fromList = false;
  function onSelect(id) {
    const T = id && partToTP.get(id);
    if (!open) {
      offer = null;
      if (!T) { adhoc = false; if (cur) { cur = null; buildSelected(); } renderInfo(); return; }
      const S = partById.get(id).side || 'L';
      if (!adhoc) { offer = T; renderInfo(); return; }
      if (cur && cur.T === T && cur.sides.includes(S)) { renderInfo(); return; }
      (async () => { for (const x of [...T.ids.L, ...T.ids.R]) if (!meshes.has(x)) await ensure(x); focusView(show(T, S)); })();
      return;
    }
    if (!T) { if (cur) { cur = null; buildSelected(); renderInfo(); syncList(); } return; }
    const S = (partById.get(id).side) || 'L';
    if (cur && cur.T === T && cur.sides.includes(S) && !fromList) { renderInfo(); return; }
    const res = show(T, S);
    if (fromList) focusView(res);
  }
  async function pickFromList(T) {
    const S = sideMode === 'R' ? 'R' : 'L';
    const id = T.ids[S][0]; if (!id) return;
    for (const x of [...T.ids.L, ...T.ids.R]) await ensure(x);
    fromList = true;
    try { select(id); } finally { fromList = false; }
  }
  function buildUI() {
    const box = $('tpList'); box.innerHTML = '';
    for (const g of TP_GROUPS) {
      const h = document.createElement('div'); h.className = 'tpGrp'; h.textContent = g; box.appendChild(h);
      for (const T of TRIGGERS.filter(t => t.g === g)) {
        const d = document.createElement('div'); d.className = 'tpItem'; d.dataset.key = T.key;
        d.innerHTML = `<i></i><span>${T.ko}</span><em>${T.en}</em>`;
        d.onclick = () => { pickFromList(T); document.body.classList.remove('menu-open'); };
        box.appendChild(d);
      }
    }
    $('tpSide').querySelectorAll('button').forEach(b => b.onclick = () => {
      sideMode = b.dataset.s; syncList(); buildOverview();
      if (cur) { const res = show(cur.T, sideMode === 'B' ? cur.sides[0] : sideMode); focusView(res); }
      markDirty();
    });
    const det = $('tpSec');
    det.addEventListener('toggle', async () => {
      open = det.open;
      if (open) {
        for (const T of TRIGGERS) for (const id of [...T.ids.L, ...T.ids.R]) if (!meshes.has(id)) await ensure(id);
        buildOverview();
        const sel = getSelected(); if (sel) onSelect(sel);
      } else { cur = null; adhoc = false; clear(ovGroup); buildSelected(); const sel = getSelected(); offer = sel ? partToTP.get(sel) || null : null; renderInfo(); syncList(); }
      markDirty();
    });
  }
  buildUI();

  // 개요 표식 클릭(화면 좌표) → 해당 근육 선택
  const rc = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function hit(cx, cy) {
    if (!open || !ovGroup.children.length) return false;
    const r = document.getElementById('c').getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    rc.setFromCamera(ndc, camera);
    // 표식은 작으므로 화면상 거리로 판정
    let best = null, bd = 14;
    const v = new THREE.Vector3();
    for (const m of ovGroup.children) {
      v.copy(m.position).applyMatrix4(root.matrixWorld).project(camera);
      if (v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * r.width + r.left, sy = (-v.y * 0.5 + 0.5) * r.height + r.top;
      const dd = Math.hypot(sx - cx, sy - cy); if (dd < bd) { bd = dd; best = m; }
    }
    if (!best) return false;
    const { key, S } = best.userData.tp, T = TRIGGERS.find(t => t.key === key);
    const id = T.ids[S][0]; if (!id) return false;
    fromList = true; try { select(id); } finally { fromList = false; }
    return true;
  }
  // 개요 표식의 GPU 피킹 방해 방지
  function hideForPick(f) { const v = group.visible; group.visible = false; try { return f(); } finally { group.visible = v; } }

  function tick(now) {
    if (!on() || !cur) return false;
    U.time.value = now / 1000;
    const k = 1 + 0.5 * (0.5 + 0.5 * Math.sin(now / 260));
    for (const h of halos) { h.scale.setScalar(26 * k); h.material.opacity = 0.9 - 0.45 * (k - 1) / 0.5; }
    return true;
  }
  // 다른 기능(근막조작 등)에서 쓰는 위치 계산: 위치 지정(spec) → 근육·뼈 겉면 위의 점과 바깥 방향
  function locate(spec, S, objs, back = 0) {
    const f = frame(spec, S); if (!f) return null;
    const [o0, d] = f.at(0, 0);
    const o = o0.clone().addScaledVector(d, -back);   // 몸 바깥 멀리서 시작
    const p = cast(o, d, objs || surfaceMeshes(), 400 + back);
    return p ? { p, dir: f.dir.clone().normalize() } : null;
  }
  return { onSelect, tick, hit, hideForPick, group, locate, surfaceMeshes };
}
