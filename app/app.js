import { initTrigger } from './trigger.js';
import { initFM } from './fm.js';
import { initAtlas } from './fm_atlas.js';
import { linkFor } from './muscle_links.js';
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/controls/OrbitControls.js';
import { buildSchematic } from './schematic.js';
import { RoomEnvironment } from '../vendor/three/environments/RoomEnvironment.js';

// ======================================================================= 기본 설정
const $ = (id) => document.getElementById(id);
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
const IS_MOBILE = matchMedia('(max-width:900px)').matches || matchMedia('(pointer:coarse)').matches;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, IS_MOBILE ? 1.5 : 2));
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 400);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.09;
controls.screenSpacePanning = true; controls.zoomToCursor = false;   // 커서 쪽으로 끌려가며 화면 중심이 벗어나는 것을 막음
// 몸 중심축 기준 회전: 회전·확대하는 동안 보는 지점(target)의 좌우·앞뒤 위치를 고정
let axisLock = null;
// 이동(우클릭 드래그·두 손가락 드래그)일 때는 잠그지 않아 좌우로도 옮길 수 있게 함 (state 2=PAN, 4=TOUCH_PAN, 5=TOUCH_DOLLY_PAN)
controls.addEventListener('start', () => { axisLock = [2, 4, 5].includes(controls.state) ? null : controls.target.clone(); });
controls.addEventListener('change', () => {
  if (!axisLock) return;
  const dx = axisLock.x - controls.target.x, dz = axisLock.z - controls.target.z;
  if (Math.abs(dx) + Math.abs(dz) > 1e-6) { controls.target.x += dx; controls.target.z += dz; camera.position.x += dx; camera.position.z += dz; }
});
controls.minDistance = 0.4; controls.maxDistance = 90; controls.autoRotateSpeed = 2.2;
const HOME = { pos: new THREE.Vector3(0, 1.5, 33), target: new THREE.Vector3(0, 0, 0) };
camera.position.copy(HOME.pos); controls.target.copy(HOME.target);

scene.add(new THREE.HemisphereLight(0xffffff, 0x5a6678, 0.85));
{ // 부드러운 실내 환경 반사(근육·혈관의 촉촉한 윤기)
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;
}
const head = new THREE.DirectionalLight(0xffffff, 1.7); scene.add(head, head.target);
const fill = new THREE.DirectionalLight(0xbcd2ff, 0.5); scene.add(fill, fill.target);

// BodyParts3D 좌표(mm, x=환자 왼쪽, y=뒤쪽, z=위쪽) → three 좌표(y-up, 앞쪽=+z)
const root = new THREE.Group();
root.rotation.x = -Math.PI / 2; root.scale.setScalar(0.01);
root.position.set(0, -8.3, -1.0);
scene.add(root); root.updateMatrixWorld(true);

let dirty = true;
let trig = null, fm = null;
const markDirty = () => { dirty = true; };
controls.addEventListener('change', markDirty);

// ======================================================================= 계통(레이어) 정의
const SYS = {
  bone: ['뼈', 'Bone'], cartilage: ['연골·디스크', 'Cartilage'], ligament: ['인대·막', 'Ligament/Membrane'], muscle: ['근육', 'Muscle'],
  artery: ['동맥', 'Artery'], vein: ['정맥', 'Vein'], nerve: ['말초신경', 'Peripheral nerve'], cns: ['중추신경(뇌·척수)', 'CNS'],
  lymph: ['림프계', 'Lymphatic'], organ: ['장기', 'Organ'], other: ['기타', 'Other'],
};
const TIERS = { 1: '표층', 2: '중간층', 3: '심층' };
const LAYERS = [
  { key: 'bone', label: '뼈', en: 'Bone', color: '#e3d3b0', on: true, op: 1, test: p => p.cat === 'bone' },
  { key: 'cart', label: '연골·인대', en: 'Cartilage / Ligament', color: '#9fdce6', on: true, op: 1, test: p => p.cat === 'cartilage' || p.cat === 'ligament' },
  { key: 'm1', label: '근육 표층', en: 'Superficial muscle', color: '#d9534a', on: true, op: 1, test: p => p.cat === 'muscle' && p.tier === 1 },
  { key: 'm2', label: '근육 중간층', en: 'Intermediate muscle', color: '#b83a3a', on: true, op: 1, test: p => p.cat === 'muscle' && p.tier === 2 },
  { key: 'm3', label: '근육 심층', en: 'Deep muscle', color: '#8c2a34', on: true, op: 1, test: p => p.cat === 'muscle' && p.tier === 3 },
  { key: 'artery', label: '동맥', en: 'Artery', color: '#ff2a2a', on: false, op: 1, test: p => p.cat === 'artery' },
  { key: 'vein', label: '정맥', en: 'Vein', color: '#2f6bff', on: false, op: 1, test: p => p.cat === 'vein' },
  { key: 'nerve1', label: '말초신경 표층 (피부가지)', en: 'Superficial nerve', color: '#ffe23a', on: false, op: 1, test: p => p.cat === 'nerve' && p.tier === 1 },
  { key: 'nerve2', label: '말초신경 중간층 (주요 줄기)', en: 'Intermediate nerve', color: '#ffd21a', on: false, op: 1, test: p => p.cat === 'nerve' && p.tier === 2 },
  { key: 'nerve3', label: '말초신경 심층 (뿌리·깊은 가지)', en: 'Deep nerve', color: '#ffbf00', on: false, op: 1, test: p => p.cat === 'nerve' },
  { key: 'cns', label: '뇌·척수', en: 'Brain & spinal cord', color: '#e8b9a6', on: false, op: 1, test: p => p.cat === 'cns' },
  { key: 'lymph', label: '림프계 (도식 포함)', en: 'Lymphatic', color: '#35c46a', on: false, op: 1, test: p => p.cat === 'lymph' },
  { key: 'organ', label: '장기·기타', en: 'Organs', color: '#e6926f', on: false, op: 1, test: p => p.cat === 'organ' || p.cat === 'other' },
];
const layerOf = new Map(); // part id -> layer
const layerByKey = Object.fromEntries(LAYERS.map(l => [l.key, l]));

