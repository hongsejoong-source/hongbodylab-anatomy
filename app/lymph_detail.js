// 림프계 상세 도식: 림프관(선) + 부위별 림프절 무리 + 림프줄기·가슴관·오른림프관·가슴림프관팽대
// 뼈 위치를 기준으로 경로를 만들고, 팔다리 얕은 림프관은 피부 바로 밑(layerPath)으로 보낸다. 실제 스캔 모델이 아닌 경로 도식.
import * as THREE from 'three';

export function buildLymphDetail({ get, ctr, add, lerp, tube, merge, push, layerPath }) {
  const ALL = { arm: [0, 1], forearm: [0, 1], thigh: [0, 1], leg: [0, 1] };
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const jit = (p, a = 3) => add(p, [(rnd() - .5) * a, (rnd() - .5) * a, (rnd() - .5) * a]);
  // 림프절: 강낭콩 모양(살짝 납작한 타원체)
  function bean(c, r) {
    const g = new THREE.SphereGeometry(r, 12, 9);
    g.scale(1, 0.62, 1.25); g.rotateZ(rnd() * 3); g.rotateX((rnd() - .5) * 0.8); g.translate(...c); return g;
  }
  const nodes = (pts, r) => merge(pts.map(p => bean(jit(p, 4), r * (.75 + rnd() * .5))));
  const along = (a, b, n) => { const r = []; for (let i = 0; i < n; i++) r.push(lerp(a, b, n === 1 ? .5 : i / (n - 1))); return r; };
  // 림프관: 가늘고 마디(판막)가 있어 염주처럼 보이게 — 관 + 작은 볼록마디
  function vessel(pts, r = 0.75, beads = true) {
    const g = [tube(pts, r, false)];
    if (beads) {
      const P = pts.map(p => new THREE.Vector3(...p)), c = new THREE.CatmullRomCurve3(P, false, 'centripetal'), L = c.getLength();
      for (let s = 14; s < L - 8; s += 16 + rnd() * 8) { const q = c.getPointAt(s / L); const b = new THREE.SphereGeometry(r * 1.55, 7, 5); b.scale(1, 1, 1.4); b.translate(q.x, q.y, q.z); g.push(b); }
    }
    return merge(g.map(x => x.index ? x : x));
  }
  const vessels = (paths, r, beads) => merge(paths.map(p => vessel(p, r, beads)));
  const bb = (n) => get(n);
  const D = {
    vsup: '피부 바로 밑(얕은근막) 림프관. 손발 끝의 모세림프관에서 시작해 얕은정맥을 따라 올라가며 판막 때문에 마디진(염주 모양) 모양. 림프부종 마사지(도수림프배액)가 주로 다루는 층',
    vdeep: '깊은 동맥·정맥을 따라가는 깊은 림프관. 근육·뼈·관절의 림프를 모음',
  };

  for (const sd of ['left', 'right']) {
    const sg = sd === 'left' ? 1 : -1, side = sd === 'left' ? '왼쪽' : '오른쪽';
    const lat = (m) => [sg * m, 0, 0], med = (m) => [-sg * m, 0, 0], ant = (m) => [0, -m, 0], post = (m) => [0, m, 0], dz = (m) => [0, 0, m];
    const H = bb(`${sd} humerus`).ax, R = bb(`${sd} radius`).ax, U = bb(`${sd} ulna`).ax, F = bb(`${sd} femur`).ax, T = bb(`${sd} tibia`).ax, Fi = bb(`${sd} fibula`).ax;
    const skin = (pts, r = 0.75) => layerPath(sd, pts, r, ALL, 0.6);
    const P = (id, en, ko, fn, geo) => push(`L_${id}_${sd}`, `${sd} ${en}`, `${side} ${ko}`, 'lymph', fn, geo, sd);
    const man = ctr('manubrium');
    const va = add(man, lat(34), post(30), dz(26));                     // 정맥각(속목정맥 + 빗장밑정맥 합류)
    const clav = ctr(`${sd} clavicle`);
    const ax0 = add(H[0], med(40), ant(16), dz(-42));                  // 겨드랑 중심
    // ---------------- 팔
    const mc = (n) => ctr(`${sd} ${n} metacarpal bone`.replace(`${sd} `, `${sd} `));
    const fing = ['thumb', 'index finger', 'middle finger', 'ring finger', 'little finger'];
    const ph = (i) => ctr(`proximal phalanx of ${sd} ${fing[i]}`);
    const MC = ['first', 'second', 'third', 'fourth', 'fifth'].map(o => ctr(`${sd} ${o} metacarpal bone`));
    const elbowMed = add(H[1], med(30), ant(4)), elbowLat = add(H[1], lat(26), ant(6));
    const cub = add(H[1], med(26), ant(8), dz(42));                    // 팔오금위(도르래위) 림프절
    const dpn = add(clav, lat(20), ant(22), dz(-26));                  // 세모가슴근 고랑 림프절
    const api = add(clav, med(8), post(12), dz(-16));                  // 꼭대기 겨드랑 림프절
    const supP = []; // 얕은 림프관
    // 안쪽 다발(자쪽피부정맥 따라): 3·4·5 손가락 → 아래팔 안쪽 앞 → 팔오금위 림프절 → 겨드랑
    for (let k = 0; k < 3; k++) {
      const f = 2 + k;
      supP.push(skin([add(ph(f), ant(5)), add(MC[f], ant(8)), add(lerp(U[1], R[1], .3), ant(10), med(4 + k * 3)), add(lerp(U[0], U[1], .55), ant(10 - k * 2), med(8 + k * 3)), add(lerp(U[0], U[1], .2), med(10 + k * 2), ant(6)), add(elbowMed, dz(18 + k * 6)), cub, add(lerp(H[1], H[0], .45), med(22), ant(6 + k * 2)), add(lerp(H[1], H[0], .8), med(26), ant(10)), ax0]));
    }
    // 바깥 다발(노쪽피부정맥 따라): 엄지·검지 → 아래팔 가쪽 → 위팔 가쪽 → 세모가슴근 고랑 → 꼭대기 림프절
    for (let k = 0; k < 2; k++) {
      supP.push(skin([add(ph(k), ant(4), lat(2)), add(MC[k], ant(6), lat(4)), add(R[1], lat(10), ant(6 - k * 6)), add(lerp(R[0], R[1], .5), lat(12), ant(8 - k * 8)), add(elbowLat, dz(10)), add(lerp(H[1], H[0], .4), lat(16), ant(14)), add(lerp(H[1], H[0], .75), lat(14), ant(22)), dpn, api]));
    }
    // 손등 → 아래팔 뒤 → 팔꿈치에서 안쪽·가쪽으로 감아 돌기
    for (let k = 0; k < 3; k++) {
      const f = 1 + k;
      supP.push(skin([add(ph(f), post(5)), add(MC[f], post(8)), add(lerp(R[1], U[1], .5), post(10)), add(lerp(lerp(R[0], R[1], .5), lerp(U[0], U[1], .5), .5), post(12), k === 2 ? med(8) : lat(4)), add(k === 2 ? elbowMed : elbowLat, post(6), dz(25)), k === 2 ? cub : add(lerp(H[1], H[0], .4), lat(18), post(6)), k === 2 ? add(lerp(H[1], H[0], .5), med(24), ant(4)) : add(lerp(H[1], H[0], .75), lat(16), ant(10)), k === 2 ? ax0 : dpn]));
    }
    P('arm_sup', 'superficial lymphatic vessels of upper limb', '팔 얕은 림프관', D.vsup + ' — 팔: 안쪽 다발은 팔오금위·겨드랑 림프절로, 바깥 다발은 세모가슴근 고랑을 따라 꼭대기 겨드랑 림프절로', vessels(supP, 0.7, true));
    P('arm_deep', 'deep lymphatic vessels of upper limb', '팔 깊은 림프관', D.vdeep + ' — 노·자·위팔동맥을 따라 겨드랑 림프절로',
      vessels([[add(MC[2], ant(4)), add(lerp(R[1], U[1], .5), ant(6)), add(lerp(R[0], R[1], .5), med(4), ant(6)), add(H[1], ant(12), med(6)), add(lerp(H[1], H[0], .5), med(16), ant(8)), ax0],
        [add(lerp(U[1], U[0], .2), ant(4)), add(lerp(U[0], U[1], .5), ant(4), med(2)), add(H[1], ant(10), med(10))]], 0.65, true));
    P('cubital', 'cubital (supratrochlear) lymph nodes', '팔오금위(도르래위) 림프절', '팔꿈치 안쪽 위 피부밑. 손 안쪽·새끼손가락 쪽 감염 때 부어서 만져짐', nodes([cub, add(cub, dz(14), ant(3))], 4));
    P('deltopectoral', 'deltopectoral lymph node', '세모가슴근(빗장아래) 림프절', '어깨세모근과 큰가슴근 사이 고랑. 팔 바깥쪽 얕은 림프를 받음', nodes([dpn], 4));
    // 겨드랑 림프절 5무리
    P('ax_lat', 'lateral (humeral) axillary lymph nodes', '겨드랑 가쪽(위팔) 림프절', '겨드랑정맥 뒤·안쪽. 팔 대부분의 림프를 받음', nodes(along(add(H[0], med(26), ant(14), dz(-62)), add(H[0], med(34), ant(18), dz(-30)), 4), 5));
    P('ax_pec', 'pectoral (anterior) axillary lymph nodes', '겨드랑 앞(가슴근) 림프절', '작은가슴근 아래모서리. 앞가슴벽·유방 대부분의 림프를 받음 — 유방암 감시림프절', nodes(along(add(H[0], med(66), ant(38), dz(-96)), add(H[0], med(56), ant(34), dz(-60)), 4), 5));
    P('ax_sub', 'subscapular (posterior) axillary lymph nodes', '겨드랑 뒤(어깨밑) 림프절', '어깨밑동정맥을 따라. 등 위쪽·어깨 뒤 림프를 받음', nodes(along(add(H[0], med(58), post(10), dz(-100)), add(H[0], med(50), post(6), dz(-56)), 4), 5));
    P('ax_cen', 'central axillary lymph nodes', '겨드랑 중심 림프절', '겨드랑 지방 속 가운데. 가쪽·앞·뒤 무리에서 받아 꼭대기로 보냄 — 겨드랑에서 가장 잘 만져짐', nodes([add(ax0, med(14), dz(-14)), add(ax0, med(20), ant(4), dz(-2)), add(ax0, med(10), post(6), dz(-24)), add(ax0, med(24), dz(-20))], 6));
    P('ax_api', 'apical axillary lymph nodes', '겨드랑 꼭대기(빗장아래) 림프절', '빗장뼈 바로 아래 겨드랑 꼭대기. 모든 겨드랑 림프가 모였다가 빗장밑줄기로 나감', nodes(along(api, add(api, med(18), dz(8)), 3), 5));
    P('ax_vessels', 'axillary lymphatic vessels', '겨드랑 림프관(무리 사이)', '겨드랑 림프절 무리들을 잇는 림프관',
      vessels([[add(H[0], med(56), ant(34), dz(-74)), add(ax0, med(18), dz(-8)), add(ax0, med(8), dz(10)), api], [add(H[0], med(52), post(6), dz(-70)), add(ax0, med(14), post(4), dz(-10)), ax0], [add(H[0], med(30), ant(16), dz(-46)), ax0]], 0.8, true));
    // 빗장위·목
    const supc = add(clav, med(18), post(6), dz(16));
    P('supraclav', 'supraclavicular lymph nodes', '빗장위 림프절', '빗장뼈 위 오목. 왼쪽(Virchow 림프절)이 커지면 배 속 암 전이 신호일 수 있음', nodes(along(add(supc, lat(14)), add(supc, med(12), dz(4)), 3), 4.5));
    P('subclav_trunk', 'subclavian lymphatic trunk', '빗장밑 림프줄기', '겨드랑 꼭대기 림프절에서 나와 빗장밑정맥 쪽 정맥각으로 팔의 림프를 돌려보냄', vessel([api, add(api, med(14), dz(10)), add(supc, dz(-6)), va], 1.3, false));
    const atl = ctr('atlas'), c7 = ctr('seventh cervical vertebra');
    const jA = add(atl, lat(38), ant(30), dz(2)), jB = add(c7, lat(30), ant(36), dz(-8));
    P('deep_cervical', 'deep cervical lymph nodes', '깊은목 림프절(속목정맥 사슬)', '속목정맥을 따라 목빗근 밑에 사슬처럼 늘어섬. 머리·목의 모든 림프가 결국 여기로 모임. 위쪽 목두힘살근 림프절은 편도염 때 잘 부음', nodes(along(jA, jB, 8), 5.2));
    P('jugular_trunk', 'jugular lymphatic trunk', '목 림프줄기', '깊은목 림프절에서 나와 정맥각으로 머리·목 림프를 돌려보냄', vessel([jA, lerp(jA, jB, .5), jB, va], 1.2, false));
    const scm = [add(atl, lat(56), ant(18), dz(-10)), add(ctr('fourth cervical vertebra'), lat(52), ant(16))];
    P('sup_cervical', 'superficial cervical lymph nodes', '얕은목 림프절', '바깥목정맥을 따라 목빗근 위 피부밑', nodes(scm, 3.5));
    // 머리
    const O = bb('occipital bone'), Tb = bb(`${sd} temporal bone`), Mn = bb('mandible'), Mx = bb(`${sd} maxilla`), Fr = bb('frontal bone');
    const latX = (b) => sg > 0 ? b.mx[0] : b.mn[0];
    const occ = [sg * 32, O.mx[1] - 4, O.mn[2] + 30];
    const mast = [latX(Tb) - sg * 4, Tb.mx[1] - 6, Tb.mn[2] + 8];
    const par = [latX(Tb) + sg * 2, (Tb.mn[1] + Tb.mx[1]) / 2 - 20, Tb.mn[2] + 22];
    const smd = [sg * 40, Mn.mn[1] + 34, Mn.mn[2] + 6];
    P('occipital', 'occipital lymph nodes', '뒤통수 림프절', '뒤통수 위목덜미선 근처. 뒤통수 두피 림프를 받음(두피 염증·풍진 때 부음)', nodes([occ, add(occ, lat(10), dz(-6))], 3.5));
    P('mastoid', 'mastoid (retro-auricular) lymph nodes', '꼭지(귀뒤) 림프절', '귀 뒤 꼭지돌기 위. 옆머리·귀 뒤 피부 림프', nodes([mast, add(mast, dz(-8))], 3.2));
    P('parotid', 'parotid & pre-auricular lymph nodes', '귀밑샘·귀앞 림프절', '귀 앞·귀밑샘 속. 이마·관자·눈꺼풀 바깥 림프', nodes([par, add(par, dz(-14), ant(4)), add(par, dz(-26))], 3.4));
    P('submandibular', 'submandibular lymph nodes', '턱밑 림프절', '아래턱뼈 아래. 얼굴 가운데·코·입술·잇몸·혀 앞쪽 림프 — 충치·잇몸 염증 때 부음', nodes(along(smd, add(smd, ant(26), med(10)), 3), 4));
    const headV = [
      [[sg * 30, Fr.mn[1] + 6, Fr.mx[2] - 30], [sg * 52, Fr.mn[1] + 26, Fr.mx[2] - 50], [latX(Tb) + sg * 4, par[1] - 8, par[2] + 40], par],                 // 이마·관자 → 귀앞
      [[sg * 18, Fr.mn[1] + 18, Fr.mx[2] - 4], [sg * 50, (Fr.mn[1] + O.mx[1]) / 2, Fr.mx[2] - 8], [latX(Tb) + sg * 2, Tb.mx[1] - 4, mast[2] + 50], mast],         // 정수리 → 귀뒤
      [[sg * 14, O.mx[1] - 18, O.mx[2] - 8], [sg * 26, O.mx[1], O.mx[2] - 40], occ],                                                                              // 뒤통수 → 뒤통수 림프절
      [[sg * 16, Mx.mn[1] - 2, Mx.mx[2] - 12], [sg * 30, Mx.mn[1] + 2, Mx.mn[2] + 20], [sg * 38, Mn.mn[1] + 18, Mn.mn[2] + 18], smd],                             // 눈 안쪽·코 → 턱밑
      [[sg * 10, Mn.mn[1] + 2, Mn.mx[2] - 4], [sg * 26, Mn.mn[1] + 10, Mn.mn[2] + 14], smd],                                                                     // 입술 → 턱밑
      [occ, add(occ, lat(8), ant(16), dz(-30)), jA], [mast, add(mast, ant(10), dz(-14)), jA], [par, add(par, ant(4), dz(-30)), add(jA, dz(4))], [smd, add(smd, post(14), lat(4), dz(-8)), lerp(jA, jB, .25)],
      [scm[0], scm[1], lerp(jA, jB, .7)],
    ];
    P('head_vessels', 'lymphatic vessels of head & neck', '머리·목 림프관', '두피·얼굴의 얕은 림프관은 귀앞·귀뒤·뒤통수·턱밑 림프절을 거쳐 모두 깊은목 림프절로 모임', vessels(headV, 0.65, true));
    // ---------------- 몸통 벽
    const st = bb('body of sternum'), xi = ctr('xiphoid process');
    const ps = along(add(man, lat(26), post(8)), add(xi, lat(22), post(6), dz(10)), 5);
    P('parasternal', 'parasternal (internal thoracic) lymph nodes', '복장옆(속가슴) 림프절', '복장뼈 양옆 갈비사이 안쪽, 속가슴동맥을 따라. 유방 안쪽 림프 일부를 받음', nodes(ps, 3.5));
    const TV = (n) => ctr(`${n} thoracic vertebra`);
    const ic = ['third', 'fifth', 'seventh', 'ninth'].map(n => add(TV(n), lat(30), post(2)));
    P('intercostal', 'intercostal lymph nodes', '갈비사이 림프절', '갈비뼈머리 근처 뒤가슴벽. 가슴벽 뒤쪽·가슴막 림프', nodes(ic, 3.2));
    P('bronchomed_trunk', 'bronchomediastinal trunk', '기관지종격 림프줄기', '가슴 속(폐·종격·복장옆) 림프를 모아 정맥각으로', vessel([add(ps[4], dz(-4)), ps[2], ps[0], add(man, lat(26), post(22), dz(24)), va], 1.0, false));
    const ribF = (n) => bb(`${sd} ${n} rib`);
    const r6 = ribF('sixth'), r9 = ribF('ninth'), r3 = ribF('third');
    const L3 = ctr('third lumbar vertebra'), hip = bb(`${sd} hip bone`);
    const asis = [sg > 0 ? hip.mx[0] - 30 : hip.mn[0] + 30, hip.mn[1] + 8, hip.mx[2] - 30];
    const ingS = add(F[0], med(26), ant(32), dz(28));                  // 얕은샅 림프절(가로무리 중심)
    const trunkSup = [
      [[sg * 20, st.mn[1] - 14, (st.mn[2] + st.mx[2]) / 2], [sg * 70, r3.mn[1] - 16, r3.mn[2] - 20], add(H[0], med(66), ant(40), dz(-92))],                   // 가슴 앞 → 앞 겨드랑
      [[sg * 30, r9.mn[1] - 16, xi[2] - 30], [sg * 90, r6.mn[1] - 10, r6.mn[2] - 30], add(H[0], med(66), ant(36), dz(-100))],                                 // 윗배 → 앞 겨드랑
      [[sg * 50, TV('eighth')[1] + 60, TV('eighth')[2]], [sg * 100, TV('fifth')[1] + 50, TV('fifth')[2] - 10], add(H[0], med(58), post(10), dz(-104))],         // 등 위 → 뒤 겨드랑
      [[sg * 30, L3[1] - 120, L3[2] - 10], [sg * 60, asis[1] - 20, L3[2] - 50], add(ingS, lat(20), dz(4))],                                                    // 배꼽 아래 → 얕은샅
      [[sg * 40, L3[1] + 60, L3[2]], [sg * 110, L3[1] + 30, L3[2] - 40], [asis[0], asis[1] + 30, asis[2] - 20], add(ingS, lat(36), dz(6))],                       // 허리·옆구리 → 얕은샅 가쪽
    ];
    P('trunk_sup', 'superficial lymphatic vessels of trunk wall', '몸통 얕은 림프관', D.vsup + ' — 몸통: 배꼽~허리 높이를 분수령으로 위쪽은 겨드랑, 아래쪽은 샅(서혜) 림프절로 흐름', vessels(trunkSup, 0.7, true));
    // ---------------- 다리
    const TOE = ['big toe', 'second toe', 'third toe', 'fourth toe', 'little toe'];
    const tph = (i) => ctr(`proximal phalanx of ${sd} ${TOE[i]}`);
    const MT = ['first', 'second', 'third', 'fourth', 'fifth'].map(o => ctr(`${sd} ${o} metatarsal bone`));
    const malMed = add(T[1], med(26), dz(10)), malLat = add(Fi[1], lat(10), dz(10));
    const kneeMed = add(F[1], med(40), post(6)), pop = add(F[1], post(32), dz(-4));
    const ingV = add(F[0], med(30), ant(28), dz(-26));                   // 얕은샅 세로무리(두렁정맥구멍)
    const ingD = add(F[0], med(34), ant(20), dz(6));                     // 깊은샅
    const legSup = [];
    for (let k = 0; k < 4; k++) {   // 안쪽 다발(큰두렁정맥 따라)
      legSup.push(skin([add(tph(k), dz(8)), add(MT[k], dz(14), med(2)), add(malMed, ant(10 - k * 4), dz(12)), add(lerp(T[1], T[0], .5), med(24), ant(8 - k * 4)), add(lerp(T[1], T[0], .9), med(28), post(4)), add(kneeMed, dz(20)), add(lerp(F[1], F[0], .5), med(32), ant(12 - k * 3)), add(lerp(F[1], F[0], .85), med(32), ant(24)), add(ingV, dz(-6 + k * 4))]));
    }
    for (let k = 0; k < 2; k++) {   // 가쪽 다발(작은두렁정맥 따라) → 오금 림프절
      legSup.push(skin([add(tph(4 - k), dz(6)), add(MT[4 - k], dz(10), lat(4)), add(malLat, post(12)), add(lerp(Fi[1], Fi[0], .35), post(22 + k * 4), lat(4)), add(lerp(T[1], T[0], .7), post(34), lat(2 - k * 4)), pop]));
    }
    // 넙다리 가쪽·엉덩이 → 얕은샅 가로무리
    legSup.push(skin([add(lerp(F[1], F[0], .3), lat(30), ant(10)), add(lerp(F[1], F[0], .7), lat(26), ant(26)), add(F[0], lat(4), ant(36), dz(30)), add(ingS, lat(30))]));
    legSup.push(skin([add(F[0], lat(20), post(60), dz(60)), add(F[0], lat(40), post(10), dz(40)), add(F[0], lat(16), ant(34), dz(34)), add(ingS, lat(40))]));
    P('leg_sup', 'superficial lymphatic vessels of lower limb', '다리 얕은 림프관', D.vsup + ' — 다리: 안쪽 다발은 큰두렁정맥을 따라 얕은샅 림프절로, 종아리 뒤가쪽 다발은 작은두렁정맥을 따라 오금 림프절로', vessels(legSup, 0.75, true));
    P('leg_deep', 'deep lymphatic vessels of lower limb', '다리 깊은 림프관', D.vdeep + ' — 정강동맥 → 오금 → 넙다리동맥을 따라 깊은샅 림프절로',
      vessels([[add(MT[2], dz(-6)), add(T[1], post(14)), add(lerp(T[1], T[0], .5), post(18)), pop, add(lerp(F[1], F[0], .3), post(16), med(10)), add(lerp(F[1], F[0], .55), med(22), ant(6)), add(lerp(F[1], F[0], .85), med(26), ant(18)), ingD],
        [add(MT[1], dz(10)), add(T[1], ant(14), lat(4)), add(lerp(T[1], T[0], .5), ant(14), lat(10)), add(T[0], ant(10), lat(14)), pop]], 0.7, true));
    P('popliteal', 'popliteal lymph nodes', '오금 림프절', '무릎 뒤 오금 지방 속. 종아리 뒤가쪽·발 바깥쪽 림프 — 발뒤꿈치 감염 때 부음', nodes([pop, add(pop, dz(-14), med(6)), add(pop, dz(10), lat(6))], 4));
    P('ing_sup', 'superficial inguinal lymph nodes', '얕은샅(서혜) 림프절', '가로무리는 샅고랑인대 아래(배꼽 아래 배벽·엉덩이·외음부·항문 아래), 세로무리는 두렁정맥 끝(다리 대부분)에서 림프를 받음. 사타구니에서 잘 만져짐',
      nodes([...along(add(ingS, lat(44), dz(6)), add(ingS, med(12), dz(-2)), 5), ...along(add(ingV, dz(8)), add(ingV, dz(-22)), 3)], 5));
    P('ing_deep', 'deep inguinal lymph nodes', '깊은샅 림프절', '넙다리정맥 안쪽(가장 위쪽은 Cloquet 림프절). 얕은샅·다리 깊은 림프를 받아 바깥엉덩 림프절로', nodes(along(add(ingD, dz(-18)), add(ingD, dz(10), med(4)), 3), 4));
    // ---------------- 골반·배(좌우)
    const L5 = ctr('fifth lumbar vertebra'), sac = ctr('sacrum');
    const eiA = add(ingD, dz(14), post(4)), ciB = add(L5, lat(24), ant(30), dz(4));
    const eiB = lerp(eiA, ciB, .62);
    P('ext_iliac', 'external iliac lymph nodes', '바깥엉덩 림프절', '바깥엉덩동맥을 따라. 샅 림프절·다리·방광·자궁 위쪽 림프를 받음', nodes(along(eiA, eiB, 5), 4.5));
    P('int_iliac', 'internal iliac lymph nodes', '속엉덩 림프절', '속엉덩동맥 가지를 따라 골반 벽. 골반 장기(직장·방광·전립샘·자궁)·회음·엉덩이 깊은 곳 림프', nodes(along(add(sac, lat(40), ant(36), dz(14)), add(sac, lat(30), ant(30), dz(-20)), 3), 4.2));
    P('com_iliac', 'common iliac lymph nodes', '온엉덩 림프절', '온엉덩동맥을 따라 L5 높이. 바깥·속엉덩 림프절에서 받아 허리 림프절로', nodes(along(eiB, ciB, 3), 4.5));
    const lum = ['fourth', 'third', 'second', 'first'].map(n => add(ctr(`${n} lumbar vertebra`), lat(20), ant(32)));
    P('lumbar', 'lumbar (para-aortic / caval) lymph nodes', '허리(대동맥곁) 림프절', '대동맥·아래대정맥 옆을 따라 L1–L4. 다리·골반·콩팥·부신·고환/난소의 림프를 받음', nodes(lum, 5));
    P('lumbar_trunk', 'lumbar lymphatic trunk', '허리 림프줄기', '허리 림프절에서 나와 가슴림프관팽대로', vessel([add(eiA, dz(-6)), eiB, ciB, ...lum, add(ctr('first lumbar vertebra'), lat(6), ant(30), dz(18))], 1.15, false));
    P('pelvic_vessels', 'lymphatic vessels of pelvis', '골반 림프관', '샅 → 바깥엉덩 → 온엉덩 림프절을 잇는 관', vessels([[ingS, add(ingS, med(8), post(6), dz(10)), eiA], [add(ingV, dz(-10)), add(ingV, dz(10), post(4)), ingD]], 0.8, true));
  }

  // ---------------- 가운데(홑)
  const P1 = (id, en, ko, fn, geo) => push(`L_${id}`, en, ko, 'lymph', fn, geo);
  const L1 = ctr('first lumbar vertebra'), L2 = ctr('second lumbar vertebra'), T12 = ctr('twelfth thoracic vertebra'), L3 = ctr('third lumbar vertebra');
  const cis = add(lerp(L1, L2, .4), [-6, -30, 0]);
  {
    const g = new THREE.SphereGeometry(7, 16, 12); g.scale(0.75, 0.6, 2.4); g.translate(...cis);
    P1('cisterna', 'cisterna chyli', '가슴림프관팽대(암죽통)', 'L1–L2 앞 오른쪽의 주머니 모양 시작부. 양쪽 허리 림프줄기와 창자 림프줄기가 모여 가슴관이 시작됨. 지방이 섞인 우윳빛 림프(암죽)가 흐름', g);
  }
  P1('celiac', 'celiac & pre-aortic lymph nodes', '복강·대동맥앞 림프절', '복강동맥·위아래창자간막동맥 뿌리. 위·간·이자·비장·창자의 림프가 모임', merge([...along(add(T12, [0, -62, -4]), add(L1, [4, -60, -6]), 2), add(L3, [0, -56, 0])].map(p => bean(p, 5))));
  const mes = add(L3, [0, -82, -30]);
  const mesPts = []; for (let i = 0; i < 18; i++) mesPts.push(add(mes, [(rnd() - .5) * 110, (rnd() - .5) * 40, (rnd() - .5) * 90]));
  P1('mesenteric', 'mesenteric lymph nodes', '창자간막 림프절', '창자간막 속 100~200개. 작은창자에서 흡수한 지방(암죽)을 거름 — 아이들 장간막 림프절염(배꼽 주위 통증)의 자리', merge(mesPts.map(p => bean(p, 4.2))));
  P1('intestinal_trunk', 'intestinal lymphatic trunk', '창자 림프줄기', '창자간막·복강 림프절에서 나와 가슴림프관팽대로 — 암죽을 운반',
    merge([vessel([mes, add(mes, [0, 16, 30]), add(L1, [2, -58, -6]), add(cis, [0, -6, -10])], 1.2, false), ...mesPts.slice(0, 10).map(p => vessel([p, lerp(p, mes, .6), mes], 0.5, false))]));
  const duct = [add(cis, [0, 0, 16])];
  for (const n of ['eleventh', 'ninth', 'seventh', 'fifth', 'third', 'first']) duct.push(add(ctr(`${n} thoracic vertebra`), [n === 'fifth' || n === 'third' || n === 'first' ? 6 : -3, -28, 0]));
  const man = ctr('manubrium'), c7 = ctr('seventh cervical vertebra');
  const vaL = add(man, [34, 30, 26]), vaR = add(man, [-34, 30, 26]);
  duct.push(add(c7, [12, -34, -2]), add(c7, [30, -30, 8]), add(vaL, [8, 0, 10]), vaL);
  P1('thoracic_duct', 'thoracic duct', '가슴관(흉관)', '몸 림프의 약 3/4(왼쪽 위몸 + 배꼽 아래 전부)을 모아 왼쪽 정맥각(속목정맥+빗장밑정맥 합류부)으로 돌려보내는 가장 큰 림프관(길이 38–45cm). 대동맥 뒤를 따라 올라가 T5 높이에서 왼쪽으로 건너감', vessel(duct, 2.2, true));
  P1('right_duct', 'right lymphatic duct', '오른림프관', '오른쪽 머리·목·팔·가슴(몸의 1/4)의 림프를 모아 오른쪽 정맥각으로. 길이 1–2cm로 짧음', vessel([add(vaR, [-6, -4, 14]), add(vaR, [-4, 0, 6]), vaR], 2.0, false));
  const sternum = ctr('body of sternum');
  P1('mediastinal', 'mediastinal lymph nodes', '종격(가슴 가운데) 림프절', '심장·식도·대동맥 주위 앞·뒤 종격. 폐암·림프종·결핵 때 커짐', merge([0, 1, 2, 3, 4, 5].map(i => bean(add(sternum, [(i % 2 ? 12 : -12), 70 + (i % 3) * 10, 64 - i * 18]), 5.5))));
  const carina = add(ctr('fourth thoracic vertebra'), [0, -40, 0]);
  P1('tracheobronchial', 'tracheobronchial & bronchopulmonary nodes', '기관·기관지(폐문) 림프절', '기관 갈림부(용골) 위아래·폐문. 폐의 림프가 모임 — 흡연자는 탄분으로 검게 보임', merge([add(carina, [0, 0, -12]), add(carina, [-14, 2, 6]), add(carina, [14, 2, 6]), add(carina, [-44, 6, -14]), add(carina, [44, 6, -14]), add(carina, [-60, 10, -24]), add(carina, [58, 10, -24])].map(p => bean(p, 5))));
  P1('sacral', 'sacral lymph nodes', '엉치 림프절', '엉치뼈 앞(정중엉치동맥 따라). 직장·골반 뒤쪽 림프', merge(along(add(ctr('sacrum'), [0, -40, 20]), add(ctr('sacrum'), [0, -30, -24]), 3).map(p => bean(p, 3.6))));
  P1('submental', 'submental lymph nodes', '턱끝밑 림프절', '턱끝 아래 가운데. 아랫입술 가운데·턱끝·혀끝 림프', merge([add([0, get('mandible').mn[1] + 14, get('mandible').mn[2] + 2], [6, 0, 0]), add([0, get('mandible').mn[1] + 18, get('mandible').mn[2] - 2], [-6, 0, 0])].map(p => bean(p, 3.2))));
}
