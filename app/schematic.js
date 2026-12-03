// 말초신경·림프계 도식 레이어: BodyParts3D에 없는 구조를 뼈·장기 위치를 기준으로 개략적으로 생성한다.
// (실제 스캔 모델이 아닌 "위치·경로 도식"이다.)
import * as THREE from 'three';
import { buildNerveDetail } from './nerves_detail.js';
import { buildExtraMuscles } from './muscles_extra.js';
import { layerPath, SKIN, PLX, GSF } from './limb_layers.js';
const LIMB_NERVES = new Set(['median', 'ulnar', 'radial', 'musculocutaneous', 'axillary', 'femoral', 'sciatic', 'fibular', 'med_ant_cut', 'lat_ant_cut', 'post_interosseous', 'superficial_radial', 'ant_interosseous', 'lat_fem_cut', 'post_fem_cut', 'sural', 'sup_fibular', 'deep_fibular', 'med_plantar', 'lat_plantar']);

export function buildSchematic(parts) {
  const byEn = new Map();
  for (const p of parts) if (!byEn.has(p.en)) byEn.set(p.en, p);
  const get = (n) => byEn.get(n);
  const ctr = (n) => { const p = get(n); if (!p) throw new Error('missing ' + n); return [0, 1, 2].map(i => (p.mn[i] + p.mx[i]) / 2); };
  const add = (a, ...ds) => { const r = a.slice(); for (const d of ds) for (let i = 0; i < 3; i++) r[i] += d[i]; return r; };
  const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const out = [];
  const nameKo = { left: '왼쪽', right: '오른쪽' };

  // 굵기가 끝으로 갈수록 가늘어지고 굴곡이 자연스러운 관 + 곁가지(분기)
  function roundTube(P, r0, r1, seg = 7, wobble = 0.07) {
    const curve = new THREE.CatmullRomCurve3(P, false, 'centripetal');
    const len = curve.getLength(), n = Math.max(8, Math.ceil(len / 4));
    const fr = curve.computeFrenetFrames(n, false);
    const pos = [], idx = [];
    const ph = (P[0].x * 0.37 + P[0].y * 0.21 + P[0].z * 0.13) % 6.28;
    for (let i = 0; i <= n; i++) {
      const t = i / n, c = curve.getPointAt(t);
      let r = (r0 + (r1 - r0) * Math.pow(t, 0.85)) * (1 + wobble * Math.sin(t * 13 + ph));
      if (i === 0) r *= 0.55; if (i === n) r *= 0.5;                 // 끝은 둥글게 마무리
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * Math.PI * 2, q = c.clone().addScaledVector(fr.normals[i], Math.cos(a) * r).addScaledVector(fr.binormals[i], Math.sin(a) * r);
        pos.push(q.x, q.y, q.z);
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = (i + 1) * seg + j, c2 = (i + 1) * seg + (j + 1) % seg, d = i * seg + (j + 1) % seg; idx.push(a, b, d, b, c2, d); }
    // 양 끝 뚜껑
    const e0 = c0(curve, 0), e1 = c0(curve, 1); const b0 = pos.length / 3; pos.push(e0.x, e0.y, e0.z, e1.x, e1.y, e1.z);
    for (let j = 0; j < seg; j++) { idx.push(b0, (j + 1) % seg, j); idx.push(b0 + 1, n * seg + j, n * seg + (j + 1) % seg); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  const c0 = (curve, t) => curve.getPointAt(t);
  function tube(pts, radius, branch = true) {
    const P = pts.map(p => new THREE.Vector3(...p));
    const curve = new THREE.CatmullRomCurve3(P, false, 'centripetal');
    const len = curve.getLength();
    const geos = [roundTube(P, radius, radius * 0.6)];
    if (branch && radius >= 1.1 && len > 90) {
      // 말단 가지: 진행 방향을 그대로 이어서 끝에서 가늘게 2~3갈래로 갈라짐 (옆으로 튀어나오지 않음)
      let sd = Math.floor(Math.abs(P[0].x * 7 + P[0].y * 3 + P[0].z) * 13) % 2147483646 + 1;
      const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      const e = curve.getPointAt(1), T = curve.getTangentAt(0.995).normalize();
      const s1 = new THREE.Vector3().crossVectors(T, Math.abs(T.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0)).normalize();
      const s2 = new THREE.Vector3().crossVectors(T, s1).normalize();
      const nb = radius > 2 ? 3 : 2;
      for (let k = 0; k < nb; k++) {
        const ang = (k / nb) * Math.PI * 2 + rr() * 0.8;
        const spread = s1.clone().multiplyScalar(Math.cos(ang)).addScaledVector(s2, Math.sin(ang));
        const dir = T.clone().addScaledVector(spread, 0.28 + rr() * 0.12).normalize();
        const L = (14 + rr() * 14) * Math.min(1.8, 0.6 + radius / 1.6);
        const tr = radius * 0.5;
        geos.push(roundTube([e.clone().addScaledVector(T, -1), e.clone().addScaledVector(dir, L * 0.5), e.clone().addScaledVector(dir, L)], tr, tr * 0.25, 5, 0.03));
      }
    }
    return geos.length === 1 ? geos[0] : mergeIdx(geos);
  }
  function mergeIdx(geos) { return merge(geos); }
  function merge(geos) {
    let vn = 0, inn = 0;
    for (const g of geos) { vn += g.attributes.position.count; inn += g.index.count; }
    const pos = new Float32Array(vn * 3), nor = new Float32Array(vn * 3), idx = new Uint32Array(inn);
    let vo = 0, io = 0;
    for (const g of geos) {
      pos.set(g.attributes.position.array, vo * 3); nor.set(g.attributes.normal.array, vo * 3);
      for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.array[i] + vo;
      vo += g.attributes.position.count; io += g.index.count;
    }
    const m = new THREE.BufferGeometry();
    m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (geos.every(g => g.attributes.aFib)) { // 근섬유 방향·힘줄끝 정보를 유지
      const fib = new Float32Array(vn * 3), end = new Float32Array(vn); let o = 0;
      for (const g of geos) { fib.set(g.attributes.aFib.array, o * 3); end.set(g.attributes.aEnd.array, o); o += g.attributes.position.count; }
      m.setAttribute('aFib', new THREE.BufferAttribute(fib, 3)); m.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    }
    m.setIndex(new THREE.BufferAttribute(idx, 1));
    return m;
  }
  function node(c, r, sq = 0.65) {
    const g = new THREE.SphereGeometry(r, 14, 10);
    g.scale(1, sq, 0.85); g.translate(...c); return g;
  }
  function boundsOf(g) {
    g.computeBoundingBox(); const b = g.boundingBox;
    return { mn: [b.min.x, b.min.y, b.min.z], mx: [b.max.x, b.max.y, b.max.z] };
  }
  // 신경의 층(깊이): 1 표층=피부로 나오는 가지·손발가락신경·얼굴가지, 2 중간층=팔다리 주요 줄기, 3 심층=척수신경 뿌리·갈비사이·깊은 가지·내장신경
  const NT1 = /^S_(med_ant_cut|lat_ant_cut|superficial_radial|lat_fem_cut|post_fem_cut|sural|sup_fibular|hand_digital|hand_dorsal|foot_digital|facial)_/;
  const NT2 = /^S_(median|ulnar|radial|musculocutaneous|axillary|femoral|sciatic|fibular|med_plantar|lat_plantar)_/;
  const nerveTier = (id) => NT1.test(id) ? 1 : NT2.test(id) ? 2 : 3;
  function push(id, en, ko, cat, fn, geo, sideKey, extra = {}) {
    const b = boundsOf(geo);
    if (cat === 'nerve' && extra.tier === undefined) extra = { ...extra, tier: nerveTier(id) };
    out.push({ id, en, ko, cat, fn, geometry: geo, sch: true, side: sideKey ? sideKey[0].toUpperCase() : '', mn: b.mn, mx: b.mx, ...extra });
  }
  // 간단한 결정적 난수
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function nerveSet(sd) {
    const sg = sd === 'left' ? 1 : -1;
    const med = (m) => [-sg * m, 0, 0], lat = (m) => [sg * m, 0, 0], ant = (m) => [0, -m, 0], post = (m) => [0, m, 0], dz = (m) => [0, 0, m];
    const H = get(`${sd} humerus`).ax, R = get(`${sd} radius`).ax, U = get(`${sd} ulna`).ax;
    const F = get(`${sd} femur`).ax, T = get(`${sd} tibia`).ax, Fi = get(`${sd} fibula`).ax;
    const side = nameKo[sd];
    const nv = (key, en, ko, fn, pts, r) => push(`S_${key}_${sd}`, `${sd} ${en}`, `${side} ${ko}`, 'nerve', fn, tube(LIMB_NERVES.has(key) ? layerPath(sd, pts, r, SKIN[key]) : pts, r), sd);
    const axilla = add(H[0], med(30), ant(26), dz(-30));   // 겨드랑: 부리돌기 아래·어깨밑근 앞(겨드랑동맥 주위)
    const c5 = add(ctr('fifth cervical vertebra'), lat(14));
    const clav = add(ctr(`${sd} clavicle`), post(8), dz(-6));
    const hand = (n) => add(ctr(`${sd} ${n}`));
    nv('median', 'median nerve', '정중신경', '아래팔 굽힘근·엄지 운동 지배, 엄지~넷째 손가락 손바닥쪽 감각. 손목터널증후군에서 눌리는 신경',
      [axilla, lerp(H[0], H[1], .5).map((v, i) => v + med(14)[i] + ant(8)[i]), add(H[1], med(14), ant(10)), add(lerp(R[0], R[1], .5), med(6), ant(14)), add(lerp(R[1], U[1], .5), ant(13)), add(hand('third metacarpal bone'), ant(10)), add(ctr('proximal phalanx of ' + sd + ' middle finger'), ant(8))], 2.4);
    nv('ulnar', 'ulnar nerve', '자신경(척골신경)', '손가락 세밀한 운동 근육 지배, 새끼·넷째 손가락 감각. 팔꿈치 안쪽(팔꿈치 찌릿한 부위)에서 얕게 지나감',
      [axilla, add(lerp(H[0], H[1], .5), med(18), post(6)), add(H[1], med(24), post(6)), add(lerp(U[0], U[1], .5), med(2), ant(2)), add(U[1], med(5), ant(6)), add(hand('fifth metacarpal bone'), ant(7)), add(ctr('proximal phalanx of ' + sd + ' little finger'), ant(7))], 2.3);
    nv('radial', 'radial nerve', '노신경(요골신경)', '팔꿈치·손목·손가락을 펴는 근육 지배, 손등 감각. 위팔뼈 뒤를 나선형으로 돌아 내려가 위팔뼈 골절 때 손상 위험',
      [add(axilla, post(10)), add(lerp(H[0], H[1], .35), post(15), lat(6)), add(lerp(H[0], H[1], .7), lat(14), post(2)), add(H[1], lat(14), ant(2)), add(lerp(R[0], R[1], .5), post(10), lat(4)), add(R[1], post(10)), add(hand('second metacarpal bone'), post(8))], 2.3);
    nv('musculocutaneous', 'musculocutaneous nerve', '근피신경', '위팔 굽힘근(위팔두갈래근 등) 운동, 아래팔 가쪽 피부 감각',
      [axilla, add(lerp(H[0], H[1], .4), ant(14)), add(H[1], lat(6), ant(14)), add(lerp(R[0], R[1], .5), lat(14), ant(10))], 2.0);
    nv('axillary', 'axillary nerve', '겨드랑신경(액와신경)', '어깨세모근·작은원근 운동, 어깨 바깥 피부 감각. 어깨 탈구·상완골 경부 골절 때 손상',
      [add(axilla, post(4)), add(H[0], post(20), lat(10)), add(H[0], lat(26), dz(-24))], 2.0);
    nv('phrenic', 'phrenic nerve', '가로막신경(횡격막신경)', 'C3–C5에서 나와 가로막(횡격막)을 움직이게 하는 유일한 운동신경 – 호흡의 핵심',
      [add(ctr('fourth cervical vertebra'), ant(18), lat(14)), add(ctr('fourth cervical vertebra'), ant(30), lat(18), dz(-45)), add(ctr('seventh cervical vertebra'), ant(40), lat(22), dz(-20)), add(ctr('body of sternum'), post(50), lat(36), dz(70)), add(ctr('body of sternum'), post(75), lat(48), dz(-10)), add(ctr('body of sternum'), post(85), lat(52), dz(-80))], 2.2);
    nv('vagus', 'vagus nerve', '미주신경(迷走神經, 제10뇌신경)', '심장 박동 느리게·소화관 운동·분비 조절(부교감 신경 대부분), 후두 운동·삼킴. 뇌에서 복부까지 가장 길게 뻗는 뇌신경',
      [add(ctr('atlas'), lat(16), ant(8), dz(14)), add(ctr('fifth cervical vertebra'), lat(24), ant(32)), add(ctr('seventh cervical vertebra'), lat(22), ant(40)), add(ctr('body of sternum'), post(40), lat(26), dz(60)), add(ctr('esophagus'), lat(5)), add(ctr('stomach'), lat(-6), dz(8))], 1.9);
    nv('femoral', 'femoral–saphenous nerve', '넙다리신경–두렁신경(대퇴·복재신경)', '허리신경얼기(L2–L4)에서 나와 넙다리 앞(대퇴사두근)을 움직이고 무릎~안쪽 발목 피부 감각',
      [add(ctr('third lumbar vertebra'), lat(26), post(-10)), add(ctr(`${sd} hip bone`), lat(sg === 1 ? -20 : 20), ant(40), dz(-10)), add(F[0], ant(28), med(8)), add(lerp(F[0], F[1], .5), ant(34), med(2)), add(F[1], med(36), ant(2)), add(lerp(T[0], T[1], .5), med(26)), add(T[1], med(24), dz(6))], 2.8);
    nv('obturator', 'obturator nerve', '폐쇄신경', '넙다리 안쪽 모음근 운동, 넙다리 안쪽 피부 감각',
      [add(ctr('third lumbar vertebra'), lat(26), ant(0)), add(ctr(`${sd} hip bone`), med(25), ant(20)), add(F[0], med(32), ant(4)), add(lerp(F[0], F[1], .4), med(36))], 2.0);
    nv('sciatic', 'sciatic–tibial nerve', '궁둥신경–정강신경(좌골·경골신경)', '인체에서 가장 굵고 긴 신경. 넙다리 뒤(햄스트링)·종아리·발바닥 운동과 감각. 디스크가 눌러 좌골신경통을 일으킴',
      [PLX(sg), GSF(sg), add(F[0], post(34), med(2)), add(lerp(F[0], F[1], .15), post(30)), add(lerp(F[0], F[1], .55), post(30), med(2)), add(F[1], post(30)), add(lerp(T[0], T[1], .3), post(24)), add(lerp(T[0], T[1], .75), post(22), med(8)), add(T[1], med(22), post(14)), add(ctr(`${sd} calcaneus`), ant(0), dz(-10))], 4.2);
    nv('fibular', 'common fibular nerve', '온종아리신경(총비골신경)', '궁둥신경에서 갈라져 종아리뼈 머리를 돌아 앞으로 가며 발목·발가락을 들어올림. 다리 꼬면 눌려 발 처짐 유발',
      [add(F[1], post(30), lat(2)), add(Fi[0], lat(10), post(4)), add(lerp(Fi[0], Fi[1], .3), lat(12), ant(4)), add(lerp(Fi[0], Fi[1], .7), lat(12), ant(10)), add(ctr(`${sd} third metatarsal bone`), dz(8))], 2.4);
    // 교감신경줄기
    const names = ['fifth cervical vertebra', 'seventh cervical vertebra', 'first thoracic vertebra', 'third thoracic vertebra', 'fifth thoracic vertebra', 'seventh thoracic vertebra', 'ninth thoracic vertebra', 'eleventh thoracic vertebra', 'first lumbar vertebra', 'third lumbar vertebra', 'fifth lumbar vertebra'];
    // 교감신경줄기: 목은 긴목근 앞, 가슴은 갈비뼈머리 앞, 허리는 척추뼈몸통 앞가쪽 면
    const pts = names.map(n => { const g = get(n), D = g.mx[1] - g.mn[1], f = /lumbar/.test(n) ? 0.13 : /thoracic/.test(n) ? 0.24 : 0.2, x = /lumbar/.test(n) ? 25 : 24; return [sg * x, g.mn[1] + f * D, (g.mn[2] + g.mx[2]) / 2]; });
    pts.push(add(ctr('sacrum'), lat(14), ant(18), dz(-30)));
    nv('sympathetic', 'sympathetic trunk', '교감신경줄기', '척추 양옆으로 이어진 신경절 사슬. 심박·혈압·땀·소화 등 "투쟁-도피" 반응 조절', pts, 1.7);
  }
  try { nerveSet('left'); nerveSet('right'); } catch (e) { console.warn('nerve schematic:', e.message); }
  try { buildNerveDetail({ get, ctr, add, lerp, tube, merge, push }); } catch (e) { console.warn('nerve detail:', e.message); }
  try { buildExtraMuscles({ get, ctr, push, merge }); } catch (e) { console.warn('extra muscles:', e.message); }

  // ---- 림프계
  function cluster(key, en, ko, fn, center, spread, n, r) {
    const gs = [];
    for (let i = 0; i < n; i++) gs.push(node(add(center, [(rnd() - .5) * spread[0], (rnd() - .5) * spread[1], (rnd() - .5) * spread[2]]), r * (.7 + rnd() * .6)));
    return gs;
  }
  function chain(pts, r) { return pts.map((p, i) => node(add(p, [(rnd() - .5) * 6, (rnd() - .5) * 6, (rnd() - .5) * 4]), r * (.75 + rnd() * .5))); }
  const lymphDesc = {
    cervical: '머리·목의 감염을 걸러내는 림프절. 목감기·편도염 때 부어서 만져짐(경부 림프절)',
    axillary: '팔·유방·가슴벽의 림프를 거르는 겨드랑이 림프절. 유방암 전이 평가에 중요',
    mediastinal: '폐·기관·식도 주위 림프절(가슴 중앙). 폐암·림프종 때 커질 수 있음',
    paraaortic: '대동맥 옆을 따라 복부·골반 장기와 하지 림프를 모으는 림프절',
    mesenteric: '장간막 속에서 소장·대장에서 흡수한 지방(암죽)과 림프를 걸러냄',
    iliac: '골반 장기와 다리의 림프를 모으는 엉덩 림프절',
    inguinal: '다리·외음부·아랫배의 림프를 거르는 사타구니 림프절. 다리 감염 시 부음',
    popliteal: '종아리·발의 림프를 거르는 오금(무릎 뒤) 림프절',
  };
  try {
    const ant = (m) => [0, -m, 0], dz = (m) => [0, 0, m];
    for (const sd of ['left', 'right']) {
      const sg = sd === 'left' ? 1 : -1; const side = nameKo[sd];
      const lat = (m) => [sg * m, 0, 0], ant = (m) => [0, -m, 0], post = (m) => [0, m, 0], dz = (m) => [0, 0, m], med = (m) => [-sg * m, 0, 0];
      const H = get(`${sd} humerus`).ax, F = get(`${sd} femur`).ax;
      const A = add(ctr('atlas'), lat(36), ant(32), dz(4)), B = add(ctr('seventh cervical vertebra'), lat(32), ant(38), dz(-4));
      const cerv = []; for (let i = 0; i < 7; i++) cerv.push(lerp(A, B, i / 6));
      push(`S_cervical_${sd}`, `${sd} cervical lymph nodes`, `${side} 경부 림프절`, 'lymph', lymphDesc.cervical, merge(chain(cerv, 6)), sd);
      push(`S_axillary_${sd}`, `${sd} axillary lymph nodes`, `${side} 겨드랑 림프절`, 'lymph', lymphDesc.axillary, merge(cluster('ax', '', '', '', add(H[0], med(38), ant(24), dz(-40)), [34, 24, 34], 9, 6.5)), sd);
      const hipC = ctr(`${sd} hip bone`);
      push(`S_iliac_${sd}`, `${sd} iliac lymph nodes`, `${side} 엉덩 림프절`, 'lymph', lymphDesc.iliac, merge(chain([add(hipC, med(10), ant(34), dz(24)), add(hipC, med(18), ant(42), dz(8)), add(hipC, med(26), ant(46), dz(-10)), add(hipC, med(30), ant(40), dz(-26))], 7)), sd);
      push(`S_inguinal_${sd}`, `${sd} inguinal lymph nodes`, `${side} 샅(서혜) 림프절`, 'lymph', lymphDesc.inguinal, merge(cluster('ing', '', '', '', add(F[0], ant(22), med(14), dz(6)), [34, 12, 34], 7, 6)), sd);
      push(`S_popliteal_${sd}`, `${sd} popliteal lymph nodes`, `${side} 오금 림프절`, 'lymph', lymphDesc.popliteal, merge(chain([add(F[1], post(28), dz(-6)), add(F[1], post(26), dz(-22))], 5)), sd);
    }
    const sternum = ctr('body of sternum');
    push('S_mediastinal', 'mediastinal lymph nodes', '종격동(가슴 중앙) 림프절', 'lymph', lymphDesc.mediastinal, merge(chain([0, 1, 2, 3, 4, 5, 6].map(i => add(sternum, [(i % 2 ? 12 : -12), 78 + (i % 3) * 8, 70 - i * 18])), 7)));
    const lum = ['first lumbar vertebra', 'second lumbar vertebra', 'third lumbar vertebra', 'fourth lumbar vertebra'].map(n => add(ctr(n), ant(32)));
    push('S_paraaortic', 'para-aortic lymph nodes', '대동맥곁(대동맥 주위) 림프절', 'lymph', lymphDesc.paraaortic, merge(lum.flatMap(p => [node(add(p, [-14, 0, 0]), 6.5), node(add(p, [14, 0, 0]), 6.5)])));
    const l3 = ctr('third lumbar vertebra');
    push('S_mesenteric', 'mesenteric lymph nodes', '장간막 림프절', 'lymph', lymphDesc.mesenteric, merge(cluster('mes', '', '', '', add(l3, ant(80), dz(-30)), [90, 40, 80], 14, 6)));
    // 가슴관
    const duct = [add(ctr('first lumbar vertebra'), ant(34), [-4, 0, 0])];
    for (const n of ['eleventh thoracic vertebra', 'ninth thoracic vertebra', 'seventh thoracic vertebra', 'fifth thoracic vertebra', 'third thoracic vertebra', 'first thoracic vertebra']) duct.push(add(ctr(n), ant(30), [-4, 0, 0]));
    duct.push(add(ctr('seventh cervical vertebra'), ant(40), [14, 0, 0]), add(ctr('seventh cervical vertebra'), ant(42), [26, 0, 6]));
    push('S_thoracic_duct', 'thoracic duct', '가슴관(흉관)', 'lymph', '온몸 림프의 약 3/4을 모아 왼쪽 목정맥각에서 혈액으로 되돌려 보내는 가장 큰 림프관. 장에서 흡수한 지방(암죽)도 운반', tube(duct, 2.6, false));
  } catch (e) { console.warn('lymph schematic:', e.message); }
  return out;
}