// ======================================================================= 색상
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10007) / 10007; }
const base = (p) => p.en.replace(/\b(left|right)\b ?/g, '');
function colorFor(p) {
  const r = hash(base(p)), r2 = hash(base(p) + 'x');
  const c = new THREE.Color();
  switch (p.cat) {
    case 'bone': c.setHSL((34 + r * 12) / 360, 0.34, 0.58 + r2 * 0.1); break;
    case 'muscle': c.setHSL((352 + r * 20) % 360 / 360, 0.5 + r2 * 0.22, 0.36 + r * 0.14); break;
    case 'artery': c.setHSL(0.005 + r * 0.02, 0.9, 0.42 + r2 * 0.1); break;
    case 'vein': c.setHSL(0.61 + r * 0.03, 0.75, 0.38 + r2 * 0.12); break;
    case 'nerve': c.setHSL(0.125 + r * 0.02, 1, 0.55); break;
    case 'cns': c.setHSL((14 + r * 24) / 360, 0.42, 0.66 + r2 * 0.1); break;
    case 'cartilage': c.setHSL((180 + r * 18) / 360, 0.5, 0.62); break;
    case 'ligament': c.setHSL((255 + r * 25) / 360, 0.22, 0.74 + r2 * 0.06); break;   // 인대: 은백색(연보라 기운) — 뼈(크림)·연골(하늘)과 구분
    case 'lymph': c.setHSL(0.38 + r * 0.03, 0.62, 0.45); break;
    default: {
      const n = p.en;
      if (/heart|atri|ventric|valve|cusp|leaflet/.test(n)) c.setHSL(0.99, 0.65, 0.38);
      else if (/liver|hepatic/.test(n)) c.setHSL(0.05, 0.55, 0.3);
      else if (/bronch|lung|trachea/.test(n)) c.setHSL(0.97, 0.45, 0.72);
      else if (/stomach/.test(n)) c.setHSL(0.03, 0.6, 0.68);
      else if (/colon|rectum|ileum|jejunum|duoden|appendix|intestine/.test(n)) c.setHSL(0.08, 0.6, 0.66);
      else if (/kidney|adrenal/.test(n)) c.setHSL(0.01, 0.5, 0.33);
      else if (/bladder|ureter/.test(n)) c.setHSL(0.12, 0.65, 0.68);
      else if (/tooth|gingiva/.test(n)) c.setHSL(0.12, 0.2, 0.93);
      else if (/sclera/.test(n)) c.setHSL(0, 0, 0.95);
      else if (/iris/.test(n)) c.setHSL(0.55, 0.6, 0.45);
      else c.setHSL(r, 0.4, 0.6);
    }
  }
  return c;
}

// ======================================================================= 데이터 로드
const meshes = new Map();   // id -> Mesh
const partById = new Map();
let PARTS = [];
const loadedPacks = new Set();
const packPromises = new Map();
const loadingEl = $('loading');

async function fetchWithProgress(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + ' ' + res.status);
  const total = +res.headers.get('Content-Length') || 0;
  const reader = res.body.getReader(); const chunks = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    chunks.push(value); got += value.length; onProgress && onProgress(got, total);
  }
  const out = new Uint8Array(got); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
  return out.buffer;
}


