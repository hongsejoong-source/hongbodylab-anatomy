// 몸통 층별 깊이지도(tools/trunk_surface.py → trunk_surface.js)를 쓰는 공용 도구: 근육·신경을 실제 층 위치에 놓는 데 사용
import { TRUNK } from './trunk_surface.js';

export function trunkLayers(get, safe = (l, f) => f()) {
  // ============================================ 몸통 층별 깊이지도(tools/trunk_surface.py): 실제 뼈·근육에서 잰 반지름
  // φ: 0°=정면, 90°=옆, 180°=등 / 층(바깥→안): T 등세모근 안쪽면 > L·U 넓은등근 바닥면 > Ei 배바깥빗근 안쪽면 > B 뼈
  const clampN = (v, a, b) => Math.min(b, Math.max(a, v));
  const smt = (a, b, x) => { const t = clampN((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const gz = (z) => clampN((z - TRUNK.z0) / TRUNK.dz, 0, TRUNK.nz - 1.001);
  const trR = (k, z, ph, strict = false) => {
    const A = TRUNK[k], W = TRUNK.np, y = gz(z), x = clampN(ph / TRUNK.dp, 0, W - 1.001), i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const a = A[j * W + i], b = A[j * W + i + 1], c = A[(j + 1) * W + i], d = A[(j + 1) * W + i + 1];
    if (strict && !(a > 0 && b > 0 && c > 0 && d > 0)) return 0;   // 그 층이 없는 곳(가장자리 포함)
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  };
  const cyAt = (z) => { const y = gz(z), j = Math.floor(y); return TRUNK.cy[j] + (TRUNK.cy[j + 1] - TRUNK.cy[j]) * (y - j); };
  const byPh = (arr, ph) => { const x = clampN(ph / TRUNK.dp, 0, arr.length - 1.001), i = Math.floor(x); return arr[i] + (arr[i + 1] - arr[i]) * (x - i); };
  const pc = (r, ph, z, s) => { const a = ph * Math.PI / 180; return [s * r * Math.sin(a), cyAt(z) - r * Math.cos(a), z]; };
  const phOfX = (x, z, k) => { let r = trR(k, z, 10) || 100, ph = 0; for (let n = 0; n < 4; n++) { ph = Math.asin(clampN(Math.abs(x) / r, 0, 1)) * 180 / Math.PI; r = trR(k, z, ph); } return ph; };
  const pbY = (x, z) => { const W = TRUNK.npx, gx = clampN(Math.abs(x) / TRUNK.px, 0, W - 1.001), y = gz(z), i = Math.floor(gx), j = Math.floor(y), fx = gx - i, fy = y - j, A = TRUNK.pb;
    return (A[j * W + i] * (1 - fx) + A[j * W + i + 1] * fx) * (1 - fy) + (A[(j + 1) * W + i] * (1 - fx) + A[(j + 1) * W + i + 1] * fx) * fy; };
  // 갈비활(갈비뼈 아래 가장자리)·엉덩뼈능선 높이, 위앞엉덩뼈가시(ASIS)
  const cmZ = (ph) => byPh(TRUNK.cm, ph), icZ = (ph) => byPh(TRUNK.ic, ph);
  let phASIS = 60; for (let j = 0; j < TRUNK.ic.length; j++) if (TRUNK.icHas[j] && TRUNK.ic[j] > 880) { phASIS = j * TRUNK.dp; break; }
  const zPT = icZ(14) + 4;                       // 두덩결절 높이
  // 배 근육 아래 가장자리: ASIS보다 뒤는 엉덩뼈능선, 앞은 샅고랑인대(ASIS → 두덩결절)
  const lowZ = (ph) => ph >= phASIS ? icZ(ph) + 2 : zPT + (icZ(phASIS) + 2 - zPT) * smt(0, 1, (ph - 10) / (phASIS - 10)) * 0.92 + (icZ(phASIS) + 2 - zPT) * 0.08 * (ph - 10) / (phASIS - 10);
  // 배곧은근 위치(좌우 공용): 두덩뼈 위 ~ 5–7번 갈비연골
  const RECT = {};
  safe('rectus frame', () => {
    const hip = get('left hip bone'), st = get('body of sternum');
    RECT.zp = hip.mn[2] + 0.30 * (hip.mx[2] - hip.mn[2]); RECT.zt = st.mn[2] + 10; RECT.H = RECT.zt - RECT.zp;
    RECT.inner = (t) => 5 + 5 * t; RECT.outer = (t) => RECT.inner(t) + 26 + 52 * Math.pow(t, 1.15);
    RECT.T = (t) => 12;                          // 최대 두께
    // 배곧은근 앞면: 배바깥빗근 널힘줄(앞집) 바로 아래. 윗부분(갈비연골 위)은 연골 바깥에 얹힘
    RECT.outR = (z, ph) => { const b = z > cmZ(ph) - 20 ? trR('B', z, ph) : 0, pm = trR('P', z, ph, true); const r = Math.max(trR('EiF', z, ph) - 0.6, b > 0 ? b + 12.5 : 0); return pm > 0 ? Math.min(r, Math.max(pm - 0.8, b > 0 ? b + 3 : 0)) : r; };   // 윗끝은 큰가슴근 아래
    RECT.phLat = (z) => phOfX(RECT.outer(clampN((z - RECT.zp) / RECT.H, 0, 1)), z, 'EiF');   // 바깥 가장자리(반달선)의 φ
  });

  return { clampN, smt, gz, trR, cyAt, byPh, pc, phOfX, pbY, cmZ, icZ, phASIS, zPT, lowZ, RECT, TRUNK };
}
