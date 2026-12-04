// 아틀라스 도판 3D 보기 — 사용자가 보낸 Stecco 도판 19장을 3D 공간에 판으로 세우고,
// 도판 속 점 자리마다 누를 수 있는 표식·이름·CC/CF 선을 겹쳐 표시
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/controls/OrbitControls.js';
import { PLATES } from './fm_atlas_data.js';
import { SEQS, DIAGS, SEGS, CC, ccMore, cfMore, cfByName, SPIRALS } from './fm_data.js';

const COL = { an: '#8f86d6', re: '#8f86d6', la: '#7fbf5a', me: '#7fbf5a', ir: '#333', er: '#333', 'an-me': '#2e8b27', 're-me': '#2e8b27', 'an-la': '#e0c400', 're-la': '#e0c400' };
const SPP = { S1: 11, S2: 12, S3: 13, S4: 14 };
const grpOf = (m) => m.k === 'cc' ? m.code.split('-')[0] : m.code.split('-').slice(0, 2).join('-');

export function initAtlas() {
  const $ = (id) => document.getElementById(id);
  const root = document.createElement('div'); root.id = 'atlasView'; root.hidden = true;
  root.innerHTML = `
    <div id="atlasSide">
      <div class="atTop"><b>아틀라스 도판 3D</b><button id="atlasClose" title="닫기">✕ 닫기</button></div>
      <div class="atHint">끌기: 돌려보기 · 휠/두 손가락: 확대 · 오른쪽 끌기: 이동 · 점 누르기: 설명</div>
      <div class="atLbl">표시할 점</div>
      <div id="atFilter"></div>
      <div class="atLbl">도판</div>
      <div id="atPlates"></div>
      <div id="atInfo"></div>
    </div>
    <div id="atStage"><canvas id="atlasC"></canvas><div id="atLabels"></div>
      <div id="atNav"><button id="atPrev">◀ 이전</button><span id="atName"></span><button id="atNext">다음 ▶</button></div></div>`;
  document.body.appendChild(root);

  let renderer, scene, camera, controls, ready = false, cur = 0, filter = 'all', selMark = null, dirty = true;
  const boards = [];          // {p, mesh, marks:[{m, obj, pos}], lines:Group}
  const loader = new THREE.TextureLoader();

  // 판 배치: 완만한 호(가운데가 앞) — 돌려 보면 입체 전시처럼 보임
  const W = 6, R = 26;
  const ang = (i) => (i - (PLATES.length - 1) / 2) * 0.27;
  function plateFrame(i) {
    const a = ang(i), pos = new THREE.Vector3(Math.sin(a) * R, 0, R - Math.cos(a) * R);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);   // 호의 중심(관람자 쪽)을 향하게
    return { pos, q, n: new THREE.Vector3(0, 0, 1).applyQuaternion(q) };
  }

  function ringTex(col, filled) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    g.lineWidth = 7; g.strokeStyle = col; g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.stroke();
    if (filled) { g.lineWidth = 3; g.strokeStyle = '#fff'; g.beginPath(); g.arc(32, 32, 31, 0, Math.PI * 2); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const texHi = ringTex('#ff3b30', true), texOn = ringTex('#00c2ff', false);
  const ringGeo = new THREE.PlaneGeometry(1, 1);

  function build() {
    const cv = $('atlasC');
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene(); scene.background = new THREE.Color('#10151d');
    camera = new THREE.PerspectiveCamera(40, 1, 0.05, 400);
    controls = new OrbitControls(camera, cv); controls.enableDamping = true; controls.dampingFactor = 0.12;
    controls.addEventListener('change', () => dirty = true);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshBasicMaterial({ color: '#141b25' }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -6.5; scene.add(floor);
    PLATES.forEach((p, i) => {
      const H = W * p.h / p.w, f = plateFrame(i);
      const g = new THREE.Group(); g.position.copy(f.pos); g.quaternion.copy(f.q); scene.add(g);
      const mat = new THREE.MeshBasicMaterial({ color: '#2a3340' });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat); g.add(mesh);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.03, H * 1.02), new THREE.MeshBasicMaterial({ color: '#05080c', side: THREE.DoubleSide }));
      back.position.z = -0.03; g.add(back);
      const b = { p, i, g, mesh, H, marks: [], lines: new THREE.Group(), loaded: false };
      g.add(b.lines);
      for (const m of p.marks) {
        const s = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: texOn, depthWrite: false, transparent: true }));
        const pos = new THREE.Vector3((m.u - 0.5) * W, (0.5 - m.v) * H, 0.02);
        const r = Math.max(m.r, 0.011) * W * 2.6; s.scale.set(r, r, 1); s.position.copy(pos); s.visible = false; s.renderOrder = 5;
        g.add(s); b.marks.push({ m, s, pos, r });
      }
      boards.push(b);
    });
    ready = true;
  }
  function loadTex(b) {
    if (b.loaded) return; b.loaded = true;
    loader.load(`app/atlas/a${String(b.p.id).padStart(2, '0')}.jpg`, (t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      b.mesh.material.map = t; b.mesh.material.color.set('#fff'); b.mesh.material.needsUpdate = true; dirty = true;
    });
  }

  // ------------------------------------------------------------------ 표시 갱신
  const match = (m) => filter === 'all' || (filter === 'cc' ? m.k === 'cc' : filter === 'cf' ? m.k === 'cf' : grpOf(m) === filter);
  function refresh() {
    for (const b of boards) {
      for (const k of b.marks) {
        const on = match(k.m), sel = selMark === k;
        k.s.visible = on || sel; k.s.material.map = sel ? texHi : texOn; k.s.scale.setScalar(sel ? k.r * 1.5 : k.r);
      }
      // 같은 그림 안 같은 방향(또는 대각선) 점을 위→아래로 잇기
      while (b.lines.children.length) { const c = b.lines.children.pop(); c.geometry.dispose(); c.material.dispose(); }
      if (filter !== 'all' && filter !== 'cc' && filter !== 'cf') {
        const byFig = new Map();
        for (const k of b.marks) if (grpOf(k.m) === filter) { const a = byFig.get(k.m.f) || []; a.push(k); byFig.set(k.m.f, a); }
        for (const a of byFig.values()) {
          if (a.length < 2) continue;
          a.sort((x, y) => x.m.v - y.m.v);
          const pts = a.map(k => k.pos.clone().setZ(0.015));
          const geo = new THREE.BufferGeometry().setFromPoints(new THREE.CatmullRomCurve3(pts, false, 'centripetal').getPoints(pts.length * 12));
          const ln = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: COL[filter], transparent: true, opacity: 0.9 }));
          b.lines.add(ln);
        }
      }
    }
    dirty = true; lastSig = '';
  }

  // ------------------------------------------------------------------ 이동
  function goPlate(i, instant) {
    cur = (i + boards.length) % boards.length; const b = boards[cur];
    for (const d of [-1, 0, 1, 2]) { const x = boards[(cur + d + boards.length) % boards.length]; if (x) loadTex(x); }
    const f = plateFrame(cur), dist = Math.max(b.H, W * 1.25) * 1.18;
    const to = f.pos.clone().addScaledVector(f.n, dist), tg = f.pos.clone();
    fly(to, tg, instant ? 0 : 650);
    $('atName').textContent = `${cur + 1}/${boards.length} · ${b.p.title}`;
    document.querySelectorAll('#atPlates button').forEach(x => x.classList.toggle('on', +x.dataset.i === cur));
  }
  let anim = null;
  function fly(pos, tg, ms) {
    if (!ms) { camera.position.copy(pos); controls.target.copy(tg); controls.update(); dirty = true; return; }
    const p0 = camera.position.clone(), t0 = controls.target.clone(), st = performance.now();
    anim = (now) => {
      let k = Math.min(1, (now - st) / ms); k = k * k * (3 - 2 * k);
      camera.position.lerpVectors(p0, pos, k); controls.target.lerpVectors(t0, tg, k); controls.update(); dirty = true;
      if (k >= 1) anim = null;
    };
  }

  // ------------------------------------------------------------------ UI
  function renderFilter() {
    const box = $('atFilter'); box.innerHTML = '';
    const opts = [['all', '모든 점', 'conic-gradient(#8f86d6 0 25%,#7fbf5a 0 50%,#333 0 75%,#e0c400 0)'], ['cc', 'CC 전체', '#8f86d6'], ['cf', 'CF 전체', '#2e8b27']];
    for (const [k, v] of Object.entries(SEQS)) opts.push([k, `${k.toUpperCase()} ${v.ko}`, COL[k]]);
    for (const [k, v] of Object.entries(DIAGS)) opts.push([k, `${k.toUpperCase()} ${v.ko}`, COL[k]]);
    for (const [k, v] of Object.entries(SPIRALS)) opts.push(['sp' + k, v.ko + ' 도판', v.col]);
    for (const [k, label, col] of opts) {
      const b = document.createElement('button'); b.className = 'atF' + (k === filter ? ' on' : '');
      b.innerHTML = `<i style="background:${col}"></i>${label}`;
      b.onclick = () => {
        if (k.startsWith('sp')) { const i = boards.findIndex(x => x.p.id === SPP[k.slice(2)]); goPlate(i); showSpiral(k.slice(2)); return; }
        filter = k; selMark = null; renderFilter(); refresh(); $('atInfo').innerHTML = '';
      };
      box.appendChild(b);
    }
  }
  function renderPlates() {
    const box = $('atPlates'); box.innerHTML = ''; let g = '';
    PLATES.forEach((p, i) => {
      if (p.group !== g) { g = p.group; const h = document.createElement('div'); h.className = 'atGrp'; h.textContent = g; box.appendChild(h); }
      const b = document.createElement('button'); b.dataset.i = i; b.innerHTML = `${p.title}<small>${p.marks.length ? p.marks.length + '점' : ''}</small>`;
      b.onclick = () => goPlate(i); box.appendChild(b);
    });
  }
  function showSpiral(k) {
    const SP = SPIRALS[k];
    $('atInfo').innerHTML = `<div class="atCard"><b style="color:${SP.col}">${SP.ko}</b><div><em>위 갈래</em> ${SP.up.join(' → ')}</div><div><em>아래 갈래</em> ${SP.low.map(n => n.split(':')[0]).join(' → ')}</div><div class="atSmall">도판의 초록 선이 나선입니다. 3D 몸 위의 나선은 근막조작 → 나선(4)에서 볼 수 있어요.</div></div>`;
  }
  function showMark(k) {
    const m = k.m, base = m.code.replace(/\d$/, '');
    let html = `<div class="atCard"><b>${m.code}</b> <span class="atSmall">${SEGS[m.code.split('-').slice(-1)[0].replace(/\d/, '')]?.[0] || ''}</span>`;
    if (m.k === 'cc') {
      const it = CC.find(c => c.code === m.code) || CC.find(c => c.code === m.code + '1');
      const s = SEQS[grpOf(m)];
      html += `<div><span class="fmTag" style="background:${s.col};color:${s.txt}">${grpOf(m).toUpperCase()} ${s.ko} · 협응중심점(CC)</span></div>`;
      if (it) { const x = ccMore(it); html += `<div><em>위치</em> ${it.loc}</div><div><em>근육·근막</em> ${it.mf}</div><div><em>담당 움직임</em> ${x.mv}</div><div><em>촉진</em> ${x.palp}</div>`; }
    } else {
      const it = cfByName(m.code) || cfByName(base); const d = DIAGS[grpOf(m)];
      html += `<div><span class="fmTag" style="background:${d.col};color:${d.txt}">${grpOf(m).toUpperCase()} ${d.ko} · 융합중심점(CF)</span></div>`;
      if (it) { const x = cfMore(it); html += `<div><em>위치</em> ${it.loc}</div><div><em>근육·근막</em> ${it.mf}</div><div><em>담당 움직임</em> ${x.mv}</div>`; }
    }
    html += `<div class="atSmall">점 이름의 분절(cp·th 등)은 도판의 동그라미 구역으로 자동 판정해 경계 근처는 틀릴 수 있어요. 도판 안 글자가 원본입니다.</div></div>`;
    $('atInfo').innerHTML = html;
  }

  // ------------------------------------------------------------------ 이름표(현재 판과 양옆만) — 겹치지 않게
  const lab = () => $('atLabels'); let labEls = [], lastSig = '';
  const v = new THREE.Vector3();
  function layoutLabels() {
    const cv = $('atlasC'), w = cv.clientWidth, h = cv.clientHeight;
    const sig = camera.matrixWorld.elements.map(x => x.toFixed(3)).join() + filter + (selMark ? selMark.m.code + selMark.m.u : '') + w + h;
    if (sig === lastSig) return; lastSig = sig;
    const pts = [];
    for (const b of boards) {
      if (Math.abs(b.i - cur) > 1) continue;
      for (const k of b.marks) {
        if (!k.s.visible) continue;
        v.copy(k.pos); b.g.localToWorld(v); v.project(camera);
        if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue;
        pts.push({ k, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, sel: selMark === k });
      }
    }
    // 점이 너무 작게 보이면(멀리서) 이름 생략
    const fpx = 12, lh = 17, boxes = pts.map(o => [o.x - 8, o.y - 8, o.x + 8, o.y + 8]);
    const hitB = (q) => boxes.some(z => q[0] < z[2] && q[2] > z[0] && q[1] < z[3] && q[3] > z[1]);
    pts.sort((a, b) => (b.sel - a.sel) || (a.y - b.y));
    const out = [];
    for (const o of pts) {
      const t = o.k.m.code, W2 = t.length * 7 + 10;
      for (const [dx, dy] of [[11, -lh / 2], [-11 - W2, -lh / 2], [9, -lh - 2], [9, 3], [-W2 - 9, -lh - 2], [-W2 - 9, 3], [-W2 / 2, -lh - 10], [-W2 / 2, 10]]) {
        const X = o.x + dx, Y = o.y + dy, q = [X, Y, X + W2, Y + lh];
        if (q[0] < 0 || q[2] > w || q[1] < 0 || q[3] > h || hitB(q)) continue;
        boxes.push(q); out.push({ X, Y, t, sel: o.sel }); break;
      }
    }
    while (labEls.length < out.length) { const d = document.createElement('div'); d.className = 'atLab'; lab().appendChild(d); labEls.push(d); }
    labEls.forEach((d, i) => {
      const q = out[i]; if (!q) { d.style.display = 'none'; return; }
      d.style.display = ''; d.textContent = q.t; d.className = 'atLab' + (q.sel ? ' sel' : '');
      d.style.transform = `translate(${q.X}px,${q.Y}px)`; d.style.fontSize = fpx + 'px'; d.style.lineHeight = lh + 'px';
    });
  }

  // ------------------------------------------------------------------ 클릭
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  function onDown(e) { down = [e.clientX, e.clientY]; }
  function onUp(e) {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = $('atlasC').getBoundingClientRect();
    // 화면 거리로 가장 가까운 표식
    let best = null, bd = 18;
    for (const b of boards) for (const k of b.marks) {
      if (!k.s.visible) continue;
      v.copy(k.pos); b.g.localToWorld(v); v.project(camera); if (v.z > 1) continue;
      const d = Math.hypot((v.x + 1) / 2 * r.width + r.left - e.clientX, (1 - v.y) / 2 * r.height + r.top - e.clientY);
      if (d < bd) { bd = d; best = { k, b }; }
    }
    if (best) { selMark = best.k; if (best.b.i !== cur) goPlate(best.b.i); refresh(); showMark(best.k); return; }
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(boards.map(b => b.mesh))[0];
    if (h) { const b = boards.find(x => x.mesh === h.object); if (b.i !== cur) goPlate(b.i); }
  }

  function resize() {
    const cv = $('atlasC'), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true; lastSig = '';
  }
  function loop(now) {
    if (root.hidden) return;
    requestAnimationFrame(loop);
    if (anim) anim(now);
    if (controls.update()) dirty = true;
    if (dirty) { renderer.render(scene, camera); dirty = false; layoutLabels(); }
  }
  function show() {
    root.hidden = false;
    if (!ready) {
      build(); renderFilter(); renderPlates();
      const cv = $('atlasC'); cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointerup', onUp);
      addEventListener('resize', () => !root.hidden && resize());
      resize(); goPlate(0, true); refresh();
    } else resize();
    requestAnimationFrame(loop);
  }
  function hide() { root.hidden = true; }
  $('atlasClose').onclick = hide;
  $('atPrev').onclick = () => goPlate(cur - 1);
  $('atNext').onclick = () => goPlate(cur + 1);
  addEventListener('keydown', (e) => {
    if (root.hidden) return;
    if (e.key === 'Escape') hide(); else if (e.key === 'ArrowRight') goPlate(cur + 1); else if (e.key === 'ArrowLeft') goPlate(cur - 1);
  });
  const ob = document.getElementById('atlasOpen'); if (ob) ob.onclick = show;
  return { show, hide, goPlate: (i) => goPlate(i), state: () => ({ cur, filter, n: boards.length }) };
}