// ======================================================================= 근육 질감 셰이더
// 근섬유 방향(주축)을 따라 늘어난 노이즈로 결(줄무늬)과 근다발을 만들고, 양 끝은 힘줄처럼 희게 표현한다.
const MUSCLE_VERT_HEAD = 'varying vec3 vOP;\n#ifdef USE_FIB\nattribute vec3 aFib; attribute float aEnd; varying vec3 vFib; varying float vEnd;\n#endif\n';
const MUSCLE_FRAG_HEAD = `
varying vec3 vOP;
#ifdef USE_FIB
varying vec3 vFib; varying float vEnd;
#define AXIS normalize(vFib)
#else
#define AXIS uAxis
#endif
uniform vec3 uAxis; uniform vec3 uCenter; uniform float uHalf; uniform float uSeed; uniform float uTend;
float mh(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float mn3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(mh(i),mh(i+vec3(1,0,0)),f.x),mix(mh(i+vec3(0,1,0)),mh(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(mh(i+vec3(0,0,1)),mh(i+vec3(1,0,1)),f.x),mix(mh(i+vec3(0,1,1)),mh(i+vec3(1,1,1)),f.x),f.y),f.z); }
void fiberBasis(out vec3 u, out vec3 v){ vec3 A=AXIS; u=normalize(cross(A, abs(A.y)<0.9?vec3(0,1,0):vec3(1,0,0))); v=cross(A,u); }
// 굵은 근다발(coarse)과 가는 근섬유(fine) 높이장
vec2 fiberHeights(vec3 p){
  vec3 d=p-uCenter; float a=dot(d,AXIS); vec3 u,v; fiberBasis(u,v);
  float pu=dot(d,u), pv=dot(d,v);
  float coarse = mn3(vec3(pu*0.13,pv*0.13,a*0.012+uSeed))*0.65 + mn3(vec3(pu*0.27,pv*0.27,a*0.02+uSeed*2.))*0.35;
  float fine = mn3(vec3(pu*0.62,pv*0.62,a*0.05+uSeed))*0.6 + mn3(vec3(pu*1.4,pv*1.4,a*0.11+uSeed))*0.4;
  return vec2(coarse,fine);
}
vec3 bumpN(vec3 sp, vec3 N, vec2 dH, float fd){
  vec3 sx=normalize(dFdx(sp)), sy=normalize(dFdy(sp));
  vec3 r1=cross(sy,N), r2=cross(N,sx); float det=dot(sx,r1)*fd;
  vec3 g=sign(det)*(dH.x*r1+dH.y*r2); return normalize(abs(det)*N-g);
}
`;
const MUSCLE_COLOR = `
  {
    vec2 hh = fiberHeights(vOP);
    float fw = length(fwidth(vOP));
    float fadeC = 1.0 - smoothstep(2.0, 7.0, fw*0.27);
    float fadeF = 1.0 - smoothstep(0.7, 2.0, fw*0.62);
    float a = dot(vOP-uCenter, uAxis)/max(uHalf,1.0);
#ifdef USE_FIB
    a = vEnd;
#endif
    vec3 col = diffuseColor.rgb;
    col *= 1.0 + (hh.x-0.5)*0.55*fadeC + (hh.y-0.5)*0.45*fadeF;       // 근다발/근섬유 명암
    float tend = smoothstep(0.66, 0.97, abs(a)) * uTend;                 // 양 끝: 힘줄(건)
    vec3 tcol = mix(vec3(0.93,0.86,0.76), col, 0.18);
    col = mix(col, tcol, tend*0.88);
    col = mix(col, col*vec3(1.07,0.93,0.9), smoothstep(0.0,0.9,1.0-abs(a))*0.25); // 근복(배) 중앙은 약간 더 붉게
    diffuseColor.rgb = col;
  }
`;
const MUSCLE_BUMP = `
  {
    vec2 hh = fiberHeights(vOP);
    float fw = length(fwidth(vOP));
    float fadeC = 1.0 - smoothstep(2.0, 7.0, fw*0.27);
    float fadeF = 1.0 - smoothstep(0.7, 2.0, fw*0.62);
    float a = dot(vOP-uCenter, uAxis)/max(uHalf,1.0);
#ifdef USE_FIB
    a = vEnd;
#endif
    float h = (hh.x*0.9*fadeC + hh.y*0.6*fadeF) * (1.0 - smoothstep(0.7,0.98,abs(a))*uTend*0.7);
    normal = bumpN(-vViewPosition, normal, vec2(dFdx(h), dFdy(h))*2.2, faceDirection);
  }
`;
function principalAxis(geometry) {
  const pos = geometry.attributes.position, n = pos.count, step = Math.max(1, Math.floor(n / 3000));
  let mx = 0, my = 0, mz = 0, c = 0;
  for (let i = 0; i < n; i += step) { mx += pos.getX(i); my += pos.getY(i); mz += pos.getZ(i); c++; }
  mx /= c; my /= c; mz /= c;
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
  for (let i = 0; i < n; i += step) { const x = pos.getX(i) - mx, y = pos.getY(i) - my, z = pos.getZ(i) - mz; xx += x * x; xy += x * y; xz += x * z; yy += y * y; yz += y * z; zz += z * z; }
  let v = new THREE.Vector3(0.3, 0.4, 1);
  for (let k = 0; k < 30; k++) { v.set(xx * v.x + xy * v.y + xz * v.z, xy * v.x + yy * v.y + yz * v.z, xz * v.x + yz * v.y + zz * v.z).normalize(); }
  let half = 1;
  for (let i = 0; i < n; i += step) { const d = Math.abs((pos.getX(i) - mx) * v.x + (pos.getY(i) - my) * v.y + (pos.getZ(i) - mz) * v.z); if (d > half) half = d; }
  return { axis: v, center: new THREE.Vector3(mx, my, mz), half };
}
function applyMuscleShader(mat, geometry, seedKey) {
  const pa = principalAxis(geometry);
  const useFib = !!geometry.attributes.aFib;
  if (useFib) mat.defines = { USE_FIB: '' };
  const U = { uAxis: { value: pa.axis }, uCenter: { value: pa.center }, uHalf: { value: pa.half }, uSeed: { value: hash(seedKey) * 50 }, uTend: { value: 1 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + MUSCLE_VERT_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\n vOP = position;\n#ifdef USE_FIB\n vFib = aFib; vEnd = aEnd;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + MUSCLE_FRAG_HEAD)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + MUSCLE_COLOR)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + MUSCLE_BUMP);
  };
  mat.customProgramCacheKey = () => 'muscle-fiber-v2' + (useFib ? 'f' : '');
  return U;
}

function makeMesh(p, geometry, position) {
  const rough = { muscle: 0.44, nerve: 0.34, artery: 0.32, vein: 0.32, bone: 0.62, lymph: 0.4 }[p.cat] ?? 0.58;
  const mat = new THREE.MeshStandardMaterial({ color: colorFor(p), roughness: rough, metalness: 0.0, side: THREE.DoubleSide });
  const mu = p.cat === 'muscle' ? applyMuscleShader(mat, geometry, base(p)) : null;
  const mesh = new THREE.Mesh(geometry, mat);
  if (position) mesh.position.set(...position);
  mesh.userData = { id: p.id, base: mat.color.clone(), pickIdx: 0, mu };
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox.clone().translate(mesh.position);
  const cs = new THREE.Vector3(); bb.getCenter(cs);
  mesh.userData.srcBox = bb;
  mesh.userData.cw = cs.clone().applyMatrix4(root.matrixWorld);
  mesh.visible = false;
  root.add(mesh); meshes.set(p.id, mesh);
  return mesh;
}

function buildFromPack(pk, buf) {
  for (const p of PARTS) {
    if (p.sch || p.pk !== pk || meshes.has(p.id)) continue;
    const q = new Int16Array(buf, p.vo, p.vn * 3);
    const pos = new Float32Array(p.vn * 3);
    const cen = [(p.mn[0] + p.mx[0]) / 2, (p.mn[1] + p.mx[1]) / 2, (p.mn[2] + p.mx[2]) / 2];
    for (let i = 0; i < p.vn; i++) for (let k = 0; k < 3; k++) {
      const ext = (p.mx[k] - p.mn[k]) || 1;
      pos[i * 3 + k] = ((q[i * 3 + k] + 32768) / 65535) * ext + p.mn[k] - cen[k];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(p.w ? new Uint32Array(buf, p.io, p.inn) : new Uint16Array(buf, p.io, p.inn), 1));
    g.computeVertexNormals();
    makeMesh(p, g, cen);
  }
}

function ensurePack(pk, label) {
  if (loadedPacks.has(pk)) return Promise.resolve();
  if (packPromises.has(pk)) return packPromises.get(pk);
  const pr = (async () => {
    const buf = await fetchWithProgress(`data/${pk}.bin`, (g, t) => setProgress(label, g, t));
    buildFromPack(pk, buf); loadedPacks.add(pk); markDirty();
  })();
  packPromises.set(pk, pr); return pr;
}
let schBuilt = false;
function ensureSchematic() {
  if (schBuilt) return; schBuilt = true;
  for (const p of PARTS) if (p.sch) makeMesh(p, p.geometry, null);
}

function setProgress(label, got, total) {
  const pct = total ? Math.min(100, got / total * 100) : 50;
  $('loadBar').style.width = pct + '%';
  $('loadText').textContent = `${label} 불러오는 중… ${(got / 1048576).toFixed(1)} MB`;
}

async function ensureLayer(l) {
  const row = document.querySelector(`.layer[data-key="${l.key}"]`);
  row && row.classList.add('loading');
  const need = new Set();
  for (const p of PARTS) if (layerOf.get(p.id) === l && !p.sch) need.add(p.pk);
  for (const pk of need) if (!loadedPacks.has(pk)) {
    if (!loadingEl.classList.contains('done') || true) { loadingEl.classList.remove('done'); }
    await ensurePack(pk, l.label);
  }
  if (PARTS.some(p => p.sch && layerOf.get(p.id) === l)) ensureSchematic();
  loadingEl.classList.add('done');
  row && row.classList.remove('loading');
  applyState();
}

// ======================================================================= 상태 적용
const state = { selected: null, hover: null, removed: new Set(), isolate: null, focusMode: true };
// ---- 근육 → 지배신경 / 이는곳·닿는곳 뼈 (사용자가 버튼으로 켜고 끔, 다른 근육을 골라도 유지)
const link = { showN: false, showB: false, n: new Set(), o: new Set(), i: new Set() };
function linkRole(id) {
  if (link.showN && link.n.has(id)) return 'n';
  if (link.showB && link.o.has(id)) return 'o';
  if (link.showB && link.i.has(id)) return 'i';
  return null;
}
let enIndex = null;
function findByName(name, side) {
  if (!enIndex) { enIndex = new Map(); for (const p of PARTS) { const a = enIndex.get(p.en) || []; a.push(p.id); enIndex.set(p.en, a); } }
  const sides = side ? [side === 'L' ? 'left' : 'right'] : ['left', 'right'];
  const out = [];
  for (const sw of sides) {
    const k = name.lastIndexOf(' of ');
    const cands = [`${sw} ${name}`, k > 0 ? `${name.slice(0, k)} of ${sw} ${name.slice(k + 4)}` : null];
    for (const c of cands) if (c && enIndex.has(c)) { out.push(...enIndex.get(c)); break; }
  }
  if (!out.length && enIndex.has(name)) out.push(...enIndex.get(name));
  return out;
}
function linkIds(p, L) {
  const side = p.side, sw = side === 'L' ? 'left' : side === 'R' ? 'right' : null;
  const n = new Set(), o = new Set(), i = new Set();
  for (const k of L.n) {
    if (k.startsWith('real:')) { findByName(k.slice(5), side).forEach(x => n.add(x)); continue; }
    for (const s of sw ? [sw] : ['left', 'right']) if (partById.has(`S_${k}_${s}`)) n.add(`S_${k}_${s}`);
    if (partById.has(`S_${k}`)) n.add(`S_${k}`);
  }
  for (const b of L.o) findByName(b, side).forEach(x => o.add(x));
  for (const b of L.i) findByName(b, side).forEach(x => { if (!o.has(x)) i.add(x); else { /* 이는곳·닿는곳 모두 */ } });
  return { n, o, i };
}
async function loadLinked() {
  const ids = [...(link.showN ? link.n : []), ...(link.showB ? [...link.o, ...link.i] : [])];
  let sch = false; const packs = new Set();
  for (const id of ids) { const p = partById.get(id); if (!p || meshes.has(id)) continue; if (p.sch) sch = true; else packs.add(p.pk); }
  if (sch) ensureSchematic();
  for (const pk of packs) { loadingEl.classList.remove('done'); await ensurePack(pk, '연결 구조'); }
  loadingEl.classList.add('done');
  applyState();
}
function renderLink(id) {
  const box = $('iLink'), p = id && partById.get(id);
  const L = p && p.cat === 'muscle' ? linkFor(base(p).trim()) : null;
  if (!L) { box.classList.add('hidden'); box.innerHTML = ''; link.n.clear(); link.o.clear(); link.i.clear(); return; }
  const r = linkIds(p, L); link.n = r.n; link.o = r.o; link.i = r.i;
  box.classList.remove('hidden');
  box.innerHTML = `<div class="lkRow"><button id="lkN" class="lkBtn${link.showN ? ' on' : ''}"><i style="background:#ffe31a"></i>지배 신경 보기</button>` +
    `<button id="lkB" class="lkBtn${link.showB ? ' on' : ''}"><i style="background:linear-gradient(90deg,#59a6ff 50%,#ff8c33 50%)"></i>붙는 뼈 보기</button></div>` +
    `<div class="lkTxt"><em>지배신경</em> ${L.nt || '-'}${L.n.length && !r.n.size ? ' <small>(모델 없음)</small>' : ''}</div>` +
    `<div class="lkTxt"><em style="color:#7fb6ff">이는곳</em> ${L.ot || '-'}</div><div class="lkTxt"><em style="color:#ffa260">닿는곳</em> ${L.it || '-'}</div>` +
    `<div class="lkNote">노랑 = 신경(도식), 파랑 = 이는곳 뼈, 주황 = 닿는곳 뼈</div>`;
  box.querySelector('#lkN').onclick = () => { link.showN = !link.showN; renderLink(id); loadLinked(); };
  box.querySelector('#lkB').onclick = () => { link.showB = !link.showB; renderLink(id); loadLinked(); };
  if (link.showN || link.showB) loadLinked();
}

function applyState() {
  const dimSel = state.focusMode && state.selected;
  for (const [id, m] of meshes) {
    const p = partById.get(id), l = layerOf.get(id);
    const role = linkRole(id);
    let vis = !!((l.on || role) && !state.removed.has(id) && (!state.isolate || state.isolate === id || role));
    m.visible = vis; if (!vis) continue;
    const mat = m.material;
    let op = role ? 1 : l.op * (p.op || 1);   // p.op: 막처럼 반투명이 기본인 부품(경막·관절주머니)
    const sel = id === state.selected || (state.tpIds && state.tpIds.has(id));
    // 뼈 이외(근육·신경·림프 등)를 선택했을 때는 뼈를 흐리게 하지 않고 선명하게 유지
    const keepBone = p.cat === 'bone' && partById.get(state.selected)?.cat !== 'bone';
    const isPin = pinned.has(id);
    if (dimSel && !sel && !keepBone && !isPin) op *= state.tpIds ? 0.3 : 0.12;   // 트리거 포인트 보기에서는 몸 윤곽이 보이도록 덜 흐리게
    mat.opacity = op; mat.transparent = op < 0.995; mat.depthWrite = op > 0.5;
    if (m.userData.mu) m.userData.mu.uTend.value = (sel || isPin) ? 0.3 : 1;
    if (m.userData.lk) { mat.depthTest = true; m.renderOrder = 0; m.userData.lk = false; }
    if (role && !sel) {   // 선택 근육의 지배신경·이는곳/닿는곳 뼈
      mat.opacity = 1; mat.transparent = false; mat.depthWrite = true;
      if (role === 'n') {   // 신경은 근육에 가려도 보이게 맨 위에 그림
        mat.color.setRGB(1, 0.95, 0.05); mat.emissive.setRGB(0.85, 0.75, 0);
        mat.depthTest = false; mat.transparent = true; mat.opacity = 0.97; m.renderOrder = 40; m.userData.lk = true;
      }
      else if (role === 'o') { mat.color.setRGB(0.35, 0.65, 1); mat.emissive.setRGB(0.05, 0.18, 0.4); }
      else { mat.color.setRGB(1, 0.55, 0.2); mat.emissive.setRGB(0.4, 0.15, 0); }
      continue;
    }
    if (sel) { mat.color.setRGB(1, 0.78, 0.18); mat.emissive.setRGB(0.55, 0.3, 0); }
    else if (isPin) { // 라벨 고정된 조직은 색을 더 진하고 선명하게 + 은은한 발광
      const hsl = {}; m.userData.base.getHSL(hsl);
      mat.color.setHSL(hsl.h, 1, Math.min(0.58, Math.max(0.42, hsl.l)));
      mat.emissive.copy(mat.color).multiplyScalar(0.38);
    }
    else if (id === state.hover) { mat.color.copy(m.userData.base); mat.emissive.setRGB(0.22, 0.22, 0.28); }
    else { mat.color.copy(m.userData.base); mat.emissive.setRGB(0, 0, 0); }
  }
  markDirty(); renderRemoved(); updatePeelLabel();
}

// ======================================================================= 선택 · 정보
let pinned = new Map(); // id -> label obj
let activeLabel = null;

function sysName(p) { return SYS[p.cat] || ['', '']; }
function select(id, opts = {}) {
  state.selected = id; state.hover = null;
  if (!id) { $('info').classList.add('hidden'); clearActive(); renderLink(null); applyState(); trig && trig.onSelect(null); return; }
  const p = partById.get(id), l = layerOf.get(id);
  if (!meshes.has(id)) { l.on = true; syncLayerUI(); ensureLayer(l).then(() => select(id, opts)); return; }
  if (!l.on) { l.on = true; syncLayerUI(); }
  if (state.removed.has(id)) state.removed.delete(id);
  const [sk, se] = sysName(p);
  const col = '#' + meshes.get(id).userData.base.getHexString();
  $('iChips').innerHTML = `<span class="chip c" style="background:${col}">${sk} ${se}</span>` +
    (p.side ? `<span class="chip">${p.side === 'L' ? '왼쪽 Left' : '오른쪽 Right'}</span>` : '') +
    (p.tier ? `<span class="chip">${TIERS[p.tier]}층 ${['Superficial', 'Intermediate', 'Deep'][p.tier - 1]}</span>` : '') +
    (p.sch || p.pk === 'joint' ? `<span class="chip" style="background:#7a5a00">도식</span>` : '');
  $('iKo').textContent = p.ko; $('iEn').textContent = cap(p.en);
  $('iFn').textContent = p.fn || '';
  $('iNote').textContent = p.pk === 'joint' ? '※ 실제 뼈 표면(관절면·뼈 돌기)에서 계산해 만든 도식입니다. 위치·모양은 실제와 비슷하지만 두께와 세부 형태는 개략적입니다.' : p.sch ? '※ 이 구조는 실제 스캔 모델이 아니라, 뼈·장기 위치를 기준으로 경로와 위치를 개략적으로 그린 도식입니다. 환자 설명용 참고 자료로 사용하세요.' : '';
  $('info').classList.remove('hidden');
  $('bRemove').textContent = '✂ 떼어내기';
  $('bIso').textContent = state.isolate === id ? '👁 전체 보기' : '👁 이것만 보기';
  $('bPin').textContent = pinned.has(id) ? '📌 라벨 해제' : '📌 라벨 고정';
  showActive(id);
  renderLink(id);
  applyState();
  if (opts.focus) focusPart(id);
  trig && trig.onSelect(id);
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---- 라벨
const labelsEl = $('labels'), leaders = $('leaders');
// 라벨 기준점: 조직 정점 중 '무게중심에 가장 가깝고 현재 카메라 쪽을 향한' 표면 위의 점 (빈 공간에 찍히지 않도록)
function computeAnchor(id) {
  const m = meshes.get(id); if (!m) return new THREE.Vector3();
  const g = m.geometry, pos = g.attributes.position, nor = g.attributes.normal, n = pos.count;
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const cam = camera.position.clone().applyMatrix4(inv).sub(m.position);   // 메시 로컬 좌표의 카메라 위치
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) { cx += pos.getX(i); cy += pos.getY(i); cz += pos.getZ(i); }
  cx /= n; cy /= n; cz /= n;
  let best = -1, bd = Infinity;
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    let d = (x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2;
    const facing = nor ? nor.getX(i) * (cam.x - x) + nor.getY(i) * (cam.y - y) + nor.getZ(i) * (cam.z - z) : 1;
    if (facing < 0) d = d * 3 + 1e4;               // 뒷면(보이지 않는 쪽)은 불리하게
    if (d < bd) { bd = d; best = i; }
  }
  return new THREE.Vector3(pos.getX(best) + m.position.x, pos.getY(best) + m.position.y, pos.getZ(best) + m.position.z).applyMatrix4(root.matrixWorld);
}
function mkLabel(id, pinnedFlag) {
  const p = partById.get(id);
  const el = document.createElement('div'); el.className = 'lab' + (pinnedFlag ? '' : ' active');
  el.innerHTML = `<b>${p.ko}</b><span>${cap(p.en)}</span><div class="x">✕</div>`;
  labelsEl.appendChild(el);
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); dot.setAttribute('r', 3.5);
  leaders.append(line, dot);
  const o = { id, el, line, dot, off: [34, -34], anchor: computeAnchor(id) };
  el.querySelector('.x').onclick = () => { removeLabel(o); pinned.delete(id); if (state.selected === id) $('bPin').textContent = '📌 라벨 고정'; applyState(); };
  // 라벨 드래그로 위치 조정
  el.addEventListener('pointerdown', (e) => {
    if (e.target.classList.contains('x')) return; e.preventDefault(); el.setPointerCapture(e.pointerId);
    const sx = e.clientX, sy = e.clientY, ox = o.off[0], oy = o.off[1];
    const mv = (ev) => { o.off = [ox + ev.clientX - sx, oy + ev.clientY - sy]; markDirty(); };
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
  });
  return o;
}
function removeLabel(o) { o.el.remove(); o.line.remove(); o.dot.remove(); }
function clearActive() { if (activeLabel) { removeLabel(activeLabel); activeLabel = null; } }
function showActive(id) {
  clearActive();
  if (pinned.has(id)) return;
  activeLabel = mkLabel(id, false);
}
function togglePin(id) {
  if (!id) return;
  if (pinned.has(id)) { removeLabel(pinned.get(id)); pinned.delete(id); showActive(id); $('bPin').textContent = '📌 라벨 고정'; }
  else { clearActive(); pinned.set(id, mkLabel(id, true)); $('bPin').textContent = '📌 라벨 해제'; }
  applyState();
}
const _v = new THREE.Vector3();
function updateLabels() {
  const W = innerWidth, H = innerHeight;
  const all = [...pinned.values()]; if (activeLabel) all.push(activeLabel);
  for (const o of all) {
    const m = meshes.get(o.id); const show = m && m.visible;
    if (!show) { o.el.style.display = o.line.style.display = o.dot.style.display = 'none'; continue; }
    _v.copy(o.anchor).project(camera);
    const ok = _v.z < 1 && _v.z > -1;
    const x = (_v.x * 0.5 + 0.5) * W, y = (-_v.y * 0.5 + 0.5) * H;
    const disp = ok ? '' : 'none';
    o.el.style.display = o.line.style.display = o.dot.style.display = disp; if (!ok) continue;
    const lx = x + o.off[0], ly = y + o.off[1];
    o.el.style.left = lx + 'px'; o.el.style.top = ly + 'px';
    o.line.setAttribute('x1', x); o.line.setAttribute('y1', y); o.line.setAttribute('x2', lx); o.line.setAttribute('y2', ly);
    o.dot.setAttribute('cx', x); o.dot.setAttribute('cy', y);
  }
}

