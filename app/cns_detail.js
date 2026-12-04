// 척수 도식: 숨뇌 아래(큰구멍)부터 척추관 중심을 따라 척수원뿔(L1–L2)까지, 그 아래 종말끈·경막주머니.
// 척추관 위치는 척수신경 뿌리(nerves_detail.js)와 같은 기준(척추뼈 경계상자 앞뒤 53%)을 써서 뿌리와 이어지게 한다.
import * as THREE from 'three';

export function buildCNSDetail({ get, add, lerp, merge, push }) {
  const canal = (n) => { const g = get(n); return [(g.mn[0] + g.mx[0]) / 2, g.mn[1] + 0.53 * (g.mx[1] - g.mn[1]), (g.mn[2] + g.mx[2]) / 2]; };
  const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
  const V = ['atlas', 'axis', ...['third', 'fourth', 'fifth', 'sixth', 'seventh'].map(o => `${o} cervical vertebra`), ...ORD.map(o => `${o} thoracic vertebra`), ...ORD.slice(0, 5).map(o => `${o} lumbar vertebra`)];
  const C = V.map(canal);
  const hb = get('segment of hindbrain');
  const top = [0, (hb ? (hb.mn[1] + hb.mx[1]) / 2 : C[0][1]) + 2, (hb ? hb.mn[2] : C[0][2] + 14) + 6];   // 숨뇌 아래 끝(큰구멍 높이)
  // 이웃 평균으로 경로를 부드럽게 (척추뼈 모양 차이로 생기는 들쭉날쭉 제거)
  const sm = C.map((p, i) => i === 0 || i === C.length - 1 ? p : [0, (C[i - 1][1] + 2 * p[1] + C[i + 1][1]) / 4, p[2]]);
  const iL2 = V.indexOf('second lumbar vertebra');
  const coneZ = lerp(C[iL2 - 1], C[iL2], 0.5)[2];                       // 척수 끝: L1–L2 사이
  const cordPts = [top, ...sm.slice(0, iL2)].map(p => [0, p[1], p[2]]);
  cordPts.push([0, lerp(C[iL2 - 1], C[iL2], .5)[1], coneZ]);
  // 반지름(가로 rx, 앞뒤 ry): 목팽대 C4–T1, 허리팽대 T10–T12, 척수원뿔에서 가늘어짐
  const zOf = (n) => canal(n)[2];
  const zC4 = zOf('fourth cervical vertebra'), zT1 = zOf('first thoracic vertebra'), zT3 = zOf('third thoracic vertebra');
  const zT9 = zOf('ninth thoracic vertebra'), zT11 = zOf('eleventh thoracic vertebra'), zL1 = zOf('first lumbar vertebra');
  const bump = (z, a, b, w) => { const m = (a + b) / 2, h = Math.abs(a - b) / 2 + w; return Math.max(0, 1 - Math.pow((z - m) / h, 2)); };
  const rx = (z) => z < zL1 + 6 ? Math.max(0.9, 5.6 * (z - coneZ) / (zL1 + 6 - coneZ)) : 4.6 + 2.6 * bump(z, zC4, zT1, 10) + 1.6 * bump(z, zT9 - 10, zT11, 4) + (z > zC4 + 10 ? 0.8 : 0);
  const ry = (z) => z < zL1 + 6 ? Math.max(0.8, 4.4 * (z - coneZ) / (zL1 + 6 - coneZ)) : 4.0 + 1.0 * bump(z, zC4, zT1, 10) + 0.6 * bump(z, zT9 - 10, zT11, 4);

  // 타원 단면 관 + 앞정중틈새(앞면 얕은 홈)
  function cordGeo(pts, rxf, ryf, groove = true, ends = [0.6, 0.3]) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal');
    const n = Math.ceil(curve.getLength() / 2), seg = 28, pos = [], idx = [];
    const X = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i <= n; i++) {
      const t = i / n, c = curve.getPointAt(t), T = curve.getTangentAt(t);
      const B = new THREE.Vector3().crossVectors(T, X).normalize();          // 앞뒤 방향(y 근처)
      const A = new THREE.Vector3().crossVectors(B, T).normalize();          // 가로(x)
      const a0 = rxf(c.z), b0 = ryf(c.z), cap = i === 0 ? ends[0] : i === n ? ends[1] : 1;
      for (let j = 0; j < seg; j++) {
        const th = j / seg * Math.PI * 2;
        let ca = Math.cos(th), sb = Math.sin(th);
        const front = B.y > 0 ? -sb : sb;                                   // 앞(-y)쪽이 1
        let k = 1; if (groove && front > 0.96) k = 0.78;                    // 앞정중틈새
        if (groove && front < -0.985) k = 0.9;                              // 뒤정중고랑
        const q = c.clone().addScaledVector(A, ca * a0 * k * cap).addScaledVector(B, sb * b0 * k * cap);
        pos.push(q.x, q.y, q.z);
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = (i + 1) * seg + j, c2 = (i + 1) * seg + (j + 1) % seg, d = i * seg + (j + 1) % seg; idx.push(a, b, d, b, c2, d); }
    const e0 = curve.getPointAt(0), e1 = curve.getPointAt(1), b0 = pos.length / 3; pos.push(e0.x, e0.y, e0.z, e1.x, e1.y, e1.z);
    for (let j = 0; j < seg; j++) { idx.push(b0, (j + 1) % seg, j); idx.push(b0 + 1, n * seg + j, n * seg + (j + 1) % seg); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  // 구간별로 나누어 각각 클릭·설명되게 (목·가슴·허리엉치 척수 + 척수원뿔)
  const curve = new THREE.CatmullRomCurve3(cordPts.map(p => new THREE.Vector3(...p)), false, 'centripetal');
  const TS = []; for (let k = 0; k <= 600; k++) TS.push(curve.getPointAt(k / 600).z);
  const tAt = (z) => { for (let k = 1; k <= 600; k++) if (TS[k] <= z) return (k - 1 + (TS[k - 1] - z) / Math.max(1e-6, TS[k - 1] - TS[k])) / 600; return 1; };
  const zs = (z0, z1) => { const t0 = Math.max(0, tAt(z0)), t1 = Math.min(1, tAt(z1)), P = []; for (let k = 0; k <= 30; k++) { const p = curve.getPointAt(t0 + (t1 - t0) * k / 30); P.push([p.x, p.y, p.z]); } return P; };
  const zC8 = lerp(canal('seventh cervical vertebra'), canal('first thoracic vertebra'), .3)[2];
  const zT12 = zOf('twelfth thoracic vertebra') + 12;
  const seg = [
    ['cervical', 'cervical spinal cord (C1–C8)', '목척수(C1–C8)', '숨뇌에 이어 큰구멍 아래부터 시작. C4–T1의 목팽대(팔신경얼기가 나오는 곳)는 굵음. 목 척수 손상 시 팔다리 모두 마비(사지마비), C3–C5 위 손상은 호흡 마비', top[2] + 1, zC8],
    ['thoracic', 'thoracic spinal cord (T1–T12)', '가슴척수(T1–T12)', '가장 가늘고 긴 부분. 갈비사이신경을 내고, 옆뿔(T1–L2)에 교감신경 세포가 있음. 척수 분절이 척추뼈보다 1–2마디 위에 있음(T10 분절 ≈ T8 척추뼈)', zC8, zT12],
    ['lumbosacral', 'lumbosacral spinal cord & conus medullaris', '허리엉치척수·척수원뿔', '허리팽대(다리로 가는 신경)와 엉치 분절이 T11–L1 척추뼈 높이에 몰려 있고, L1–L2에서 원뿔 모양으로 끝남. 그 아래로는 말총(신경뿌리)만 있어 요추천자(척수액 검사)는 L3–L4 사이에서 함', zT12, coneZ - 2],
  ];
  seg.forEach(([key, en, ko, fn, z0, z1], i) => {
    const pts = zs(z0, z1);
    push(`C_cord_${key}`, en, ko, 'cns', fn, cordGeo(pts, rx, ry, true, [i === 0 ? 0.85 : 1, i === seg.length - 1 ? 0.3 : 1]));
  });
  // 종말끈: 척수원뿔 끝 → 꼬리뼈 뒤
  const sac = get('sacrum'), cx = get('coccyx') || get('first coccygeal vertebra');
  const sacTop = [0, sac.mn[1] + 0.62 * (sac.mx[1] - sac.mn[1]), sac.mx[2] - 14];
  const s2 = [0, sac.mn[1] + 0.78 * (sac.mx[1] - sac.mn[1]), sac.mn[2] + 0.62 * (sac.mx[2] - sac.mn[2])];
  const tail = cx ? [0, (cx.mn[1] + cx.mx[1]) / 2 + 4, cx.mx[2]] : [0, sac.mx[1] - 6, sac.mn[2] + 4];
  const filum = [[0, cordPts[cordPts.length - 1][1], coneZ], ...C.slice(iL2).map(p => [0, p[1] + 3, p[2]]), sacTop, s2, tail];
  push('C_filum', 'filum terminale', '종말끈', 'cns', '척수원뿔 끝에서 꼬리뼈까지 이어지는 가는 섬유끈(연질막). 척수를 아래로 고정함. 말총 신경뿌리들 사이 가운데를 지나감', cordGeo(filum, () => 0.7, () => 0.7, false));
  // 경막주머니(척수경막): 큰구멍~S2, 반투명하게 보이도록 반지름 큰 관 — 별도 부품(숨기기 가능)
  const duraPts = [[0, top[1], top[2] + 4], ...sm.map(p => [0, p[1] + 1, p[2]]), sacTop, s2];
  const dr = (z) => z < sac.mx[2] ? Math.max(2.5, 7 * (z - s2[2]) / (sac.mx[2] - s2[2])) : z > zC4 ? 9.5 : 8.5;
  push('C_dura', 'spinal dura mater (dural sac)', '척수경막(경막주머니)', 'cns', '척수와 말총을 감싸는 질긴 막 주머니. 큰구멍에서 S2 높이까지. 그 안(거미막밑공간)에 뇌척수액이 차 있음. 경막 밖 지방층이 경막외마취 자리', cordGeo(duraPts, dr, (z) => dr(z) * 0.85, false), '', { op: 0.28 });
}
