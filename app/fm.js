// 스테코 근막조작(Fascial Manipulation) — CC(협응중심점) 선과 CF(융합중심점) 대각선 표시
import * as THREE from 'three';
import { SEGS, CHAINS, SEQS, DIAGS, CC, CF, ccMore, cfMore, SPIRALS, SP_SIDE, cfByName } from './fm_data.js';

const SEG_ORDER = Object.keys(SEGS);
const numOf = (code) => +(code.match(/(\d)$/) || [0, 0])[1];

export function initFM({ root, meshes, partById, PARTS, markDirty, flyTo, camera, ensure, locate, surfaceMeshes }) {
  const group = new THREE.Group(); group.name = 'fm'; group.visible = false; root.add(group);
  const $ = (id) => document.getElementById(id);
  let open = false, mode = 'cc', key = 'an', sideMode = 'B', selCode = null;
  const posCache = new Map();   // code+side -> {p, dir} | null

  // ------------------------------------------------------------------ 표식 텍스처
  // 점: CC는 원(안에 an·re·la·me·ir·er), CF는 삼각형(AM·AL·RM·RL) — 아틀라스 표기와 같은 색
  const CCOL = { an: ['#8f86d6', '#fff'], re: ['#8f86d6', '#fff'], la: ['#a9d18e', '#1d3a12'], me: ['#a9d18e', '#1d3a12'], ir: ['#111', '#fff'], er: ['#111', '#fff'] };
  const FCOL = { 'an-me': ['#3d9b35', '#fff', 'AM'], 're-me': ['#3d9b35', '#fff', 'RM'], 'an-la': ['#f2d600', '#333', 'AL'], 're-la': ['#f2d600', '#333', 'RL'] };
  const texCache = new Map();
  function dotTex(kind, bg, fg, text) {
    const k = kind + bg + text; if (texCache.has(k)) return texCache.get(k);
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.lineWidth = 8; g.strokeStyle = 'rgba(255,255,255,.95)'; g.fillStyle = bg;
    g.beginPath();
    if (kind === 'cc') g.arc(64, 64, 52, 0, Math.PI * 2);
    else { g.moveTo(64, 8); g.lineTo(122, 112); g.lineTo(6, 112); g.closePath(); }
    g.fill(); g.stroke();
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `bold ${kind === 'cc' ? 50 : 36}px system-ui, sans-serif`; g.fillText(text, 64, kind === 'cc' ? 66 : 84);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    texCache.set(k, t); return t;
  }
  function labelTex(text) {
    const k = 'L' + text; if (texCache.has(k)) return texCache.get(k);
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
    g.font = 'bold 40px system-ui, sans-serif'; const w = Math.min(250, g.measureText(text).width + 28), x0 = (256 - w) / 2;
    g.fillStyle = 'rgba(15,20,30,.82)'; g.beginPath(); g.roundRect(x0, 6, w, 52, 14); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 33);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texCache.set(k, t); return t;
  }

  // ------------------------------------------------------------------ 데이터 → 화면 점
  // 나선: 도판 목록 순서(위 갈래 → 아래 갈래), 같은 점은 한 번만
  function spNodes(mir) {
    const SP = SPIRALS[key], out = [];
    for (const path of [SP.up, SP.low]) out.push(path.map(n => {
      const [nm, ov] = n.split(':'); const it = cfByName(nm);
      let S = ov || SP_SIDE[it.seg]; if (mir) S = S === 'L' ? 'R' : 'L';
      return { it, S };
    }));
    return out;
  }
  const spSide = new Map();
  const items = () => {
    if (mode === 'sp') { const seen = new Map(); for (const p of spNodes(sideMode === 'L')) for (const n of p) if (!seen.has(n.it.code)) { seen.set(n.it.code, n.it); spSide.set(n.it.code, n.S); } return [...seen.values()]; }
    return mode === 'cc' ? CC.filter(c => key === 'all' || c.seq === key) : CF.filter(c => key === 'all' || c.diag === key);
  };
  const sides = () => sideMode === 'B' ? ['L', 'R'] : [sideMode];
  // 부위별 광선 대상: 몸통 점은 팔을, 팔다리 점은 그 팔다리만 — 다른 부위가 가로막지 않게
  let groups = null;
  function meshGroups() {
    const g = { trunk: [], armL: [], armR: [], legL: [], legR: [] };
    for (const m of surf) {
      const p = partById.get(m.userData.id), cx = (p.mn[0] + p.mx[0]) / 2, cz = (p.mn[2] + p.mx[2]) / 2, S = cx >= 0 ? 'L' : 'R';
      const arm = Math.abs(cx) > 150 && cz > 650, leg = cz < 870 && Math.abs(cx) > 20 && !arm;
      if (arm) g['arm' + S].push(m); else g.trunk.push(m);
      if (leg) g['leg' + S].push(m);
    }
    return g;
  }
  const ARMSEG = { arm: 1, forearm: 1, hand: 1 }, LEGSEG = { thigh: 1, leg: 1, foot: 1 };
  function where(it, S) {
    const k = it.code + S; if (posCache.has(k)) return posCache.get(k);
    if (!groups) groups = meshGroups();
    const a = it.at;
    let objs = surf, back = 0;
    if (a.seg && ARMSEG[a.seg]) { objs = groups['arm' + S]; back = 150; }
    else if (a.seg && LEGSEG[a.seg]) { objs = groups['leg' + S]; back = 150; }
    else if (a.z != null && !a.c) { objs = groups.trunk; back = 260; }
    const r = locate(a, S, objs, back); posCache.set(k, r); return r;
  }
  let surf = null;
  const sortKey = (it) => SEG_ORDER.indexOf(it.seg) * 10 + numOf(it.code);

  function clear() {
    while (group.children.length) { const c = group.children.pop(); if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); }
  }
  let marks = [], sprites = [];
  const LINECOL = { an: '#8f86d6', re: '#8f86d6', la: '#7fbf5a', me: '#7fbf5a', ir: '#d8d8d8', er: '#d8d8d8', 'an-me': '#3d9b35', 're-me': '#3d9b35', 'an-la': '#f2d600', 're-la': '#f2d600' };
  function build() {
    clear(); marks = []; sprites = []; lastSig = '';
    group.visible = open;
    if (!open) { markDirty(); return; }
    if (!surf) surf = surface();
    if (mode === 'sp') { buildSpiral(); markDirty(); return; }
    const list = items().slice().sort((a, b) => sortKey(a) - sortKey(b));
    for (const S of sides()) {
      const placed = new Map();
      for (const it of list) {
        const w = where(it, S); if (!w) continue; placed.set(it.code, w);
        addDot(it, S, w);   // 앞에 보이는 점(깊이 검사) + 몸에 가려진 점은 옅게
      }
      if (key === 'all') continue;
      // 선: 사슬 순서대로 이어서 표면 위로 살짝 띄운 곡선
      for (const chain of CHAINS) {
        const pts = [];
        for (const seg of chain) for (const it of list.filter(x => x.seg === seg)) { const w = placed.get(it.code); if (w) pts.push(w); }
        if (pts.length < 2) continue;
        const path = [];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i]; path.push(a.p.clone().addScaledVector(a.dir, 3));
          if (i < pts.length - 1) {
            const b = pts[i + 1], L = a.p.distanceTo(b.p), n = a.dir.clone().add(b.dir).normalize();
            path.push(a.p.clone().add(b.p).multiplyScalar(0.5).addScaledVector(n, 3 + Math.min(10, L * 0.04)));
          }
        }
        const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal');
        const geo = new THREE.TubeGeometry(curve, Math.max(40, path.length * 10), 1.3, 6, false);
        for (const [dt, op, ro] of [[true, 0.9, 26], [false, 0.18, 25]]) {
          const tube = new THREE.Mesh(dt ? geo : geo.clone(), new THREE.MeshBasicMaterial({ color: LINECOL[key], depthTest: dt, depthWrite: false, transparent: true, opacity: op }));
          tube.renderOrder = ro; group.add(tube);
        }
      }
    }
    markDirty();
  }
  function addDot(it, S, w) {
    const sel = selCode === it.code;
    const [bg, fg, tx] = it.seq ? [...CCOL[it.seq], it.seq] : FCOL[it.diag];
    const t = dotTex(it.seq ? 'cc' : 'cf', bg, fg, tx);
    const pos = w.p.clone().addScaledVector(w.dir, 5);
    for (const [dt, op, ro] of [[true, 1, 31], [false, 0.25, 30]]) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: dt, depthWrite: false, transparent: true, opacity: op }));
      s.position.copy(pos); s.renderOrder = ro + (sel ? 4 : 0);
      s.userData = { px: sel ? 26 : 16, aspect: 1 }; sprites.push(s); group.add(s);
      if (dt) marks.push({ s, it, S, p: pos });
    }
  }
  function addTube(pts, col, r = 1.3) {
    if (pts.length < 2) return;
    const path = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]; path.push(a.p.clone().addScaledVector(a.dir, 3));
      if (i < pts.length - 1) {
        const b = pts[i + 1], L = a.p.distanceTo(b.p), n = a.dir.clone().add(b.dir);
        if (n.lengthSq() < 0.05) n.copy(a.dir); n.normalize();
        path.push(a.p.clone().add(b.p).multiplyScalar(0.5).addScaledVector(n, 3 + Math.min(40, L * 0.12)));
      }
    }
    const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal');
    const geo = new THREE.TubeGeometry(curve, Math.max(60, path.length * 14), r, 6, false);
    for (const [dt, op, ro] of [[true, 0.92, 26], [false, 0.2, 25]]) {
      const tube = new THREE.Mesh(dt ? geo : geo.clone(), new THREE.MeshBasicMaterial({ color: col, depthTest: dt, depthWrite: false, transparent: true, opacity: op }));
      tube.renderOrder = ro; group.add(tube);
    }
  }
  function buildSpiral() {
    const col = SPIRALS[key].col, mirs = sideMode === 'B' ? [false, true] : [sideMode === 'L'];
    for (const mir of mirs) {
      const done = new Set();
      for (const path of spNodes(mir)) {
        const pts = [];
        for (const { it, S } of path) {
          const w = where(it, S); if (!w) continue; pts.push(w);
          if (!done.has(it.code + S)) { done.add(it.code + S); addDot(it, S, w); }
        }
        addTube(pts, col, 1.8);
      }
    }
  }
  const surface = () => [...meshes.values()].filter(m => { const p = partById.get(m.userData.id); return p && (p.cat === 'muscle' || p.cat === 'bone') && !p.sch; });

  // ------------------------------------------------------------------ 카메라
  const VIEW = { an: [0, -1, 0.05], re: [0, 1, 0.05], la: [1, -0.15, 0.05], me: [0.25, 1, 0.05], ir: [0.6, -1, 0.05], er: [0.6, 1, 0.05],
    'an-me': [0.15, -1, 0.05], 'an-la': [0.5, -1, 0.05], 're-me': [0.15, 1, 0.05], 're-la': [0.6, 1, 0.05], all: [0.35, -1, 0.05], S1: [-0.35, 1, 0.05], S2: [-0.35, 1, 0.05], S3: [-0.35, -1, 0.05], S4: [-0.35, -1, 0.05] };
  function viewAll() {
    const d = new THREE.Vector3(...VIEW[key]); if (sideMode === 'R') d.x = -d.x; if (sideMode === 'B' && Math.abs(d.x) < 0.7) d.x *= 0.3;
    focusPts(marks.map(m => m.p), d, 1.0);
  }
  function focusPts(ps, dModel, k = 1) {
    if (!ps.length) return;
    root.updateMatrixWorld(true);
    const wb = new THREE.Box3(); for (const p of ps) wb.expandByPoint(p.clone().applyMatrix4(root.matrixWorld));
    const c = wb.getCenter(new THREE.Vector3()), rad = Math.max(0.25, wb.getSize(new THREE.Vector3()).length() / 2);
    const d = dModel.clone().normalize().transformDirection(root.matrixWorld).normalize();
    const fv = camera.fov * Math.PI / 360, fh = Math.atan(Math.tan(fv) * camera.aspect * 0.72);
    const dist = Math.max(2.2, rad / Math.sin(Math.min(fv, fh)) * 1.1 * k + 0.4);
    flyTo(c.clone().addScaledVector(d, dist), c, 800);
  }
  function focusOne(it) {
    const S = mode === 'sp' ? (spSide.get(it.code) || 'L') : sideMode === 'R' ? 'R' : 'L', w = where(it, S); if (!w) return;
    const pts = [w.p.clone().addScaledVector(w.dir, 60), w.p.clone().addScaledVector(w.dir, -60)];
    const d = w.dir.clone(); d.z *= 0.5;
    focusPts(pts.concat([w.p.clone().add(new THREE.Vector3(0, 0, 200)), w.p.clone().add(new THREE.Vector3(0, 0, -200))]), d, 1);
  }

  // ------------------------------------------------------------------ UI
  function renderButtons() {
    const box = $('fmKeys'); box.innerHTML = '';
    const src = mode === 'cc' ? SEQS : mode === 'cf' ? DIAGS : Object.fromEntries(Object.entries(SPIRALS).map(([k, v]) => [k, { col: v.col, ko: v.up[0] + ' …' }]));
    const all = mode === 'sp' ? {} : { all: { col: 'conic-gradient(#8f86d6 0 33%,#a9d18e 0 66%,#111 0)', ko: mode === 'cc' ? '모든 CC (84+)' : '모든 CF' } };
    if (mode === 'cf') all.all.col = 'conic-gradient(#3d9b35 0 50%,#f2d600 0)';
    for (const [k, v] of Object.entries({ ...all, ...src })) {
      const b = document.createElement('button'); b.className = 'fmKey' + (k === key ? ' on' : '') + (k === 'all' ? ' all' : '');
      b.innerHTML = `<i style="background:${v.col}"></i>${mode === 'sp' ? SPIRALS[k].ko : k.toUpperCase()}<small>${v.ko}</small>`;
      b.onclick = () => { key = k; selCode = null; renderAll(); build(); viewAll(); };
      box.appendChild(b);
    }
    document.querySelectorAll('#fmMode button').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
    document.querySelectorAll('#fmSide button').forEach(b => b.classList.toggle('on', b.dataset.s === sideMode));
  }
  function renderDesc() {
    if (mode === 'sp') {
      const SP = SPIRALS[key];
      $('fmDesc').innerHTML = `<b>${SP.ko} · 근막 나선</b> <small>MF spiral</small><div>앞(an)·뒤(re) 대각선 융합점들이 분절마다 번갈아 이어지며 몸을 감아 도는 선. 머리·목은 한쪽, 어깨·팔은 반대쪽, 몸통을 가로질러 다시 처음 쪽 다리로 내려갑니다. 걷기·던지기처럼 몸을 비트는 복합 움직임에서 긴장이 전달되는 경로입니다.</div>` +
        `<div><em>위 갈래</em> ${SP.up.join(' → ')}</div><div><em>아래 갈래</em> ${SP.low.map(n => n.split(':')[0]).join(' → ')}</div>` +
        `<div class="fmNote">왼쪽/오른쪽 = 팔 쪽 갈래가 있는 쪽</div>`;
      return;
    }
    if (key === 'all') {
      $('fmDesc').innerHTML = mode === 'cc'
        ? `<b>모든 협응중심점(CC)</b><div>14분절 × 6방향 근막 단위의 협응중심점. 각 점은 한 분절에서 한 방향 움직임을 만드는 근섬유 힘이 모이는 깊은근막 위의 점입니다. <span style="color:#b9b2f0">●an·re</span> 시상면, <span style="color:#a9d18e">●la·me</span> 이마면, <b>●ir·er</b> 수평면.</div>`
        : `<b>모든 융합중심점(CF)</b><div>인접한 두 방향 근막 단위 사이(사분면)에서 힘이 합쳐지는 점. 주로 지지띠·관절 주위·근육 경계에 있으며 대각선(AM·AL·RM·RL)을 이룹니다.</div>`;
      return;
    }
    const v = mode === 'cc' ? SEQS[key] : DIAGS[key];
    $('fmDesc').innerHTML = mode === 'cc'
      ? `<b>${key.toUpperCase()} · ${v.ko}</b> <small>${v.en}</small><div><em>움직임</em> ${v.mv}</div><div><em>기능장애</em> ${v.sym}</div>`
      : `<b>${key.toUpperCase()} · ${v.ko}</b> <small>${v.en}</small><div>${v.d}</div>`;
  }
  function renderList() {
    const box = $('fmList'); box.innerHTML = '';
    const list = items().slice().sort((a, b) => sortKey(a) - sortKey(b));
    for (const it of list) {
      const d = document.createElement('div'); d.className = 'fmItem' + (it.code === selCode ? ' on' : ''); d.dataset.code = it.code;
      const sg = SEGS[it.seg];
      d.innerHTML = `<div class="fmTop"><b>${it.code}</b><span>${sg[0]} <small>${sg[1]}</small></span></div>` +
        (it.code === selCode ? detail(it) : `<div class="fmLoc">${it.loc}</div>`);
      d.onclick = () => pick(it, true);
      box.appendChild(d);
    }
  }
  function detail(it) {
    const x = it.seq ? ccMore(it) : cfMore(it);
    const grp = it.seq ? `<span class="fmTag" style="background:${SEQS[it.seq].col};color:${SEQS[it.seq].txt}">${it.seq.toUpperCase()} ${SEQS[it.seq].ko}</span>`
      : `<span class="fmTag" style="background:${DIAGS[it.diag].col};color:${DIAGS[it.diag].txt}">${it.diag.toUpperCase()} ${DIAGS[it.diag].ko}</span>`;
    return `<div class="fmDet">${grp}<div><em>위치</em> ${it.loc}</div><div><em>근육·근막</em> ${it.mf}</div>` +
      `<div><em>담당 움직임</em> ${x.mv}</div><div><em>통증 부위(CP)</em> ${x.cp}</div><div><em>촉진</em> ${x.palp}</div></div>`;
  }
  function renderAll() { renderButtons(); renderDesc(); renderList(); }
  function pick(it, fly) {
    selCode = selCode === it.code && fly ? null : it.code;
    renderList(); build();
    if (selCode) {
      if (fly) focusOne(it);
      const el = document.querySelector(`#fmList .fmItem[data-code="${it.code}"]`); if (el) el.scrollIntoView({ block: 'nearest' });
    }
  }

  async function loadSurface() {
    const need = PARTS.filter(p => (p.cat === 'muscle' || p.cat === 'bone') && !p.sch && !meshes.has(p.id));
    const seen = new Set();
    for (const p of need) { if (meshes.has(p.id) || seen.has(p.id)) continue; seen.add(p.id); await ensure(p.id); }
  }
  function setup() {
    const det = $('fmSec');
    det.addEventListener('toggle', async () => {
      open = det.open;
      if (open) { $('fmBusy').style.display = ''; await loadSurface(); $('fmBusy').style.display = 'none'; renderAll(); build(); viewAll(); }
      else build();
    });
    document.querySelectorAll('#fmMode button').forEach(b => b.onclick = () => {
      if (mode === b.dataset.m) return; mode = b.dataset.m; key = mode === 'cc' ? 'an' : mode === 'cf' ? 'an-me' : 'S1'; selCode = null; renderAll(); build(); viewAll();
    });
    document.querySelectorAll('#fmSide button').forEach(b => b.onclick = () => { sideMode = b.dataset.s; renderButtons(); build(); viewAll(); });
    renderAll();
  }
  setup();

  // 표식 클릭(화면 거리 판정)
  const v = new THREE.Vector3();
  function hit(cx, cy) {
    if (!open || !marks.length) return false;
    const r = document.getElementById('c').getBoundingClientRect();
    let best = null, bd = 16;
    for (const m of marks) {
      v.copy(m.p).applyMatrix4(root.matrixWorld).project(camera); if (v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * r.width + r.left, sy = (-v.y * 0.5 + 0.5) * r.height + r.top;
      const dd = Math.hypot(sx - cx, sy - cy); if (dd < bd) { bd = dd; best = m; }
    }
    if (!best) return false;
    pick(best.it, false); return true;
  }
  // 라벨이 화면에서 일정한 크기(약 18px, 선택 26px)로 보이게 — 가까이 가면 모델 기준 크기로 제한
  const wp = new THREE.Vector3(), sc = new THREE.Vector3();
  // ------------------------------------------------------------------ 점 옆 이름(HTML) — 겹치지 않게 배치
  const labBox = document.createElement('div'); labBox.id = 'fmLabels';
  const svgNS = 'http://www.w3.org/2000/svg', leadSvg = document.createElementNS(svgNS, 'svg'); leadSvg.id = 'fmLeads';
  document.body.append(leadSvg, labBox);
  const mctx = document.createElement('canvas').getContext('2d');
  let labEls = [], lastSig = '';
  const labText = (m) => mode !== 'cf' ? m.it.code : (key === 'all' ? m.it.code : m.it.code.split('-')[2]);
  function layoutLabels(force) {
    if (!open || !marks.length) { if (labEls.length) { labBox.innerHTML = ''; leadSvg.innerHTML = ''; labEls = []; } return; }
    const e = camera.matrixWorld.elements, cr = document.getElementById('c').getBoundingClientRect();
    const sig = e.map(x => x.toFixed(4)).join() + cr.width + cr.height + marks.length + selCode;
    if (!force && sig === lastSig) return; lastSig = sig;
    const fs = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fs')) || 0.75;
    const fpx = Math.round(15 * fs), lh = fpx + 6; mctx.font = `700 ${fpx}px system-ui, sans-serif`;
    root.updateMatrixWorld();
    const camW = camera.position, nW = new THREE.Vector3(), pW = new THREE.Vector3();
    // 화면에 보이는(카메라 쪽을 향한) 점
    const vis = [];
    for (const m of marks) {
      pW.copy(m.p).applyMatrix4(root.matrixWorld);
      const w = where(m.it, m.S); nW.copy(w.dir).transformDirection(root.matrixWorld);
      if (nW.dot(camW.clone().sub(pW)) < 0) continue;   // 몸 뒤쪽 면
      v.copy(pW).project(camera); if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
      const x = (v.x * 0.5 + 0.5) * cr.width, y = (-v.y * 0.5 + 0.5) * cr.height;
      const t = labText(m); vis.push({ m, x, y, t, w: mctx.measureText(t).width + 10, sel: m.it.code === selCode });
    }
    // 선택 점 먼저, 그다음 위에서 아래 순서
    vis.sort((a, b) => (b.sel - a.sel) || (a.y - b.y));
    const boxes = vis.map(o => [o.x - 9, o.y - 9, o.x + 9, o.y + 9]);   // 점 자체도 장애물
    const hitB = (b) => boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    const out = [];
    for (const o of vis) {
      const W = o.w, r = 11;
      const cands = [[r, -lh / 2], [-r - W, -lh / 2], [r - 2, -lh - 4], [r - 2, 4], [-r - W + 2, -lh - 4], [-r - W + 2, 4], [-W / 2, -r - lh], [-W / 2, r]];
      let placed = null, lead = false;
      for (const k of [1, 1.9, 2.8, 3.8]) {
        for (const [dx, dy] of cands) {
          const X = o.x + (k === 1 ? dx : dx * k), Y = o.y + (k === 1 ? dy : dy * k + (dy < 0 ? -2 : 2));
          const b = [X - 1, Y - 1, X + W + 1, Y + lh + 1];
          if (b[0] < 0 || b[2] > cr.width || b[1] < 0 || b[3] > cr.height) continue;
          if (!hitB(b)) { placed = [X, Y]; lead = k > 1; break; }
        }
        if (placed) break;
      }
      if (!placed) continue;
      boxes.push([placed[0] - 1, placed[1] - 1, placed[0] + W + 1, placed[1] + lh + 1]);
      out.push({ o, X: placed[0], Y: placed[1], lead });
    }
    // DOM 반영
    labBox.style.left = cr.left + 'px'; labBox.style.top = cr.top + 'px';
    leadSvg.style.left = cr.left + 'px'; leadSvg.style.top = cr.top + 'px';
    leadSvg.setAttribute('width', cr.width); leadSvg.setAttribute('height', cr.height);
    while (labEls.length < out.length) { const d = document.createElement('div'); d.className = 'fmLab'; labBox.appendChild(d); labEls.push(d); }
    labEls.forEach((d, i) => {
      const q = out[i]; if (!q) { d.style.display = 'none'; return; }
      d.style.display = ''; d.textContent = q.o.t; d.className = 'fmLab' + (q.o.sel ? ' sel' : '');
      d.style.transform = `translate(${q.X}px,${q.Y}px)`; d.style.fontSize = fpx + 'px'; d.style.lineHeight = lh + 'px';
    });
    let svg = '';
    for (const q of out) if (q.lead) {
      const cx = Math.min(Math.max(q.o.x, q.X), q.X + q.o.w), cy = Math.min(Math.max(q.o.y, q.Y), q.Y + lh);
      svg += `<line x1="${q.o.x}" y1="${q.o.y}" x2="${cx}" y2="${cy}"/>`;
    }
    leadSvg.innerHTML = svg;
  }

  function tick() {
    if (!open || !sprites.length) { layoutLabels(); return false; }
    root.updateMatrixWorld(); sc.setFromMatrixScale(root.matrixWorld);
    const H = document.getElementById('c').clientHeight || 800, tf = 2 * Math.tan(camera.fov * Math.PI / 360);
    for (const s of sprites) {
      const u = s.userData;
      wp.copy(s.position).applyMatrix4(root.matrixWorld);
      const h = u.px * camera.position.distanceTo(wp) * tf / H / sc.x; s.scale.set(h * u.aspect, h, 1);
    }
    layoutLabels();
    return false;
  }
  return { hit, group, tick };
}