// ======================================================================= 카메라 이동/뷰
let anim = null;
function flyTo(pos, target, ms = 700) {
  axisLock = null;
  anim = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos.clone(), t1: target.clone(), s: performance.now(), d: ms };
}
function worldBox(m) {
  const b = new THREE.Box3(); const mn = m.userData.srcBox.min, mx = m.userData.srcBox.max;
  for (const x of [mn.x, mx.x]) for (const y of [mn.y, mx.y]) for (const z of [mn.z, mx.z]) b.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(root.matrixWorld));
  return b;
}
function focusPart(id) {
  const m = meshes.get(id); if (!m) return;
  const b = worldBox(m), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
  const d = Math.max(2.2, Math.max(s.x, s.y, s.z) * 2.4);
  const dir = camera.position.clone().sub(controls.target).normalize();
  flyTo(c.clone().add(dir.multiplyScalar(d)), c);
}
const VIEWS = { front: [0, 0, 1], back: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0], top: [0, 1, 0.0001], bottom: [0, -1, 0.0001] };
document.querySelectorAll('#views button').forEach(b => b.onclick = () => {
  const d = camera.position.distanceTo(controls.target);
  const v = new THREE.Vector3(...VIEWS[b.dataset.view]).normalize().multiplyScalar(d);
  flyTo(controls.target.clone().add(v), controls.target.clone(), 600);
});
$('reset').onclick = () => flyTo(HOME.pos, HOME.target, 800);
const zMin = Math.log(controls.minDistance), zMax = Math.log(controls.maxDistance);
const dist = () => camera.position.distanceTo(controls.target);
function zoomBy(f) {
  const d = THREE.MathUtils.clamp(dist() * f, controls.minDistance, controls.maxDistance);
  const dir = camera.position.clone().sub(controls.target).normalize();
  flyTo(controls.target.clone().add(dir.multiplyScalar(d)), controls.target.clone(), 250);
}
$('zoomIn').onclick = () => zoomBy(0.75); $('zoomOut').onclick = () => zoomBy(1.33);
$('zoom').oninput = (e) => {
  const d = Math.exp(zMax - (e.target.value / 100) * (zMax - zMin));
  const dir = camera.position.clone().sub(controls.target).normalize();
  camera.position.copy(controls.target).add(dir.multiplyScalar(d)); markDirty();
};
$('rot').onclick = () => { controls.autoRotate = !controls.autoRotate; $('rot').classList.toggle('on', controls.autoRotate); markDirty(); };

