// 팔다리 신경 경로를 층(깊이)에 맞게 보정한다. (깊이지도: tools/limb_surface.py → limb_surface.js)
//  · 모든 팔다리 신경: 뼈 바깥면(Bo)보다 안으로 들어가지 않게 밀어냄
//  · 피부신경(표층): 근막을 뚫고 나온 뒤 구간은 근육 바깥면(M) 바로 위 = 피부밑 층에 놓음
import { LIMB, LIMB_NT, LIMB_NA } from './limb_surface.js';
import { TRUNK } from './trunk_surface.js';

// 엉치뼈 앞면(골반면)·뒷면 y (tools/trunk_surface.py 측정값)
const zi = (z) => Math.min(TRUNK.nz - 1.001, Math.max(0, (z - TRUNK.z0) / TRUNK.dz));
const prof = (A, z) => { const x = zi(z), i = Math.floor(x); return A[i] + (A[i + 1] - A[i]) * (x - i); };
export const SACRUM = { saY: (z) => prof(TRUNK.sa, z), spY: (z) => prof(TRUNK.sp, z) };
// 엉치신경얼기(궁둥구멍근 앞면, 앞엉치뼈구멍 가쪽) → 큰궁둥구멍(궁둥구멍근 위: 위볼기신경 / 아래: 궁둥·아래볼기·뒤넙다리피부·음부신경)
export const PLX = (sg) => [sg * 40, SACRUM.saY(866) - 9, 864];
export const GSF = (sg, upper = false) => upper ? [sg * 50, -40, 858] : [sg * 52, -34, 840];

const SEGS = ['arm', 'forearm', 'thigh', 'leg'];
const F = {};
for (const k in LIMB) {
  const S = LIMB[k], d = S.B.map((v, i) => v - S.A[i]), L = Math.hypot(...d);
  F[k] = { ...S, u: d.map(v => v / L), L };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function locate(sd, p) {
  let best = null;
  for (const seg of SEGS) {
    const S = F[`${sd}_${seg}`]; if (!S) continue;
    const w = p.map((v, i) => v - S.A[i]), t = dot(w, S.u) / S.L;
    if (t < 0 || t > 1) continue;
    const rv = w.map((v, i) => v - S.u[i] * t * S.L), r = Math.hypot(...rv);
    if (r > S.rmax) continue;
    const ang = ((Math.atan2(dot(rv, S.e2), dot(rv, S.e1)) * 180 / Math.PI) + 360) % 360;
    const score = r / S.rmax;
    if (!best || score < best.score) best = { seg, S, t, r, ang, dir: r > 1e-6 ? rv.map(v => v / r) : S.e1, score };
  }
  return best;
}
function sample(S, key, t, ang) {
  const A = S[key], gt = Math.min(LIMB_NT - 1.001, Math.max(0, t * (LIMB_NT - 1))), ga = ang / (360 / LIMB_NA);
  const i = Math.floor(gt), fi = gt - i, j = Math.floor(ga) % LIMB_NA, fj = ga - Math.floor(ga), j2 = (j + 1) % LIMB_NA;
  const at = (a, b) => A[a * LIMB_NA + b];
  return (at(i, j) * (1 - fj) + at(i, j2) * fj) * (1 - fi) + (at(i + 1, j) * (1 - fj) + at(i + 1, j2) * fj) * fi;
}
export function densify(pts, step = 18) {
  const out = [pts[0]];
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / step));
    for (let s = 1; s <= n; s++) out.push(a.map((v, i) => v + (b[i] - v) * s / n));
  }
  return out;
}
// skin: { seg: [tFrom, tTo] } — 이 구간에서 피부밑(근육 바깥면 + depth)으로 올림. 경계는 부드럽게 이어짐
export function layerPath(sd, pts, rad, skin = null, depth = 1.2) {
  const P = densify(pts);
  const R = P.map(p => {
    const L = locate(sd, p); if (!L) return null;
    const bmin = sample(L.S, 'Bo', L.t, L.ang) + rad + 1.5;
    let r = Math.max(L.r, bmin);                                              // 뼈 밖
    const sk = skin && skin[L.seg];
    if (sk) {
      const ramp = 0.06, w = Math.min(1, Math.max(0, (L.t - sk[0]) / ramp + 1)) * Math.min(1, Math.max(0, (sk[1] - L.t) / ramp + 1));
      r = r + (sample(L.S, 'M', L.t, L.ang) + rad + depth - r) * Math.min(1, w);
    }
    return { L, r, bmin };
  });
  // 반지름을 경로를 따라 부드럽게(이웃 평균) — 급한 꺾임 방지
  const rs = R.map(x => x && x.r);
  for (let pass = 0; pass < 2; pass++) for (let k = 1; k < rs.length - 1; k++) if (R[k] && R[k - 1] && R[k + 1] && R[k - 1].L.seg === R[k].L.seg && R[k + 1].L.seg === R[k].L.seg)
    rs[k] = Math.max(R[k].bmin, (rs[k - 1] + rs[k] * 2 + rs[k + 1]) / 4);
  return P.map((p, k) => {
    if (!R[k]) return p;
    const { L } = R[k], c = L.S.A.map((v, i) => v + L.S.u[i] * L.t * L.S.L);
    return c.map((v, i) => v + L.dir[i] * rs[k]);
  });
}
// 신경별 피부밑 구간(근막을 뚫고 나오는 위치 기준)
export const SKIN = {
  med_ant_cut: { arm: [0.45, 1], forearm: [0, 1] },        // 위팔 중간에서 근막을 뚫음(자쪽피부정맥과 함께)
  lat_ant_cut: { arm: [0.88, 1], forearm: [0, 1] },        // 팔꿈치에서 위팔두갈래근 힘줄 가쪽으로 나옴
  superficial_radial: { forearm: [0.62, 1] },              // 아래팔 먼쪽 1/3에서 위팔노근 힘줄 밑으로 나옴
  lat_fem_cut: { thigh: [0.12, 1] },                       // ASIS 아래 약 10cm에서 넙다리근막을 뚫음
  post_fem_cut: { thigh: [0.22, 1] },                      // 큰볼기근 아래부터 넙다리근막 바로 밑·위를 따라 내려감
  sural: { leg: [0.42, 1] },                               // 종아리 중간에서 근막을 뚫고 작은두렁정맥과 함께
  sup_fibular: { leg: [0.62, 1] },                         // 종아리 먼쪽 1/3에서 근막을 뚫고 발등으로
  femoral: { leg: [0.02, 1] },                             // 두렁신경: 무릎 안쪽에서 피부밑으로 나와 큰두렁정맥과 함께
};
