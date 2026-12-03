// 말초신경 세부 가지 도식 (척수신경, 갈비사이신경, 팔신경얼기 구성, 팔·다리 가지, 손가락·발가락신경, 뇌신경 가지)
import { layerPath, SKIN, SACRUM, PLX, GSF } from './limb_layers.js';
import { trunkLayers } from './trunk_layers.js';
const LIMB_NERVES = new Set(['median', 'ulnar', 'radial', 'musculocutaneous', 'axillary', 'femoral', 'sciatic', 'fibular', 'med_ant_cut', 'lat_ant_cut', 'post_interosseous', 'superficial_radial', 'ant_interosseous', 'lat_fem_cut', 'post_fem_cut', 'sural', 'sup_fibular', 'deep_fibular', 'med_plantar', 'lat_plantar']);
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const FINGERS = [['thumb', '엄지'], ['index finger', '집게'], ['middle finger', '가운뎃'], ['ring finger', '넷째'], ['little finger', '새끼']];
const TOES = [['big toe', '엄지발가락'], ['second toe', '둘째발가락'], ['third toe', '셋째발가락'], ['fourth toe', '넷째발가락'], ['little toe', '새끼발가락']];

export function buildNerveDetail({ get, ctr, add, lerp, tube, merge, push }) {
  const safe = (label, fn) => { try { fn(); } catch (e) { console.warn('nerve detail skipped:', label, e.message); } };
  const KO = { left: '왼쪽', right: '오른쪽' };
  const has = (n) => !!get(n);
  const C = (n) => ctr(n);
  // 척주관 중심: 척추뼈 앞뒤 길이의 53% 지점(척추뼈몸통 뒷면과 고리판 사이 빈 공간)
  const canal = (n) => { const g = get(n); return [(g.mn[0] + g.mx[0]) / 2, g.mn[1] + 0.53 * (g.mx[1] - g.mn[1]), (g.mn[2] + g.mx[2]) / 2]; };
  const { saY, spY } = SACRUM;
  const TL = trunkLayers(get, safe);
  const CERV = ['atlas', 'axis', 'third cervical vertebra', 'fourth cervical vertebra', 'fifth cervical vertebra', 'sixth cervical vertebra', 'seventh cervical vertebra'];
  const THOR = ORD.map(o => `${o} thoracic vertebra`);
  const LUMB = ['first', 'second', 'third', 'fourth', 'fifth'].map(o => `${o} lumbar vertebra`);

  for (const sd of ['left', 'right']) {
    const sg = sd === 'left' ? 1 : -1, side = KO[sd];
    const med = (m) => [-sg * m, 0, 0], lat = (m) => [sg * m, 0, 0], ant = (m) => [0, -m, 0], post = (m) => [0, m, 0], dz = (m) => [0, 0, m];
    const add1 = (key, en, ko, fn, pts, r) => push(`S_${key}_${sd}`, `${sd} ${en}`, `${side} ${ko}`, 'nerve', fn, tube(LIMB_NERVES.has(key) ? layerPath(sd, pts, r, SKIN[key]) : pts, r), sd);
    const addG = (key, en, ko, fn, list, r) => push(`S_${key}_${sd}`, `${sd} ${en}`, `${side} ${ko}`, 'nerve', fn, merge(list.map(p => tube(p, r))), sd);
    const L = (n) => get(`${sd} ${n}`);
    const arm = () => ({ H: L('humerus').ax, R: L('radius').ax, U: L('ulna').ax });
    const leg = () => ({ F: L('femur').ax, T: L('tibia').ax, Fi: L('fibula').ax });
    const exitPts = {};   // 척수신경 출구 좌표

    // ---------- 척수신경 (목 C1–C8)
    safe('cervical spinal', () => {
      const names = [...CERV, null];
      names.forEach((n, i) => {
        const cp = n ? canal(n) : add(lerp(canal('seventh cervical vertebra'), canal('first thoracic vertebra'), .5));
        const gv = n ? get(n) : null;
        const ex = gv ? [cp[0] + sg * 22, cp[1] - 7, gv.mx[2] - 0.12 * (gv.mx[2] - gv.mn[2])] : add(cp, lat(22), ant(7));   // 척추사이구멍(위 척추뼈와의 사이)
        exitPts['C' + (i + 1)] = ex;
        add1(`C${i + 1}`, `cervical spinal nerve C${i + 1}`, `제${i + 1}목신경(C${i + 1})`, i < 4 ? '목신경얼기(C1–C4): 목·뒤통수 피부 감각, 목 근육 운동. C3–C5는 가로막신경을 이룸' : '팔신경얼기(C5–T1)를 이루어 어깨·팔·손의 감각과 운동을 담당', [cp, ex, add(ex, lat(16), ant(8), dz(-8))], 1.25);
      });
    });
    // ---------- 허리·엉치 신경
    safe('lumbar spinal', () => {
      LUMB.forEach((n, i) => {
        const g = get(n), cp = canal(n);
        // 척추사이구멍: 위아래 척추뼈 고리뿌리 사이 = 척추뼈몸통 바로 뒤, 아래쪽 높이
        const ex = [cp[0] + sg * 26, g.mn[1] + 0.47 * (g.mx[1] - g.mn[1]), g.mn[2] + 0.28 * (g.mx[2] - g.mn[2])];
        exitPts['L' + (i + 1)] = ex;
        const end = i < 4 ? add(C('third lumbar vertebra'), lat(26), post(-6)) : PLX(sg);
        add1(`L${i + 1}`, `lumbar spinal nerve L${i + 1}`, `제${i + 1}허리신경(L${i + 1})`, i < 4 ? '허리신경얼기(L1–L4): 넙다리신경·폐쇄신경 등으로 이어져 아랫배·넙다리 앞·안쪽을 담당' : '허리엉치신경줄기를 이뤄 궁둥신경(L4–S3)으로 합류', (i === 4 ? [cp, ex, [sg * 36, SACRUM.saY(897) - 9, 897], end] : [cp, ex, lerp(ex, end, .6), end]), 1.5);
      });
    });
    safe('sacral spinal', () => {
      const s = get('sacrum'); const dzS = s.mx[2] - s.mn[2]; const sc = PLX(sg);
      for (let k = 1; k <= 4; k++) {
        const z = s.mx[2] - (0.22 + 0.14 * (k - 1)) * dzS;
        const cp = [sg * 5, (saY(z) + spY(z)) / 2, z];                 // 엉치관
        const ex = [sg * 27, saY(z) - 4, z - 2];                         // 앞엉치뼈구멍(골반면)으로 나옴
        add1(`S${k}`, `sacral spinal nerve S${k}`, `제${k}엉치신경(S${k})`, k < 4 ? '엉치신경얼기: 궁둥신경과 음부신경 등으로 이어져 엉덩이·다리 뒤·발·골반 장기를 담당' : '골반 장기(방광·직장)의 부교감 조절, 회음 감각', [cp, ex, lerp(ex, sc, .6), k < 4 ? sc : add(C('sacrum'), lat(12), ant(30), dz(-30))], 1.4);
      }
    });
    // ---------- 갈비사이신경 T1–T12
    safe('intercostal', () => {
      for (let n = 1; n <= 12; n++) {
        const rb = L(`${ORD[n - 1]} rib`); if (!rb) continue;
        // 갈비밑고랑: 실제 갈비뼈 아래 모서리(φ별 최저 z)의 안쪽 면을 따라 뒤→앞으로 (갈비사이 혈관 아래, 속·가장속갈비사이근 사이)
        const rows = (TL.TRUNK.ribs[n] || []).filter(r => r[0] <= 168).sort((a, b) => b[0] - a[0]);
        const pts = rows.map(([ph, z, r]) => TL.pc(r - 4, ph, z + 1.5, sg));
        if (rows.length) {
          const [ph0, z0, r0] = rows[rows.length - 1];
          if (n <= 6) pts.push(TL.pc(r0 - 7, Math.max(16, ph0 - 9), z0 - 3, sg));   // 갈비연골 사이를 지나 복장뼈 옆(앞피부가지)
          else {
            // T7–T12: 갈비활 아래로 나와 배속빗근과 배가로근 사이(신경혈관면)를 따라 배곧은근집으로
            const zEnd = { 7: 1150, 8: 1112, 9: 1072, 10: 1005, 11: 965, 12: 915 }[n];
            for (let k = 1; k <= 5; k++) {
              const t = k / 5, z = z0 + (zEnd - z0) * t, phL = TL.RECT.phLat ? TL.RECT.phLat(z) : 30;
              const ph = ph0 + (phL - 3 - ph0) * t;
              const rr = TL.trR('EiF', z, ph) - 0.6 - 5.4 - 0.3;
              pts.push(TL.pc(k === 5 ? TL.RECT.outR(z, ph) - 7 : rr, ph, z, sg));          // 마지막: 배곧은근 뒷면으로 들어감
            }
          }
        }
        const v = canal(THOR[n - 1]), gT = get(THOR[n - 1]); exitPts['T' + n] = [v[0] + sg * 20, v[1] - 4, v[2] - 0.15 * (gT.mx[2] - gT.mn[2])];
        add1(`T${n}`, `${n === 12 ? 'subcostal' : 'intercostal'} nerve T${n}`, n === 12 ? '갈비밑신경(T12)' : `제${n}갈비사이신경(T${n})`, '갈비뼈 아래 모서리를 따라 달리며 가슴·배 벽의 근육 운동과 피부 감각을 담당(대상포진이 띠 모양으로 생기는 이유)', [v, exitPts['T' + n], ...pts], 1.15);
      }
    });
    // ---------- 팔신경얼기 : 뿌리 → 줄기 → 다발
    safe('brachial plexus', () => {
      const { H } = arm();
      const clav = add(C(`${sd} clavicle`), post(8), dz(-6)), axilla = add(H[0], med(30), ant(26), dz(-30));
      const j = add(C('fifth cervical vertebra'), lat(30), ant(6), dz(-18));
      const rootPts = ['C5', 'C6', 'C7', 'C8', 'T1'].map(k => exitPts[k]);
      const tr = [add(j, [0, 0, 5]), add(j, [0, 0, -2]), add(j, [0, 0, -9])];
      addG('bp_roots', 'brachial plexus roots (C5–T1)', '팔신경얼기 뿌리(C5–T1)', '목척수 5개 분절(C5–T1)에서 나온 신경뿌리. 여기서부터 어깨·팔·손의 신경이 시작됨', rootPts.map((p, i) => [p, lerp(p, tr[Math.min(2, Math.max(0, i - 1))], .5), tr[i < 2 ? 0 : i < 4 ? 1 : 2]]).map((a, i) => i === 0 || i === 1 ? [a[0], a[1], tr[0]] : i === 2 ? [a[0], a[1], tr[1]] : [a[0], a[1], tr[2]]), 1.7);
      const cl = (o) => add(clav, [0, 0, o]);
      addG('bp_trunks', 'brachial plexus trunks', '팔신경얼기 줄기(상·중·하줄기)', '뿌리가 합쳐져 위·중간·아래 3개의 줄기를 이룸. 빗장뼈 뒤를 지나감', tr.map((p, i) => [p, lerp(p, cl(4 - i * 4), .5), cl(4 - i * 4)]), 2.4);
      addG('bp_cords', 'brachial plexus cords', '팔신경얼기 다발(가쪽·안쪽·뒤다발)', '겨드랑동맥 주위를 둘러싸는 3개의 다발에서 정중·자·노·근피·겨드랑신경이 갈라짐', [[0, 6, -2], [0, -2, -6], [0, 4, 4]].map((o, i) => [cl(4 - i * 4), lerp(cl(4 - i * 4), add(axilla, o), .5), add(axilla, o)]), 2.6);
    });
    // ---------- 팔의 가지
    safe('arm branches', () => {
      const { H, R, U } = arm();
      const axilla = add(H[0], med(30), ant(26), dz(-30)), clav = add(C(`${sd} clavicle`), post(8), dz(-6));
      const sc = L('scapula');
      add1('suprascapular', 'suprascapular nerve', '어깨위신경', '가시위근·가시아래근(회전근개) 운동과 어깨관절 감각', [add(clav, med(-10), dz(8)), add(C(`${sd} scapula`), [0, 0, sc ? (sc.mx[2] - sc.mn[2]) * 0.3 : 30], post(-12)), add(C(`${sd} scapula`), [0, 18, 24])], 1.6);
      add1('long_thoracic', 'long thoracic nerve', '긴가슴신경', '앞톱니근 운동(어깨뼈 고정). 손상되면 "날개 어깨뼈"가 생김', [add(C('fifth cervical vertebra'), lat(34), ant(0), dz(-14)), add(clav, lat(5), post(10), dz(-18)), add(axilla, lat(-6), post(0), dz(-60)), add(C(`${sd} eighth rib`), lat(0), dz(8))], 1.6);
      add1('thoracodorsal', 'thoracodorsal nerve', '등가슴신경', '넓은등근 운동', [axilla, add(axilla, post(18), dz(-30)), add(C(`${sd} eighth rib`), post(6), lat(20), dz(30))], 1.5);
      add1('med_ant_cut', 'medial antebrachial cutaneous nerve', '안쪽아래팔피부신경', '아래팔 안쪽 피부 감각', [axilla, add(lerp(H[0], H[1], .5), med(24), ant(4)), add(H[1], med(30), ant(8)), add(lerp(U[0], U[1], .5), med(18), ant(10)), add(U[1], med(10), ant(10))], 1.1);
      add1('lat_ant_cut', 'lateral antebrachial cutaneous nerve', '가쪽아래팔피부신경', '근피신경의 끝가지. 아래팔 가쪽 피부 감각', [add(H[1], lat(6), ant(14)), add(lerp(R[0], R[1], .3), lat(16), ant(14)), add(R[1], lat(10), ant(10))], 1.1);
      add1('post_interosseous', 'posterior interosseous nerve', '뒤뼈사이신경', '노신경의 깊은 가지. 손목·손가락 폄근 운동', [add(H[1], lat(14), ant(2)), add(R[0], lat(10), post(4)), add(lerp(R[0], R[1], .5), post(14), lat(2)), add(R[1], post(14))], 1.5);
      add1('superficial_radial', 'superficial branch of radial nerve', '노신경 얕은가지', '손등 엄지쪽 피부 감각', [add(H[1], lat(14), ant(2)), add(lerp(R[0], R[1], .5), lat(14), ant(4)), add(R[1], lat(12), post(2)), add(C(`${sd} second metacarpal bone`), post(6), lat(4))], 1.2);
      add1('ant_interosseous', 'anterior interosseous nerve', '앞뼈사이신경', '정중신경의 깊은 가지. 긴엄지굽힘근·깊은손가락굽힘근·네모엎침근 운동', [add(H[1], med(14), ant(10)), add(lerp(R[0], R[1], .4), med(6), ant(8)), add(lerp(R[1], U[1], .5), ant(4), dz(14))], 1.4);
    });
    // ---------- 손 : 손가락신경
    safe('hand digital', () => {
      const palm = [], dorsal = [];
      FINGERS.forEach(([f, ko], i) => {
        const mc = C(`${sd} ${ORD[i]} metacarpal bone`);
        const ph = ['proximal', 'middle', 'distal'].map(k => get(`${k} phalanx of ${sd} ${f}`)).filter(Boolean).map(p => [0, 1, 2].map(a => (p.mn[a] + p.mx[a]) / 2));
        palm.push([add(mc, ant(8)), ...ph.map(c => add(c, ant(7)))]);
        dorsal.push([add(mc, post(8)), ...ph.map(c => add(c, post(7)))]);
      });
      addG('hand_digital', 'palmar digital nerves of hand', '손가락신경(손바닥쪽 지신경)', '정중·자신경에서 갈라져 손가락 끝까지 가는 감각신경. 손끝의 촉각·통증을 담당', palm, 0.95);
      addG('hand_dorsal', 'dorsal digital nerves of hand', '손등쪽 손가락신경', '노신경·자신경의 가지로 손등과 손가락 뒤쪽 피부 감각', dorsal, 0.85);
    });
    // ---------- 다리의 가지
    safe('leg branches', () => {
      const { F, T, Fi } = leg();
      add1('lat_fem_cut', 'lateral femoral cutaneous nerve', '가쪽넙다리피부신경', '넙다리 가쪽 피부 감각. 눌리면 허벅지 바깥이 저린 "감각이상 넙다리통증"', [add(C('second lumbar vertebra'), lat(26), post(-10)), add(C(`${sd} hip bone`), lat(sg > 0 ? -10 : 10), ant(46), dz(30)), add(F[0], lat(34), ant(22)), add(lerp(F[0], F[1], .4), lat(38), ant(12))], 1.6);
      add1('sup_gluteal', 'superior gluteal nerve', '위볼기신경', '중간볼기근·작은볼기근 운동(걸을 때 골반 균형)', [PLX(sg), GSF(sg, true), add(C(`${sd} hip bone`), post(34), dz(-6)), add(C(`${sd} hip bone`), post(34), lat(40), dz(10))], 1.7);
      add1('inf_gluteal', 'inferior gluteal nerve', '아래볼기신경', '큰볼기근 운동(일어서기·계단 오르기)', [PLX(sg), GSF(sg), add(F[0], post(38), lat(8)), add(F[0], post(48), lat(0), dz(26))], 1.7);
      add1('post_fem_cut', 'posterior femoral cutaneous nerve', '뒤넙다리피부신경', '넙다리 뒤쪽·엉덩이 아래 피부 감각', [PLX(sg), GSF(sg), add(F[0], post(38)), add(lerp(F[0], F[1], .5), post(36)), add(F[1], post(32))], 1.4);
      add1('pudendal', 'pudendal nerve', '음부신경', '회음부(생식기·항문) 감각과 배뇨·배변 조임근 운동', [PLX(sg), GSF(sg), add(C(`${sd} hip bone`), post(20), lat(-26 * sg < 0 ? 0 : 0), dz(-50)), add(C('sacrum'), lat(30), ant(60), dz(-85)), add(C('sacrum'), lat(12), ant(100), dz(-100))], 1.5);
      add1('sural', 'sural nerve', '장딴지신경(비복신경)', '종아리 뒤·가쪽과 발 바깥쪽 피부 감각', [add(F[1], post(30)), add(lerp(T[0], T[1], .35), post(28), lat(2)), add(lerp(T[0], T[1], .8), post(18), lat(14)), add(T[1], lat(20), post(10)), add(C(`${sd} fifth metatarsal bone`), dz(8))], 1.5);
      add1('sup_fibular', 'superficial fibular nerve', '얕은종아리신경', '종아리 가쪽 근육(긴·짧은종아리근) 운동과 발등 감각', [add(Fi[0], lat(12), post(2)), add(lerp(Fi[0], Fi[1], .4), lat(14), ant(6)), add(lerp(Fi[0], Fi[1], .85), lat(10), ant(14)), add(C(`${sd} second metatarsal bone`), dz(10))], 1.5);
      add1('deep_fibular', 'deep fibular nerve', '깊은종아리신경', '발목·발가락을 들어올리는 앞쪽 근육 운동, 첫째·둘째 발가락 사이 감각', [add(Fi[0], lat(10), ant(4)), add(lerp(T[0], T[1], .5), lat(8), ant(26)), add(T[1], ant(22), dz(8)), add(C(`${sd} first metatarsal bone`), dz(10), lat(-4))], 1.4);
      add1('med_plantar', 'medial plantar nerve', '안쪽발바닥신경', '발바닥 안쪽 근육 운동, 발바닥·엄지~셋째 발가락 감각', [add(T[1], med(22), post(14)), add(C(`${sd} calcaneus`), med(14), dz(-16)), add(C(`${sd} first metatarsal bone`), dz(-10))], 1.8);
      add1('lat_plantar', 'lateral plantar nerve', '가쪽발바닥신경', '발바닥 가쪽·깊은 근육 운동, 새끼·넷째 발가락 감각', [add(T[1], med(22), post(14)), add(C(`${sd} calcaneus`), dz(-16)), add(C(`${sd} fifth metatarsal bone`), dz(-10))], 1.8);
    });
    // ---------- 발 : 발가락신경
    safe('foot digital', () => {
      const lines = [];
      TOES.forEach(([t, ko], i) => {
        const mt = C(`${sd} ${ORD[i]} metatarsal bone`);
        const ph = ['proximal', 'middle', 'distal'].map(k => get(`${k} phalanx of ${sd} ${t}`)).filter(Boolean).map(p => [0, 1, 2].map(a => (p.mn[a] + p.mx[a]) / 2));
        lines.push([add(mt, dz(-7)), ...ph.map(c => add(c, dz(-6)))]);
      });
      addG('foot_digital', 'plantar digital nerves of foot', '발가락신경(발바닥쪽 지신경)', '발바닥 신경에서 갈라져 발가락 끝까지 가는 감각신경', lines, 0.95);
    });
    // ---------- 뇌신경 가지 (도식)
    safe('cranial', () => {
      const tb = L('temporal bone'), fb = get('frontal bone'), mdb = get('mandible'), mx = L('maxilla') || get('maxilla'), zy = L('zygomatic bone') || get('zygomatic bone');
      if (!tb || !fb) throw new Error('skull parts missing');
      const bb = (p, fx, fy, fz) => [p.mn[0] + (p.mx[0] - p.mn[0]) * fx, p.mn[1] + (p.mx[1] - p.mn[1]) * fy, p.mn[2] + (p.mx[2] - p.mn[2]) * fz];
      const fx = (f) => sd === 'left' ? f : 1 - f;           // 정중선에서 바깥쪽 비율
      const ear = add(C(`${sd} temporal bone`), ant(14), dz(-10));
      const faceY = fb.mn[1];
      const pt = (x, y, z) => [sg * x, y, z];
      const fZ = (f) => fb.mn[2] + (fb.mx[2] - fb.mn[2]) * f;
      // 얼굴신경(VII): 귀밑샘 부위에서 부채꼴로 퍼짐
      const hub = add(ear, ant(26), lat(0));
      const topZ = fb.mn[2], eyeZ = fb.mn[2] + 6, mouthZ = mdb ? (mdb.mn[2] + (mdb.mx[2] - mdb.mn[2]) * 0.7) : topZ - 45;
      addG('facial', 'facial nerve (VII) branches', '얼굴신경(VII) 가지', '표정근 운동(눈 감기·웃기·입술 움직임). 안면신경마비가 오면 얼굴 한쪽이 처짐. 귀밑샘 속에서 부채꼴로 갈라짐(측두·광대·볼·턱·목 가지)', [
        [hub, pt(60, faceY + 36, topZ + 38), pt(34, faceY + 12, topZ + 64)],
        [hub, pt(60, faceY + 20, eyeZ + 6), pt(30, faceY + 4, eyeZ + 4)],
        [hub, pt(54, faceY + 14, eyeZ - 24), pt(34, faceY + 2, eyeZ - 30)],
        [hub, pt(48, faceY + 12, mouthZ + 8), pt(22, faceY + 2, mouthZ + 4)],
        [hub, pt(44, faceY + 40, mouthZ - 14), pt(20, faceY + 20, mouthZ - 30)],
        [hub, add(hub, lat(-6), dz(-30)), add(C('fifth cervical vertebra'), lat(40), ant(30), dz(20))],
      ], 1.2);
      // 삼차신경(V)
      const tg = add(C(`${sd} temporal bone`), ant(-6), lat(-18), dz(-6));
      add1('V1', 'ophthalmic nerve V1 (supra-orbital branch)', '삼차신경 눈신경(V1)', '이마·눈 위·위눈꺼풀·코 윗부분 피부와 각막의 감각', [tg, pt(26, faceY + 62, fZ(0.18)), pt(30, faceY + 24, fZ(0.12)), pt(28, faceY + 4, fZ(0.35)), pt(26, faceY + 6, fZ(0.9))], 1.1);
      add1('V2', 'maxillary nerve V2 (infraorbital branch)', '삼차신경 위턱신경(V2)', '볼·아래눈꺼풀·윗입술·윗니·윗잇몸의 감각', [tg, pt(30, faceY + 66, fZ(0.05)), pt(32, faceY + 28, fZ(-0.12)), pt(26, faceY + 4, fZ(-0.22)), pt(20, faceY + 2, fZ(-0.5))], 1.2);
      if (mdb) add1('V3', 'mandibular nerve V3 (inferior alveolar branch)', '삼차신경 아래턱신경(V3)', '씹기근 운동과 아래턱 치아·아랫입술·턱 피부의 감각(치과 마취 부위)', [tg, pt(44, ear[1] + 10, mdb.mx[2] - 20), pt(44, bb(mdb, 0.5, 0.65, 0.3)[1], mdb.mn[2] + (mdb.mx[2] - mdb.mn[2]) * 0.6), pt(26, mdb.mn[1] + 14, mdb.mn[2] + (mdb.mx[2] - mdb.mn[2]) * 0.38), pt(10, mdb.mn[1] + 6, mdb.mn[2] + (mdb.mx[2] - mdb.mn[2]) * 0.34)], 1.3);
      add1('XI', 'accessory nerve (XI)', '더부신경(XI)', '목빗근·등세모근 운동(어깨 으쓱, 고개 돌리기)', [add(C('atlas'), lat(14), ant(2), dz(8)), add(C('third cervical vertebra'), lat(36), ant(24)), add(C('fifth cervical vertebra'), lat(48), post(0)), add(C('seventh cervical vertebra'), lat(70), post(14), dz(10))], 1.3);
      add1('XII', 'hypoglossal nerve (XII)', '혀밑신경(XII)', '혀 근육 운동(말하기·삼킴)', [add(C('atlas'), lat(14), ant(6), dz(-4)), add(C('axis'), lat(26), ant(36)), add(ctr('hyoid bone'), lat(22), post(0), dz(6)), add(ctr('hyoid bone'), lat(10), ant(30), dz(30))], 1.3);
      add1('recurrent_laryngeal', 'recurrent laryngeal nerve', '되돌이후두신경', '성대(후두) 근육 운동. 가슴 속에서 되돌아 올라가는 미주신경 가지 – 손상되면 목소리 쉼', [add(C('body of sternum'), post(42), lat(28), dz(60)), add(C('body of sternum'), post(52), lat(10), dz(110)), add(C('seventh cervical vertebra'), lat(8), ant(28)), add(ctr('hyoid bone'), lat(6), post(8), dz(-28))], 1.2);
    });
    // ---------- 내장신경
    safe('splanchnic', () => {
      const sy = (n, f, x) => { const g = get(n); return [sg * x, g.mn[1] + f * (g.mx[1] - g.mn[1]), (g.mn[2] + g.mx[2]) / 2]; };
      const pts = [sy('fifth thoracic vertebra', .2, 22), sy('eighth thoracic vertebra', .1, 18), sy('eleventh thoracic vertebra', .02, 12), add(sy('first lumbar vertebra', 0, 6), ant(8))];
      add1('splanchnic', 'greater splanchnic nerve', '큰내장신경', '교감신경줄기에서 나와 복강신경얼기로 가서 위·간·장의 혈류와 운동을 조절', pts, 1.3);
    });
  }

  // ---------- 말총 (cauda equina)
  safe('cauda equina', () => {
    const conus = add(canal('first lumbar vertebra'), [0, 0, 14]);
    const lines = [];
    for (const sd of ['left', 'right']) {
      const sg = sd === 'left' ? 1 : -1;
      ['second', 'third', 'fourth', 'fifth'].forEach((o, i) => {
        const c = canal(`${o} lumbar vertebra`);
        lines.push([add(conus, [sg * 2, 0, 0]), add(c, [sg * 4, 0, 14]), add(c, [sg * 18, 0, -2])]);
      });
      const s = get('sacrum'); const dzS = s.mx[2] - s.mn[2];
      for (let k = 0; k < 4; k++) {
        const z = s.mx[2] - (0.14 + 0.19 * k) * dzS, cy = canal('fifth lumbar vertebra')[1] + 6;
        lines.push([add(conus, [sg * 2, 0, 0]), [sg * 4, cy, z + 25], [sg * 16, cy, z]].map(p => p));
      }
    }
    push('S_cauda_equina', 'cauda equina', '말총(마미)', 'nerve', '척수 아래 끝(척수원뿔, L1 높이)에서 말 꼬리처럼 내려가는 신경뿌리 다발. 허리 디스크가 심하게 눌리면 다리 저림·대소변 장애(마미증후군)가 생김', merge(lines.map(p => tube(p, 0.9))), '');
  });
}