// ======================================================================= 피킹(GPU 색상 ID)
const pickRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: THREE.NoColorSpace });
const pickBuf = new Uint8Array(4);
const idList = [];
function registerPick(m) {
  if (m.userData.pickMat) return;
  const idx = idList.length + 1; idList.push(m.userData.id);
  const c = new THREE.Color(); c.setRGB(((idx) & 255) / 255, ((idx >> 8) & 255) / 255, ((idx >> 16) & 255) / 255, THREE.LinearSRGBColorSpace);
  m.userData.pickMat = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
}
function pick(cx, cy) {
  for (const m of meshes.values()) if (m.visible) registerPick(m);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const saved = new Map();
  for (const m of meshes.values()) if (m.visible) { saved.set(m, m.material); m.material = m.userData.pickMat; }
  const tg = trig && trig.group, tgv = tg && tg.visible; if (tg) tg.visible = false;
  const fg = fm && fm.group, fgv = fg && fg.visible; if (fg) fg.visible = false;
  const oldBg = scene.background; scene.background = null;
  const oc = new THREE.Color(); renderer.getClearColor(oc); const oa = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 1);
  camera.setViewOffset(w, h, Math.floor(cx), Math.floor(cy), 1, 1);
  renderer.setRenderTarget(pickRT); renderer.clear(); renderer.render(scene, camera);
  renderer.readRenderTargetPixels(pickRT, 0, 0, 1, 1, pickBuf);
  renderer.setRenderTarget(null); camera.clearViewOffset();
  renderer.setClearColor(oc, oa); scene.background = oldBg;
  for (const [m, mat] of saved) m.material = mat;
  if (tg) tg.visible = tgv;
  if (fg) fg.visible = fgv;
  const idx = pickBuf[0] | (pickBuf[1] << 8) | (pickBuf[2] << 16);
  return idx ? idList[idx - 1] : null;
}

