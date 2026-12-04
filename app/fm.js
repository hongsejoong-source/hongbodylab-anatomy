// 스테코 근막조작(Fascial Manipulation) — CC(협응중심점) 선과 CF(융합중심점) 대각선 표시
import * as THREE from 'three';
import { SEGS, CHAINS, SEQS, DIAGS, CC, CF } from './fm_data.js';

const SEG_ORDER = Object.keys(SEGS);
const numOf = (code) => +(code.match(/(\d)$/) || [0, 0])[1];

export function initFM({ root, meshes, partById, PARTS, markDirty, flyTo, camera, ensure, locate, surfaceMeshes }) {
  const group = new THREE.Group(); group.name = 'fm'; group.visible = false; root.add(group);
  const $ = (id) => document.getElementById(id);
  let open = false, mode = 'cc', key = 'an', sideMode = 'B', selCode = null;
  const posCache = new Map();   // code+side -> {p, dir} | null

  // ------------------------------------------------------------------ 표식 텍스처 (알약 모양 라벨, CF는 삼각형 표시)
  const texCache = new Map();
  function labelTex(text, bg, fg, tri) {
    const k = text + bg + fg + tri; if (texCache.has(k)) return texCache.get(k);
    const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d');
    g.font = 'bold 52px system-ui, sans-serif';
    const tw = g.measureText(text).width, pad = tri ? 70 : 26, w = Math.min(250, tw + pad + 24), x0 = (256 - w) / 2;
    g.fillStyle = bg; g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 6;
    g.beginPath(); g.roundRect(x0, 12, w, 72, 36); g.fill(); g.stroke();
    if (tri) { g.fillStyle = fg; g.beginPath(); g.moveTo(x0 + 22, 68); g.lineTo(x0 + 44, 28); g.lineTo(x0 + 66, 68); g.closePath(); g.fill(); }
    g.fillStyle = fg; g.textBaseline = 'middle'; g.fillText(text, x0 + (tri ? 74 : 24), 50);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const r = { t, aspect: 256 / 96 }; texCache.set(k, r); return r;
  }

  // ------------------------------------------------------------------ 데이터 → 화면 점
  const items = () => mode === 'cc' ? CC.filter(c => c.seq === key) : CF.filter(c => c.diag === key);
  const sides = () => sideMode === 'B' ? ['L', 'R'] : [sideMode];
  function where(it, S) {
    const k = it.code + S; if (posCache.has(k)) return posCache.get(k);
    const r = locate(it.at, S, surf); posCache.set(k, r); return r;
  }
  let surf = null;
  const sortKey = (it) => SEG_ORDER.indexOf(it.seg) * 10 + numOf(it.code);

  function clear() {
    while (group.children.length) { const c = group.children.pop(); if (c.geometry) c.geometry.dispose(); if (c.material && !c.material.userData.keep) c.material.dispose(); }
  }
  let marks = [], sprites = [];   // {sprite, it, S, p}
  function build() {
    clear(); marks = []; sprites = [];
    group.visible = open;
    if (!open) { markDirty(); return; }
    surf = surface();
    const info = mode === 'cc' ? SEQS[key] : DIAGS[key];
    const col = new THREE.Color(mode === 'cc' ? (key === 'ir' || key === 'er' ? '#3a3a3a' : info.col) : info.col);
    const lineCol = mode === 'cc' ? ({ an: '#8f86d6', re: '#8f86d6', la: '#7fbf5a', me: '#7fbf5a', ir: '#e0e0e0', er: '#e0e0e0' })[key] : (info.tri.endsWith('M') ? '#3d9b35' : '#f2d600');
    const list = items().slice().sort((a, b) => sortKey(a) - sortKey(b));
    for (const S of sides()) {
      const placed = new Map();   // code -> {p, dir}
      for (const it of list) {
        const w = where(it, S); if (!w) continue; placed.set(it.code, w);
        const text = mode === 'cc' ? it.code : it.code.split('-')[2];
        const { t, aspect } = labelTex(text, info.col, info.txt, mode === 'cf' ? info.tri : '');
        const sel = selCode === it.code;
        const h = sel ? 20 : 13;
        const pos = w.p.clone().addScaledVector(w.dir, 9);
        // 앞에 보이는 표식(깊이 검사) + 몸에 가려진 부분은 옅게(깊이 무시)
        for (const [dt, op, ro] of [[true, 1, 31], [false, 0.28, 30]]) {
          const m = new THREE.SpriteMaterial({ map: t, depthTest: dt, depthWrite: false, transparent: true, opacity: op });
          const s = new THREE.Sprite(m); s.position.copy(pos); s.scale.set(h * aspect, h, 1); s.renderOrder = ro + (sel ? 2 : 0);
          s.userData.h = h; s.userData.aspect = aspect; sprites.push(s);
          group.add(s); if (dt) marks.push({ s, it, S, p: pos });
        }
      }
      // 선: 사슬 순서대로 이어서 표면 위로 살짝 띄운 곡선
      for (const chain of CHAINS) {
        const pts = [];
        for (const seg of chain) {
          const segItems = list.filter(it => it.seg === seg);
          for (const it of segItems) { const w = placed.get(it.code); if (w) pts.push(w); }
        }
        if (pts.length < 2) continue;
        // 팔 사슬의 시작(목)은 몸통 사슬과 공유
        const path = [];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i]; path.push(a.p.clone().addScaledVector(a.dir, 4));
          if (i < pts.length - 1) {
            const b = pts[i + 1], L = a.p.distanceTo(b.p);
            const n = a.dir.clone().add(b.dir).normalize();
            path.push(a.p.clone().add(b.p).multiplyScalar(0.5).addScaledVector(n, 3 + Math.min(10, L * 0.04)));
          }
        }
        const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal');
        const geo = new THREE.TubeGeometry(curve, Math.max(40, path.length * 10), 1.6, 6, false);
        for (const [dt, op, ro] of [[true, 0.95, 26], [false, 0.22, 25]]) {
          const m = new THREE.MeshBasicMaterial({ color: lineCol, depthTest: dt, depthWrite: false, transparent: true, opacity: op });
          const tube = new THREE.Mesh(dt ? geo : geo.clone(), m); tube.renderOrder = ro; group.add(tube);
        }
      }
    }
    markDirty();
  }
  const surface = () => [...meshes.values()].filter(m => { const p = partById.get(m.userData.id); return p && (p.cat === 'muscle' || p.cat === 'bone') && !p.sch; });

  // ------------------------------------------------------------------ 카메라
  const VIEW = { an: [0, -1, 0.05], re: [0, 1, 0.05], la: [1, -0.15, 0.05], me: [0.25, 1, 0.05], ir: [0.6, -1, 0.05], er: [0.6, 1, 0.05],
    'an-me': [0.15, -1, 0.05], 'an-la': [0.5, -1, 0.05], 're-me': [0.15, 1, 0.05], 're-la': [0.6, 1, 0.05] };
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
    const S = sideMode === 'R' ? 'R' : 'L', w = where(it, S); if (!w) return;
    const pts = [w.p.clone().addScaledVector(w.dir, 60), w.p.clone().addScaledVector(w.dir, -60)];
    const d = w.dir.clone(); d.z *= 0.5;
    focusPts(pts.concat([w.p.clone().add(new THREE.Vector3(0, 0, 200)), w.p.clone().add(new THREE.Vector3(0, 0, -200))]), d, 1);
  }

  // ------------------------------------------------------------------ UI
  function renderButtons() {
    const box = $('fmKeys'); box.innerHTML = '';
    const src = mode === 'cc' ? SEQS : DIAGS;
    for (const [k, v] of Object.entries(src)) {
      const b = document.createElement('button'); b.className = 'fmKey' + (k === key ? ' on' : '');
      b.innerHTML = `<i style="background:${v.col}"></i>${k.toUpperCase()}<small>${v.ko}</small>`;
      b.onclick = () => { key = k; selCode = null; renderAll(); build(); viewAll(); };
      box.appendChild(b);
    }
    document.querySelectorAll('#fmMode button').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
    document.querySelectorAll('#fmSide button').forEach(b => b.classList.toggle('on', b.dataset.s === sideMode));
  }
  function renderDesc() {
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
        (it.code === selCode ? `<div class="fmDet"><div><em>위치</em> ${it.loc}</div><div><em>근육·근막</em> ${it.mf}</div></div>` : `<div class="fmLoc">${it.loc}</div>`);
      d.onclick = () => pick(it, true);
      box.appendChild(d);
    }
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
      if (mode === b.dataset.m) return; mode = b.dataset.m; key = mode === 'cc' ? 'an' : 'an-me'; selCode = null; renderAll(); build(); viewAll();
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
  function tick() {
    if (!open || !sprites.length) return false;
    root.updateMatrixWorld(); sc.setFromMatrixScale(root.matrixWorld);
    const H = document.getElementById('c').clientHeight || 800, tf = 2 * Math.tan(camera.fov * Math.PI / 360);
    for (const s of sprites) {
      wp.copy(s.position).applyMatrix4(root.matrixWorld);
      const px = s.userData.h > 15 ? 26 : 18;
      const hm = px / H * camera.position.distanceTo(wp) * tf / sc.x;
      s.scale.set(hm * s.userData.aspect, hm, 1);
    }
    return false;
  }
  return { hit, group, tick };
}