let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', (e) => {
  if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); const dt = performance.now() - down.t; down = null;
  if (moved > 5 || dt > 600 || e.button !== 0) return;
  if (fm && fm.hit(e.clientX, e.clientY)) return;
  if (trig && trig.hit(e.clientX, e.clientY)) return;
  const id = pick(e.clientX, e.clientY);
  select(id);
});
canvas.addEventListener('dblclick', (e) => { const id = pick(e.clientX, e.clientY); if (id) select(id, { focus: true }); });
let hoverTimer = 0; const tip = $('tip');
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  if (e.buttons) { tip.style.display = 'none'; return; }
  const now = performance.now(); if (now - hoverTimer < 70) return; hoverTimer = now;
  const id = pick(e.clientX, e.clientY);
  if (id !== state.hover) {
    const prev = state.hover; state.hover = id;
    for (const k of [prev, id]) if (k && k !== state.selected && meshes.has(k)) {
      const m = meshes.get(k); m.material.emissive.setRGB(k === id ? 0.22 : 0, k === id ? 0.22 : 0, k === id ? 0.28 : 0);
    }
    markDirty();
  }
  if (id) { const p = partById.get(id); tip.textContent = `${p.ko}  ·  ${cap(p.en)}`; tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 16 + 'px'; tip.style.display = 'block'; }
  else tip.style.display = 'none';
});
canvas.addEventListener('pointerleave', () => { tip.style.display = 'none'; });

// ======================================================================= UI: 레이어
function buildLayerUI() {
  const box = $('layers'); box.innerHTML = '';
  for (const l of LAYERS) {
    const n = PARTS.filter(p => layerOf.get(p.id) === l).length;
    const d = document.createElement('div'); d.className = 'layer'; d.dataset.key = l.key;
    d.innerHTML = `<input type="checkbox" ${l.on ? 'checked' : ''}><div class="nm"><span class="dot" style="background:${l.color}"></span>${l.label} <small>${l.en}</small><span class="ct">${n}</span></div>
      <input type="range" min="5" max="100" value="${l.op * 100}" title="투명도"><div class="ld">불러오는 중…</div>`;
    const cb = d.querySelector('input[type=checkbox]');
    cb.onchange = () => { l.on = cb.checked; if (l.on) ensureLayer(l); else applyState(); };
    d.querySelector('.nm').onclick = () => { cb.checked = !cb.checked; cb.onchange(); };
    d.querySelector('input[type=range]').oninput = (e) => { l.op = e.target.value / 100; applyState(); };
    box.appendChild(d);
  }
}
function syncLayerUI() {
  document.querySelectorAll('.layer').forEach(d => { d.querySelector('input[type=checkbox]').checked = layerByKey[d.dataset.key].on; });
}
function peelLevel() { const m = [layerByKey.m1, layerByKey.m2, layerByKey.m3]; return !m[0].on ? (!m[1].on ? (!m[2].on ? 3 : 2) : 1) : 0; }
function setPeel(L) { ['m1', 'm2', 'm3'].forEach((k, i) => { layerByKey[k].on = i >= L; }); syncLayerUI(); applyState(); }
function updatePeelLabel() {
  const m = [layerByKey.m1.on, layerByKey.m2.on, layerByKey.m3.on];
  const L = peelLevel(); const consistent = m.every((v, i) => v === (i >= L));
  $('peelState').textContent = !consistent ? '사용자 지정' : ['근육 전체', '표층 벗김', '표층·중간층 벗김', '근육 모두 벗김'][L];
}
$('peelOut').onclick = () => setPeel(Math.min(3, peelLevel() + 1));
$('peelIn').onclick = () => setPeel(Math.max(0, peelLevel() - 1));

// ---- 단면
const clipPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
let clipFlip = false;
const CLIP_RANGE = { x: 9, y: 9.5, z: 4.5 };
function updateClip() {
  if (!$('clipOn').checked) { renderer.clippingPlanes = []; markDirty(); return; }
  const ax = $('clipAxis').value, s = $('clipPos').value / 100 * CLIP_RANGE[ax], sg = clipFlip ? -1 : 1;
  clipPlane.normal.set(ax === 'x' ? sg : 0, ax === 'y' ? sg : 0, ax === 'z' ? sg : 0);
  clipPlane.constant = -s * sg; renderer.clippingPlanes = [clipPlane]; markDirty();
}
['clipOn', 'clipAxis', 'clipPos'].forEach(id => $(id).addEventListener('input', updateClip));
$('clipOn').addEventListener('change', updateClip);
$('clipFlip').onclick = () => { clipFlip = !clipFlip; updateClip(); };

$('focusMode').onchange = (e) => { state.focusMode = e.target.checked; applyState(); };
$('bgLight').onchange = (e) => { document.body.classList.toggle('light', e.target.checked); document.body.style.background = e.target.checked ? 'radial-gradient(ellipse at 50% 40%, #f4f7fb, #bcc8da 75%)' : ''; };
$('showAll').onclick = () => { state.removed.clear(); state.isolate = null; applyState(); if (state.selected) select(state.selected); };
$('clearPins').onclick = () => { for (const o of pinned.values()) removeLabel(o); pinned.clear(); if (state.selected) { $('bPin').textContent = '📌 라벨 고정'; showActive(state.selected); } applyState(); };
$('infoClose').onclick = () => select(null);

$('bPin').onclick = () => togglePin(state.selected);
$('bFocus').onclick = () => state.selected && focusPart(state.selected);
$('bRemove').onclick = () => { const id = state.selected; if (!id) return; state.removed.add(id); select(null); };
$('bIso').onclick = () => { const id = state.selected; if (!id) return; state.isolate = state.isolate === id ? null : id; $('bIso').textContent = state.isolate === id ? '👁 전체 보기' : '👁 이것만 보기'; applyState(); };
function renderRemoved() {
  const box = $('removedBox');
  if (!state.removed.size && !state.isolate) { box.innerHTML = ''; return; }
  box.innerHTML = '떼어낸 부위 (눌러서 되붙이기):<br>' + [...state.removed].map(id => `<span data-id="${id}">${partById.get(id).ko}</span>`).join('') +
    (state.isolate ? `<br><span data-iso="1">격리 해제 (${partById.get(state.isolate).ko})</span>` : '');
  box.querySelectorAll('span').forEach(s => s.onclick = () => { if (s.dataset.iso) state.isolate = null; else state.removed.delete(s.dataset.id); applyState(); });
}

// ---- 검색
const searchEl = $('search');
searchEl.addEventListener('input', () => {
  const q = searchEl.value.trim().toLowerCase(); const box = $('results');
  if (!q) { box.innerHTML = ''; return; }
  const hits = PARTS.filter(p => p._s.includes(q)).slice(0, 60);
  box.innerHTML = '';
  for (const p of hits) {
    const l = layerOf.get(p.id);
    const d = document.createElement('div');
    d.innerHTML = `<i style="background:${l.color}"></i><span>${p.ko}</span><em>${cap(p.en).slice(0, 26)}</em>`;
    d.onclick = () => { select(p.id, { focus: true }); document.body.classList.remove('menu-open'); };
    box.appendChild(d);
  }
  if (!hits.length) box.innerHTML = '<div style="opacity:.6;cursor:default">검색 결과 없음</div>';
});

$('menuBtn').onclick = () => document.body.classList.toggle('menu-open');
canvas.addEventListener('pointerdown', () => document.body.classList.remove('menu-open'));

// ---- 단축키
addEventListener('keydown', (e) => {
  if (e.target === searchEl) { if (e.key === 'Escape') { searchEl.value = ''; $('results').innerHTML = ''; searchEl.blur(); } return; }
  if (e.key === 'Escape') select(null);
  else if (e.key === ' ') { e.preventDefault(); $('rot').click(); }
  else if (e.key === 'r' || e.key === 'R') $('reset').click();
  else if (e.key === '+' || e.key === '=') zoomBy(0.75);
  else if (e.key === '-') zoomBy(1.33);
  else if (e.key === 'Delete' || e.key === 'Backspace') $('bRemove').click();
});

// ======================================================================= 렌더 루프
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); markDirty();
}
addEventListener('resize', resize);
const _o = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame);
  if (anim) {
    const t = Math.min(1, (now - anim.s) / anim.d), e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    camera.position.lerpVectors(anim.p0, anim.p1, e); controls.target.lerpVectors(anim.t0, anim.t1, e);
    if (t >= 1) anim = null; dirty = true;
  }
  if (controls.update()) dirty = true;
  if (trig && trig.tick(now)) dirty = true;
  if (fm) fm.tick();
  if (!dirty) return; dirty = false;
  _o.copy(camera.position).sub(controls.target);
  head.position.copy(camera.position).add(new THREE.Vector3(6, 10, 4)); head.target.position.copy(controls.target);
  fill.position.copy(controls.target).addScaledVector(_o.normalize(), -30); fill.target.position.copy(controls.target);
  renderer.render(scene, camera);
  updateLabels();
  const d = dist(); const zv = Math.round((1 - (Math.log(d) - zMin) / (zMax - zMin)) * 100);
  if (+$('zoom').value !== zv) $('zoom').value = zv;
}

// ======================================================================= 시작
async function init() {
  resize();
  $('loadText').textContent = '구조 정보 불러오는 중…';
  const parts = await (await fetch('data/parts.json')).json();
  const sch = buildSchematic(parts);
  PARTS = parts.concat(sch);
  for (const p of PARTS) {
    partById.set(p.id, p);
    p._s = (p.ko + ' ' + p.en).toLowerCase();
    layerOf.set(p.id, LAYERS.find(l => l.test(p)) || layerByKey.organ);
  }
  buildLayerUI();
  const first = LAYERS.filter(l => l.on);
  for (const l of first) await ensureLayer(l);
  loadingEl.classList.add('done');
  applyState(); markDirty();
  requestAnimationFrame(frame);
  trig = initTrigger({ root, meshes, partById, PARTS, select, markDirty, flyTo, camera, controls, getSelected: () => state.selected,
    setHighlight: (ids) => { state.tpIds = ids && ids.length ? new Set(ids) : null; applyState(); },
    ensure: async (id) => { if (meshes.has(id)) return; const l = layerOf.get(id); if (!l) return; l.on = true; syncLayerUI(); await ensureLayer(l); } });
  const ensureId = async (id) => { if (meshes.has(id)) return; const l = layerOf.get(id); if (!l) return; l.on = true; syncLayerUI(); await ensureLayer(l); };
  fm = initFM({ root, meshes, partById, PARTS, markDirty, flyTo, camera, ensure: ensureId, locate: trig.locate, surfaceMeshes: trig.surfaceMeshes });
  const atlas = initAtlas(); window.__atlas = atlas;
  window.__anat = { scene, camera, controls, meshes, state, select, LAYERS, partById, PARTS, renderer, trig, fm };
}
init().catch(e => { $('loadText').textContent = '오류: ' + e.message; console.error(e); });
requestAnimationFrame(frame);
