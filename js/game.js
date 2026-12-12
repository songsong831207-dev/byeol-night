// 별을 잇는 밤 — 게임 본체
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { STARS, CONSTELLATIONS, COMBOS, GRADES, lightOf as baseLight, RELICS } from './data.js';
import { clamp, lerp, rand, pick, terrainH, bvColor } from './util.js';
import { Sky, SKY_R } from './sky.js';
import { World } from './world.js';
import { BeastBody } from './beasts.js';
import { DemonSystem, DEMON_TYPES } from './demons.js';
import { FX } from './fx.js';
import { drawRelicArt } from './cards.js';
import { Audio } from './audio.js';

const $ = (id) => document.getElementById(id);
const isMobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
const Q = { high: !isMobile && !/[?&]low/.test(location.search) };
const lightOf = (g) => (g === 0 ? 300 : baseLight(g));
const GRADE_VIS = { 0: 2.6, 1: 1.75, 2: 1.2, 3: 0.78, 4: 0.5, 5: 0.3, 6: 0.17 };

// ---------- 렌더러
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const PR = Math.min(devicePixelRatio || 1, Q.high ? 2 : 1.5);
renderer.setPixelRatio(PR);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 14000);
camera.rotation.order = 'YXZ';
const EYE = new THREE.Vector3(0.6, terrainH(0.6, 1.2) + 1.35, 1.2);
camera.position.copy(EYE);

const sky = new Sky(scene);
const world = new World(scene, Q);
const demons = new DemonSystem(scene, Q);
const fx = new FX(scene, Q.high ? 16000 : 7000, { flashLights: Q.high ? 4 : 2 });
const audio = new Audio();

// 화면 효과 단계를 거쳐도 가장자리 계단 현상이 없게 (숲 가지 끝·풀잎이 깨진 점처럼 보이던 것)
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth * PR, innerHeight * PR, { type: THREE.HalfFloatType, samples: Q.high ? 4 : 0 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.42, 0.55);
composer.addPass(bloom);
if (!Q.high) { bloom.strength = 0.3; bloom.radius = 0.3; } // 작은 화면은 번짐이 화면에서 차지하는 비율이 커져 뿌옇게 됨
// 아주 센 빛(번쩍임 한가운데 등)이 번짐 단계로 그대로 들어가면 번짐 거르개의 끝이 잘려 네모난 빛덩이가 생김 → 들어가는 밝기에 상한
bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace(
  'gl_FragColor = mix( outputColor, texel, alpha );',
  'vec4 o = mix( outputColor, texel, alpha ); float mo = max(o.r, max(o.g, o.b)); if (!(mo < 6e4)) o = vec4(0.0); else o.rgb *= min(1.0, 2.5 / max(mo, 1e-4)); gl_FragColor = o;');
bloom.materialHighPassFilter.needsUpdate = true;
composer.addPass(new OutputPass());

// 신수용 빛 (셰이더 재컴파일을 막으려고 미리 만들어 둠)
const beastLights = [];
for (let i = 0; i < (Q.high ? 8 : 0); i++) { const l = new THREE.PointLight(0xc8d8ff, 0, 30, 1.6); scene.add(l); beastLights.push(l); }

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  bloom.resolution.set(w, h);
}
addEventListener('resize', resize); resize();

// ---------- 시점
const view = { yaw: 0, pitch: -0.12, fov: 62, tYaw: null };
const DEFAULT_PITCH = 0.16;
function applyView() {
  view.pitch = clamp(view.pitch, -0.35, 1.45);
  // 화면 흔들림: 큰 타격·착지 때 시점이 잠깐 떨림
  const q = G.quake > 0 ? G.quake * G.quake * 0.028 : 0;
  camera.rotation.set(view.pitch + q * (Math.sin(T * 61) * 0.6 + Math.sin(T * 37.3) * 0.4), view.yaw + q * (Math.sin(T * 53.7 + 1) * 0.6 + Math.sin(T * 29.1) * 0.4), q * 0.5 * Math.sin(T * 44.9 + 2));
  camera.fov = view.fov; camera.updateProjectionMatrix();
}

// ---------- 별 상태
const conById = Object.fromEntries(CONSTELLATIONS.map((c) => [c.id, c]));
const S = {}; // 게임 별 상태
for (const id of Object.keys(STARS)) {
  const c = CONSTELLATIONS.find((k) => k.stars.includes(id));
  S[id] = { id, con: c.id, risen: false, grade: 6, vis: 0, target: 0, rise: -1, sleeping: false, eaten: false, color: bvColor(STARS[id].bv) };
}
const STAR_CONS = {}; // 별 → 그 별이 들어 있는 별자리들
for (const c of CONSTELLATIONS) for (const id of c.stars) (STAR_CONS[id] ||= []).push(c);
for (const c of CONSTELLATIONS) {
  c.lineObj = sky.makeConstellationLines(c);
  c.linked = new Set(); c.linkOn = new Float32Array(c.lines.length); c.linkRev = new Uint8Array(c.lines.length);
  c.guide = 0; c.active = null;
}
const POLARIS_W = () => sky.eqToWorld(STARS.Polaris.ra, STARS.Polaris.dec);

// ---------- 게임 상태
const G = {
  state: 'title', t: 0, ot: 0, wave: -1, beasts: [], shards: 0, red: 0, shakes: 1, shakesPer: 1, relics: {}, kills: 0, maxLight: 0,
  queue: [], nextRise: 0, nextMeteor: 30, meteor: null, spawns: [], lordDead: false, summoned: new Set(), firstSummon: false, supernova: false,
  paused: false, ending: 0, flash: 0, combos: {}, lastHint: 0, hill: 100, hillHit: 0,
};

function rollGrade(star) {
  if (G.supernova) { G.supernova = false; return 0; }
  let r = Math.random(), acc = 0, g = 6;
  for (const x of GRADES) { acc += x.p; if (r < acc) { g = x.g; break; } }
  if (G.relics.clear && g === 6) g = 5;
  if (G.relics.polaris && star) {
    const a = sky.eqToWorld(STARS[star].ra, STARS[star].dec).angleTo(POLARIS_W());
    if (a < 0.55 && g > 4) g = 4;
  }
  return g;
}
function startRise(id, grade, dur = 1) {
  const s = S[id];
  s.risen = true; s.grade = grade; s.rise = 0; s.riseDur = dur; s.target = GRADE_VIS[grade]; s.eaten = false;
}
function buildQueue() {
  const p = POLARIS_W();
  const ids = Object.keys(S).filter((id) => id !== 'Polaris');
  const key = Object.fromEntries(ids.map((id) => {
    const w = sky.eqToWorld(STARS[id].ra, STARS[id].dec);
    const below = w.y < 0.02 ? 10 : 0; // 지평선 아래 별은 맨 뒤로
    return [id, w.angleTo(p) + Math.random() * 0.55 + below];
  }));
  ids.sort((a, b) => key[a] - key[b]);
  // 오프닝 20개 안에 작은곰자리 별을 모두 넣음
  const umi = ids.filter((id) => S[id].con === 'UMi');
  const rest = ids.filter((id) => S[id].con !== 'UMi');
  G.queue = umi.concat(rest);
}

// ---------- 화면 좌표
const tmpV = new THREE.Vector3(), tmpRes = new THREE.Vector2();
const scr = {}; // id → {x,y,on}
function starWorld(id, out = new THREE.Vector3()) { return out.copy(STARS[id].local).applyMatrix4(sky.celestial.matrix); }
function project(v) {
  tmpV.copy(v).project(camera);
  return { x: (tmpV.x * 0.5 + 0.5) * innerWidth, y: (-tmpV.y * 0.5 + 0.5) * innerHeight, on: tmpV.z < 1 && tmpV.z > -1 };
}
function updateScreen() {
  // 지평선 아래(땅 쪽)로 내려간 별은 화면에 비쳐도 없는 별로 침: 누를 수도, 안내가 뜨지도 않음
  for (const id in S) {
    const w = starWorld(id), p = project(w);
    if ((w.y - camera.position.y) < 0.035 * SKY_R) p.on = false;
    scr[id] = p;
  }
}
// 하늘에 실제로 떠 있는 별 (누를 수 있는 별)
function litStar(id) { return available(id) && scr[id] && scr[id].on && S[id].vis > 0.12; }
// 별이 절반 넘게 뜬 별자리만 안내선이 뜨고 이을 수 있음
function conReady(c) { if (c.active) return false; let up = 0; for (const id of c.stars) if (litStar(id)) up++; /* 지평선 위에 실제로 뜬 별만 셈 */ return up >= Math.ceil(c.stars.length / 2); }
function segDist(px, py, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1;
  const t = clamp(((px - a.x) * dx + (py - a.y) * dy) / L, 0, 1);
  return Math.hypot(px - (a.x + dx * t), py - (a.y + dy * t));
}
function conDist(c, x, y) {
  let d = Infinity;
  for (const [a, b] of c.lines) { const A = scr[a], B = scr[b]; if (!A.on || !B.on) continue; d = Math.min(d, segDist(x, y, A, B)); }
  for (const id of c.stars) { const A = scr[id]; if (A.on) d = Math.min(d, Math.hypot(x - A.x, y - A.y)); }
  return d;
}
// 8차: 산 능선·숲·지평선에 가려진 별 (보이지 않으니 그 별로 가는 선은 자동으로 이어 줌)
const ridgeCache = new Map();
function ridgeAlt(dx, dz) {
  // 카메라에서 그 방위로 땅·먼 산·숲 실루엣이 하늘을 가리는 높이각(라디안)
  const key = Math.round(Math.atan2(dz, dx) * 120);
  const hit = ridgeCache.get(key); if (hit && T - hit.t < 1) return hit.a;
  const L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, cy = camera.position.y;
  let best = -0.2;
  for (let r = 30; r < 2600; r *= 1.12) {
    const x = camera.position.x + ux * r, z = camera.position.z + uz * r;
    const h = terrainH(x, z) + (r < 1000 ? 16 : 6); // 숲 높이
    best = Math.max(best, Math.atan2(h - cy, r));
  }
  ridgeCache.set(key, { t: T, a: best });
  return best;
}
function hiddenStar(id) {
  const d = starWorld(id).sub(camera.position).normalize();
  const alt = Math.asin(clamp(d.y, -1, 1));
  return alt < Math.max(0.036, ridgeAlt(d.x, d.z) + 0.008);
}
// 가려진 별에 닿는 선 (손으로 못 이으니 저절로 이어짐)
function autoLine(c, i) { const [a, b] = c.lines[i]; return hiddenStar(a) || hiddenStar(b); }
function linkLine(c, i, from) { if (c.linked.has(i)) return false; c.linked.add(i); c.linkRev[i] = c.lines[i][0] === from ? 0 : 1; return true; }
// 보이는 선을 다 이었으면 가려진 선은 저절로 이어 마무리
function checkDone(c) {
  for (let i = 0; i < c.lines.length; i++) if (!c.linked.has(i) && !autoLine(c, i)) return false;
  let k = 0;
  c.lines.forEach(([a, b], i) => { if (!c.linked.has(i)) { const fromA = c.linked.size && c.lines.some(([p, q], j) => c.linked.has(j) && (p === a || q === a)); linkLine(c, i, fromA ? a : b); k++; } });
  if (k) { audio.sparkle(); }
  return true;
}
function available(id) { const s = S[id]; return s.risen && !s.sleeping && !s.eaten && s.rise < 0; }
function conInfo(c) {
  const up = c.stars.filter(available).length;
  const need = Math.ceil(c.stars.length / 2);
  let sum = 0;
  const shard = G.shards > 0;
  const grades = c.stars.map((id) => (available(id) ? S[id].grade : 6));
  for (let g of grades) { if (shard) g = Math.max(1, g - 1); sum += lightOf(g); }
  if (G.red > 0) { const worst = Math.max(...grades); sum += lightOf(1) - lightOf(shard ? Math.max(1, worst - 1) : worst); }
  return { up, need, ok: up >= need && !c.active, sum: Math.round(sum), busy: !!c.active };
}

// ---------- 소환
// ---------- 연출 도우미: 늦게 실행, 화면 흔들림, 멈칫(타격 정지), 넉백
function later(t, fn) { (G.timers ||= []).push({ t, fn }); }
function quake(a) { G.quake = Math.min(1.2, Math.max(G.quake || 0, a)); }
function hitStop(t) { if ((G.hsCool || 0) <= 0) { G.hitStop = Math.max(G.hitStop || 0, t); G.hsCool = t + 0.25; } }
// 악귀를 뒤로 밀쳐 냄 (sp: 밀리는 빠르기, up: 위로 튀는 빠르기)
function knock(d, dx, dz, sp, up = 0) {
  if (!d.alive || d.type === 'bat') return;
  const k = d.T.boss ? 0.08 : d.type === 'wraith' ? 0.45 : 1;
  d.kbx = (d.kbx || 0) * 0.3 + dx * sp * k; d.kbz = (d.kbz || 0) * 0.3 + dz * sp * k;
  if (up && !d.T.boss) d.vy = Math.max(d.vy || 0, up * k);
}
function summon(c, viaStroke = true) {
  const info = conInfo(c);
  if (!info.ok) return false;
  // 별 확정
  let grades = c.stars.map((id) => {
    const s = S[id];
    if (!available(id)) { s.risen = true; s.grade = 6; s.rise = -1; }
    return s.grade;
  });
  if (G.shards > 0) { grades = grades.map((g) => (g === 0 ? 0 : Math.max(1, g - 1))); G.shards--; }
  if (G.red > 0) { let wi = 0; grades.forEach((g, i) => { if (g > grades[wi]) wi = i; }); grades[wi] = 1; G.red--; }
  const starStates = {};
  c.stars.forEach((id, i) => { const s = S[id]; s.grade = grades[i]; s.sleeping = true; s.target = GRADE_VIS[s.grade]; starStates[id] = { grade: s.grade, color: s.color }; });
  const light = grades.reduce((a, g) => a + lightOf(g), 0);
  const power = light * (1 + c.stars.length * 0.05);
  G.maxLight = Math.max(G.maxLight, Math.round(light));
  G.summoned.add(c.id);
  // 내려앉을 자리: 별자리가 있는 하늘 방향의 언덕 아래
  const cen = c.stars.reduce((a, id) => a.add(starWorld(id).sub(camera.position).normalize()), new THREE.Vector3()).normalize();
  let az = Math.atan2(cen.x, -cen.z);
  const R = rand(62, 82);
  let lx = Math.sin(az) * R, lz = -Math.cos(az) * R;
  // 다른 신수와 겹치지 않게
  for (let k = 0; k < 8; k++) {
    if (!G.beasts.some((b) => Math.hypot(b.x - lx, b.z - lz) < 9)) break;
    az += 0.18; lx = Math.sin(az) * R; lz = -Math.cos(az) * R;
  }
  // 8마리 상한
  const living = G.beasts.filter((b) => b.alive);
  if (living.length >= 8) { const weak = living.reduce((a, b) => (a.power < b.power ? a : b)); dismiss(weak, true); }
  const freeLight = beastLights.find((l) => !G.beasts.some((b) => !b.removed && b.body.light === l)) || null;
  const body = new BeastBody(scene, c, starStates, light, Q, freeLight);
  body.setPx(PR);
  const maxHp = (70 + power * 2.3) * c.hp;
  const b = {
    con: c, body, light, power, x: lx, z: lz, y: terrainH(lx, lz), home: new THREE.Vector3(lx, 0, lz), yaw: Math.atan2(lz, -lx) + Math.PI,
    hp: maxHp, maxHp, alive: true, born: 0, cd: 0.5, abil: 2, atkT: 0, move: 0, hurt: 0, target: null, charge: 0, dissolve: 0, removed: false,
  };
  b.yaw = Math.atan2(lz, lx); // 바깥(전장)을 바라봄
  c.active = b;
  G.beasts.push(b);
  // 연출 (강림): 별자리 별들이 차례로 띵·띵·띵 반짝 → 별마다 빛줄기가 뻗어 나와 착지할 자리 위 허공 한 점으로 모임
  //   → 모인 빛이 부풀어 빛 덩어리가 됨 → 그 빛이 땅으로 내리꽂히고 → 착지 충격파·솟는 빛·화면 흔들림
  c.reveal = viaStroke ? 1 : 0; c.lineObj.material.uniforms.uReveal.value = c.reveal; c.flashT = 0; // 직접 이은 별자리는 선이 이미 다 있음
  const land = new THREE.Vector3(lx, terrainH(lx, lz) + 2, lz);
  const warm = light > 200 ? [1, 0.92, 0.78] : [1, 0.87, 0.64];
  const big = clamp(light / 260, 0.6, 1.6);
  const AIR = clamp(R * Math.tan(Math.asin(clamp(cen.y, 0.05, 0.97))), 40, 300); // 빛이 모이는 곳 = 화면에서 별자리 한가운데 (착지할 자리 바로 위 하늘)
  const air = land.clone(); air.y += AIR;
  camera.updateMatrixWorld();
  const cR = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), cU = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const nSt = c.stars.length, gap = Math.min(0.15, 1.2 / nSt);
  const T1 = nSt * gap + 0.2; // 빛줄기 출발
  const TRV = 0.42; // 빛줄기가 별에서 모이는 곳까지
  const T2 = T1 + TRV; // 빛줄기가 모이는 곳에 닿음 = 에너지 구체가 맺힘
  const T3 = T2 + 0.12; // 쉬지 않고 바로 떨어지기 시작 (별에서 오는 빛은 계속 흘러들며 같이 내려감)
  const DROP = clamp(0.5 + AIR / 600, 0.55, 0.95);
  const T0 = T3 + DROP; // 땅에 닿음
  const Dair = camera.position.distanceTo(air); // 별을 이 거리로 당겨 와서 계산 (화면 위치는 별 자리 그대로)
  const gSpin = Math.random() < 0.5 ? 1 : -1; // 모여드는 빛이 휘감기는 방향
  const ord = c.stars.slice(); // 이은 순서대로 울리도록: 선 순서를 따라 별을 늘어놓음
  { const seen = new Set(), o = []; for (const [a, b] of c.lines) for (const id of [a, b]) if (!seen.has(id)) { seen.add(id); o.push(id); } for (const id of c.stars) if (!seen.has(id)) o.push(id); ord.splice(0, ord.length, ...o); }
  // 1) 별마다 차례로 띵: 십자 빛살이 크게 번쩍
  ord.forEach((id, i) => {
    const sw = starWorld(id), sp = camera.position.clone().addScaledVector(sw.clone().sub(camera.position).normalize(), 2600);
    const L = lightOf(S[id].grade), k = 0.75 + Math.min(1, L / 60), sc = S[id].color || [1, 0.95, 0.85];
    const tw = sc.map((q) => 0.55 + q * 0.5);
    const d0 = i * gap;
    for (let p = 0; p < 2; p++) {
      const d = d0 + p * 0.09, f = p === 0 ? 1.35 : 0.8;
      fx.spawn({ x: sp.x, y: sp.y, z: sp.z, s: 26 * k * f, min: 9 * k * f, life: 0.28, c: tw.map((q) => q * 1.3), drag: 1, delay: d });
      fx.spawn({ x: sp.x, y: sp.y, z: sp.z, s: 80 * k * f, min: 22 * k * f, life: 0.4, c: tw.map((q) => q * 0.3), drag: 1, delay: d });
      for (let j = 1; j <= 8; j++) {
        const off = j * 30 * k * f, w = 1 - j / 9;
        for (const [ax, sg] of [[cR, 1], [cR, -1], [cU, 1], [cU, -1]]) {
          const q = sp.clone().addScaledVector(ax, off * sg);
          fx.spawn({ x: q.x, y: q.y, z: q.z, s: 6.5 * k * w, min: 2.8 * w + 0.6, life: 0.24, c: tw.map((v) => v * (0.4 + 0.6 * w)), drag: 1, delay: d + j * 0.004 });
        }
      }
    }
    // 2) 그 별 바로 그 자리에서 빛줄기가 뻗어 나와 별자리 한가운데로 모이고, 모인 빛은 멈추지 않고 그대로 땅으로 흘러내림
    const np = camera.position.clone().addScaledVector(sp.clone().sub(camera.position).normalize(), Dair); // 화면에서 별과 같은 자리
    const dir = np.clone().sub(air), dl = dir.length(); dir.normalize();
    const tb = T1 + i * 0.02;
    // 8차: 굵은 막대 대신 가는 빛의 실 (뻣뻣한 막대처럼 보이지 않게) — 빛의 주인공은 아래의 휘어 드는 혜성 줄기
    fx.pillar(air.x, air.y, air.z, { delay: tb, life: T0 - tb + 0.1, h: dl, dir, w: 0.011 * Dair * (0.8 + 0.2 * k), wt: 1, c: tw.map((q) => q * 0.42), fall: TRV, hold: T3 - tb, soft: 0 });
    // 빛의 흐름: 별 → 모이는 곳 → 땅. 여러 물결이 이어서 흘러 끊김이 없음
    const via = air.clone().lerp(land, 0.12);
    // 8차: 별에서 나온 빛이 한쪽으로 살짝 휘감기며 모여듦 (소용돌이) — 곧은 막대가 아니라 혜성처럼 머리는 밝고 꼬리는 가늘게
    const sd = np.clone().sub(air), swirl = cR.clone().multiplyScalar(-sd.dot(cU)).addScaledVector(cU, sd.dot(cR)).multiplyScalar(0.32 * gSpin);
    for (let w = 0; w < 3; w++) {
      const dly = tb + w * 0.11, lf = T0 - dly + w * 0.04;
      fx.streak({ p0: np, p1: np.clone().lerp(air, 0.35).add(swirl), p2: via, p3: land, life: lf, delay: dly, s: (0.8 + L * 0.006) * (1 - w * 0.22), min: (4 + Math.min(2.5, L * 0.025)) * (1 - w * 0.22), c: tw.map((q) => q * (1.25 - w * 0.3)), n: 22, gap: 0.009, ease: 3 });
    }
    // 빛이 떠나는 순간 별 자리에 작은 빛 고리가 퍼짐 (별이 빛을 내어 주는 느낌)
    for (let j = 0; j < 10; j++) { const a = (j / 10) * 6.283; const q = np.clone().addScaledVector(cR, Math.cos(a) * 0.012 * Dair).addScaledVector(cU, Math.sin(a) * 0.012 * Dair); fx.spawn({ x: q.x, y: q.y, z: q.z, vx: (cR.x * Math.cos(a) + cU.x * Math.sin(a)) * 0.05 * Dair, vy: (cR.y * Math.cos(a) + cU.y * Math.sin(a)) * 0.05 * Dair, vz: (cR.z * Math.cos(a) + cU.z * Math.sin(a)) * 0.05 * Dair, s: 0.004 * Dair, min: 2.2, life: 0.45, c: tw.map((v) => v * 0.6), drag: 0.9, delay: tb }); }
  });
  // 3) 빛이 모이는 순간 그 자리에 에너지 구체가 맺힘 (모여드는 동안 부풀어 오르며 곧바로 내려감)
  const OC = 5.2 * big * clamp(Dair / 140, 0.8, 2), OH = 17 * big * clamp(Dair / 140, 0.8, 2);
  // 8차: 빛이 다 모이는 순간 구체에서 십자 빛살이 크게 번쩍 (별 하나가 새로 태어나는 듯)
  for (let j = 1; j <= 12; j++) {
    const off = j * OC * 0.55, w = 1 - j / 13;
    for (const [ax, sg, ln] of [[cR, 1, 1.5], [cR, -1, 1.5], [cU, 1, 1], [cU, -1, 1]]) {
      const q = air.clone().addScaledVector(ax, off * sg * ln);
      fx.spawn({ x: q.x, y: q.y, z: q.z, s: OC * 0.32 * w, min: 3.2 * w + 0.8, life: 0.34, c: warm.map((v) => v * (0.5 + 0.6 * w)), drag: 1, delay: T2 - 0.03 + j * 0.006 });
    }
  }
  // 구체 둘레를 도는 빛 고리 (빛이 모이는 동안 조여 듦)
  { const nR = Q.high ? 40 : 24; for (let i = 0; i < nR; i++) { const a = (i / nR) * 6.283, r = OH * 1.05; const q = air.clone().addScaledVector(cR, Math.cos(a) * r).addScaledVector(cU, Math.sin(a) * r * 0.42); fx.spawn({ x: q.x, y: q.y, z: q.z, vx: (air.x - q.x) * 1.4, vy: (air.y - q.y) * 1.4, vz: (air.z - q.z) * 1.4, s: OC * 0.09, min: 2.4, life: 0.32, c: warm.map((v) => v * 0.7), drag: 1, delay: T2 - 0.2 + (i / nR) * 0.12 }); } }
  for (let p = 0; p < 4; p++) {
    const d = T2 - 0.12 + p * 0.05, g = (p + 1) / 4;
    fx.spawn({ x: air.x, y: air.y, z: air.z, s: OC * g, min: 8 + 14 * g, life: T3 - d + 0.02, c: [1.25, 1.2, 1.12].map((q) => q * (0.35 + 0.15 * g)), drag: 1, delay: d });
    fx.spawn({ x: air.x, y: air.y, z: air.z, s: OH * g, min: 20 + 30 * g, life: T3 - d + 0.02, c: warm.map((q) => q * (0.12 + 0.06 * g)), drag: 1, delay: d });
  }
  const nS = Q.high ? 14 : 8, spin = Math.random() < 0.5 ? 1 : -1;
  for (let i = 0; i < nS; i++) { // 구체 둘레로 빨려 드는 빛 가닥
    const a = (i / nS) * 6.283 + Math.random() * 0.3, r = OH * (1.4 + Math.random() * 0.8);
    const dir = cR.clone().multiplyScalar(Math.cos(a)).addScaledVector(cU, Math.sin(a));
    const tan = cR.clone().multiplyScalar(-Math.sin(a)).addScaledVector(cU, Math.cos(a)).multiplyScalar(spin);
    const p0 = air.clone().addScaledVector(dir, r);
    fx.streak({ p0, p1: p0.clone().addScaledVector(tan, r * 0.7).addScaledVector(dir, -r * 0.3), p2: air.clone().addScaledVector(tan, r * 0.35).addScaledVector(dir, r * 0.15), p3: air, life: 0.4, delay: T2 - 0.2 + Math.random() * 0.2, s: 0.6 * big, min: 2.4, c: warm.map((q) => q * 0.7), n: 26, gap: 0.006 });
  }
  // 4) 구체가 그대로 이어서 내려감 (쉼 없이, 처음부터 움직이며 점점 빨라짐) + 뒤로 빛 꼬리
  const mid1 = air.clone().lerp(land, 0.33), mid2 = air.clone().lerp(land, 0.66);
  fx.path({ p0: air, p1: mid1, p2: mid2, p3: land, life: DROP, delay: T3, s: OC, min: 22, c: [1.25, 1.2, 1.12].map((q) => q * 0.5), ease: 3, solid: 1 });
  fx.path({ p0: air, p1: mid1, p2: mid2, p3: land, life: DROP, delay: T3, s: OH, min: 50, c: warm.map((q) => q * 0.18), ease: 3, solid: 1 });
  for (let j = 1; j <= 14; j++) {
    const k = j / 14;
    fx.path({ p0: air, p1: mid1, p2: mid2, p3: land, life: DROP, delay: T3 + k * 0.14, s: OC * 0.9 * (1 - k * 0.85), min: 14 * (1 - k) + 2, c: warm.map((q) => q * (0.9 - 0.75 * k)), ease: 3, solid: 1 });
  }
  fx.pillar(land.x, land.y - 2, land.z, { delay: T3, life: DROP + 1.1, h: AIR + 2, w: (light > 200 ? 4 : 3) * Math.min(1.3, big), wt: 1.4, c: warm.map((q) => q * 0.7), fall: DROP, hold: DROP + 0.15, persp: 1.7 }); // persp 1.7: 구체처럼 점점 빨라지며 자라 내려감
  // 5) 닿기 직전 땅에 빛의 고리(마법진)가 빙 둘러 그려짐
  const RR = 9 + 5 * big, ringN = Q.high ? 90 : 56;
  for (const [rk, nk] of [[1, 1], [0.72, 0.7], [1.22, 0.55]]) {
    const n = Math.round(ringN * nk), r = RR * rk;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283, x = land.x + Math.cos(a) * r, z = land.z + Math.sin(a) * r;
      fx.spawn({ x, y: terrainH(x, z) + 1.3, z, s: 2.4, min: 5, life: 1.5, c: warm.map((q) => q * (rk === 1 ? 0.2 : 0.12)), drag: 1, delay: T3 + DROP * 0.45 + (i / n) * 0.22, fade: 1 }); // 8차: 구체가 땅 가까이 와서야 고리가 그려짐 (너무 일찍 떠서 점선처럼 보이던 것)
    }
  }
  for (let i = 0; i < 8; i++) { // 고리 안 여덟 갈래 빛살
    const a = (i / 8) * 6.283 + 0.2;
    for (let j = 2; j < 10; j++) { const r = RR * 0.72 * (j / 10), x = land.x + Math.cos(a) * r, z = land.z + Math.sin(a) * r; fx.spawn({ x, y: terrainH(x, z) + 1.3, z, s: 1.6, min: 3.6, life: 1.2, c: warm.map((q) => q * 0.16), drag: 1, delay: T3 + DROP * 0.6 + j * 0.012 }); }
  }
  // 6) 착지: 하얀 번쩍임 → 땅을 훑는 빛의 충격파 두 겹 → 솟구치는 빛 알갱이 → 오래 남는 땅의 빛
  fx.spawn({ x: land.x, y: land.y + 1, z: land.z, s: 18 * big + 12, min: 34, life: 0.3, c: [1.3, 1.2, 1.05], drag: 1, delay: T0 }); // 8차: 작고 따뜻하게 (하얗게 뭉개지지 않게)
  fx.spawn({ x: land.x, y: land.y + 3, z: land.z, s: 90 * big + 40, min: 110, life: 0.7, c: warm.map((q) => q * 0.28), drag: 1, delay: T0 }); // 8차: 하얗게 뭉개지지 않게 낮춤
  // 땅에서 터져 오르는 넓은 빛 (짧고 굵은 빛기둥)
  fx.pillar(land.x, land.y - 2, land.z, { delay: T0, life: 0.75, h: 80, w: 15 + 6 * big, wt: 1.6, c: warm.map((q) => q * 0.42), fall: 0.06, soft: 1 });
  const shockN = Q.high ? 130 : 70;
  for (const [sp, sz, cc, dl] of [[48 + 16 * big, 2.0, 1, 0], [30 + 8 * big, 1.4, 0.6, 0.1]]) {
    for (let i = 0; i < shockN; i++) {
      const a = (i / shockN) * 6.283 + Math.random() * 0.05;
      fx.spawn({ x: land.x + Math.cos(a) * 1.5, y: land.y - 0.3, z: land.z + Math.sin(a) * 1.5, vx: Math.cos(a) * sp, vy: 0.8, vz: Math.sin(a) * sp, s: sz, min: 3.8, life: 0.95, c: warm.map((q) => q * cc), drag: 0.955, delay: T0 + dl });
    }
  }
  for (let i = 0; i < (Q.high ? 50 : 26); i++) { // 분수처럼 높이 튀어 오르는 빛
    const a = Math.random() * 6.283, h = rand(0.3, 1);
    fx.spawn({ x: land.x, y: land.y, z: land.z, vx: Math.cos(a) * rand(4, 14), vy: 22 + 40 * h, vz: Math.sin(a) * rand(4, 14), s: rand(0.4, 0.8), min: 2.8, life: rand(0.9, 1.4), c: warm, drag: 0.96, g: -26, delay: T0 });
  }
  for (let i = 0; i < (Q.high ? 90 : 45); i++) { // 빛기둥을 따라 하늘로 솟는 알갱이
    const a = Math.random() * 6.283, r = Math.random() * RR * 0.8;
    fx.spawn({ x: land.x + Math.cos(a) * r, y: land.y, z: land.z + Math.sin(a) * r, vx: Math.cos(a) * 1.5, vy: rand(5, 26), vz: Math.sin(a) * 1.5, s: rand(0.18, 0.42), min: 1.8, life: rand(1.2, 2.4), c: warm, drag: 0.985, g: 1.2, delay: T0 + Math.random() * 0.6 });
  }
  fx.burst(land.x, land.y, land.z, 50 + Math.min(70, light * 0.25), [1, 0.9, 0.72], 12, 0.22, 1.0, T0);
  fx.spawn({ x: land.x, y: land.y, z: land.z, s: 26 * big, min: 20, life: 2.6, c: warm.map((q) => q * 0.22), drag: 1, delay: T0 + 0.1 }); // 땅에 남는 빛
  fx.flash(land.x, land.y + 5, land.z, warm, 2200 + light * 8, 90, 0.8, T0);
  later(T0, () => {
    quake(0.7 + 0.4 * Math.min(1, light / 300)); hitStop(0.06);
    // 착지 충격파가 둘레 악귀를 날려 보냄
    for (const d of demons.list) if (d.alive) { const dd = Math.hypot(d.x - lx, d.z - lz); if (dd < 18 + 4 * big) { knock(d, (d.x - lx) / (dd || 1), (d.z - lz) / (dd || 1), 26, 9); damageDemon(d, 10 + power * 0.2, b); } }
  });
  b.landAt = T0 + 0.55;
  audio.summon(ord.map((id) => S[id].grade), gap, T1, T2, T3, T0, light);
  if (light >= 200) G.flashIn = T0; // 큰 소환은 빛기둥이 땅에 닿는 순간 하늘이 잠깐 번쩍임
  hideHint();
  if (!G.firstSummon) { G.firstSummon = true; startWaves(); setTimeout(() => showHint('어두운 별이 많으면 오른쪽 아래 은하수 흔들기로 다시 굴려 보세요', 5), 9000); }
  return true;
}
// 신수가 맞음: 맞을 때만 머리 위에 체력 막대가 뜸. 다 깎이면 쓰러지고 그 별자리의 별이 하늘에서 짐
function hurtBeast(b, dmg) {
  if (!b.alive) return;
  b.hp -= dmg; b.hurt = 1; b.barT = 2.6;
  if (b.hp <= 0) dismiss(b, false, true);
}
const STAR_SET_T = 40; // 진 별이 다시 떠오르기까지 (초)
function dismiss(b, toSky, killed = false) {
  if (!b.alive) return;
  b.alive = false; b.dissolveT = 0; b.hp = Math.max(0, b.hp);
  const c = b.con;
  c.active = null;
  if (b.mv) b.mv = null;
  if (b.duel) endDuel(b.duel, false);
  if (killed && G.state === 'play') {
    // 쓰러짐: 몸이 흩어지며 빛이 하늘로 돌아가고, 그 별자리의 별들이 하나씩 꺼지며 짐 → 한동안 그 별자리는 못 씀
    banner(`${c.ko}의 신수가 쓰러졌어요 · 별이 집니다`, false, 2.6);
    audio.dark && audio.dark(0.5);
    const col = beastTint(b);
    fx.burst(b.x, b.y + 3, b.z, 90, col, 9, 0.3, 1.6);
    for (let i = 0; i < 40; i++) fx.spawn({ x: b.x + rand(-3, 3), y: b.y + rand(0, 6), z: b.z + rand(-3, 3), vx: rand(-2, 2), vy: rand(8, 22), vz: rand(-2, 2), s: rand(0.2, 0.45), min: 2.2, life: rand(1.4, 2.4), c: col, drag: 0.985, g: 2 });
    c.stars.forEach((id, i) => later(0.4 + i * 0.16, () => {
      const s = S[id]; s.sleeping = false; s.eaten = true; s.setAt = G.t;
      // 별똥별처럼 아래로 스르르 떨어지며 꺼짐
      const sw = starWorld(id), d0 = sw.clone().sub(camera.position).normalize(), D = 260;
      const p0 = camera.position.clone().addScaledVector(d0, D), p3 = p0.clone().add(new THREE.Vector3(rand(-10, 10), -rand(55, 80), rand(-10, 10)));
      fx.streak({ p0, p1: p0.clone().lerp(p3, 0.3), p2: p0.clone().lerp(p3, 0.7), p3, life: 1.3, s: 1.7, min: 4.5, c: (s.color || [1, 0.95, 0.85]).map((q) => q * 1.05), n: 24, gap: 0.014, ease: 2 });
      fx.spawn({ x: p0.x, y: p0.y, z: p0.z, s: 5, min: 14, life: 0.5, c: (s.color || [1, 0.95, 0.85]).map((q) => q * 0.6), drag: 1 });
    }));
    later(STAR_SET_T, () => { if (G.state !== 'play') return; for (const id of c.stars) { const s = S[id]; if (s.eaten && s.setAt != null) { s.setAt = null; startRise(id, rollGrade(id), 1.6); } } });
    return;
  }
  // 하늘로 돌려보냄(8마리 넘을 때): 별이 깨어나며 밝기를 다시 굴림 = 새 뽑기
  setTimeout(() => {
    for (const id of c.stars) { const s = S[id]; if (s.eaten) continue; s.sleeping = false; startRise(id, rollGrade(id), 1.1); }
  }, toSky ? 1200 : 900);
  fx.burst(b.x, b.y + 3, b.z, 60, [0.8, 0.85, 1], 7, 0.25, 1.4);
}

// ---------- 웨이브
const DAWN_T = 330;
const WAVES = [
  // 5차: 물량 약 1.7배 (잔챙이 떼가 신수를 둘러싸고, 신수는 광역기로 쓸어 냄)
  { at: 4, dur: 40, dirs: 1, list: { crawler: 28, wolf: 10 } },
  { at: 50, dur: 42, dirs: 2, list: { crawler: 44, wolf: 20 } },
  { at: 102, dur: 45, dirs: 2, list: { crawler: 52, wolf: 24, wraith: 8 }, boss: { type: 'giant', at: 36 }, omen: true },
  { at: 168, dur: 50, dirs: 3, list: { crawler: 68, wolf: 34, wraith: 12, bat: 12 }, omen: true },
  { at: 230, dur: 50, dirs: 4, list: { crawler: 88, wolf: 44, wraith: 16, bat: 16 }, omen: true },
  { at: 290, dur: 30, dirs: 4, list: { crawler: 40, wolf: 16, wraith: 8, bat: 8 }, boss: { type: 'lord', at: 0 }, final: true, omen: true },
];
const WAVE_KO = ['첫 번째 어둠', '두 번째 어둠', '세 번째 어둠', '네 번째 어둠', '다섯 번째 어둠', '밤의 군주'];
function waveDirs(i) {
  const W = WAVES[i], base = i === 0 ? 0 : Math.random() * Math.PI * 2, dirs = [];
  for (let k = 0; k < W.dirs; k++) dirs.push(base + (k * Math.PI * 2) / W.dirs + rand(-0.3, 0.3));
  return dirs;
}
// 큰 무리 전조: 숲이 조용해지고, 몰려올 쪽 숲 속에서 붉은 눈들이 먼저 하나둘 뜸
function omenUpdate(dt) {
  const nw = G.wave + 1, W = WAVES[nw];
  if (W && W.omen && !G.paused && G.t > W.at - 9 && G.t < W.at && !(G.preDirs && G.preDirs.i === nw)) {
    G.preDirs = { i: nw, dirs: waveDirs(nw) };
    demons.omens.length = 0;
    const n = W.boss ? 34 : 18 + nw * 4;
    for (let k = 0; k < n; k++) {
      const a = pick(G.preDirs.dirs) + rand(-0.35, 0.35), r = rand(118, 168), x = Math.sin(a) * r, z = -Math.cos(a) * r;
      demons.omens.push({ x, z, y: terrainH(x, z) + rand(0.8, 3.2), s: rand(1.6, 2.6), a: 0, at: rand(0, 6), seed: Math.random() });
    }
    audio.setNature(0.05); G.hush = 1;
  }
  const on = G.preDirs && G.preDirs.i === nw;
  for (const o of demons.omens) { o.at -= dt; o.a = on ? (o.at < 0 ? Math.min(1, o.a + dt * 0.8) : 0) : Math.max(0, o.a - dt * 0.7); }
  if (!on && demons.omens.length && demons.omens.every((o) => o.a <= 0)) demons.omens.length = 0;
  if (G.hush && !on && G.wave >= 0 && G.t > WAVES[G.wave].at + 14) { G.hush = 0; audio.setNature(1); }
}
function startWaves() { G.t = 0; G.wave = -1; G.state = 'play'; }
function beginWave(i) {
  G.wave = i;
  const W = WAVES[i];
  G.shakes = G.shakesPer;
  const dirs = G.preDirs && G.preDirs.i === i ? G.preDirs.dirs : waveDirs(i);
  G.preDirs = null;
  if (i === 0) {
    // 첫 웨이브는 첫 신수가 서 있는 쪽에서
    const b = G.beasts[0];
    dirs[0] = b ? Math.atan2(b.x, -b.z) : 0;
  }
  G.dirs = dirs;
  for (const [type, n] of Object.entries(W.list)) {
    // 한 마리씩 흘러오지 않고 몇 마리씩 무리 지어 숲에서 쏟아져 나옴
    const pack = { crawler: 6, wolf: 5, bat: 2 }[type] || 1, packs = Math.ceil(n / pack);
    for (let k = 0; k < n; k++) { const pi = Math.floor(k / pack); G.spawns.push({ at: W.at + (pi / packs) * W.dur * 0.85 + rand(0, 1.2), type, dir: dirs[pi % dirs.length] }); }
  }
  if (W.boss) G.spawns.push({ at: W.at + W.boss.at, type: W.boss.type, dir: dirs[0] });
  G.spawns.sort((a, b) => a.at - b.at);
  banner(WAVE_KO[i]);
  if (i === 5) G.lordWave = true;
  updateHud();
}
function spawnDemon(type, az) {
  const r = type === 'lord' ? 175 : rand(230, 260), a = az + rand(-0.22, 0.22);
  const d = demons.spawn(type, Math.sin(a) * r, -Math.cos(a) * r);
  if (DEMON_TYPES[type].boss) banner(DEMON_TYPES[type].ko, true);
  return d;
}

// ---------- 유물
function offerRelic(next) {
  G.paused = true;
  const pool = RELICS.filter((r) => r.id === 'wave' || r.id === 'supernova' || !G.relics[r.id]);
  const picks = [];
  while (picks.length < 3 && pool.length) picks.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  const el = $('relic');
  const NUM = ['Ⅰ', 'Ⅱ', 'Ⅲ'];
  el.querySelector('.cards').innerHTML = picks.map((r, i) => `<button class="card" data-i="${i}" style="--d:${i * 0.12}s"><div class="art"><canvas></canvas></div><div class="ttl"><i></i><b>${r.ko}</b><i></i></div><span>${r.text}</span><em>${NUM[i]}</em></button>`).join('');
  el.querySelectorAll('.card canvas').forEach((cv, i) => { try { drawRelicArt(cv, picks[i].id); } catch (e) { /* 그림 실패해도 카드는 보임 */ } });
  el.classList.add('show');
  let done = false;
  G.pickRelic = (i) => {
    if (done) return; done = true;
    const r = picks[i];
    G.relics[r.id] = (G.relics[r.id] || 0) + 1;
    if (r.id === 'wave') G.shakesPer++;
    if (r.id === 'supernova') G.supernova = true;
    el.classList.remove('show');
    G.paused = false; G.pickRelic = null;
    audio.sparkle();
    banner(r.ko, false, 2);
    next();
  };
  el.querySelectorAll('.card').forEach((btn) => btn.addEventListener('click', () => G.pickRelic && G.pickRelic(+btn.dataset.i), { once: true }));
}

// ---------- 유성
function spawnMeteor() {
  const az = rand(0, Math.PI * 2), alt = rand(0.5, 1.1);
  const head = new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
  const dir = new THREE.Vector3(rand(-1, 1), rand(-0.8, -0.2), rand(-1, 1));
  dir.addScaledVector(head, -dir.dot(head)).normalize();
  G.meteor = { head, vel: dir, len: 0.09, t: 0, dur: 2.0, red: Math.random() < 0.12, alpha: 0, caught: false };
  audio.whoosh(G.meteor.red);
  if (!G.meteorHinted) { G.meteorHinted = true; showHint(G.meteor.red ? '붉은 유성을 눌러 잡으면 가장 어두운 별이 1등성이 돼요' : '유성을 눌러 잡으면 다음 소환의 별이 한 등급씩 밝아져요', 5); }
  edgeFlash(head, G.meteor.red ? 'red' : 'white');
}
function meteorScreen() { const m = G.meteor; if (!m) return null; return project(camera.position.clone().addScaledVector(m.head, SKY_R * 0.8)); }

// ---------- 입력
const ptrs = new Map();
let drag = null; let hoverCon = null; let stroke = [];
const ov = $('ov'); const octx = ov.getContext('2d');
function resizeOv() { ov.width = innerWidth * PR; ov.height = innerHeight * PR; ov.style.width = innerWidth + 'px'; ov.style.height = innerHeight + 'px'; }
addEventListener('resize', resizeOv); resizeOv();

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; drag = { mode: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), fov0: view.fov }; stroke = []; return; }
  if (G.state === 'title' || G.ending) return;
  const ms = meteorScreen();
  if (ms && ms.on && Math.hypot(ms.x - e.clientX, ms.y - e.clientY) < 60 && !G.meteor.caught) { catchMeteor(); return; }
  updateScreen();
  const canLink = G.state === 'play' || (G.state === 'opening' && G.ot > 17);
  const R0 = e.pointerType === 'mouse' ? 44 : 60;
  if (canLink && startLink(e.clientX, e.clientY, R0)) { drag = { mode: 'stroke', r: R0 }; stroke = []; LINK.px = e.clientX; LINK.py = e.clientY; }
  // 8차: 별을 잇던 중이거나 이을 수 있는 별자리 가까이를 누르면 하늘을 돌리지 않음 → 손가락이 별에 닿는 순간 거기서부터 이어짐
  else if (canLink && nearLinkable(e.clientX, e.clientY)) drag = { mode: 'seek', r: R0 };
  else drag = { mode: 'look', x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch };
});
canvas.addEventListener('pointermove', (e) => {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (drag && drag.mode === 'pinch' && ptrs.size === 2) { const [a, b] = [...ptrs.values()]; view.fov = clamp(drag.fov0 * drag.d0 / Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), 28, 80); return; }
  if (drag && drag.mode === 'look') {
    const k = (view.fov / 62) * 0.0042;
    view.yaw = drag.yaw + (e.clientX - drag.x) * k; view.pitch = drag.pitch + (e.clientY - drag.y) * k; view.tYaw = null;
  } else if (drag && drag.mode === 'seek') {
    G.linkPtr = { x: e.clientX, y: e.clientY };
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of evs.length ? evs : [e]) if (startLink(ev.clientX, ev.clientY, drag.r)) { drag.mode = 'stroke'; LINK.px = ev.clientX; LINK.py = ev.clientY; break; }
  } else if (drag && drag.mode === 'stroke') {
    G.linkPtr = { x: e.clientX, y: e.clientY };
    // 빠르게 슥 그어도 놓치지 않게 사이사이 지나간 자리를 모두 따라감
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of evs.length ? evs : [e]) moveLink(ev.clientX, ev.clientY, drag.r);
  } else if (!drag && e.pointerType === 'mouse') {
    G.mouse = { x: e.clientX, y: e.clientY };
  }
});
function endPtr(e) {
  ptrs.delete(e.pointerId);
  // 손을 뗄 때 다음 별 쪽으로 40%만 넘게 그었어도 그 방향이 맞으면 이어 줌
  if (drag && drag.mode === 'stroke' && LINK.cur && LINK.px != null) linkStep(LINK.px, LINK.py, drag.r, true);
  if (drag && (drag.mode === 'stroke' || drag.mode === 'done' || drag.mode === 'seek')) G.linkPtr = null;
  if (ptrs.size === 0) drag = null;
}
canvas.addEventListener('pointerup', endPtr);
canvas.addEventListener('pointercancel', endPtr);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.fov = clamp(view.fov * (1 + e.deltaY * 0.0011), 28, 80); }, { passive: false });

// ---------- 별 잇기: 별에서 시작해 이웃한 별로 손가락을 옮기면 그 선이 하나씩 생김. 다 이으면 소환
const LINK = { c: null, cands: null, cur: null, last: 0 };
function nearStar(x, y, R, cons, skip, lit) {
  let best = null, bd = R;
  for (const c of cons) for (const id of c.stars) { if (id === skip) continue; const A = scr[id]; if (!A || !A.on) continue; if (lit && !litStar(id)) continue; const d = Math.hypot(x - A.x, y - A.y); if (d < bd) { bd = d; best = id; } }
  return best;
}
// 잇던 별자리 둘레(넉넉히) 또는 이을 수 있는 별자리 바로 곁인지
function nearLinkable(x, y) {
  if (LINK.c && T - LINK.last < 9 && conDist(LINK.c, x, y) < 150) return true;
  for (const c of CONSTELLATIONS) if (conReady(c) && conDist(c, x, y) < 46) return true;
  return false;
}
// 별을 잇는 중인지 (이 동안은 하늘이 돌지 않고 멈춰 있음)
function linking() { return !!(drag && (drag.mode === 'stroke' || drag.mode === 'seek')) || !!(LINK.c && T - LINK.last < 2.5); }
function clearLink(c) { if (!c || c.active) return; c.linked.clear(); }
function startLink(x, y, R) {
  const cons = LINK.c ? [LINK.c] : CONSTELLATIONS;
  // 시작은 하늘에 떠 있는 별을 눌렀을 때만 (빈 허공·땅 쪽은 하늘 돌리기)
  let id = LINK.c ? nearStar(x, y, R, [LINK.c], null, true) : null;
  if (!id) id = nearStar(x, y, R, CONSTELLATIONS.filter(conReady), null, true);
  if (!id) return false;
  if (LINK.c && LINK.c.stars.includes(id)) { LINK.cur = id; LINK.last = T; return true; } // 이어 가던 별자리의 아무 별에서나 다시 시작
  if (LINK.c) clearLink(LINK.c);
  LINK.c = null; LINK.cands = (STAR_CONS[id] || []).filter(conReady); LINK.cur = id; LINK.last = T;
  void cons;
  return LINK.cands.length > 0;
}
function moveLink(x, y, R) {
  if (!LINK.cur) return;
  const px = LINK.px == null ? x : LINK.px, py = LINK.py == null ? y : LINK.py;
  const n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / 7));
  for (let k = 1; k <= n && LINK.cur; k++) linkStep(px + ((x - px) * k) / n, py + ((y - py) * k) / n, R);
  LINK.px = x; LINK.py = y;
}
// 손가락이 지금 별에서 이웃 별 쪽으로 대충 그 방향을 따라 충분히 가면 그 선을 이어 줌.
// 정확히 별 위를 지나지 않아도 되고, 그은 만큼만 이어짐 (자동으로 끝까지 잇지는 않음)
function linkStep(x, y, R, loose = false) {
  const cons = LINK.c ? [LINK.c] : LINK.cands;
  const A = scr[LINK.cur]; if (!A || !A.on) return;
  let best = null, bs = Infinity;
  const tryTo = (c, path, id, from) => {
    const B = scr[id]; if (!B || !B.on || hiddenStar(id)) return;
    const dx = B.x - A.x, dy = B.y - A.y, L = Math.max(1, Math.hypot(dx, dy));
    const ax = x - A.x, ay = y - A.y, t = (ax * dx + ay * dy) / (L * L), perp = Math.abs(ax * dy - ay * dx) / L;
    const dB = Math.hypot(x - B.x, y - B.y);
    // 선의 절반은 넘게 그어야 이어짐 (손을 뗄 때는 40%만 넘어도 그 방향이면 이어 줌)
    const ok = (dB < Math.min(R, L * 0.45) && t > 0.45) || (t > (loose ? 0.4 : 0.66) && t < 1.7 && perp < Math.max(R * 1.05, L * 0.42));
    if (!ok) return;
    const done = path.every((i) => c.linked.has(i));
    const sc = perp / L + Math.abs(1 - t) * 0.6 + (done ? 0.12 : 0) + (path.length - 1) * 0.05;
    if (sc < bs) { bs = sc; best = { c, path, id }; }
  };
  for (const c of cons) c.lines.forEach(([a, b], i) => {
    if (a !== LINK.cur && b !== LINK.cur) return;
    const id = a === LINK.cur ? b : a;
    if (!hiddenStar(id)) tryTo(c, [i], id);
    else {
      // 가려진 별을 건너 그 너머 보이는 별까지 한 번에 (가려진 선도 같이 이어짐)
      c.lines.forEach(([p, q], j) => { if (j === i || (p !== id && q !== id)) return; const id2 = p === id ? q : p; if (id2 !== LINK.cur) tryTo(c, [i, j], id2); });
    }
  });
  if (best) {
    const { c, path, id } = best;
    if (!LINK.c) { LINK.c = c; LINK.cands = [c]; }
    let from = LINK.cur, added = false;
    for (const i of path) { const [p, q] = c.lines[i]; if (linkLine(c, i, from)) added = true; from = p === from ? q : p; }
    if (added) {
      audio.link(c.linked.size - 1);
      const p = scr[id]; G.linkPops = (G.linkPops || []).concat({ x: p.x, y: p.y, t: 0 });
    }
    LINK.cur = id; LINK.last = T;
    if (checkDone(c)) finishLink(c);
    return;
  }
  // 이웃이 아닌 별: 이미 이어 둔 별이면 거기로 건너뛰어 다른 가지를 이을 수 있음
  if (LINK.c) {
    const id = nearStar(x, y, R * 0.75, [LINK.c], LINK.cur);
    if (id && LINK.c.lines.some(([a, b], i) => LINK.c.linked.has(i) && (a === id || b === id))) { LINK.cur = id; LINK.last = T; }
  }
}
function finishLink(c) {
  const info = conInfo(c);
  if (info.ok) {
    summon(c);
    LINK.c = null; LINK.cands = null; LINK.cur = null;
    if (drag && drag.mode === 'stroke') drag.mode = 'done';
  } else banner(info.busy ? `${c.ko}의 신수가 아직 싸우는 중` : `${c.ko} · 별이 절반 넘게 떠야 해요 (${info.up}/${info.need})`, false, 1.8);
}
function linkUpdate(dt) {
  // 한동안 손을 떼고 있으면 잇던 선이 스르르 사라짐
  if (LINK.c && !(drag && drag.mode === 'stroke') && T - LINK.last > 9) { clearLink(LINK.c); LINK.c = null; LINK.cands = null; LINK.cur = null; }
  if (LINK.cands && !LINK.c && !(drag && drag.mode === 'stroke') && T - LINK.last > 2) { LINK.cands = null; LINK.cur = null; }
  // 완성했지만 별이 모자라 기다리던 별자리는 별이 떠오르면 바로 소환
  if (LINK.c && LINK.c.linked.size && checkDone(LINK.c) && conInfo(LINK.c).ok && G.state === 'play') finishLink(LINK.c);
  for (const c of CONSTELLATIONS) {
    if (c.active) { // 8차: 아직 덜 그어진 선(산에 가려 저절로 이어진 선 포함)은 툭 생기지 않고 스르르 자라남
      if (!c.segsAll) { let all = true; for (let i = 0; i < c.lines.length; i++) { if (c.linkOn[i] < 1) { c.linkOn[i] = Math.min(1, c.linkOn[i] + dt * 3.2); sky.setSeg(c.lineObj, i, c.linkOn[i], c.linkRev[i] || 0); } if (c.linkOn[i] < 1) all = false; } if (all) c.segsAll = true; }
      continue;
    }
    if (c.segsAll) { c.segsAll = false; c.linked.clear(); c.linkOn.fill(0); sky.setAllSegs(c.lineObj, 0); continue; }
    for (let i = 0; i < c.lines.length; i++) {
      const want = c.linked.has(i) ? 1 : 0, v = c.linkOn[i];
      if (v === want) continue;
      const nv = want > v ? Math.min(1, v + dt * 5) : Math.max(0, v - dt * 1.5);
      c.linkOn[i] = nv; sky.setSeg(c.lineObj, i, nv, c.linkRev[i]);
    }
  }
}
function catchMeteor() {
  const m = G.meteor; m.caught = true;
  if (m.red) G.red++; else G.shards++;
  const p = camera.position.clone().addScaledVector(m.head, 300);
  audio.sparkle();
  for (let i = 0; i < 40; i++) fx.spawn({ x: p.x, y: p.y, z: p.z, vx: rand(-12, 12), vy: rand(-12, 12), vz: rand(-12, 12), s: 1.2, min: 2, life: 0.9, c: m.red ? [1, 0.4, 0.3] : [0.9, 0.95, 1] });
  updateHud();
}

// ---------- UI
$('compass').addEventListener('click', () => { view.tYaw = 0; view.tPitch = DEFAULT_PITCH; });
$('shake').addEventListener('click', () => {
  if (G.shakes <= 0 || G.state !== 'play') return;
  G.shakes--;
  let n = 0;
  for (const id in S) { const s = S[id]; if (available(id) && (s.grade >= 5)) { startRise(id, rollGrade(id), 0.9 + Math.random() * 0.5); n++; } }
  audio.sparkle();
  sky.flash = Math.max(sky.flash, 0.25);
  updateHud();
});
function updateHud() {
  $('shake').querySelector('b').textContent = G.shakes;
  $('shake').classList.toggle('off', G.shakes <= 0);
  $('shards').innerHTML = '<i></i>'.repeat(G.shards) + '<i class="r"></i>'.repeat(G.red);
}
let bannerT = 0;
function banner(text, boss = false, dur = 2.6) {
  const el = $('banner'); el.textContent = text; el.className = 'show' + (boss ? ' boss' : ''); bannerT = dur;
}
function hideHint() { $('hint').classList.remove('show'); }
let hintT = 0;
function showHint(text, dur) { $('hint').textContent = text; $('hint').classList.add('show'); hintT = dur; }
function edgeFlash(dirW, kind) {
  const p = project(camera.position.clone().addScaledVector(dirW, 1000));
  if (p.on && p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < innerHeight) return;
  const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
  const a = Math.atan2(dirW.x, -dirW.z) - Math.atan2(fwd.x, -fwd.z);
  const side = Math.sin(a) > 0 ? 'r' : 'l';
  const el = $('e' + side); el.classList.remove('white', 'red'); void el.offsetWidth; el.classList.add(kind);
  setTimeout(() => el.classList.remove(kind), 900);
}

// ---------- 오프닝
function startGame() {
  $('title').classList.add('hide');
  audio.start();
  G.state = 'opening'; G.ot = 0; G.openingStars = 0;
  buildQueue();
  $('skip').classList.add('show');
}
$('start').addEventListener('click', startGame);
$('skip').addEventListener('click', () => { if (G.state === 'opening') skipOpening(); });
function skipOpening() {
  G.ot = 18.5;
  if (!S.Polaris.risen) startRise('Polaris', 2, 0.6);
  while (G.openingStars < 20) { startRise(G.queue.shift(), rollGrade(), 0.6); G.openingStars++; }
  view.pitch = DEFAULT_PITCH; sky.bgMat.uniforms.uFade.value = 1;
  $('fade').style.opacity = 0; $('titleText').className = '';
}
function openingUpdate(dt) {
  G.ot += dt;
  const t = G.ot;
  $('fade').style.opacity = clamp(1 - t / 2.2, 0, 1);
  if (t > 3.5 && t < 7.5 && view.tYaw == null) view.pitch = lerp(-0.12, DEFAULT_PITCH, smooth01((t - 3.5) / 3.5));
  if (t > 7 && !S.Polaris.risen) { startRise('Polaris', 2, 0.9); audio.polaris(); }
  if (t > 8.6 && !G.titleShown) { G.titleShown = true; $('titleText').className = 'show'; }
  if (t > 11.2 && G.titleShown && !G.titleGone) { G.titleGone = true; $('titleText').className = 'gone'; }
  sky.bgMat.uniforms.uFade.value = clamp((t - 9.5) / 8, 0, 1);
  if (t > 11 && G.openingStars < 20) {
    const want = Math.floor((t - 11) / 0.32);
    while (G.openingStars < Math.min(20, want + 1)) { startRise(G.queue.shift(), rollGrade(), 0.8); G.openingStars++; }
  }
  if (t > 18 && !G.hintShown) {
    G.hintShown = true;
    $('hint').textContent = '북극성을 누른 채 점선을 따라 작은곰자리 별을 하나씩 이어 보세요';
    $('hint').classList.add('show');
    $('skip').classList.remove('show');
    conById.UMi.guide = 1;
    G.nextRise = 1.5;
  }
  if (t > 18.5) G.idleRise = true;
}
const smooth01 = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// ---------- 전투
function nearestDemon(x, z, maxD) {
  let best = null, bd = maxD;
  for (const d of demons.list) { if (!d.alive) continue; const dd = Math.hypot(d.x - x, d.z - z); if (dd < bd) { bd = dd; best = d; } }
  return best;
}
// 지킬 대상 고르기: 가까운 악귀 + 언덕에 다가온 악귀일수록 우선
function guardTarget(b, others) {
  let best = null, bs = Infinity;
  for (const d of demons.list) {
    if (!d.alive || (d.type === 'bat' && d.alt > 14)) continue; // 낮게 나는 박쥐는 신수가 침
    const dd = Math.hypot(d.x - b.x, d.z - b.z), rC = Math.hypot(d.x, d.z);
    if (dd > 80 && rC > 140) continue;
    // 다른 신수가 이미 붙어 있으면 덜 끌림
    const taken = others.some((o) => o !== b && o.target === d) ? 25 : 0;
    const sc = dd + rC * 0.7 + taken;
    if (sc < bs) { bs = sc; best = d; }
  }
  return best;
}
function beastMul(b) {
  let m = 1;
  const alive = (id) => G.beasts.some((o) => o.alive && o.con.id === id && o.born > 2.5);
  const cas = G.beasts.find((o) => o.alive && o.con.id === 'Cas');
  if (cas && cas !== b && Math.hypot(cas.x - b.x, cas.z - b.z) < 35) m *= 1.2;
  if (b.con.ability === 'pack' && alive('CMa')) m *= 1.3;
  if (b.con.ability === 'twins' && b.hp < b.maxHp * 0.5) m *= 1.5;
  if (G.combos.royal && (b.con.id === 'Cas' || b.con.id === 'Cep')) m *= 1.35;
  const cep = G.beasts.find((o) => o.alive && o.con.id === 'Cep');
  if (G.combos.royal && cep && cep !== b && Math.hypot(cep.x - b.x, cep.z - b.z) < 35) m *= 1.15;
  return m;
}
function damageDemon(d, dmg, b) {
  if (!d.alive) return;
  if (G.combos.hunt && d.target && d.target.con && d.target.con.ability === 'decoy') dmg *= 1.4;
  const crit = !!b && Math.random() < 0.12;
  if (crit) dmg *= 1.7;
  d.hp -= dmg; d.hitFlash = 0.45; d.barT = 2.2;
  if (b && b.con && b.con.ability !== 'decoy' && !(b.mv && b.mv.k === 'ult')) b.ult = Math.min(1, (b.ult || 0) + Math.min(dmg, d.maxHp || dmg) / (bBase(b) * 75));
  addNum(d, dmg, crit, d.hp <= 0);
  // 빛에 맞은 어둠이 찢겨 나감: 맞은 반대쪽으로 검은 조각, 찢긴 자리엔 잉걸 불티
  const cy = d.y + d.alt + d.size * 0.5;
  let dir = null;
  if (b) { const dx = d.x - b.x, dz = d.z - b.z, L = Math.hypot(dx, dz) || 1; dir = [dx / L, dz / L]; }
  const n = Math.round(clamp(6 + dmg * 0.5, 8, Q.high ? 34 : 16));
  fx.darkBurst(d.x, cy, d.z, n, 5 + d.size * 1.5, d.size * 0.6, 1.2, dir, 0, 0.2);
  fx.burst(d.x, cy, d.z, Math.round(n * 0.7), [1, 0.62, 0.32], 7, 0.3, 0.6);
  // 맞으면 뒤로 밀려나고, 치명타는 공중에 뜸 (치명타·큰 놈에게 들어간 한 방은 화면이 멈칫)
  if (dir) knock(d, dir[0], dir[1], (crit ? 16 : 8) + (b && b.bigHit ? 14 : 0), crit || (b && b.bigHit) ? 9 : 0);
  if (crit) {
    fx.burst(d.x, cy, d.z, 18, [1.2, 1.1, 0.95], 14, 0.4, 0.45);
    fx.spawn({ x: d.x, y: cy, z: d.z, s: d.size * 1.6, min: 14, life: 0.2, c: [1.3, 1.25, 1.15], drag: 1 });
    hitStop(0.05); quake(0.22);
  } else if (d.T.boss || d.type === 'wraith') quake(0.12);
  if (d.hp <= 0) { killDemon(d, dir); if (d.T.boss || d.type === 'wraith') { hitStop(0.12); quake(d.T.boss ? 0.9 : 0.4); } }
}
// 보스 레이저: 그믐 거인은 검붉은 핏빛, 밤의 군주는 보랏빛 핏빛
const LZC = { giant: [0.95, 0.1, 0.05], lord: [0.6, 0.04, 0.45] }, LZD = { giant: 45, lord: 70 };
function laserUpdate(d, dt, living) {
  const L = d.laser, col = LZC[d.type] || RED, once = (k, at) => L.t >= at && !L.done[k] && (L.done[k] = true);
  L.t += dt;
  const tg = L.tgt;
  if (L.t < 0.85 && tg && tg.alive) { L.ax = tg.x; L.az = tg.z; L.ah = bH(tg) * 0.4; }
  if (L.ax === undefined) { d.laser = null; return; }
  const dx = L.ax - d.x, dz = L.az - d.z, dist = Math.hypot(dx, dz) || 1, ux = dx / dist, uz = dz / dist;
  d.yaw = Math.atan2(-dz, dx);
  const head = new THREE.Vector3(d.x + ux * d.size * 0.15, d.y + d.alt + d.size * 0.86, d.z + uz * d.size * 0.15);
  const len = dist + 14;
  if (L.t < 0.85) {
    // 기 모으기: 둘레의 어둠이 머리 쪽으로 빨려 들고, 제 색 빛이 점점 커짐
    for (let i = 0; i < (Q.high ? 4 : 2); i++) {
      const a = rand(0, 6.283), e = rand(-0.4, 0.8), r = d.size * rand(0.9, 1.6);
      const x = head.x + Math.cos(a) * Math.cos(e) * r, y = head.y + Math.sin(e) * r, z = head.z + Math.sin(a) * Math.cos(e) * r;
      fx.dark({ x, y, z, vx: (head.x - x) * 2.2, vy: (head.y - y) * 2.2, vz: (head.z - z) * 2.2, s: d.size * 0.07, life: 0.45, a: 0.7, e: 0.7, drag: 1, g: 0, grow: 0.3 });
    }
    const k = L.t / 0.85;
    fx.spawn({ x: head.x, y: head.y, z: head.z, s: d.size * (0.08 + k * 0.22), min: 6, life: 0.1, c: col.map((q) => q * (0.35 + k * 0.4)), drag: 1 });
    if (once('aim', 0.2)) {
      // 노리는 줄이 땅에 희미하게 그어짐 (피할 틈)
      const ex = d.x + ux * len, ez = d.z + uz * len;
      for (let i = 0; i < 40; i++) { const f = i / 39, x = d.x + (ex - d.x) * f, z = d.z + (ez - d.z) * f; fx.spawn({ x, y: terrainH(x, z) + 0.5, z, s: 0.5, min: 2.2, life: 0.65, c: col.map((q) => q * 0.35), drag: 1, delay: f * 0.15 }); }
      audio.whoosh(true);
    }
  }
  if (once('fire', 0.85)) {
    const ex = d.x + ux * len, ez = d.z + uz * len, E = new THREE.Vector3(ex, terrainH(ex, ez) + Math.max(1.2, L.ah * 0.6), ez);
    const dir = head.clone().sub(E), H = dir.length(); dir.normalize();
    const w = d.size * 0.34;
    fx.pillar(E.x, E.y, E.z, { h: H, dir, w: w * 2.6, wt: 1, fall: 0.08, hold: 0.5, life: 0.78, c: col.map((q) => q * 0.28) });
    fx.pillar(E.x, E.y, E.z, { h: H, dir, w, wt: 1, fall: 0.08, hold: 0.55, life: 0.82, c: col.map((q) => q * 0.85) });
    fx.pillar(E.x, E.y, E.z, { h: H, dir, w: w * 0.32, wt: 1, fall: 0.08, hold: 0.55, life: 0.78, c: col.map((q) => Math.min(1.2, q * 0.9 + 0.35)) });
    fx.spawn({ x: head.x, y: head.y, z: head.z, s: d.size * 0.5, min: 24, life: 0.7, c: col.map((q) => q * 0.55), drag: 1 });
    // 광선을 따라 검은 연기가 피어오르고 땅이 그을림
    for (let i = 0; i < (Q.high ? 30 : 15); i++) { const f = Math.random(), x = d.x + ux * len * f, z = d.z + uz * len * f; fx.dark({ x, y: terrainH(x, z) + 0.6, z, vx: rand(-2, 2), vy: rand(2, 6), vz: rand(-2, 2), s: rand(0.6, 1.2), life: rand(0.7, 1.2), a: 0.6, e: Math.random() < 0.3 ? 0.9 : 0, delay: 0.05 + f * 0.1 }); }
    fx.burst(E.x, E.y, E.z, 30, col.map((q) => q * 1.1), 14, 0.4, 0.7);
    fx.darkBurst(E.x, E.y, E.z, Q.high ? 30 : 15, 10, 0.9, 1, [ux, uz], 0.05, 0.5);
    fx.flash(head.x, head.y, head.z, col, 1600, 45, 0.6);
    fx.flash(E.x, E.y + 2, E.z, col, 1300, 45, 0.7, 0.05);
    quake(0.5); audio.slam(0.9); audio.hit(true);
  }
  for (const [i, at] of [[0, 0.92], [1, 1.12], [2, 1.32]]) if (once('t' + i, at)) {
    for (const b of living) {
      if (!b.alive || b.duel || b.born < b.landAt) continue;
      const px = b.x - d.x, pz = b.z - d.z, along = px * ux + pz * uz, side = px * -uz + pz * ux;
      if (along > 0 && along < len + 2 && Math.abs(side) < d.size * 0.25 + bH(b) * 0.3) {
        hurtBeast(b, LZD[d.type] / 3);
        if (b.alive) { b.slide = [ux * 10, uz * 10]; fx.burst(b.x, b.y + bH(b) * 0.4, b.z, 14, col, 10, 0.35, 0.5); }
      }
    }
  }
  if (L.t >= 1.75) d.laser = null;
}
// 악귀가 덮칠 때: 몸의 연기가 앞으로 쏠리며 검은 혀가 뻗고, 신수 몸 위에 불길한 핏빛 할퀸 자국이 그어짐
// (붉은빛은 너무 밝지 않게, 검붉은 쪽으로)
const RED = [0.62, 0.03, 0.03], RED_HOT = [0.85, 0.1, 0.05];
function darkLunge(d, tgt) {
  const dx = tgt.x - d.x, dz = tgt.z - d.z, L = Math.hypot(dx, dz) || 1, dir = [dx / L, dz / L];
  const H = tgt.con.size * tgt.body.scaleK, y0 = d.y + d.alt + d.size * 0.5, hx = tgt.x - dir[0] * H * 0.15, hz = tgt.z - dir[1] * H * 0.15, hy = tgt.y + H * 0.35;
  const big = d.T.boss ? 2.4 : d.type === 'wraith' ? 1.5 : 1;
  for (let i = 0; i < (Q.high ? 20 : 10) * big; i++) {
    const k = Math.random(), x = d.x + (hx - d.x) * k, z = d.z + (hz - d.z) * k, y = y0 + (hy - y0) * k + Math.sin(k * Math.PI) * d.size * 0.4;
    fx.dark({ x, y, z, vx: dir[0] * rand(3, 8), vy: rand(0.2, 1.6), vz: dir[1] * rand(3, 8), s: d.size * rand(0.25, 0.55) * (1 - k * 0.5), life: rand(0.5, 0.9), e: Math.random() < 0.12 ? 0.9 : 0, delay: k * 0.08 });
  }
  const P = new THREE.Vector3(hx, hy, hz), M = new THREE.Vector3(d.x, y0, d.z);
  // 악귀 입에서 신수까지 핏빛 줄기
  fx.streak({ p0: M, p1: M.clone().lerp(P, 0.35).add(new THREE.Vector3(0, d.size * 0.5, 0)), p2: M.clone().lerp(P, 0.75), p3: P, life: 0.26, s: 0.8 + d.size * 0.08, min: 3.2, c: RED_HOT.map((q) => q * 0.8), n: 18, gap: 0.005, ease: 0 });
  // 할퀸 자국: 기는 그림자는 세 줄, 늑대는 위아래로 무는 두 줄, 망령·거인은 크게 내리긋는 반달
  const R = clamp(H * 0.32, 2.5, 9) * (d.T.boss ? 1.8 : d.type === 'wraith' ? 1.3 : 1), sw = (0.7 + H * 0.05) * (d.T.boss ? 1.6 : 1);
  const u = camR, v = camU;
  if (d.type === 'wolf') { // 질주귀: 두 손톱으로 X자 할퀴기
    for (const sg of [-1, 1]) { const mm = Math.PI * 0.5 + sg * 0.75, rad = new THREE.Vector3().addScaledVector(u, Math.cos(mm)).addScaledVector(v, Math.sin(mm)); fx.redSlash({ c: P.clone().addScaledVector(rad, -R * 0.9), u, v, R, a0: mm - 0.7, a1: mm + 0.7, s: sw, life: 0.42, sweep: 0.07, n: 40, delay: 0.03 + (sg + 1) * 0.04 }); }
  } else if (d.type === 'crawler') {
    const m = 0.8 + rand(-0.25, 0.25), rad = new THREE.Vector3().addScaledVector(u, Math.cos(m)).addScaledVector(v, Math.sin(m));
    for (const i of [-1, 0, 1]) fx.redSlash({ c: P.clone().addScaledVector(rad, -(R - i * R * 0.22)), u, v, R, a0: m - 0.9, a1: m + 0.9, s: sw, life: 0.42, sweep: 0.08, n: 36, delay: 0.03 + (i + 1) * 0.02 });
  } else {
    const side = Math.random() < 0.5 ? 1 : -1, uu = u.clone().multiplyScalar(side);
    fx.redSlash({ c: P.clone().add(new THREE.Vector3(0, R * 0.2, 0)), u: uu, v, R: R * 1.2, a0: 2.2, a1: -0.8, s: sw * 1.5, life: 0.5, sweep: 0.13, n: 90 });
    fx.redSlash({ c: P.clone().add(new THREE.Vector3(0, R * 0.2, 0)), u: uu, v, R: R * 1.05, a0: 2.0, a1: -0.6, s: sw * 0.8, life: 0.4, sweep: 0.13, n: 70, delay: 0.03, a: 0.6 });
  }
  // 맞은 자리에서 검붉은 불티가 튀고, 둘레가 붉게 물듦
  for (let i = 0; i < (Q.high ? 18 : 10) * big; i++) fx.spawn({ x: P.x, y: P.y, z: P.z, vx: dir[0] * rand(2, 8) + rand(-5, 5), vy: rand(1, 8), vz: dir[1] * rand(2, 8) + rand(-5, 5), s: rand(0.18, 0.35) * Math.sqrt(big), min: 1.8, life: rand(0.35, 0.6), c: RED_HOT, g: -9, drag: 0.9, delay: 0.05 });
  fx.spawn({ x: P.x, y: P.y, z: P.z, s: d.size * 1.3 * big, min: 10, life: 0.3, c: RED.map((q) => q * 0.55), drag: 1, delay: 0.04 });
  for (let i = 0; i < (Q.high ? 10 : 5) * big; i++) fx.dark({ x: P.x, y: P.y, z: P.z, vx: dir[0] * rand(2, 7) + rand(-4, 4), vy: rand(1, 6), vz: dir[1] * rand(2, 7) + rand(-4, 4), s: rand(0.25, 0.5) * Math.sqrt(big), life: rand(0.4, 0.7), a: 0.85, e: 0, r: 1, grow: 0.5, drag: 0.9, g: -6, delay: 0.05 });
  fx.flash(P.x, P.y + 1, P.z, [1, 0.07, 0.03], 240 * big, 20 + d.size * 2, 0.32, 0.04);
  fx.darkBurst(hx, hy, hz, Math.round((Q.high ? 12 : 6) * big), 3 + d.size, d.size * 0.35, 0.8, dir, 0.08, 0.4);
  fx.burst(hx, hy, hz, 8, beastTint(tgt), 4, 0.16, 0.5, 0.06); // 갉아먹힌 빛 부스러기
  if (d.T.boss) {
    // 거인·군주: 내려찍은 자리에서 검붉은 충격파가 땅을 훑음
    const gx = hx, gz = hz, gy = terrainH(gx, gz) + 0.6, n = Q.high ? 80 : 40;
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; fx.spawn({ x: gx, y: gy, z: gz, vx: Math.cos(a) * 24, vy: 0.5, vz: Math.sin(a) * 24, s: 1.2, min: 3, life: 0.6, c: RED, drag: 0.9 }); }
    fx.darkBurst(gx, gy, gz, Q.high ? 40 : 20, 12, 1.4, 1.2, null, 0, 0.5, 4);
    quake(0.55);
  } else if (d.type === 'wraith') quake(0.14);
}
function killDemon(d, dir) {
  d.alive = false; d.dead = 0; G.kills++;
  const cy = d.y + d.alt + d.size * 0.4, boss = d.T.boss;
  // 어둠이 산산이 흩어지고, 그 속에 갇혀 있던 빛 알갱이가 하늘로 풀려 올라감
  fx.darkBurst(d.x, cy, d.z, boss ? 220 : Q.high ? 60 : 30, boss ? 16 : 7 + d.size, d.size * (boss ? 0.5 : 0.42), boss ? 2.2 : 1.4, dir, 0, 0.12, d.size * 1.1); // 죽을 때는 몸 전체에서 흩어지고 잉걸은 몇 조각만 (한데 몰리면 주황 덩어리가 됨)
  fx.burst(d.x, cy, d.z, boss ? 160 : 18, [0.75, 0.8, 1], boss ? 14 : 4, boss ? 0.5 : 0.16, 1.2);
  for (let i = 0; i < (boss ? 60 : 10); i++) fx.spawn({ x: d.x + rand(-1, 1) * d.size * 0.5, y: cy, z: d.z + rand(-1, 1) * d.size * 0.5, vx: rand(-1, 1), vy: 3 + Math.random() * 5, vz: rand(-1, 1), s: 0.12, min: 1.6, life: 1.6 + Math.random(), c: [0.85, 0.9, 1], drag: 0.97, g: 0.6, delay: 0.1 + Math.random() * 0.3 });
  fx.flash(d.x, cy + 2, d.z, [0.85, 0.88, 1], boss ? 3000 : 500, boss ? 90 : 35, boss ? 0.9 : 0.4);
  if (d.type === 'lord') { G.lordDead = true; }
}
// 데미지 숫자: 작게 빛 색으로, 치명타·마무리만 크게
function addNum(d, v, crit, fin) {
  if (!G.nums) G.nums = [];
  if (G.nums.length > 70) G.nums.shift();
  const big = crit || fin;
  G.nums.push({ x: d.x + rand(-0.6, 0.6) * d.size, y: d.y + d.alt + d.size * (d.T.boss ? 0.9 : 1.1), z: d.z + rand(-0.6, 0.6) * d.size, v: Math.max(1, Math.round(v)), t: 0, big, crit, fin, dx: rand(-14, 14) });
}
// 신수마다 다른 공격 모습 (빛으로 어둠을 가르는 연출)
const STYLE = { bear: 'claw', lion: 'claw', wolf: 'claw', dog: 'bite', hare: 'claw', lizard: 'claw', giraffe: 'horn',
  bull: 'horn', goat: 'horn', horse: 'horn', unicorn: 'horn', whale: 'horn', pegasus: 'wing', bird: 'wing', swan: 'wing', peacock: 'wing',
  scorpion: 'sting', serpent: 'sting', insect: 'sting', fish: 'sting',
  hunter: 'blade', perseus: 'blade', king: 'blade', queen: 'blade', charioteer: 'blade', twins: 'blade', hero: 'blade', centaur: 'blade', maiden: 'blade', relic: 'beam' };
const camR = new THREE.Vector3(), camU = new THREE.Vector3();
function beastTint(b) { const w = b.body.volMat.uniforms.uWarm.value; return [0.55 + w.r * 0.45, 0.55 + w.g * 0.45, 0.55 + w.b * 0.45]; }
// 크게 한 방: 화면 가득 그어지는 거대한 빛의 반달 두 겹 + 땅을 훑는 충격파 + 하늘로 솟는 빛 + 멈칫·흔들림
function bigFx(b, t) {
  const H = b.con.size * b.body.scaleK, ts = Math.max(1.2, t.size);
  const P = new THREE.Vector3(t.x, t.y + t.alt + t.size * 0.55, t.z);
  const col = beastTint(b), hot = col.map((v) => Math.min(1.5, v * 1.45));
  camR.setFromMatrixColumn(camera.matrixWorld, 0); camU.setFromMatrixColumn(camera.matrixWorld, 1);
  const ang = rand(-0.6, 0.6), u = camR.clone().multiplyScalar(Math.cos(ang)).addScaledVector(camU, Math.sin(ang)), v = camR.clone().multiplyScalar(-Math.sin(ang)).addScaledVector(camU, Math.cos(ang));
  const R = clamp(H * 0.95, ts * 2.2, H * 1.4);
  fx.slash({ c: P, u, v, R, a0: 2.7, a1: -0.95, s: 0.9 + H * 0.05, min: 5, life: 0.5, sweep: 0.13, col: hot.map((q) => q * 0.8), n: 140, delay: 0.1, taper: -0.25 });
  fx.slash({ c: P, u, v, R: R * 0.82, a0: 2.5, a1: -0.8, s: 0.6 + H * 0.03, min: 3.6, life: 0.4, sweep: 0.13, col: col.map((q) => q * 0.4), n: 110, delay: 0.12 });
  fx.slash({ c: P, u, v, R: R * 1.14, a0: 2.6, a1: -0.7, s: 0.35 + H * 0.015, min: 2.2, life: 0.35, sweep: 0.13, col: hot.map((q) => q * 0.55), n: 90, delay: 0.14 });
  // 충격파 고리
  const gy = terrainH(t.x, t.z) + 0.8, n = Q.high ? 90 : 50;
  for (const [sp, sz, k] of [[30, 0.9, 0.7], [17, 0.6, 0.4]]) for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; fx.spawn({ x: t.x, y: gy, z: t.z, vx: Math.cos(a) * sp, vy: 0.5, vz: Math.sin(a) * sp, s: sz, min: 3.2, life: 0.6, c: hot.map((q) => q * k), drag: 0.89, delay: 0.12 }); }
  // 하늘로 솟구치는 빛
  for (let i = 0; i < (Q.high ? 40 : 20); i++) fx.spawn({ x: t.x + rand(-1, 1) * ts, y: gy, z: t.z + rand(-1, 1) * ts, vx: rand(-2, 2), vy: rand(14, 34), vz: rand(-2, 2), s: rand(0.2, 0.4), min: 2.2, life: rand(0.5, 0.9), c: hot.map((q) => q * 0.7), drag: 0.95, g: -10, delay: 0.12 });
  fx.spawn({ x: P.x, y: P.y, z: P.z, s: ts * 2.6, min: 26, life: 0.28, c: hot.map((q) => q * 0.4), drag: 1, delay: 0.12 });
  fx.spawn({ x: P.x, y: P.y, z: P.z, s: ts * 1.4, min: 14, life: 0.22, c: [1.4, 1.35, 1.3], drag: 1, delay: 0.12 });
  fx.flash(P.x, P.y + 2, P.z, col, 1800 + H * 40, 55 + H, 0.5, 0.12);
  later(0.12, () => { quake(0.35); hitStop(0.085); });
}
function attackFx(b, t) {
  const style = STYLE[b.con.body] || 'beam';
  const H = b.con.size * b.body.scaleK, ts = Math.max(1.2, t.size);
  const P = new THREE.Vector3(t.x, t.y + t.alt + t.size * 0.55, t.z);
  const dx = t.x - b.x, dz = t.z - b.z, L = Math.hypot(dx, dz) || 1, f = new THREE.Vector3(dx / L, 0, dz / L);
  camR.setFromMatrixColumn(camera.matrixWorld, 0); camU.setFromMatrixColumn(camera.matrixWorld, 1);
  const col = beastTint(b), hot = col.map((v) => Math.min(1.4, v * 1.35));
  const flashAt = (p, I, R, life, delay = 0) => fx.flash(p.x, p.y + 1.5, p.z, col, I, R, life, delay);
  const glow = (p, k, delay) => { fx.spawn({ x: p.x, y: p.y, z: p.z, s: ts * 1.6 * k, min: 8, life: 0.3, c: hot.map((q) => q * 0.55), drag: 1, delay }); fx.spawn({ x: p.x, y: p.y, z: p.z, s: ts * 0.5 * k, min: 4, life: 0.18, c: [1.3, 1.25, 1.2], drag: 1, delay }); };
  if (style === 'claw' || style === 'bite') {
    // 발톱 세 줄기가 비스듬히 그어짐 (물기는 위아래로 맞물리는 두 줄)
    const Pc = P.clone(); Pc.y = Math.max(P.y, b.y + H * 0.32); Pc.lerp(new THREE.Vector3(b.x, Pc.y, b.z), 0.15);
    const flip = (b.combo || 0) % 2 ? -1 : 1; // 번갈아 반대 대각선으로 할큄
    const R = Math.max(ts * 1.6, H * 0.5), m = style === 'bite' ? 0 : flip * (-0.75 + (Math.random() - 0.5) * 0.5);
    const rows = style === 'bite' ? [-1, 1] : [-1, 0, 1];
    for (const i of rows) {
      const mm = style === 'bite' ? (i < 0 ? Math.PI * 0.5 : -Math.PI * 0.5) : m;
      const u = camR, v = camU, rad = new THREE.Vector3().addScaledVector(u, Math.cos(mm)).addScaledVector(v, Math.sin(mm));
      const gap = style === 'bite' ? R * 0.2 : i * R * 0.2;
      const c = Pc.clone().addScaledVector(rad, -(R - gap));
      fx.slash({ c, u, v, R, a0: mm - 1.0, a1: mm + 1.0, s: 0.9 + H * 0.08, min: 5, life: 0.42, sweep: 0.1, col: hot, n: 64, delay: style === 'bite' ? 0 : (i + 1) * 0.025 });
    }
    // 발톱 끝에서 튀는 빛 부스러기
    for (let i = 0; i < 30; i++) { const a = m + rand(-0.6, 0.6); fx.spawn({ x: Pc.x, y: Pc.y, z: Pc.z, vx: camR.x * Math.cos(a) * rand(8, 20) + rand(-3, 3), vy: Math.sin(a) * rand(6, 16) + 3, vz: camR.z * Math.cos(a) * rand(8, 20) + rand(-3, 3), s: 0.35 + H * 0.01, min: 2.6, life: rand(0.4, 0.8), c: hot, g: -6, drag: 0.9, delay: 0.06 }); }
    glow(Pc, 1.2, 0.05); flashAt(Pc, 520 + H * 28, 34 + H, 0.32);
  } else if (style === 'horn') {
    // 들이받기: 부딪친 자리에서 빛의 고리가 땅을 훑고 퍼짐
    const g = new THREE.Vector3(t.x, terrainH(t.x, t.z) + 1.7, t.z);
    for (let i = 0; i < 64; i++) { const a = (i / 64) * 6.283; fx.spawn({ x: g.x + Math.cos(a) * 0.8, y: g.y, z: g.z + Math.sin(a) * 0.8, vx: Math.cos(a) * (14 + H * 0.8), vy: 0.4, vz: Math.sin(a) * (14 + H * 0.8), s: 1.0 + H * 0.045, min: 3.5, life: 0.5, c: hot, drag: 0.88 }); }
    for (let i = 0; i < 26; i++) fx.spawn({ x: P.x, y: P.y, z: P.z, vx: f.x * 9 + rand(-4, 4), vy: 2 + Math.random() * 7, vz: f.z * 9 + rand(-4, 4), s: 0.45, min: 2.6, life: 0.7, c: hot, g: -9, drag: 0.94 });
    // 뿔로 들어 올리듯 아래에서 위로 치켜 긋는 빛의 호
    const side = Math.sign(f.x * camR.x + f.z * camR.z) || 1, R2 = clamp(H * 0.62, ts * 1.5, H * 0.8);
    const cc = P.clone().addScaledVector(camR, -side * R2 * 0.55).add(new THREE.Vector3(0, -R2 * 0.15, 0));
    fx.slash({ c: cc, u: camR.clone().multiplyScalar(side), v: camU, R: R2, a0: -1.5, a1: 1.1, s: 1.1 + H * 0.07, min: 5, life: 0.42, sweep: 0.12, col: hot, n: 70 });
    fx.slash({ c: cc, u: camR.clone().multiplyScalar(side), v: camU, R: R2 * 0.86, a0: -1.3, a1: 0.9, s: 0.8 + H * 0.04, min: 3.6, life: 0.32, sweep: 0.12, col: col.map((q) => q * 0.5), n: 70, delay: 0.02 });
    glow(P, 1.3, 0); flashAt(P, 650 + H * 30, 38 + H, 0.35);
  } else if (style === 'blade') {
    // 무기를 크게 휘두름: 어깨 위에서 적 쪽으로 내리긋는 반달 모양 빛의 궤적 (화면을 향한 면이라 어느 쪽에서 봐도 보임)
    const side = Math.sign(f.x * camR.x + f.z * camR.z) || 1;
    const c = new THREE.Vector3(b.x, b.y + H * 0.5, b.z).addScaledVector(f, Math.min(L * 0.35, H * 0.2));
    const R = clamp(L * 0.75 + ts * 0.5, H * 0.4, H * 0.7);
    const u = camR.clone().multiplyScalar(side), v = camU;
    // 내려베기 → 올려베기 → 가로베기 순으로 바뀜
    const cb = (b.combo || 0) % 3, A0 = [2.1, -1.2, 0.9][cb], A1 = [-0.75, 1.6, -2.3][cb];
    fx.slash({ c, u, v, R, a0: A0, a1: A1, s: 0.9 + H * 0.06, min: 4.5, life: 0.42, sweep: 0.16, col: hot, n: 70, taper: -0.2 });
    fx.slash({ c, u, v, R: R * 0.88, a0: A0 - Math.sign(A0 - A1) * 0.2, a1: A1 + Math.sign(A0 - A1) * 0.15, s: 0.7 + H * 0.04, min: 3.4, life: 0.3, sweep: 0.16, col: col.map((q) => q * 0.5), n: 70, delay: 0.02 });
    glow(P, 1.2, 0.07); flashAt(P, 700 + H * 30, 42 + H, 0.35, 0.06);
  } else if (style === 'sting') {
    // 독침: 몸 뒤에서 치켜든 꼬리 끝이 높이 휘어 올라갔다가 적에게 번개처럼 내리꽂힘
    const tip = new THREE.Vector3(b.x, b.y + H * 0.95, b.z).addScaledVector(f, -H * 0.25);
    const up = tip.clone().lerp(P, 0.35).add(new THREE.Vector3(0, H * 0.45, 0));
    const tc = [0.75, 1, 0.85].map((q, i) => q * 0.45 + hot[i] * 0.55);
    fx.streak({ p0: tip, p1: up, p2: P.clone().add(new THREE.Vector3(0, H * 0.35, 0)), p3: P, life: 0.28, s: 1.2 + H * 0.03, min: 5, c: tc, n: 48, gap: 0.0025, ease: 0 });
    for (let i = 0; i < 26; i++) fx.spawn({ x: P.x, y: P.y, z: P.z, vx: rand(-7, 7), vy: rand(0, 9), vz: rand(-7, 7), s: 0.4 + H * 0.01, min: 2.6, life: rand(0.4, 0.75), c: [0.7, 1, 0.8], g: -7, drag: 0.9, delay: 0.2 });
    glow(P, 1.2, 0.2); flashAt(P, 480 + H * 22, 30 + H, 0.3, 0.2);
  } else if (style === 'wing') {
    // 날갯짓: 빛의 깃털 여러 개가 부채꼴로 날아가 꽂힘
    const s0 = new THREE.Vector3(b.x, b.y + H * 0.8, b.z), r = new THREE.Vector3(-f.z, 0, f.x);
    for (let i = -2; i <= 2; i++) {
      const p1 = s0.clone().addScaledVector(r, i * H * 0.35).add(new THREE.Vector3(0, H * 0.4, 0));
      fx.streak({ p0: s0.clone().addScaledVector(r, i * H * 0.22), p1, p2: P.clone().addScaledVector(r, i * ts * 0.4).add(new THREE.Vector3(0, 2, 0)), p3: P.clone().addScaledVector(r, i * ts * 0.15), life: 0.42, delay: Math.abs(i) * 0.03, s: 1.0 + H * 0.02, min: 4.5, c: hot.map((q) => q * 0.8), n: 20, gap: 0.006 }); // 깃털마다 날개 위 다른 자리에서 출발 (한 점에 겹치면 하얀 판이 됨)
    }
    glow(P, 1, 0.3); flashAt(P, 500 + H * 20, 32 + H, 0.3, 0.3);
  } else {
    // 유물: 빛줄기가 곧게 쏘아짐
    const s0 = new THREE.Vector3(b.x, b.y + H * 0.7, b.z);
    fx.streak({ p0: s0, p1: s0.clone().lerp(P, 0.33), p2: s0.clone().lerp(P, 0.66), p3: P, life: 0.26, s: 1.1, min: 4, c: hot, n: 26, gap: 0.004, ease: 0 });
    flashAt(s0, 300, 25, 0.25);
    glow(P, 1, 0.22); flashAt(P, 520 + H * 20, 34 + H, 0.32, 0.2);
  }
}
// ---------- 신수 큰 기술: 둘러싼 악귀 떼를 쓸어 내는 광역기와 공격 바리에이션
//   회전 베기 / 도약 내려찍기 / 빛 조각 비 / 일섬 돌진 / 띄워 올려 공중 연타
// 7차: 모든 신수에 빛 폭발(nova)·빛 광선(beam) 스킬을 더함 → 평타 싸움이 아니라 큰 빛 기술이 자주 터짐
const MOVES = { claw: ['spin', 'leap', 'launch', 'nova', 'beam'], bite: ['leap', 'spin', 'launch', 'nova', 'beam'], horn: ['thrust', 'leap', 'spin', 'nova', 'beam'], blade: ['spin', 'thrust', 'launch', 'leap', 'nova', 'beam'],
  sting: ['rain', 'spin', 'thrust', 'nova', 'beam'], wing: ['rain', 'leap', 'spin', 'nova', 'beam'], beam: ['rain', 'thrust', 'nova', 'beam'] };
const AOE = { spin: 1, leap: 1, rain: 1, nova: 1 };
const LINE = { beam: 1, thrust: 1 }; // 떼에도, 혼자에게도 쓰는 줄 공격
const bH = (b) => b.con.size * b.body.scaleK;
const bBase = (b) => (6 + b.power * 0.32) * b.con.atk * beastMul(b);
const hotOf = (col, k = 1.45) => col.map((q) => Math.min(1.5, q * k));
function crowdNear(x, z, r) { let n = 0; for (const d of demons.list) if (d.alive && !(d.type === 'bat' && d.alt > 14) && Math.hypot(d.x - x, d.z - z) < r) n++; return n; }
function pickMove(b, t, dist) {
  const H = bH(b), st = STYLE[b.con.body] || 'beam';
  const n = crowdNear(b.x, b.z, 14 + H * 0.5);
  if (n < 2 && Math.random() < 0.3) { b.mvCd = 0.6; return false; } // 혼자 상대할 땐 조금 덜
  let opts = MOVES[st].filter((k) => (n >= 3 ? AOE[k] || k === 'beam' : !AOE[k] && (k !== 'beam' || Math.random() < 0.35)));
  if (t.T.boss || t.type === 'bat') opts = opts.filter((k) => k !== 'launch');
  if (!opts.length) opts = MOVES[st].filter((k) => k !== 'launch');
  const k = b.forceMove || opts[Math.floor(Math.random() * opts.length)];
  const dx = t.x - b.x, dz = t.z - b.z, L = Math.hypot(dx, dz) || 1;
  const m = { k, t: 0, tgt: t, done: {}, ux: dx / L, uz: dz / L, x0: b.x, z0: b.z };
  b.yaw = Math.atan2(-dz, dx);
  if (k === 'spin') m.dur = 0.72;
  else if (k === 'leap') {
    // 떼 한가운데로 뛰어듦
    let cx = 0, cz = 0, w = 0;
    for (const d of demons.list) if (d.alive && d.type !== 'bat' && Math.hypot(d.x - t.x, d.z - t.z) < 16) { cx += d.x; cz += d.z; w++; }
    cx = w ? cx / w : t.x; cz = w ? cz / w : t.z;
    const ex = cx - b.x, ez = cz - b.z, el = Math.hypot(ex, ez);
    const go = clamp(el, 6, 34);
    m.x1 = b.x + (ex / (el || 1)) * go; m.z1 = b.z + (ez / (el || 1)) * go;
    b.yaw = Math.atan2(-ez, ex);
    m.dur = 0.95; m.peak = H * 0.7 + 7 + go * 0.15;
  } else if (k === 'rain') m.dur = 1.05;
  else if (k === 'thrust') { m.len = clamp(dist + 7 + H * 0.3, 16, 46); m.dur = 0.62; }
  else if (k === 'launch') m.dur = 1.12;
  else if (k === 'nova') m.dur = 1.2;
  else if (k === 'beam') {
    // 떼가 가장 많이 몰린 쪽으로 쏨
    let cx = 0, cz = 0, w = 0;
    for (const d of demons.list) if (d.alive && d.type !== 'bat' && Math.hypot(d.x - t.x, d.z - t.z) < 22) { cx += d.x; cz += d.z; w++; }
    cx = w ? cx / w : t.x; cz = w ? cz / w : t.z;
    const ex = cx - b.x, ez = cz - b.z, el = Math.hypot(ex, ez) || 1;
    m.ux = ex / el; m.uz = ez / el; m.len = clamp(el + 22, 34, 62); m.dur = 1.35;
    b.yaw = Math.atan2(-ez, ex);
  }
  b.mv = m; b.mvCd = AOE[k] || LINE[k] ? rand(1.3, 2.1) : rand(1.9, 2.9); b.dash = 0; b.charge = 0;
  return true;
}
// 둘레를 수평으로 크게 베는 빛의 고리
function ringSlash(b, y, R, tilt, col, delay = 0) {
  // 카메라 쪽으로 기울여 납작한 막대가 아니라 둥근 고리로 읽히게
  const toC = new THREE.Vector3(camera.position.x - b.x, 0, camera.position.z - b.z).normalize();
  const u = new THREE.Vector3(-toC.z, 0, toC.x), v = new THREE.Vector3(toC.x * Math.cos(0.55), Math.sin(0.55) + tilt, toC.z * Math.cos(0.55)).normalize();
  const a0 = rand(0, 6.283), c = new THREE.Vector3(b.x, y, b.z), H = bH(b);
  fx.slash({ c, u, v, R, a0, a1: a0 + 6.283, s: 0.45 + H * 0.022, min: 3.2, life: 0.34, sweep: 0.14, col: col.map((q) => q * 0.85), n: 160, delay });
  fx.slash({ c, u, v, R: R * 0.9, a0: a0 + 0.4, a1: a0 + 6.283 * 0.8, s: 0.3 + H * 0.012, min: 2.4, life: 0.26, sweep: 0.14, col: col.map((q) => q * 0.4), n: 120, delay: delay + 0.03 });
}
function groundWave(x, z, R, col, k = 1, delay = 0) {
  const gy = terrainH(x, z) + 0.7, n = Q.high ? 110 : 60;
  for (const [sp, sz, kk] of [[R * 2.4, 1.0, 0.75], [R * 1.4, 0.7, 0.45]]) for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; fx.spawn({ x: x + Math.cos(a), y: gy, z: z + Math.sin(a), vx: Math.cos(a) * sp, vy: 0.6, vz: Math.sin(a) * sp, s: sz * k, min: 3.2, life: 0.55, c: col.map((q) => q * kk), drag: 0.88, delay }); }
  // 흙먼지처럼 솟구치는 어둠 조각 + 빛 부스러기
  fx.darkBurst(x, gy, z, Q.high ? 30 : 16, 10 * k, 0.9 * k, 0.9, null, delay, 0.3);
  for (let i = 0; i < (Q.high ? 36 : 18); i++) fx.spawn({ x: x + rand(-1, 1) * R * 0.4, y: gy, z: z + rand(-1, 1) * R * 0.4, vx: rand(-4, 4), vy: rand(10, 26), vz: rand(-4, 4), s: rand(0.25, 0.5), min: 2.4, life: rand(0.5, 0.9), c: col.map((q) => q * 0.7), g: -14, drag: 0.95, delay });
  fx.flash(x, gy + 3, z, col, 1600 * k, 50 + R, 0.45, delay);
}
function hitAround(b, x, z, R, dmg, sp, up) {
  let n = 0;
  for (const d of demons.list) {
    if (!d.alive || (d.type === 'bat' && d.alt > 14)) continue;
    const dx = d.x - x, dz = d.z - z, dd = Math.hypot(dx, dz);
    if (dd < R + d.size * 0.35) { damageDemon(d, dmg, b); knock(d, dx / (dd || 1), dz / (dd || 1), sp, up); n++; }
  }
  return n;
}
// 줄 위 악귀를 침 (x0,z0에서 (ux,uz) 쪽으로 len, 반폭 hw)
function hitLine(b, x0, z0, ux, uz, len, hw, dmg, sp, up) {
  let n = 0;
  for (const d of demons.list) {
    if (!d.alive || (d.type === 'bat' && d.alt > 14)) continue;
    const px = d.x - x0, pz = d.z - z0, along = px * ux + pz * uz, side = px * -uz + pz * ux;
    if (along > -1 && along < len + 2 && Math.abs(side) < hw + d.size * 0.4) { damageDemon(d, dmg, b); knock(d, ux, uz, sp, up); n++; }
  }
  return n;
}
// 빛이 사방에서 한 점으로 빨려 듦 (기 모으기)
function gather(p, R, col, n, life, delay = 0) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, 6.283), e = rand(-0.5, 0.9), r = R * rand(0.6, 1);
    const p0 = new THREE.Vector3(p.x + Math.cos(a) * Math.cos(e) * r, p.y + Math.sin(e) * r, p.z + Math.sin(a) * Math.cos(e) * r);
    const sw = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(r * 0.35);
    fx.streak({ p0, p1: p0.clone().lerp(p, 0.35).add(sw), p2: p0.clone().lerp(p, 0.75).addScaledVector(sw, 0.4), p3: p, life, delay: delay + rand(0, life * 0.5), s: 0.35 + R * 0.012, min: 2.4, c: col.map((q) => q * 0.7), n: 10, gap: 0.008, ease: 2 });
  }
}
// 사방으로 퍼지는 빛살 (땅 위를 훑음)
function rays(x, y, z, R, col, n, delay = 0, s = 1) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rand(-0.1, 0.1), L = R * rand(0.85, 1.15), p0 = new THREE.Vector3(x, y, z);
    const p3 = new THREE.Vector3(x + Math.cos(a) * L, terrainH(x + Math.cos(a) * L, z + Math.sin(a) * L) + 1.2, z + Math.sin(a) * L);
    fx.streak({ p0, p1: p0.clone().lerp(p3, 0.33), p2: p0.clone().lerp(p3, 0.66), p3, life: 0.4, delay, s: (0.9 + R * 0.02) * s, min: 4.5, c: col, n: 22, gap: 0.004, ease: 0 });
  }
}
// 별자리 모양을 땅에 펼침 (하늘에서 보이는 모양 그대로, 카메라 쪽에서 읽히게)
function conPattern(c, cx, cz, R) {
  const s0 = c.stars.map((id) => STARS[id]);
  const ra0 = s0.reduce((a, s) => a + s.ra, 0) / s0.length, dec0 = s0.reduce((a, s) => a + s.dec, 0) / s0.length;
  const raw = {};
  for (const id of c.stars) { const s = STARS[id]; let dr = s.ra - ra0; if (dr > 12) dr -= 24; if (dr < -12) dr += 24; raw[id] = [-dr * 15 * Math.cos((dec0 * Math.PI) / 180), (s.dec - dec0) * 1.6]; } // 낮은 각도에서 앞뒤가 눌려 보이니 앞뒤로 늘림
  const m = Math.max(1e-3, ...Object.values(raw).map(([a, b]) => Math.hypot(a, b)));
  const f = new THREE.Vector3(cx - camera.position.x, 0, cz - camera.position.z).normalize(), r = new THREE.Vector3(-f.z, 0, f.x);
  const P = {};
  for (const id of c.stars) { const a = raw[id][0], bb = raw[id][1]; const x = cx + (r.x * a + f.x * bb) * (R / m), z = cz + (r.z * a + f.z * bb) * (R / m); P[id] = new THREE.Vector3(x, terrainH(x, z) + 0.6, z); }
  return P;
}
function startUlt(b, t) {
  const H = bH(b);
  b.ult = 0; G.ultLock = 6;
  const m = { k: 'ult', t: 0, tgt: t, done: {}, dur: 2.75, x0: b.x, z0: b.z, R: 26 + H * 0.45 };
  // 떼 한가운데에 펼침 (신수 곁에서 너무 멀지 않게)
  let cx = 0, cz = 0, w = 0;
  for (const d of demons.list) if (d.alive && d.type !== 'bat' && Math.hypot(d.x - b.x, d.z - b.z) < 40) { cx += d.x; cz += d.z; w++; }
  cx = w ? cx / w : t.x; cz = w ? cz / w : t.z;
  const ex = cx - b.x, ez = cz - b.z, el = Math.hypot(ex, ez), go = Math.min(el, 18);
  m.cx = b.x + (ex / (el || 1)) * go; m.cz = b.z + (ez / (el || 1)) * go;
  m.P = conPattern(b.con, m.cx, m.cz, m.R);
  b.mv = m; b.mvCd = 2.5; b.dash = 0; b.charge = 0;
  banner(`궁극기 · ${b.con.ko}`, false, 2.2);
  audio.whoosh(false); audio.sparkle();
}
function moveUpdate(b, dt) {
  const m = b.mv, H = bH(b), col = beastTint(b), hot = hotOf(col), base = bBase(b);
  if (!(b.air >= 0)) b.air = 0;
  m.t += dt;
  const T = m.t, s = T / m.dur;
  const once = (key, at) => T >= at && !m.done[key] && (m.done[key] = true);
  b.move = 0; b.sp = 0; b.tl = 0; b.rl = 0; b.sq = 0;
  if (m.k === 'spin') {
    // 회전 베기: 몸을 두 바퀴 돌리며 살짝 떠올라 둘레를 고리처럼 두 번 벰
    const e = smooth01(T / (m.dur * 0.8));
    b.sp = -e * Math.PI * 4; b.air = Math.sin(Math.PI * clamp(s, 0, 1)) * (H * 0.18 + 1);
    b.sq = T < 0.1 ? -0.22 * (T / 0.1) : 0.1 * Math.sin(Math.PI * s); b.tl = -0.12;
    if (once('w', 0.05)) audio.swish(1.3);
    for (const [i, at] of [[0, 0.16], [1, 0.42]]) if (once('h' + i, at)) {
      const R = H * 0.7 + 6;
      ringSlash(b, b.y + b.air + H * 0.38, R, (i ? -1 : 1) * 0.18, hot);
      fx.flash(b.x, b.y + H * 0.5, b.z, col, 1300 + H * 30, 40 + H, 0.35);
      hitAround(b, b.x, b.z, R + 1.5, base * 0.8, 16, i ? 9 : 4);
      audio.swish(1.1); audio.hit(true); quake(0.22);
    }
  } else if (m.k === 'leap') {
    // 도약 내려찍기: 웅크렸다 높이 뛰어 떼 한가운데로 내리꽂힘 → 충격파에 악귀들이 공중으로 튐
    const pre = 0.16, fl = m.dur - pre - 0.2;
    if (T < pre) { b.sq = -0.3 * (T / pre); b.tl = 0.15; }
    else if (T < pre + fl) {
      const u = (T - pre) / fl, e = smooth01(u);
      b.x = m.x0 + (m.x1 - m.x0) * e; b.z = m.z0 + (m.z1 - m.z0) * e; b.air = 4 * m.peak * u * (1 - u);
      b.tl = 0.5 - 1.2 * u; b.sq = 0.18 * Math.sin(Math.PI * u); b.move = 1;
      if (once('j', pre)) { audio.swish(1.2); fx.darkBurst(m.x0, terrainH(m.x0, m.z0) + 0.5, m.z0, 12, 7, 0.7, 0.7, null, 0, 0.3); }
      for (let i = 0; i < 3; i++) fx.spawn({ x: b.x + rand(-0.3, 0.3) * H, y: b.y + b.air + H * rand(0.2, 0.6), z: b.z + rand(-0.3, 0.3) * H, s: H * 0.22, min: 4, life: 0.3, c: col.map((q) => q * 0.3), drag: 1 });
    } else {
      b.air = 0; const k = (T - pre - fl) / 0.2; b.sq = -0.32 * (1 - k); b.tl = -0.3 * (1 - k);
      if (once('land', pre + fl)) {
        const R = 9 + H * 0.35;
        groundWave(b.x, b.z, R, hot, 1.2);
        hitAround(b, b.x, b.z, R, base * 1.3, 20, 15);
        quake(0.55); hitStop(0.07); audio.slam(1.2); audio.hit(true);
      }
    }
  } else if (m.k === 'rain') {
    // 빛 조각 비: 몸을 젖혀 하늘로 빛을 쏘아 올리면, 빛 조각이 둘레 악귀들 위로 쏟아짐
    if (T < 0.35) { const e = smooth01(T / 0.35); b.tl = 0.42 * e; b.air = 1.2 * e; b.sq = 0.12 * e; }
    else { const e = smooth01((T - 0.35) / 0.4); b.tl = 0.42 * (1 - e); b.air = 1.2 * (1 - e); b.sq = 0.12 * (1 - e); }
    if (once('cast', 0.3)) {
      const top = new THREE.Vector3(b.x, b.y + H * 1.1, b.z);
      for (let i = 0; i < 6; i++) fx.streak({ p0: top, p1: top.clone().add(new THREE.Vector3(rand(-3, 3), 10, rand(-3, 3))), p2: top.clone().add(new THREE.Vector3(rand(-6, 6), 25, rand(-6, 6))), p3: top.clone().add(new THREE.Vector3(rand(-8, 8), 45, rand(-8, 8))), life: 0.35, s: 0.9 + H * 0.02, min: 4, c: hot, n: 12, gap: 0.006, ease: 0, delay: i * 0.02 });
      fx.spawn({ x: top.x, y: top.y, z: top.z, s: H * 0.9, min: 18, life: 0.3, c: hot.map((q) => q * 0.5), drag: 1 });
      fx.flash(top.x, top.y, top.z, col, 1400, 50, 0.4);
      audio.sparkle(); audio.swish(1);
      const c0 = m.tgt.alive ? m.tgt : b;
      const tg = demons.list.filter((d) => d.alive && !(d.type === 'bat' && d.alt > 14) && Math.hypot(d.x - c0.x, d.z - c0.z) < 26).sort((a, z) => Math.hypot(a.x - c0.x, a.z - c0.z) - Math.hypot(z.x - c0.x, z.z - c0.z)).slice(0, 14);
      const pts = tg.map((d) => ({ d, x: d.x, z: d.z }));
      for (let i = pts.length; i < 18; i++) { const a = rand(0, 6.283), r = rand(3, 18); pts.push({ d: null, x: c0.x + Math.cos(a) * r, z: c0.z + Math.sin(a) * r }); }
      pts.forEach((q, i) => {
        const delay = 0.25 + i * 0.045, gy = terrainH(q.x, q.z);
        const end = new THREE.Vector3(q.x, gy + (q.d ? q.d.alt + q.d.size * 0.4 : 0.5), q.z), from = new THREE.Vector3(q.x + rand(-5, 5), gy + 55 + rand(0, 15), q.z + rand(-5, 5));
        fx.streak({ p0: from, p1: from.clone().lerp(end, 0.33), p2: from.clone().lerp(end, 0.66), p3: end, life: 0.28, delay, s: 0.8 + H * 0.025, min: 4, c: hot, n: 26, gap: 0.0035, ease: 0 });
        later(delay + 0.28, () => {
          fx.spawn({ x: end.x, y: end.y, z: end.z, s: 3.2, min: 10, life: 0.22, c: hot.map((qq) => qq * 0.6), drag: 1 });
          fx.burst(end.x, end.y, end.z, 10, hot, 8, 0.3, 0.5);
          if (q.d && q.d.alive) damageDemon(q.d, base * 0.7, b);
          if (i % 4 === 0) audio.hit(false);
        });
      });
      later(0.6, () => quake(0.25));
    }
  } else if (m.k === 'thrust') {
    // 일섬: 낮게 웅크렸다 한 줄로 꿰뚫고 지나감 → 잠깐 멈췄다 지나온 길 위 악귀들이 한꺼번에 베임
    const pre = 0.16, ds = 0.13;
    if (T < pre) { b.sq = -0.2 * (T / pre); b.tl = 0.2; b.x = m.x0 - m.ux * 1.5 * (T / pre); b.z = m.z0 - m.uz * 1.5 * (T / pre); }
    else if (T < pre + ds) {
      const e = (T - pre) / ds; b.x = m.x0 + m.ux * m.len * e; b.z = m.z0 + m.uz * m.len * e; b.tl = -0.38; b.sq = 0.15; b.move = 1;
      if (once('go', pre)) audio.swish(1.6);
      for (let i = 0; i < 4; i++) fx.spawn({ x: b.x + rand(-0.3, 0.3) * H, y: b.y + H * rand(0.2, 0.6), z: b.z + rand(-0.3, 0.3) * H, s: H * 0.25, min: 4, life: 0.35, c: col.map((q) => q * 0.35), drag: 1 });
    } else {
      const k = (T - pre - ds) / (m.dur - pre - ds); b.tl = -0.38 * (1 - k); b.x = m.x0 + m.ux * m.len; b.z = m.z0 + m.uz * m.len;
      if (once('line', pre + ds)) {
        // 지나온 자리에 남는 한 줄기 빛
        const y = (x, z) => terrainH(x, z) + H * 0.42, N = 70;
        for (let i = 0; i < N; i++) { const f = i / (N - 1), x = m.x0 + m.ux * m.len * f, z = m.z0 + m.uz * m.len * f, w = Math.sin(Math.PI * f) ** 0.5; fx.spawn({ x, y: y(x, z), z, s: (0.4 + H * 0.022) * w, min: 3, life: 0.5, c: hot, drag: 1, delay: f * 0.05 }); fx.spawn({ x, y: y(x, z), z, s: (1.1 + H * 0.05) * w, min: 4, life: 0.4, c: hot.map((q) => q * 0.15), drag: 1, delay: f * 0.05 }); }
      }
      if (once('cut', pre + ds + 0.1)) {
        let hit = 0;
        for (const d of demons.list) {
          if (!d.alive || (d.type === 'bat' && d.alt > 14)) continue;
          const px = d.x - m.x0, pz = d.z - m.z0, along = px * m.ux + pz * m.uz, side = px * -m.uz + pz * m.ux;
          if (along > -2 && along < m.len + 2 && Math.abs(side) < 3 + d.size * 0.4 + H * 0.12) {
            b.bigHit = true; damageDemon(d, base * 1.25, b); b.bigHit = false;
            knock(d, -m.uz * Math.sign(side || 1), m.ux * Math.sign(side || 1), 14, 8); hit++;
            fx.burst(d.x, d.y + d.size * 0.5, d.z, 16, hot, 12, 0.35, 0.5);
          }
        }
        const mx = m.x0 + m.ux * m.len * 0.5, mz = m.z0 + m.uz * m.len * 0.5;
        fx.flash(mx, terrainH(mx, mz) + H * 0.5, mz, col, 1800, 40 + m.len, 0.4);
        hitStop(0.09); quake(hit ? 0.45 : 0.2); audio.clang(0.8); audio.hit(true);
      }
    }
  } else if (m.k === 'launch') {
    // 띄워 올려 공중 연타: 아래에서 위로 쳐올려 악귀를 띄우고, 따라 뛰어올라 두 번 베고, 땅으로 내리꽂음
    const d = m.tgt;
    if (!d.alive && T < 0.8) { m.t = m.dur; }
    const camRr = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), camUu = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const P = new THREE.Vector3(d.x, d.y + d.alt + d.size * 0.5, d.z);
    if (T < 0.15) { b.sq = -0.25 * (T / 0.15); b.tl = 0.1; }
    if (once('up', 0.15)) {
      damageDemon(d, base * 0.5, b); d.vy = 24; d.kbx = d.kbz = 0; d.stun = Math.max(d.stun, 1.4);
      fx.slash({ c: P.clone().addScaledVector(camRr, -H * 0.2), u: camRr, v: camUu, R: H * 0.5 + 2, a0: -1.4, a1: 1.3, s: 0.6 + H * 0.035, min: 4, life: 0.4, sweep: 0.1, col: hot, n: 70 });
      audio.swish(1.3); audio.hit(true); quake(0.2);
    }
    if (T > 0.15 && T < 0.86) { b.air += (Math.max(0, d.alt - H * 0.25) - b.air) * Math.min(1, dt * 9); b.tl = 0.25; b.sq = 0.12; }
    for (const [i, at] of [[0, 0.5], [1, 0.66]]) if (once('h' + i, at) && d.alive) {
      const mm = i ? 0.8 : -0.8;
      const rad = new THREE.Vector3().addScaledVector(camRr, Math.cos(mm)).addScaledVector(camUu, Math.sin(mm)), R = H * 0.45 + 2;
      fx.slash({ c: P.clone().addScaledVector(rad, -R), u: camRr, v: camUu, R, a0: mm - 1, a1: mm + 1, s: 0.55 + H * 0.035, min: 4, life: 0.36, sweep: 0.08, col: hot, n: 60 });
      damageDemon(d, base * 0.45, b); d.vy = Math.max(d.vy, 5); d.kbx = d.kbz = 0;
      audio.swish(1); audio.hit(false); hitStop(0.035);
    }
    if (once('slam', 0.84) && d.alive) {
      fx.slash({ c: P.clone().addScaledVector(camUu, H * 0.3), u: camUu, v: camRr, R: H * 0.6 + 3, a0: 0.3, a1: -2.2, s: 0.75 + H * 0.04, min: 4.5, life: 0.42, sweep: 0.1, col: hot, n: 80 });
      b.bigHit = true; damageDemon(d, base * 0.9, b); b.bigHit = false; d.vy = -46; d.kbx = d.kbz = 0;
      audio.swish(1.4);
      later(0.14, () => { groundWave(d.x, d.z, 6 + d.size, hot, 0.8); hitAround(b, d.x, d.z, 7, base * 0.4, 14, 8); quake(0.45); hitStop(0.06); audio.slam(1); });
    }
    if (T >= 0.86) { b.air = Math.max(0, b.air - dt * 40); b.tl = -0.35; }
  } else if (m.k === 'nova') {
    // 빛 폭발: 몸을 웅크려 사방의 빛을 빨아들였다가, 떠올라 커다란 빛의 구로 터뜨림 → 둘레 악귀가 다 날아감
    const C = new THREE.Vector3(b.x, b.y + b.air + H * 0.5, b.z);
    if (T < 0.5) { const e = smooth01(T / 0.5); b.sq = -0.22 * e; b.tl = 0.1 * e; b.air = (H * 0.25 + 2) * e; }
    else { const e = smooth01((T - 0.5) / 0.7); b.sq = 0.25 * (1 - e); b.tl = 0; b.air = (H * 0.25 + 2) * (1 - e); }
    if (once('g', 0)) { gather(C, H * 0.9 + 10, hot, Q.high ? 26 : 14, 0.38); audio.swish(0.8); }
    if (T < 0.5) fx.spawn({ x: C.x, y: C.y, z: C.z, s: (H * 0.2 + 1.5) * (0.4 + T * 1.6), min: 10, life: 0.12, c: hot.map((q) => q * 0.35), drag: 1 });
    if (once('boom', 0.52)) {
      const R = 18 + H * 0.5;
      fx.spawn({ x: C.x, y: C.y, z: C.z, s: R * 0.75, min: 60, life: 0.38, c: hot.map((q) => q * 0.42), drag: 1 });
      fx.spawn({ x: C.x, y: C.y, z: C.z, s: R * 0.32, min: 30, life: 0.26, c: [1.5, 1.45, 1.4], drag: 1 });
      rays(C.x, C.y, C.z, R * 1.15, hot, Q.high ? 18 : 12);
      ringSlash(b, C.y, R * 0.8, 0.12, hot); ringSlash(b, C.y - H * 0.2, R, -0.15, hot, 0.06);
      groundWave(b.x, b.z, R, hot, 1.5);
      for (let i = 0; i < (Q.high ? 60 : 30); i++) { const a = rand(0, 6.283), e = rand(-0.2, 1); fx.spawn({ x: C.x, y: C.y, z: C.z, vx: Math.cos(a) * Math.cos(e) * rand(20, 46), vy: Math.sin(e) * rand(14, 34), vz: Math.sin(a) * Math.cos(e) * rand(20, 46), s: rand(0.3, 0.6), min: 2.6, life: rand(0.5, 0.9), c: hot, drag: 0.9, g: -8 }); }
      fx.flash(C.x, C.y + 3, C.z, col, 3600 + H * 60, R * 2.6, 0.55);
      hitAround(b, b.x, b.z, R, base * 1.6, 26, 13);
      quake(0.6); hitStop(0.08); audio.slam(1.3); audio.hit(true); audio.sparkle();
    }
  } else if (m.k === 'beam') {
    // 빛 광선: 몸을 젖혀 입·가슴 앞에 빛을 모았다가 떼가 몰린 쪽으로 굵은 광선을 쏨 → 줄 위 악귀가 연달아 맞고 밀려남
    const fwd = H * 0.3, mx = b.x + m.ux * fwd, mz = b.z + m.uz * fwd, my = b.y + H * 0.55;
    const M = new THREE.Vector3(mx, my, mz);
    if (T < 0.42) { const e = smooth01(T / 0.42); b.tl = 0.32 * e; b.sq = 0.1 * e; }
    else if (T < 1.0) { b.tl = -0.15; b.sq = 0.05 * Math.sin(T * 40); }
    else { const e = smooth01((T - 1.0) / 0.35); b.tl = -0.15 * (1 - e); b.sq = 0; }
    if (once('g', 0)) { gather(M, H * 0.6 + 8, hot, Q.high ? 18 : 10, 0.32); audio.swish(0.7); }
    if (T < 0.42) fx.spawn({ x: M.x, y: M.y, z: M.z, s: (0.8 + H * 0.05) * (0.3 + T * 2.2), min: 8, life: 0.1, c: hot.map((q) => q * 0.5), drag: 1 });
    if (once('fire', 0.42)) {
      const ex = b.x + m.ux * m.len, ez = b.z + m.uz * m.len, E = new THREE.Vector3(ex, terrainH(ex, ez) + Math.max(1.5, H * 0.22), ez);
      const dir = M.clone().sub(E), L = dir.length(); dir.normalize();
      const w = 3.6 + H * 0.14;
      fx.pillar(E.x, E.y, E.z, { h: L, dir, w: w * 2.4, wt: 1, fall: 0.09, hold: 0.45, life: 0.72, c: hot.map((q) => q * 0.3) });
      fx.pillar(E.x, E.y, E.z, { h: L, dir, w, wt: 1, fall: 0.09, hold: 0.5, life: 0.78, c: hot.map((q) => q * 0.9) });
      fx.pillar(E.x, E.y, E.z, { h: L, dir, w: w * 0.38, wt: 1, fall: 0.09, hold: 0.5, life: 0.74, c: [1.2, 1.18, 1.12] });
      fx.spawn({ x: M.x, y: M.y, z: M.z, s: w * 1.6, min: 26, life: 0.6, c: hot.map((q) => q * 0.5), drag: 1 });
      for (let i = 0; i < 5; i++) fx.spawn({ x: E.x, y: E.y, z: E.z, s: w * 2.2, min: 30, life: 0.2, c: hot.map((q) => q * 0.45), drag: 1, delay: 0.1 + i * 0.1 });
      // 광선이 훑은 땅에서 빛 부스러기·그을음
      for (let i = 0; i < (Q.high ? 46 : 24); i++) { const f = Math.random(), x = b.x + m.ux * m.len * f, z = b.z + m.uz * m.len * f; fx.spawn({ x, y: terrainH(x, z) + 0.6, z, vx: rand(-3, 3), vy: rand(4, 14), vz: rand(-3, 3), s: rand(0.25, 0.5), min: 2.4, life: rand(0.4, 0.8), c: hot, g: -10, drag: 0.93, delay: 0.08 + f * 0.1 }); }
      fx.darkBurst(E.x, E.y, E.z, Q.high ? 24 : 12, 9, 0.8, 0.8, [m.ux, m.uz], 0.1, 0.3);
      fx.flash(M.x, M.y, M.z, col, 1500, 40, 0.5);
      fx.flash(E.x, E.y + 2, E.z, col, 2200 + H * 40, 45 + H, 0.65, 0.05);
      quake(0.35); audio.whoosh(false); audio.hit(true);
    }
    for (const [i, at] of [[0, 0.5], [1, 0.68], [2, 0.86]]) if (once('t' + i, at)) {
      const n = hitLine(b, b.x, b.z, m.ux, m.uz, m.len, 3 + H * 0.09, base * 0.75, i === 2 ? 18 : 6, i === 2 ? 8 : 2);
      if (n && i === 2) { hitStop(0.05); audio.hit(true); }
    }
  } else if (m.k === 'ult') {
    // 궁극기: 신수가 하늘로 떠올라 빛을 모으면, 땅에 제 별자리가 빛의 선으로 그려지고
    // 별 자리마다 하늘에서 빛기둥이 내리꽂힌 뒤, 한가운데서 거대한 빛의 폭발
    const R = m.R, gy = terrainH(m.cx, m.cz);
    const up = H * 0.5 + 9;
    if (T < 0.7) { const e = smooth01(T / 0.7); b.air = up * e; b.tl = 0.3 * e; b.sq = 0.12 * e; }
    else if (T < 1.9) { b.air = up + Math.sin(T * 3) * 0.6; b.tl = 0.3; b.sq = 0.12; }
    else { const e = smooth01((T - 1.9) / 0.85); b.air = up * (1 - e); b.tl = 0.3 * (1 - e); b.sq = 0.12 * (1 - e); }
    const C = new THREE.Vector3(b.x, b.y + b.air + H * 0.5, b.z);
    if (once('g', 0)) {
      quake(0.25);
      // 땅에서 빛이 소용돌이치며 신수에게 빨려 올라감
      for (let i = 0; i < (Q.high ? 36 : 18); i++) {
        const a = rand(0, 6.283), r = rand(6, R * 0.8), x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r, p0 = new THREE.Vector3(x, terrainH(x, z) + 0.5, z);
        const top = new THREE.Vector3(b.x, b.y + up + H * 0.5, b.z), sw = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(r * 0.5);
        fx.streak({ p0, p1: p0.clone().add(sw).add(new THREE.Vector3(0, up * 0.3, 0)), p2: top.clone().addScaledVector(sw, 0.5), p3: top, life: 0.6, delay: rand(0, 0.5), s: 0.5 + H * 0.015, min: 3, c: hot.map((q) => q * 0.7), n: 12, gap: 0.01, ease: 2 });
      }
    }
    if (T < 1.75) fx.spawn({ x: C.x, y: C.y, z: C.z, s: (H * 0.25 + 3) * (0.5 + Math.min(1, T / 1.2)), min: 18, life: 0.12, c: hot.map((q) => q * 0.3), drag: 1 });
    if (once('pat', 0.45)) {
      // 별자리 선을 땅에 차례로 그음 (선마다 별에서 별로 빛이 달림)
      const life = m.dur - 0.45;
      b.con.lines.forEach(([a1, a2], i) => {
        const A = m.P[a1], B = m.P[a2]; if (!A || !B) return;
        const N = Math.max(8, Math.ceil(A.distanceTo(B) / 0.9)), d0 = i * 0.05;
        for (let j = 0; j <= N; j++) { const f = j / N, x = A.x + (B.x - A.x) * f, z = A.z + (B.z - A.z) * f; fx.spawn({ x, y: terrainH(x, z) + 0.6, z, s: 0.6 + H * 0.012, min: 3.2, life: life - d0 - f * 0.15, c: hot.map((q) => q * 0.9), drag: 1, delay: d0 + f * 0.15 }); fx.spawn({ x, y: terrainH(x, z) + 0.6, z, s: 1.6 + H * 0.02, min: 5, life: life - d0 - f * 0.15, c: hot.map((q) => q * 0.1), drag: 1, delay: d0 + f * 0.15 }); }
      });
      Object.values(m.P).forEach((p, i) => { fx.spawn({ x: p.x, y: p.y + 0.4, z: p.z, s: 3 + H * 0.05, min: 12, life: m.dur - 0.5, c: hot.map((q) => q * 0.6), drag: 1, delay: 0.05 + i * 0.03 }); });
      // 바깥 원
      const n = Q.high ? 120 : 64;
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, x = m.cx + Math.cos(a) * R, z = m.cz + Math.sin(a) * R; fx.spawn({ x, y: terrainH(x, z) + 0.6, z, s: 0.5 + H * 0.01, min: 2.6, life: m.dur - 0.6, c: hot.map((q) => q * 0.5), drag: 1, delay: 0.1 + (i / n) * 0.35 }); }
      fx.flash(m.cx, gy + 4, m.cz, col, 1400, R * 2, 1.6);
      audio.chord(60);
    }
    if (once('pil', 1.05)) {
      const pts = Object.values(m.P).sort(() => Math.random() - 0.5).slice(0, 10);
      pts.forEach((p, i) => {
        const dl = i * 0.06;
        fx.pillar(p.x, p.y - 0.3, p.z, { h: 160, w: 3 + H * 0.06, wt: 1.6, fall: 0.26, hold: 0.25, life: 0.8, c: hot.map((q) => q * 0.95), delay: dl });
        later(dl + 0.26, () => {
          fx.spawn({ x: p.x, y: p.y + 1, z: p.z, s: 6 + H * 0.08, min: 22, life: 0.3, c: hot.map((q) => q * 0.55), drag: 1 });
          fx.burst(p.x, p.y + 1, p.z, 18, hot, 14, 0.4, 0.6);
          hitAround(b, p.x, p.z, 7 + H * 0.05, base * 1.5, 12, 10);
          if (i % 3 === 0) { audio.hit(true); quake(0.2); }
        });
      });
      audio.whoosh(false);
    }
    if (once('boom', 1.78)) {
      const P = new THREE.Vector3(m.cx, gy + 3, m.cz);
      fx.spawn({ x: P.x, y: P.y, z: P.z, s: R * 1.1, min: 90, life: 0.5, c: hot.map((q) => q * 0.42), drag: 1 });
      fx.spawn({ x: P.x, y: P.y, z: P.z, s: R * 0.45, min: 50, life: 0.32, c: [1.5, 1.45, 1.4], drag: 1 });
      fx.pillar(P.x, gy, P.z, { h: 220, w: 9 + H * 0.15, wt: 2, fall: 0.18, hold: 0.35, life: 1.0, c: hot.map((q) => q * 0.85) });
      rays(P.x, P.y, P.z, R * 1.3, hot, Q.high ? 28 : 16, 0, 1.4);
      groundWave(m.cx, m.cz, R, hot, 2.3);
      const fake = { x: m.cx, z: m.cz, con: b.con, body: b.body };
      ringSlash(fake, P.y + 2, R * 0.75, 0.1, hot); ringSlash(fake, P.y + 4, R * 1.05, -0.12, hot, 0.07);
      for (let i = 0; i < (Q.high ? 90 : 45); i++) { const a = rand(0, 6.283), e = rand(0, 1.2); fx.spawn({ x: P.x, y: P.y, z: P.z, vx: Math.cos(a) * Math.cos(e) * rand(24, 60), vy: Math.sin(e) * rand(20, 50), vz: Math.sin(a) * Math.cos(e) * rand(24, 60), s: rand(0.35, 0.7), min: 2.8, life: rand(0.6, 1.1), c: hot, drag: 0.9, g: -10 }); }
      fx.flash(P.x, P.y + 6, P.z, col, 6000, R * 3.2, 0.9);
      b.bigHit = true; hitAround(b, m.cx, m.cz, R, base * 4, 32, 20); b.bigHit = false;
      quake(1); hitStop(0.14); audio.slam(1.8); audio.hit(true); audio.chord(90, 0.05);
    }
  }
  b.yaw = m.k === 'launch' && m.tgt.alive ? Math.atan2(-(m.tgt.z - b.z), m.tgt.x - b.x) : b.yaw;
  if (m.t >= m.dur) { b.mv = null; b.vyA = b.air > 0 ? -4 : 0; b.cd = Math.max(b.cd, 0.25); }
}
// 기술이 아닐 때의 몸짓: 공격하며 몸을 숙여 덤벼듦, 맞으면 젖혀짐, 밀려나면 땅을 긁으며 미끄러짐, 뜬 몸은 떨어짐
function beastPose(b, dt) {
  if (!(b.air >= 0)) b.air = 0;
  if (b.air > 0 || b.vyA) {
    b.vyA = (b.vyA || 0) - 48 * dt; b.air = Math.max(0, (b.air || 0) + b.vyA * dt);
    if (b.air <= 0) { if (b.vyA < -14) fx.darkBurst(b.x, b.y + 0.3, b.z, 10, 6, 0.8, 0.6, null, 0, 0.3); b.vyA = 0; }
  }
  if (b.slide) {
    b.x += b.slide[0] * dt; b.z += b.slide[1] * dt; const k = Math.pow(0.015, dt); b.slide[0] *= k; b.slide[1] *= k;
    if (Math.random() < 0.6) fx.dark({ x: b.x + rand(-1, 1), y: b.y + 0.4, z: b.z + rand(-1, 1), vx: rand(-2, 2), vy: rand(1, 3), vz: rand(-2, 2), s: 0.8, life: 0.6, a: 0.5, e: 0, grow: 1.5 });
    if (Math.abs(b.slide[0]) + Math.abs(b.slide[1]) < 0.5) b.slide = null;
  }
  const a = b.atkT || 0, ph = 1 - a;
  b.tl = a > 0 ? (ph < 0.15 ? 0.14 * (ph / 0.15) : -0.36 * Math.sin(Math.PI * clamp((ph - 0.15) / 0.75, 0, 1))) : 0;
  b.tl += 0.22 * (b.hurt || 0);
  b.sq = a > 0 ? 0.08 * Math.sin(Math.PI * ph) : 0; b.sp = 0; b.rl = 0;
}

// ---------- 네임드 악귀(검귀·그믐 거인·밤의 군주)와의 맞대결: 애니처럼
//   힘겨루기(칼을 맞대고 밀고 밀리다 한쪽이 튕겨 나감) / 칼싸움(번갈아 베고 막으며 서로 돌다 마지막 한 칼) / 공중전(쳐올려 공중에서 주고받다 내리꽂음)
function startDuel(b, d) {
  const st = STYLE[b.con.body] || 'beam';
  const k = b.forceDuel || (st === 'blade' && Math.random() < 0.5 ? 'swords' : pick(['clash', 'swords', 'air']));
  const dx = d.x - b.x, dz = d.z - b.z, L = Math.hypot(dx, dz) || 1;
  const du = { b, d, k, t: 0, ang: Math.atan2(dz, dx), mx: (b.x + d.x) / 2, mz: (b.z + d.z) / 2, done: {}, off: 0, win: b.forceWin ?? Math.random() < (d.T.boss ? 0.62 : 0.78) };
  du.dur = k === 'clash' ? 2.15 : k === 'swords' ? 2.35 : 2.5;
  b.duel = d.duel = du; (G.duels ||= []).push(du);
  d.kbx = d.kbz = 0; d.vy = 0; b.mv = null; b.dash = 0; b.charge = 0; b.slide = null;
  audio.swish(1.2);
}
function endDuel(du) {
  du.over = true;
  const { b, d } = du;
  b.duel = null; d.duel = null; d.clash = 0;
  b.duelCd = rand(4, 6.5); d.duelCd = rand(2.5, 4); b.cd = Math.max(b.cd, 0.4);
  if (b.air > 0) b.vyA = Math.min(b.vyA || 0, -2);
  if (d.alive && d.alt > 0) d.vy = Math.min(d.vy || 0, -2);
}
function duelSparks(x, y, z, col, n, sp = 14) {
  for (let i = 0; i < n; i++) { const a = rand(0, 6.283), e = rand(-0.4, 1); fx.spawn({ x, y, z, vx: Math.cos(a) * sp * rand(0.4, 1), vy: e * sp * 0.8, vz: Math.sin(a) * sp * rand(0.4, 1), s: rand(0.2, 0.45), min: 2.6, life: rand(0.25, 0.55), c: i % 3 ? col : [1.4, 1.3, 1.1], g: -18, drag: 0.9 }); }
  for (let i = 0; i < n * 0.4; i++) fx.dark({ x, y, z, vx: rand(-1, 1) * sp * 0.6, vy: rand(0, 1) * sp * 0.5, vz: rand(-1, 1) * sp * 0.6, s: rand(0.3, 0.6), life: rand(0.3, 0.6), a: 0.85, e: 0.9, r: 1, grow: 1.2, drag: 0.88 });
}
function duelHit(du, x, y, z, k = 1) {
  const col = hotOf(beastTint(du.b), 1.5);
  duelSparks(x, y, z, col, Math.round((Q.high ? 34 : 18) * k), 12 + 8 * k);
  fx.spawn({ x, y, z, s: 2.4 * k + 1, min: 14, life: 0.16, c: [1.5, 1.4, 1.25], drag: 1 });
  fx.spawn({ x, y, z, s: 6 * k + 2, min: 20, life: 0.22, c: col.map((q) => q * 0.35), drag: 1 });
  fx.flash(x, y, z, [1, 0.75, 0.55], 900 * k + 400, 30 + 10 * k, 0.22);
  audio.clang(k);
}
function duelUpdate(dt) {
  if (!G.duels || !G.duels.length) return;
  camR.setFromMatrixColumn(camera.matrixWorld, 0); camU.setFromMatrixColumn(camera.matrixWorld, 1);
  for (const du of G.duels) {
    const { b, d } = du;
    if (du.over) continue;
    if (!b.alive || !d.alive || du.t >= du.dur) { endDuel(du); continue; }
    du.t += dt; if (!(b.air >= 0)) b.air = 0;
    const T = du.t, H = bH(b), boss = !!d.T.boss, col = beastTint(b), hot = hotOf(col), base = bBase(b);
    const once = (key, at) => T >= at && !du.done[key] && (du.done[key] = true);
    if (du.k === 'swords') du.ang += dt * 0.55 * (du.win ? 1 : -1); // 칼을 맞대며 서로 원을 그리며 돎
    const ux = Math.cos(du.ang), uz = Math.sin(du.ang);
    const gb = H * 0.26 + 0.8, gd = d.size * (boss ? 0.3 : 0.34) + 0.6;
    const place = (off, kb = 14, kd = 14) => {
      const cx = du.mx + ux * off, cz = du.mz + uz * off;
      b.x += (cx - ux * gb - b.x) * Math.min(1, dt * kb); b.z += (cz - uz * gb - b.z) * Math.min(1, dt * kb);
      d.x += (cx + ux * gd - d.x) * Math.min(1, dt * kd); d.z += (cz + uz * gd - d.z) * Math.min(1, dt * kd);
    };
    b.yaw = Math.atan2(-uz, ux); d.yaw = Math.atan2(uz, -ux);
    b.move = 0; b.sp = 0; b.rl = 0; b.sq = 0; b.tl = 0;
    const cP = (h) => new THREE.Vector3(du.mx + ux * du.off, terrainH(du.mx, du.mz) + h, du.mz + uz * du.off);
    const hy = Math.min(H * 0.5, d.size * (boss ? 0.6 : 0.7));
    const lose = (k) => { b.slide = [-ux * 26 * k, -uz * 26 * k]; hurtBeast(b, d.T.dmg * 1.6 * k); };
    const winHit = (k) => { b.bigHit = true; damageDemon(d, base * 2.4 * k, b); b.bigHit = false; d.kbx = ux * (boss ? 14 : 30); d.kbz = uz * (boss ? 14 : 30); if (!boss) d.vy = 9; d.stun = Math.max(d.stun, 0.7); };
    if (du.k === 'clash') {
      // 힘겨루기
      const g = H * 0.35 + 1.5;
      if (T < 1.65) du.off = T < 0.2 ? 0 : g * (0.16 * Math.sin(T * 5.5) + 0.07 * Math.sin(T * 17)) * Math.min(1, (T - 0.2) * 3);
      else du.off = (du.win ? 1 : -1) * g * 0.9 * smooth01((T - 1.65) / 0.18);
      if (T < 1.85) place(du.off, T < 0.2 ? 10 : 30, T < 0.2 ? 10 : 30);
      if (T < 1.85) { d.clash = 1; b.tl = -0.36 + 0.05 * Math.sin(T * 31); b.rl = 0.05 * Math.sin(T * 23); b.sq = -0.08; b.move = 0.3; }
      else d.clash = 0;
      if (once('meet', 0.2)) { const p = cP(hy); duelHit(du, p.x, p.y, p.z, 1.3); quake(0.35); hitStop(0.07); audio.grind(1.45); }
      if (T > 0.2 && T < 1.8) {
        const p = cP(hy); const n = dt * (Q.high ? 110 : 55);
        duelSparks(p.x, p.y, p.z, hot, n, 11);
        // 맞댄 칼날 사이에서 금빛과 핏빛이 엉겨 타오름
        fx.spawn({ x: p.x, y: p.y, z: p.z, s: 1.4 + Math.random() * 0.8, min: 10, life: 0.08, c: [1.4, 1.2, 0.9], drag: 1 });
        fx.spawn({ x: p.x, y: p.y, z: p.z, s: 4 + Math.random() * 2, min: 14, life: 0.1, c: hot.map((q) => q * 0.3), drag: 1 });
        if (Math.random() < 0.5) fx.dark({ x: p.x + ux * 0.6, y: p.y, z: p.z + uz * 0.6, vx: ux * 3, vy: rand(1, 3), vz: uz * 3, s: 1.2, life: 0.35, a: 0.9, e: 1.4, r: 1, grow: 1.4, drag: 0.9 });
        if (Math.random() < dt * 8) fx.flash(p.x, p.y, p.z, [1, 0.7, 0.5], 500, 22, 0.1);
        if (Math.random() < dt * 14) fx.spawn({ x: b.x + rand(-1, 1) * H * 0.3, y: terrainH(b.x, b.z) + 0.3, z: b.z + rand(-1, 1) * H * 0.3, vx: -ux * rand(3, 7), vy: rand(1, 3), vz: -uz * rand(3, 7), s: 0.6, min: 2, life: 0.5, c: col.map((q) => q * 0.4), drag: 0.9 });
      }
      if (once('end', 1.83)) {
        const p = cP(hy);
        duelHit(du, p.x, p.y, p.z, 2); quake(0.65); hitStop(0.11);
        if (du.win) { winHit(1); bigFx(b, d); } else { lose(1); fx.redSlash({ c: new THREE.Vector3(b.x, b.y + H * 0.5, b.z), u: camR, v: camU, R: H * 0.55, a0: 2.4, a1: -0.8, s: 1.6, life: 0.5, n: 60 }); }
      }
    } else if (du.k === 'swords') {
      // 칼싸움: 악귀·신수가 번갈아 베고 막음 (공격하는 쪽이 밀고 들어가 막는 쪽이 뒤로 밀림), 마지막 한 칼
      const E = [0.25, 0.55, 0.85, 1.15, 1.45];
      const g = H * 0.3 + 1.2;
      E.forEach((at, i) => {
        const demonAtk = i % 2 === 0;
        if (demonAtk && once('wind' + i, at - 0.16)) d.swing = 0;
        if (!demonAtk && once('wind' + i, at - 0.06)) { b.atkT = 1; audio.swish(0.9); }
        if (once('x' + i, at)) {
          du.off += (demonAtk ? -1 : 1) * g * 0.28;
          const p = cP(hy);
          duelHit(du, p.x, p.y, p.z, 1); quake(0.14); hitStop(0.03);
          const side = Math.sign(ux * camR.x + uz * camR.z) || 1, mm = (i % 4 < 2 ? 1 : -1) * 0.7;
          if (demonAtk) fx.redSlash({ c: p.clone().addScaledVector(camR, side * hy * 0.6), u: camR.clone().multiplyScalar(-side), v: camU, R: hy * 0.9 + 1, a0: 2.2 * Math.sign(mm), a1: -0.8 * Math.sign(mm), s: 1.1, life: 0.38, n: 40 });
          else fx.slash({ c: p.clone().addScaledVector(camR, -side * hy * 0.6), u: camR.clone().multiplyScalar(side), v: camU, R: hy * 0.9 + 1, a0: 2.1 * Math.sign(mm), a1: -0.75 * Math.sign(mm), s: 0.9 + H * 0.05, min: 4.5, life: 0.36, sweep: 0.1, col: hot, n: 70 });
        }
      });
      if (T < 1.7) { place(du.off, 18, 18); b.tl = b.atkT > 0 ? -0.3 * Math.sin(Math.PI * (1 - b.atkT)) : 0.05; b.move = 0.5; }
      if (once('windF', 1.62)) { if (du.win) { b.atkT = 1; audio.swish(1.5); } else d.swing = 0; }
      if (T >= 1.7 && T < 1.9) { place(du.off + (du.win ? 1 : -1) * g * 0.3, 20, 20); b.tl = du.win ? -0.45 : 0.25; }
      if (once('fin', 1.8)) {
        const p = cP(hy); duelHit(du, p.x, p.y, p.z, 1.8); quake(0.55); hitStop(0.1);
        if (du.win) { winHit(1.1); bigFx(b, d); } else { lose(1.1); fx.redSlash({ c: new THREE.Vector3(b.x, b.y + H * 0.5, b.z), u: camR, v: camU, R: H * 0.6, a0: 2.5, a1: -0.9, s: 1.8, life: 0.5, n: 70 }); }
      }
    } else {
      // 공중전
      const hA = boss ? d.size * 0.72 : 9 + H * 0.3;
      const g = H * 0.3 + 1.2;
      if (T < 0.22) { b.sq = -0.28 * (T / 0.22); b.tl = 0.12; place(0, 10, 10); }
      if (once('up', 0.22)) {
        const p = cP(hy); duelHit(du, p.x, p.y, p.z, 1.2); audio.swish(1.4); quake(0.3);
        fx.slash({ c: p.clone().addScaledVector(camR, -H * 0.15), u: camR, v: camU, R: H * 0.5 + 2, a0: -1.4, a1: 1.3, s: 1 + H * 0.06, min: 5, life: 0.4, sweep: 0.1, col: hot, n: 70 });
        if (boss) d.swing = 0;
      }
      if (T >= 0.22 && T < 1.62) {
        const e = smooth01((T - 0.22) / 0.4), bob = Math.sin(T * 6) * 0.6;
        if (!boss) d.alt = hA * e + bob;
        b.air = (boss ? hA - H * 0.35 : hA - H * 0.2) * e + bob; b.tl = 0.15; b.sq = 0.1;
        du.off = g * 0.25 * Math.sin(T * 4.2);
        place(du.off, 12, 12);
      }
      [[0.75, false], [1.0, true], [1.25, false]].forEach(([at, dem], i) => {
        if (dem && once('w' + i, at - 0.16)) d.swing = 0;
        if (!dem && once('w' + i, at - 0.05)) b.atkT = 1;
        if (once('a' + i, at)) {
          const p = cP(hy + (boss ? 0 : d.alt)); duelHit(du, p.x, p.y, p.z, 1.1); hitStop(0.03); quake(0.15);
          const side = Math.sign(ux * camR.x + uz * camR.z) || 1;
          if (dem) fx.redSlash({ c: p.clone().addScaledVector(camR, side * 2.5), u: camR.clone().multiplyScalar(-side), v: camU, R: 4 + hy * 0.5, a0: 2.2, a1: -0.8, s: 1.1, life: 0.36, n: 40 });
          else fx.slash({ c: p.clone().addScaledVector(camR, -side * 2.5), u: camR.clone().multiplyScalar(side), v: camU, R: 4 + hy * 0.5, a0: -2.1, a1: 0.8, s: 0.9 + H * 0.05, min: 4.5, life: 0.36, sweep: 0.1, col: hot, n: 70 });
        }
      });
      if (T >= 1.45 && T < 1.62) b.tl = -6.283 * smooth01((T - 1.45) / 0.17); // 공중제비
      if (once('down', 1.62)) {
        audio.swish(1.6);
        const p = cP(hy + (boss ? 0 : d.alt));
        if (du.win) fx.slash({ c: p.clone().addScaledVector(camU, H * 0.35), u: camU, v: camR, R: H * 0.65 + 3, a0: 0.3, a1: -2.3, s: 1.3 + H * 0.07, min: 6, life: 0.45, sweep: 0.1, col: hot, n: 90 });
        else fx.redSlash({ c: new THREE.Vector3(b.x, b.y + b.air + H * 0.6, b.z), u: camU, v: camR, R: H * 0.6, a0: 0.3, a1: -2.3, s: 1.8, life: 0.45, n: 60 });
        duelHit(du, p.x, p.y, p.z, 1.5); hitStop(0.06);
      }
      if (T >= 1.62) {
        const e = smooth01((T - 1.62) / 0.18);
        if (du.win) { if (!boss) d.alt = Math.max(0, hA * (1 - e)); b.air = Math.max(0, b.air - dt * (T < 1.85 ? 30 : 45)); b.tl = -0.4; }
        else { b.air = Math.max(0, b.air * (1 - e)); if (!boss) d.alt = Math.max(0, d.alt - dt * 20); b.tl = 0.4; }
      }
      if (once('impact', 1.8)) {
        const tx = du.win ? d.x : b.x, tz = du.win ? d.z : b.z;
        groundWave(tx, tz, du.win ? 7 + d.size * 0.6 : 6 + H * 0.3, du.win ? hot : [1, 0.35, 0.3], 1.3);
        quake(0.75); hitStop(0.1); audio.slam(1.5);
        if (du.win) { b.bigHit = true; damageDemon(d, base * 2.6, b); b.bigHit = false; d.stun = Math.max(d.stun, 1.1); hitAround(b, d.x, d.z, 6 + d.size * 0.4, base * 0.5, 16, 10); }
        else lose(1.2);
      }
    }
  }
  G.duels = G.duels.filter((du) => !du.over);
}
function combatUpdate(dt) {
  const living = G.beasts.filter((b) => b.alive);
  // 조합
  const has = (id) => living.some((b) => b.con.id === id && b.born > 2.5);
  for (const cb of COMBOS) {
    const on = cb.need.every(has);
    if (on && !G.combos[cb.id]) banner(cb.ko, false, 2.4);
    G.combos[cb.id] = on;
  }
  const tri = G.combos.triangle ? ['Ori', 'CMa', 'CMi'].map((id) => living.find((b) => b.con.id === id)) : null;
  // 신수
  for (const b of G.beasts) {
    b.born += dt;
    if (!b.alive) { b.dissolveT += dt; continue; }
    if (b.born < b.landAt) continue;
    b.hurt = Math.max(0, b.hurt - dt * 2);
    b.cd -= dt; b.abil -= dt; b.atkT = Math.max(0, b.atkT - dt * 2.2);
    b.mvCd = (b.mvCd ?? 1.2) - dt; b.duelCd = (b.duelCd || 0) - dt;
    if (b.con.ability !== 'decoy' && !(b.mv && b.mv.k === 'ult')) b.ult = Math.min(1, (b.ult || 0) + dt / 90);
    const c = b.con;
    if (b.duel) { b.y = terrainH(b.x, b.z); continue; } // 맞대결 중 (duelUpdate가 몸을 움직임)
    if (b.mv) { moveUpdate(b, dt); const r0 = Math.hypot(b.x, b.z); if (r0 > 160) { b.x *= 160 / r0; b.z *= 160 / r0; } if (r0 < 24) { b.x *= 24 / r0; b.z *= 24 / r0; } b.y = terrainH(b.x, b.z); continue; }
    // 능력
    if (c.ability === 'heal' && b.abil <= 0) { b.abil = 1; for (const o of living) if (Math.hypot(o.x - b.x, o.z - b.z) < 26) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.025); }
    let t = b.target && b.target.alive && !(b.target.type === 'bat' && b.target.alt > 14) ? b.target : null;
    if (!t || b.retarget <= 0) { t = c.ability === 'decoy' ? nearestDemon(b.x, b.z, 40) : guardTarget(b, living); b.retarget = 0.6; }
    b.retarget -= dt;
    b.target = t;
    let mx = 0, mz = 0, spd = c.speed;
    const aur = G.beasts.find((o) => o.alive && o.con.id === 'Aur' && o.born > o.landAt);
    if (aur && Math.hypot(aur.x - b.x, aur.z - b.z) < 30) spd *= 1.3;
    if (c.ability === 'decoy') {
      // 토끼: 악귀를 끌고 집 근처를 크게 돔
      b.circ = (b.circ || 0) + dt * 0.35;
      const tx = b.home.x + Math.cos(b.circ) * 14, tz = b.home.z + Math.sin(b.circ) * 14;
      mx = tx - b.x; mz = tz - b.z;
    } else if (t) {
      const dx = t.x - b.x, dz = t.z - b.z, dist = Math.hypot(dx, dz);
      const reach = c.range * (b.body.scaleK) + t.size * 0.4;
      if (dist > reach) { mx = dx; mz = dz; spd *= 1.5; }
      b.yaw = Math.atan2(-dz, dx);
      // 네임드 악귀와 붙으면 맞대결, 떼에 둘러싸이면 광역기
      if (dist <= reach + 2 && t.T.named && !t.duel && (t.duelCd || 0) <= 0 && b.duelCd <= 0 && t.alt < 3 && c.ability !== 'decoy') { startDuel(b, t); b.y = terrainH(b.x, b.z); continue; }
      if ((b.ult || 0) >= 1 && (G.ultLock || 0) <= 0 && dist <= reach + 20 && c.ability !== 'decoy' && (crowdNear(b.x, b.z, 32) >= 4 || t.T.boss)) { startUlt(b, t); b.y = terrainH(b.x, b.z); continue; }
      if (b.mvCd <= 0 && dist <= reach + 12 && c.ability !== 'decoy' && pickMove(b, t, dist)) { b.y = terrainH(b.x, b.z); continue; }
      if (dist <= reach + 0.5 && b.cd <= 0) {
        b.cd = c.atkInterval; b.atkT = 1;
        // 네 번째 공격마다 크게 한 방 (큰 반달·충격파·멈칫)
        b.combo = (b.combo || 0) + 1; b.bigHit = b.combo % 4 === 0;
        const st = STYLE[c.body] || 'beam';
        if (st === 'claw' || st === 'bite' || st === 'horn' || st === 'blade') {
          // 적에게 확 달려들며 침 (뒤에 빛의 잔상)
          const H = c.size * b.body.scaleK, go = Math.min(dist * 0.6, H * 0.4 + 2.5) * (b.bigHit ? 1.5 : 1);
          b.dash = 0.13; b.dashV = [(dx / (dist || 1)) * go / 0.13, (dz / (dist || 1)) * go / 0.13];
        }
        attackFx(b, t);
        if (b.bigHit) bigFx(b, t);
        let dmg = (6 + b.power * 0.32) * c.atk * beastMul(b);
        if (b.bigHit) { dmg *= 1.6; for (const d of demons.list) if (d.alive && d !== t && Math.hypot(d.x - t.x, d.z - t.z) < t.size + 6) damageDemon(d, dmg * 0.55, b); }
        if (c.ability === 'cleave') {
          for (const d of demons.list) if (d.alive && Math.hypot(d.x - b.x, d.z - b.z) < reach + 3) damageDemon(d, dmg, b);
          audio.hit(true);
        } else if (c.ability === 'aura' || c.ability === 'bolt') {
          damageDemon(t, dmg, b);
        } else { damageDemon(t, dmg * (c.body === 'twins' ? 0.6 : 1), b); if (c.body === 'twins') setTimeout(() => damageDemon(t, dmg * 0.6, b), 250); audio.hit(false); }
        if (b.bigHit) audio.hit(true);
        if (b.combo % 4 === 3 && !t.T.boss && t.type !== 'bat' && t.alive) { t.vy = Math.max(t.vy || 0, 15); b.vyA = 9; } // 세 번째는 쳐올림
        b.bigHit = false;
      }
      if (c.ability === 'stomp' && b.abil <= 0 && dist < 12) {
        b.abil = 5.5; b.atkT = 1;
        for (const d of demons.list) if (d.alive && Math.hypot(d.x - b.x, d.z - b.z) < 11) { damageDemon(d, (6 + b.power * 0.32) * 1.4, b); d.stun = 1.6; }
        for (let i = 0; i < 70; i++) { const a = (i / 70) * 6.28; fx.spawn({ x: b.x + Math.cos(a) * 2, y: b.y + 0.5, z: b.z + Math.sin(a) * 2, vx: Math.cos(a) * 16, vy: 1, vz: Math.sin(a) * 16, s: 0.4, min: 2, life: 0.7, c: [0.8, 0.85, 1] }); }
        fx.flash(b.x, b.y + 3, b.z, [0.85, 0.9, 1], 1400, 50, 0.5);
        for (const d of demons.list) if (d.alive && Math.hypot(d.x - b.x, d.z - b.z) < 11) { const dd = Math.hypot(d.x - b.x, d.z - b.z) || 1; knock(d, (d.x - b.x) / dd, (d.z - b.z) / dd, 18, 10); }
        quake(0.4); hitStop(0.06);
        audio.hit(true);
      }
      if (c.ability === 'gaze' && b.abil <= 0 && dist < 30) {
        b.abil = 7; b.atkT = 1;
        const fx0 = dx / dist, fz0 = dz / dist;
        for (const d of demons.list) {
          if (!d.alive) continue;
          const ex = d.x - b.x, ez = d.z - b.z, el = Math.hypot(ex, ez);
          if (el < 32 && (ex * fx0 + ez * fz0) / (el || 1) > 0.55) { d.stun = d.T.boss ? 1.0 : 2.4; damageDemon(d, (6 + b.power * 0.32) * 0.5, b); }
        }
        fx.flash(b.x + fx0 * 15, b.y + 6, b.z + fz0 * 15, [0.7, 1, 0.8], 1200, 50, 0.6);
        fx.path({ p0: new THREE.Vector3(b.x, b.y + 14, b.z), p1: new THREE.Vector3(b.x + fx0 * 10, b.y + 12, b.z + fz0 * 10), p2: new THREE.Vector3(b.x + fx0 * 22, b.y + 6, b.z + fz0 * 22), p3: new THREE.Vector3(b.x + fx0 * 30, b.y + 2, b.z + fz0 * 30), life: 0.6, s: 1.1, min: 3, c: [0.7, 1, 0.8] });
        audio.hit(true);
      }
      if (c.ability === 'charge' && b.abil <= 0 && dist > 7 && dist < 40) { b.abil = 6; b.charge = 0.8; b.chargeDir = [dx / dist, dz / dist]; b.hitSet = new Set(); }
    } else {
      const dx = b.home.x - b.x, dz = b.home.z - b.z;
      if (Math.hypot(dx, dz) > 3) { mx = dx; mz = dz; spd *= 0.6; }
    }
    if (b.dash > 0) {
      // 달려드는 중: 지나간 자리에 몸빛의 잔상이 남음
      const k = Math.min(dt, b.dash); b.dash -= dt;
      b.x += b.dashV[0] * k; b.z += b.dashV[1] * k; b.move = 1;
      const H = c.size * b.body.scaleK, tc = beastTint(b);
      for (let i = 0; i < 3; i++) fx.spawn({ x: b.x + rand(-0.3, 0.3) * H, y: b.y + H * rand(0.2, 0.6), z: b.z + rand(-0.3, 0.3) * H, s: H * 0.22, min: 4, life: 0.28, c: tc.map((q) => q * 0.3), drag: 1 });
    } else if (b.charge > 0) {
      b.charge -= dt;
      b.x += b.chargeDir[0] * 32 * dt; b.z += b.chargeDir[1] * 32 * dt; b.atkT = 1;
      for (const d of demons.list) if (d.alive && !b.hitSet.has(d) && Math.hypot(d.x - b.x, d.z - b.z) < 5) { b.hitSet.add(d); b.bigHit = true; damageDemon(d, (6 + b.power * 0.32) * 1.2, b); b.bigHit = false; quake(0.25); }
      { const H = c.size * b.body.scaleK, tc = beastTint(b); for (let i = 0; i < 4; i++) fx.spawn({ x: b.x + rand(-0.3, 0.3) * H, y: b.y + H * rand(0.15, 0.6), z: b.z + rand(-0.3, 0.3) * H, s: H * 0.25, min: 4, life: 0.35, c: tc.map((q) => q * 0.3), drag: 1 }); }
      b.move = 1;
    } else {
      const L = Math.hypot(mx, mz);
      if (L > 0.3) { b.x += (mx / L) * spd * dt; b.z += (mz / L) * spd * dt; if (!t || c.ability === 'decoy') b.yaw = Math.atan2(-mz, mx); b.move = 1; } else b.move = 0;
    }
    // 너무 멀리 가지 않게
    const r = Math.hypot(b.x, b.z);
    if (r > 160) { b.x *= 160 / r; b.z *= 160 / r; }
    if (r < 26) { b.x *= 26 / r; b.z *= 26 / r; }
    beastPose(b, dt);
    b.y = terrainH(b.x, b.z);
  }
  duelUpdate(dt);
  // 악귀
  const hare = living.find((b) => b.con.ability === 'decoy' && b.born > b.landAt);
  let danger = 0;
  for (const d of demons.list) {
    if (!d.alive) { d.dead += dt * 0.9; continue; }
    d.spawnT += dt; d.hitFlash = Math.max(0, d.hitFlash - dt); d.atkCd -= dt; d.duelCd = (d.duelCd || 0) - dt;
    if (d.duel) { d.laser = null; d.y = terrainH(d.x, d.z); continue; }
    // 얻어맞아 밀려남·공중에 떴다 떨어짐
    if (d.kbx || d.kbz) {
      d.x += d.kbx * dt; d.z += d.kbz * dt; const k = Math.pow(0.006, dt); d.kbx *= k; d.kbz *= k;
      if (Math.abs(d.kbx) + Math.abs(d.kbz) < 0.3) d.kbx = d.kbz = 0;
      d.y = terrainH(d.x, d.z);
    }
    if (d.type !== 'bat' && (d.vy || d.alt > 0)) {
      d.vy = (d.vy || 0) - 38 * dt; d.alt = Math.max(0, d.alt + d.vy * dt);
      if (d.alt <= 0 && d.vy < 0) { if (d.vy < -8) fx.darkBurst(d.x, d.y + 0.3, d.z, 6, 4, d.size * 0.4, 0.6, null, 0, 0.3); d.vy = 0; }
    }
    if (d.stun > 0) { d.stun -= dt; continue; }
    let spd = d.T.speed * (d.slow > 0 ? 0.5 : 1);
    d.slow = Math.max(0, d.slow - dt);
    const rC = Math.hypot(d.x, d.z);
    danger = Math.max(danger, 1 - clamp((rC - 10) / 110, 0, 1));
    if (d.type === 'bat') {
      // 숲 위를 낮게 날아와(신수가 칠 수 있음) 언덕 가까이서 하늘로 솟아 밝은 별을 삼키고 떠남
      // (전에는 별을 삼킨 뒤 높이를 다시 60으로 눌러 언덕 위 하늘에 영영 떠 있는 버그가 있었음)
      if (!d.ate) {
        const up = rC < 45, want = up ? 60 : 7 + Math.sin(G.t * 1.3 + d.seed) * 2;
        d.alt += (want - d.alt) * Math.min(1, dt * (up ? 0.9 : 1.6));
        if (rC > 30) { d.x -= (d.x / rC) * spd * dt; d.z -= (d.z / rC) * spd * dt; }
        if (up && d.alt > 50) { d.hover = (d.hover || 0) + dt; if (d.hover > 3) { d.ate = true; eatStar(d); } }
      } else {
        d.alt += dt * 30; d.x += (d.x / (rC || 1)) * spd * dt; d.z += (d.z / (rC || 1)) * spd * dt;
        if (d.alt > 120) { d.alive = false; d.dead = 0.5; }
      }
      d.y = terrainH(d.x, d.z);
      d.yaw = Math.atan2(d.z, -d.x);
      continue;
    }
    // 목표: 토끼 미끼 > 가까운 신수 > 언덕 꼭대기
    let tgt = null;
    if (hare && Math.hypot(hare.x - d.x, hare.z - d.z) < 38) tgt = hare;
    else { let bd = 24 + d.size * 0.5; for (const b of living) { if (b.born < b.landAt) continue; const dd = Math.hypot(b.x - d.x, b.z - d.z); if (dd < bd) { bd = dd; tgt = b; } } }
    d.target = tgt;
    // 7차: 보스급 악귀는 제 색 빛을 모았다가 신수 쪽으로 레이저를 쏨
    if (d.T.boss) {
      d.lzCd = (d.lzCd ?? rand(3, 6)) - dt;
      if (d.laser) { laserUpdate(d, dt, living); d.y = terrainH(d.x, d.z); continue; }
      if (d.lzCd <= 0 && d.stun <= 0 && tgt && tgt.con) {
        const dd = Math.hypot(tgt.x - d.x, tgt.z - d.z);
        if (dd < 60) { d.laser = { t: 0, tgt, done: {} }; d.lzCd = rand(7, 10); laserUpdate(d, 0, living); d.y = terrainH(d.x, d.z); continue; }
      }
    }
    let tx = 0, tz = 0;
    if (tgt) {
      tx = tgt.x; tz = tgt.z;
      const dist = Math.hypot(tx - d.x, tz - d.z);
      if (dist < d.T.range + d.size * 0.3 + tgt.body.scaleK * 1.5) {
        spd = 0;
        if (d.atkCd <= 0) {
          d.atkCd = d.T.atkInterval; d.swing = 0;
          // 덮치기: 늑대는 높이 뛰어올라, 기는 그림자는 낮게 몸을 날려 달려들고, 큰 놈은 몸을 앞으로 내던짐 → 닿는 순간 공격
          const ux = (tx - d.x) / (dist || 1), uz = (tz - d.z) / (dist || 1);
          if (!d.T.boss) { const p = d.type === 'wolf' ? 13 : d.type === 'crawler' ? 9 : 5; d.kbx = ux * p; d.kbz = uz * p; if (d.type === 'wolf' || d.type === 'crawler') d.vy = d.type === 'wolf' ? 9 : 5; }
          const t0 = tgt;
          later(d.T.boss ? 0.05 : 0.17, () => {
            if (!d.alive || !t0.alive) return;
            if (!(t0.con.ability === 'decoy' && Math.random() < 0.5)) {
              hurtBeast(t0, d.T.dmg); darkLunge(d, t0);
              if (d.T.boss || d.type === 'wraith') { const k = d.T.boss ? 2.5 : 1.2; t0.x += ux * k; t0.z += uz * k; } // 큰 놈에게 맞으면 신수도 밀려남
            }
          });
        }
      }
    } else { tx = 0; tz = 0; }
    if (spd > 0) {
      const dx = tx - d.x, dz = tz - d.z, L = Math.hypot(dx, dz) || 1;
      // 서로 겹치지 않게 살짝 퍼짐
      const side = Math.sin(d.seed * 7 + G.t * 0.3) * 0.3;
      d.x += ((dx / L) + (-dz / L) * side) * spd * dt; d.z += ((dz / L) + (dx / L) * side) * spd * dt;
      d.yaw = Math.atan2(-dz, dx);
    }
    d.y = terrainH(d.x, d.z);
    // 삼각 결계
    if (tri && tri.every(Boolean) && inTri(d, tri)) { d.slow = 0.3; d.hp -= 9 * dt; if (d.hp <= 0) killDemon(d); }
    // 밤의 군주: 다가오며 하늘의 별을 하나씩 끔
    if (d.type === 'lord') { d.eatT = (d.eatT || 0) + dt; if (d.eatT > 6) { d.eatT = 0; eatStar(d); } }
    if (rC < 6) {
      // 언덕에 닿은 악귀는 언덕의 빛을 깎고 흩어짐
      const cost = { crawler: 2.5, wolf: 2.5, wraith: 12, giant: 45, lord: 100 }[d.type] || 6; // 5차: 떼가 많아진 만큼 잔챙이 하나가 깎는 빛은 줄임
      G.hill = Math.max(0, G.hill - cost); G.hillHit = 1; G.hillLost = (G.hillLost || 0) + cost;
      fx.darkBurst(d.x * 0.5, terrainH(d.x * 0.5, d.z * 0.5) + 1.5, d.z * 0.5, d.T.boss ? 120 : 26, 6 + d.size, d.size * 0.5, 1.2, null, 0, 0.3);
      d.alive = false; d.dead = 0;
      audio.hit(true);
      if (G.hill <= 0) { G.loseBy = d.type; lose(); return; }
    }
  }
  demons.list = demons.list.filter((d) => d.alive || d.dead < 1.2);
  audio.setDanger(danger);
  G.danger = danger;
  // 쓰러진 신수 정리
  for (const b of G.beasts) if (!b.alive && !b.removed && b.dissolveT > 2.2) { b.removed = true; b.body.dispose(); }
  G.beasts = G.beasts.filter((b) => !b.removed);
}
function inTri(d, [a, b, c]) {
  const s = (p, q, r) => (p.x - r.x) * (q.z - r.z) - (q.x - r.x) * (p.z - r.z);
  const d1 = s(d, a, b), d2 = s(d, b, c), d3 = s(d, c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}
function eatStar(d) {
  let best = null;
  for (const id in S) { const s = S[id]; if (available(id) && id !== 'Polaris' && (!best || s.grade < S[best].grade)) best = id; }
  if (!best) return;
  const s = S[best]; s.eaten = true;
  const from = starWorld(best);
  fx.path({ p0: camera.position.clone().addScaledVector(from.sub(camera.position).normalize(), 2600), p1: new THREE.Vector3(d.x, d.y + 300, d.z), p2: new THREE.Vector3(d.x, d.y + 60, d.z), p3: new THREE.Vector3(d.x, d.y + d.alt + 2, d.z), life: 1.4, s: 1, min: 3, c: [1, 0.5, 0.4] });
  edgeFlash(from.normalize(), 'red');
  // 잠시 뒤 다시 떠오름 (더 어둡게)
  setTimeout(() => { if (G.state === 'play' && s.eaten) { s.eaten = false; startRise(best, 6, 1.2); } }, 25000);
}

// ---------- 끝
function lose() {
  if (G.ending) return;
  G.ending = 'lose'; G.endT = 0; G.state = 'end';
  audio.dark();
  for (const id in S) if (id !== 'Polaris') S[id].target = 0;
  for (const b of G.beasts) dismiss(b, false);
  setTimeout(() => showResult(false), 3500);
}
function win() {
  if (G.ending) return;
  G.ending = 'win'; G.endT = 0; G.state = 'end';
  audio.dawn();
  for (const d of demons.list) if (d.alive) { d.alive = false; d.dead = 0; }
  G.beasts.forEach((b, i) => setTimeout(() => { if (b.alive) { b.alive = false; b.dissolveT = 0; b.con.active = null; } }, 2500 + i * 700));
  setTimeout(() => showResult(true), 9500);
}
function showResult(won) {
  writeSave(won);
  const el = $('result');
  el.querySelector('h2').textContent = won ? (G.lordDead ? '완벽한 아침' : '새벽이 왔어요') : '다시, 밤이 온다.';
  const secs = Math.floor(G.t);
  el.querySelector('.stats').innerHTML = `<div><b>${G.maxLight}</b><span>이번 밤 최고 빛</span></div><div><b>${Math.floor(secs / 60)}분 ${secs % 60}초</b><span>버틴 시간</span></div><div><b>${G.kills}</b><span>물리친 악귀</span></div>`;
  drawChart(el.querySelector('canvas'));
  el.classList.add('show');
}
$('again').addEventListener('click', () => location.reload());
// 기록 저장 (이 브라우저에만)
const SAVE_KEY = 'byeol-night-v1';
function loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch { return {}; } }
function writeSave(won) {
  try {
    const sv = loadSave();
    sv.nights = (sv.nights || 0) + 1;
    if (won) sv.dawns = (sv.dawns || 0) + 1;
    sv.bestLight = Math.max(sv.bestLight || 0, G.maxLight);
    sv.chart = [...new Set([...(sv.chart || []), ...G.summoned])];
    localStorage.setItem(SAVE_KEY, JSON.stringify(sv));
  } catch {}
}
{
  const sv = loadSave();
  if (sv.nights) $('record').textContent = `지난 밤 ${sv.nights}번 · 새벽 ${sv.dawns || 0}번 · 최고 빛 ${sv.bestLight || 0} · 이어 본 별자리 ${(sv.chart || []).length}개`;
}
// 나만의 성도: 오늘 밤 이은 별자리
function drawChart(cv) {
  const w = cv.clientWidth || 320, h = cv.clientHeight || 220;
  cv.width = w * PR; cv.height = h * PR;
  const x = cv.getContext('2d'); x.scale(PR, PR);
  x.fillStyle = '#05070f'; x.fillRect(0, 0, w, h);
  const ids = [...G.summoned];
  const pts = (id) => { const s = STARS[id]; const ra = (s.ra / 24) * Math.PI * 2; const r = (90 - s.dec) / 120; return [w / 2 - Math.sin(ra) * r * h * 0.95, h / 2 + Math.cos(ra) * r * h * 0.95 - h * 0.25]; };
  // 배경 별
  for (const id in STARS) { const [px, py] = pts(id); x.fillStyle = 'rgba(200,210,255,0.25)'; x.fillRect(px, py, 1, 1); }
  for (const cid of ids) {
    const c = conById[cid];
    x.strokeStyle = 'rgba(255,214,150,0.75)'; x.lineWidth = 1;
    for (const [a, b] of c.lines) { const A = pts(a), B = pts(b); x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.stroke(); }
    for (const id of c.stars) { const [px, py] = pts(id); const g = S[id].grade; const r = 0.8 + (6 - g) * 0.45; x.fillStyle = '#fff'; x.beginPath(); x.arc(px, py, r, 0, 6.28); x.fill(); }
    const [lx, ly] = pts(c.stars[0]); x.fillStyle = 'rgba(255,230,190,0.85)'; x.font = '11px sans-serif'; x.fillText(c.ko, lx + 6, ly - 6);
  }
  if (!ids.length) { x.fillStyle = 'rgba(255,255,255,0.5)'; x.font = '13px sans-serif'; x.fillText('오늘 밤 이은 별자리가 없어요', 16, 24); }
}

// ---------- 매 프레임
const clock = new THREE.Clock();
const VP = new THREE.Matrix4();
let T = 0;
// 느린 기기에서는 해상도를 조금씩 낮춤
const perf = { acc: 0, n: 0, px: PR, min: Q.high ? 0.75 : 0.6 };
function adaptRes(dt) {
  perf.acc += dt; perf.n++;
  if (perf.acc < 2.5) return;
  const fps = perf.n / perf.acc; perf.acc = 0; perf.n = 0;
  let np = perf.px;
  if (fps < 42 && perf.px > perf.min) np = Math.max(perf.min, perf.px - 0.25);
  else if (fps > 58 && perf.px < PR) np = Math.min(PR, perf.px + 0.25);
  if (np !== perf.px) { perf.px = np; renderer.setPixelRatio(np); composer.setPixelRatio ? composer.setPixelRatio(np) : null; resize(); }
}
function frame() {
  requestAnimationFrame(frame);
  step(clock.getDelta(), true);
}
function step(rawDt, doRender) {
  const dt = G.fixedDt || Math.min(rawDt, 0.05 * G.speed);
  if (G.state === 'play' && !document.hidden) adaptRes(rawDt);
  T += dt;
  // 타격 정지: 큰 한 방이 들어가는 순간 싸움만 아주 잠깐 거의 멈춤 (애니메이션의 멈칫)
  let cdt = dt;
  if (G.hitStop > 0) { G.hitStop -= dt; cdt = dt * 0.1; }
  G.hsCool = (G.hsCool || 0) - dt; G.ultLock = (G.ultLock || 0) - dt;
  G.quake = Math.max(0, (G.quake || 0) - dt * 1.8);
  if (G.timers && G.timers.length) {
    for (const tm of G.timers) tm.t -= cdt;
    const due = G.timers.filter((tm) => tm.t <= 0); G.timers = G.timers.filter((tm) => tm.t > 0);
    for (const tm of due) tm.fn();
  }
  // 시점 복귀 애니메이션
  if (view.tYaw != null) {
    let d = view.tYaw - view.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    view.yaw += d * Math.min(1, dt * 4); view.pitch += (view.tPitch - view.pitch) * Math.min(1, dt * 4);
    if (Math.abs(d) < 0.002) view.tYaw = null;
  }
  applyView();
  const playing = G.state === 'play' && !G.paused;
  if (G.state === 'opening') openingUpdate(dt);
  if (playing) {
    G.t += dt;
    // 웨이브 진행
    omenUpdate(dt);
    const nw = G.wave + 1;
    if (nw < WAVES.length && G.t >= WAVES[nw].at) {
      if (nw === 0) beginWave(0);
      else { G.t = WAVES[nw].at; offerRelic(() => beginWave(nw)); }
    }
    while (G.spawns.length && G.spawns[0].at <= G.t) { const s = G.spawns.shift(); spawnDemon(s.type, s.dir); }
    if (G.t >= DAWN_T || (G.lordDead && G.wave === 5)) win();
    // 유성
    G.nextMeteor -= dt;
    if (G.nextMeteor <= 0 && !G.meteor) { spawnMeteor(); G.nextMeteor = rand(34, 46) * (G.relics.comet ? 0.5 : 1); }
  }
  if (G.state === 'play' || G.state === 'opening') {
    // 별 떠오르기
    if (G.idleRise && !G.paused) {
      G.nextRise -= dt;
      if (G.nextRise <= 0 && G.queue.length) {
        // 지금 지평선 위에 있는 별부터 띄움 (하늘이 돌면서 새로 올라온 별자리도 차례가 옴)
        const k = G.queue.findIndex((q) => starWorld(q, tmpV).y > 0.06 * SKY_R);
        if (k >= 0) { G.nextRise = 0.55; const id = G.queue.splice(k, 1)[0]; startRise(id, rollGrade(id)); } else G.nextRise = 0.5;
      }
    }
  }
  if (G.meteor) {
    const m = G.meteor; m.t += dt;
    m.head.addScaledVector(m.vel, dt * 0.35).normalize();
    m.vel.addScaledVector(m.head, -m.vel.dot(m.head)).normalize();
    m.alpha = clamp(Math.min(m.t * 4, (m.dur - m.t) * 3), 0, 1) * (m.caught ? 0 : 1);
    sky.drawMeteor(m);
    if (m.t > m.dur) { G.meteor = null; sky.drawMeteor(null); }
  }
  if (playing || G.state === 'end') combatUpdate(playing ? cdt : cdt * 0.5);
  // 별 표시
  for (const id in S) {
    const s = S[id];
    let v = s.vis;
    if (s.rise >= 0) {
      s.rise += dt / s.riseDur;
      const k = clamp(s.rise, 0, 1);
      // 희미하게 떠서 밝아지다 멈춤 (멈추는 곳이 등급)
      v = s.target * (1 - Math.pow(1 - k, 3)) * (k < 1 ? 0.85 + 0.15 * Math.sin(k * 30) : 1);
      if (s.rise >= 1) {
        s.rise = -1; v = s.target; audio.star(s.grade === 0 ? 1 : s.grade);
        if (s.grade <= 2) { edgeFlash(starWorld(id).sub(camera.position).normalize(), 'white'); }
      }
    } else {
      const tgt = s.eaten ? 0 : (s.risen ? s.target : 0);
      v += (tgt - v) * Math.min(1, dt * 3);
    }
    if (G.ending === 'win') v *= 1 - clamp(G.endT / 6, 0, 1);
    if (G.ending === 'lose' && id !== 'Polaris') v *= 1 - clamp(G.endT / 2, 0, 1);
    s.vis = v;
    sky.setStarVisual(id, v, s.sleeping ? 1 : 0);
  }
  // 별자리 선: 가이드·펼침·활성
  updateScreen();
  let hov = null;
  if (G.mouse && !drag && (G.state === 'play' || G.state === 'opening')) {
    // 별 가까이에 마우스를 댔을 때만 (선 근처 빈 허공은 아님)
    const id = nearStar(G.mouse.x, G.mouse.y, 34, CONSTELLATIONS.filter(conReady), null, true);
    if (id) hov = (STAR_CONS[id] || []).find(conReady) || null;
  }
  if (LINK.c) hov = LINK.c; else if (LINK.cands && LINK.cands.length) hov = LINK.cands[0];
  hoverCon = hov;
  linkUpdate(dt);
  for (const c of CONSTELLATIONS) {
    const u = c.lineObj.material.uniforms;
    u.uTime.value = T;
    let a = 0;
    if (c.active && c.active.alive) {
      c.reveal = Math.min(1, (c.reveal || 0) + dt * 1.6);
      u.uReveal.value = c.reveal;
      // 8차: 완성 직후엔 또렷하게, 빛이 땅으로 빠져나가면서 서서히 옅어짐 (굵은 막대처럼 번지지 않게 0.8까지만)
      const bn = c.active.born;
      a = bn < 1.3 ? 0.5 : bn < 3 ? 0.5 - 0.36 * (bn - 1.3) / 1.7 : 0.14;
      if (c.flashT != null) {
        c.flashT += dt;
        u.uSweep.value = c.flashT / 0.6 * 1.3 - 0.15;
        u.uFlash.value = c.flashT < 0.6 ? 1 : Math.max(0, 1 - (c.flashT - 0.6) / 0.5);
        if (c.flashT > 1.1) { c.flashT = null; u.uFlash.value = 0; }
      }
      u.uColor.value.setRGB(1, 0.84, 0.55);
    } else {
      u.uReveal.value = 1;
      // 이어 둔 선만 보임 (안 이은 선은 화면 위 점선 안내로만)
      if (c.linked.size || c.linkOn.some((v) => v > 0)) {
        const full = c.linked.size === c.lines.length;
        a = full ? 1.0 : 0.85;
        u.uColor.value.setRGB(full ? 1 : 0.86, full ? 0.86 : 0.9, full ? 0.6 : 1);
      }
    }
    u.uAlpha.value += (a - u.uAlpha.value) * Math.min(1, dt * 8);
  }
  // 라벨
  const lab = $('label');
  if (hoverCon && !hoverCon.active) {
    const info = conInfo(hoverCon);
    const p = G.linkPtr || G.mouse || (LINK.cur && scr[LINK.cur]);
    if (p) {
      lab.textContent = `${hoverCon.ko} · 빛 ${info.sum}` + (hoverCon.linked.size ? `  · 이음 ${hoverCon.linked.size}/${hoverCon.lines.length}` : '') + (info.up < info.need ? `  (별 ${info.up}/${info.need})` : '');
      lab.style.transform = `translate(${p.x + 18}px, ${p.y - 30}px)`;
      lab.classList.toggle('dim', !info.ok);
      lab.classList.add('show');
    }
  } else lab.classList.remove('show');
  // 신수 몸
  camera.updateMatrixWorld(); VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  for (const b of G.beasts) {
    if (b.pin) { b.x = b.pin.x; b.z = b.pin.z; b.y = terrainH(b.x, b.z); b.yaw = b.pin.yaw; b.move = b.pin.move || 0; }
    const formT = b.born - b.landAt;
    if (formT > 0 && !b.landed) {
      b.landed = true;
      fx.burst(b.x, b.y + 1, b.z, 60, [1, 0.9, 0.7], 10, 0.3, 1.2); // 빛이 몸이 되며 한 번 더 퍼짐 (악귀를 날리는 충격파는 착지 순간에)
    }
    b.body.form = clamp(formT / 1.3, 0, 1);
    b.body.dissolve = b.alive ? 0 : clamp(b.dissolveT / 2.2, 0, 1);
    const alpha = b.alive ? clamp(formT * 2, 0, 1) : 1 - clamp(b.dissolveT / 2.2, 0, 1);
    b.body.update(cdt, T, { pos: new THREE.Vector3(b.x, b.y, b.z), air: b.air || 0, tilt: b.tl || 0, spin: b.sp || 0, roll: b.rl || 0, sq: b.sq || 0, yaw: b.yaw, move: b.move, atk: b.atkT, hp: b.hp / b.maxHp, alpha: formT < 0 ? 0 : alpha, hurt: b.hurt, cam: camera.position, vp: VP });
  }
  demons.lights = G.beasts.filter((b) => b.alive && b.born > b.landAt).map((b) => { const H = b.con.size * b.body.scaleK; return { x: b.x, y: b.y + (b.air || 0) + H * 0.45, z: b.z, r: H * 0.7 }; });
  demons.update(cdt, T, camera);
  fx.update(cdt);
  // 삼각 결계 표시
  drawOverlay(dt);
  // 하늘
  if (G.flashIn > 0) { G.flashIn -= dt; if (G.flashIn <= 0) G.flash = 1.6; }
  G.flash = Math.max(0, G.flash - dt * 1.6);
  sky.flash = Math.max(G.flash * 0.9, sky.flash - dt * 0.8);
  if (G.state === 'play') {
    // 밤새 하늘이 빠르게 돌고(16시간 분), 밤이 깊을수록 하늘이 남쪽으로 기울어 남반구 별자리까지 88개가 모두 떠오름 (게임 설정)
    // 8차: 별을 잇는 동안엔 하늘이 멈추고, 다 이은 뒤 조금 빠르게 따라잡음 (잇던 별이 손가락 밑에서 미끄러지지 않게)
    if (G.skyT == null || G.skyT > G.t) G.skyT = G.t;
    if (!linking()) G.skyT = Math.min(G.t, G.skyT + dt * (G.t - G.skyT > 0.05 ? 2.2 : 1));
    const f = clamp(G.skyT / DAWN_T, 0, 1), u = clamp((f - 0.12) / 0.83, 0, 1), sf = u * u * (3 - 2 * u);
    sky.moonT = f; sky.lst = 5.4 + f * 16; sky.lat = 37.5 - 72.5 * sf;
  }
  if (G.ending) {
    G.endT += dt;
    if (G.ending === 'win') { sky.dawn = clamp(G.endT / 9, 0, 1); sky.bgMat.uniforms.uFade.value = 1 - clamp(G.endT / 5, 0, 1); audio.setNature(1 - sky.dawn * 0.6); }
    else { sky.dark = clamp(G.endT / 2.5, 0, 1); sky.bgMat.uniforms.uFade.value = 1 - sky.dark; }
  }
  renderer.getDrawingBufferSize(tmpRes); sky.setLineRes(tmpRes.x, tmpRes.y, 1); sky.lineU && (sky.lineU.uPx.value = PR);
  sky.update(dt, T, camera, PR);
  world.update(dt, T, sky.moonDir, sky.dawn, PR);
  demons.setPx(PR); fx.setPx(PR);
  // 화면 밖 위험
  edgeDanger();
  // 밤 시계 21:00 → 05:00
  {
    const mins = 21 * 60 + Math.floor((G.firstSummon ? clamp(G.t / DAWN_T, 0, 1) : 0) * 480);
    const hh = Math.floor(mins / 60) % 24, mm = mins % 60;
    const txt = `${String(hh).padStart(2, '0')}:${String(mm - (mm % 5)).padStart(2, '0')}`;
    if ($('clock').textContent !== txt) $('clock').textContent = txt;
    $('clock').classList.toggle('show', G.state === 'play' || (G.state === 'opening' && G.ot > 18));
  }
  // 언덕의 빛
  const hillEl = $('hill');
  hillEl.classList.toggle('show', G.state === 'play');
  if (hillEl._v !== G.hill) { hillEl._v = G.hill; hillEl.querySelector('i').style.width = G.hill + '%'; hillEl.querySelector('b').style.width = G.hill + '%'; hillEl.querySelector('span').textContent = Math.ceil(G.hill); }
  const low = G.state === 'play' && G.hill <= 35 && G.hill > 0;
  hillEl.classList.toggle('low', low);
  if (low && !G.paused) { G.beatT = (G.beatT || 0) - dt; if (G.beatT <= 0) { G.beatT = 0.62 + (G.hill / 35) * 0.5; audio.heart(1 - G.hill / 50); } }
  // 악귀가 언덕에 가까워질수록 화면 둘레가 어두워짐
  $('dark').style.opacity = G.state === 'play' ? clamp(((G.danger || 0) - 0.3) / 0.6, 0, 1) * 0.95 : 0;
  G.hillHit = Math.max(0, G.hillHit - dt * 1.5);
  $('hurt').style.opacity = G.hillHit * 0.9 + (G.danger || 0) * 0.07;
  $('compass').firstElementChild && ($('compass').firstElementChild.style.transform = `rotate(${view.yaw}rad)`);
  if (hintT > 0) { hintT -= dt; if (hintT <= 0) hideHint(); }
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').className = ''; }
  if (doRender) composer.render();
}
function edgeDanger() {
  let L = 0, Rr = 0;
  const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
  const fa = Math.atan2(fwd.x, -fwd.z);
  const hf = Math.atan(Math.tan((view.fov * Math.PI) / 360) * camera.aspect);
  for (const d of demons.list) {
    if (!d.alive) continue;
    const r = Math.hypot(d.x, d.z); if (r > 120) continue;
    let a = Math.atan2(d.x, -d.z) - fa; a = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(a) < hf * 0.95) continue;
    const k = (1 - r / 120) * (d.T.boss ? 2 : 1);
    if (a > 0) Rr += k; else L += k;
  }
  $('dl').style.opacity = clamp(L * 0.35, 0, 0.9); $('dr').style.opacity = clamp(Rr * 0.35, 0, 0.9);
}
const cv3 = new THREE.Vector3();
function drawCombat(x, dt) {
  if (G.state !== 'play' && G.state !== 'end') return;
  const W = innerWidth, H = innerHeight, sc = Math.min(1, Math.max(0.75, W / 1100));
  // 맞은 악귀 머리 위 얇은 붉은 체력 막대 (큰 악귀·군주는 늘)
  for (const d of demons.list) {
    if (!d.alive) continue;
    d.barT = Math.max(0, (d.barT || 0) - dt);
    const boss = d.T.boss || d.type === 'wraith';
    if (!boss && d.barT <= 0) continue;
    const p = project(cv3.set(d.x, d.y + d.alt + d.size * (d.T.boss ? 1.15 : 1.35), d.z));
    if (!p.on || p.x < -40 || p.x > W + 40 || p.y < -20 || p.y > H + 20) continue;
    const dist = camera.position.distanceTo(cv3);
    const w = (d.T.boss ? 150 : d.type === 'wraith' ? 46 : 30) * sc * clamp(90 / dist, d.T.boss ? 0.6 : 0.45, 1.3), h = d.T.boss ? 4 : 2.5;
    const a = boss ? 0.9 : Math.min(1, d.barT / 0.4), f = clamp(d.hp / d.maxHp, 0, 1);
    x.globalAlpha = a * (d.T.boss ? 1 : 0.85);
    x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, h + 2);
    d.barLag = Math.max(f, (d.barLag ?? f) - dt * 0.6);
    x.fillStyle = 'rgba(255,190,170,0.55)'; x.fillRect(p.x - w / 2, p.y, w * d.barLag, h);
    x.fillStyle = d.T.boss ? '#e0263a' : '#c81e2e'; x.fillRect(p.x - w / 2, p.y, w * f, h);
    if (d.T.boss) { x.font = `500 ${Math.round(12 * sc)}px system-ui, sans-serif`; x.textAlign = 'center'; x.fillStyle = 'rgba(255,215,205,0.85)'; x.fillText(d.T.ko, p.x, p.y - 7); }
  }
  // 신수 체력: 맞을 때만 머리 위에 금빛 막대 (2.6초 뒤 스르르 사라짐), 궁극기 게이지는 그 아래 가는 줄
  for (const b of G.beasts) {
    if (!b.alive) continue;
    b.barT = Math.max(0, (b.barT || 0) - dt);
    if (b.barT <= 0 && !(b.ult >= 1 && b.ultShow)) continue;
    const bh = bH(b), p = project(cv3.set(b.x, b.y + (b.air || 0) + bh * 1.05 + 3, b.z));
    if (!p.on || p.x < -40 || p.x > W + 40 || p.y < -20 || p.y > H + 20) continue;
    const dist = camera.position.distanceTo(cv3), w = 64 * sc * clamp(90 / dist, 0.55, 1.3), h = 3.5;
    const a = Math.min(1, b.barT / 0.5), f = clamp(b.hp / b.maxHp, 0, 1);
    x.globalAlpha = a;
    x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, h + 2);
    b.barLag = Math.max(f, (b.barLag ?? f) - dt * 0.5);
    x.fillStyle = 'rgba(255,120,90,0.6)'; x.fillRect(p.x - w / 2, p.y, w * b.barLag, h);
    const g = x.createLinearGradient(p.x - w / 2, 0, p.x + w / 2, 0); g.addColorStop(0, f < 0.3 ? '#ff9a5a' : '#ffd877'); g.addColorStop(1, f < 0.3 ? '#ffcf7a' : '#fff3c4');
    x.fillStyle = g; x.fillRect(p.x - w / 2, p.y, w * f, h);
    const u = clamp(b.ult || 0, 0, 1);
    x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(p.x - w / 2 - 1, p.y + h + 2, w + 2, 2.6);
    x.fillStyle = u >= 1 ? `rgba(190,225,255,${0.75 + 0.25 * Math.sin(T * 10)})` : 'rgba(170,205,255,0.85)'; x.fillRect(p.x - w / 2, p.y + h + 2.3, w * u, 2);
    x.font = `500 ${Math.round(11 * sc)}px system-ui, sans-serif`; x.textAlign = 'center'; x.fillStyle = 'rgba(255,240,210,0.85)'; x.fillText(b.con.ko, p.x, p.y - 6);
  }
  x.globalAlpha = 1;
  // 데미지 숫자: 빛 색, 치명타·마무리는 크게 튀어오름
  if (G.nums) {
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const n of G.nums) {
      n.t += dt; const life = n.big ? 1.1 : 0.8; if (n.t > life) continue;
      const p = project(cv3.set(n.x, n.y, n.z)); if (!p.on) continue;
      const k = n.t / life, pop = n.big ? 1 + Math.max(0, 0.6 - n.t * 4) : 1;
      const size = (n.big ? (n.fin && !n.crit ? 19 : 22) : 12) * sc * pop;
      const yy = p.y - (n.big ? 26 : 18) * Math.sqrt(k) * sc, xx = p.x + n.dx * k * sc;
      x.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      x.font = `${n.big ? 700 : 500} ${Math.round(size)}px system-ui, sans-serif`;
      if (n.big) { x.shadowColor = n.crit ? 'rgba(255,200,110,0.95)' : 'rgba(255,235,200,0.9)'; x.shadowBlur = 12; }
      x.lineWidth = n.big ? 3 : 2; x.strokeStyle = 'rgba(10,8,20,0.55)'; x.strokeText(n.v, xx, yy);
      x.fillStyle = n.crit ? '#ffd27a' : n.big ? '#fff3dc' : 'rgba(255,240,215,0.92)'; x.fillText(n.v, xx, yy);
      x.shadowBlur = 0;
      if (n.crit && n.t < 0.5) { x.font = `600 ${Math.round(10 * sc)}px system-ui, sans-serif`; x.fillStyle = 'rgba(255,214,140,0.9)'; x.fillText('치명타', xx, yy - size * 0.85); }
    }
    x.globalAlpha = 1; G.nums = G.nums.filter((n) => n.t < (n.big ? 1.1 : 0.8)); x.textBaseline = 'alphabetic';
  }
  // 화면 밖 악귀 무리: 그쪽 화면 끝에 붉은 화살표와 수
  const fwd = cv3; camera.getWorldDirection(fwd);
  const fa = Math.atan2(fwd.x, -fwd.z), hf = Math.atan(Math.tan((view.fov * Math.PI) / 360) * camera.aspect);
  let nl = 0, nr = 0, cl = 0, cr = 0;
  for (const d of demons.list) {
    if (!d.alive || d.alt > 30) continue;
    const r = Math.hypot(d.x, d.z); if (r > 220) continue;
    let a = Math.atan2(d.x, -d.z) - fa; a = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(a) < hf * 0.92) continue;
    const near = 1 - clamp((r - 10) / 150, 0, 1);
    if (a > 0) { nr++; cr = Math.max(cr, near); } else { nl++; cl = Math.max(cl, near); }
  }
  const arrow = (side, n, near) => {
    if (!n) return;
    const xx = side < 0 ? 22 : W - 22, yy = H * 0.5, pul = 0.75 + 0.25 * Math.sin(T * (4 + near * 6));
    x.globalAlpha = (0.45 + near * 0.55) * pul;
    x.fillStyle = '#ff4a3a'; x.shadowColor = 'rgba(255,60,40,0.8)'; x.shadowBlur = 10;
    x.beginPath(); x.moveTo(xx + side * 8, yy); x.lineTo(xx - side * 5, yy - 10); x.lineTo(xx - side * 5, yy + 10); x.closePath(); x.fill();
    x.shadowBlur = 0; x.font = `600 ${Math.round(12 * sc)}px system-ui, sans-serif`; x.textAlign = 'center'; x.fillStyle = '#ffc2b8';
    x.fillText(n, xx - side * 1, yy + 26);
  };
  arrow(-1, nl, cl); arrow(1, nr, cr); x.globalAlpha = 1;
}
function drawOverlay(dt) {
  const x = octx; x.setTransform(PR, 0, 0, PR, 0, 0);
  x.clearRect(0, 0, innerWidth, innerHeight);
  // 별 잇기 안내: 이을 별자리의 남은 선은 가는 점선, 별 자리는 작은 고리, 다음에 이을 수 있는 별은 숨 쉬는 고리
  const guide = (c, k) => {
    x.lineCap = 'round';
    const busy = LINK.c === c || (LINK.cands && LINK.cands.includes(c));
    x.setLineDash(busy ? [3, 5] : [2, 6]); x.lineWidth = busy ? 1.5 : 1.1; x.strokeStyle = `rgba(215,225,255,${(busy ? 0.55 : 0.34) * k})`;
    c.lines.forEach(([a, b], i) => {
      if (c.linked.has(i)) return;
      const A = scr[a], B = scr[b]; if (!A.on || !B.on) return;
      const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy); if (L < 20) return;
      const ux = dx / L, uy = dy / L;
      x.beginPath(); x.moveTo(A.x + ux * 8, A.y + uy * 8); x.lineTo(B.x - ux * 8, B.y - uy * 8); x.stroke();
    });
    x.setLineDash([]);
    const next = new Set();
    if (LINK.cur && (LINK.c === c || (LINK.cands && LINK.cands.includes(c)))) c.lines.forEach(([a, b], i) => { if (c.linked.has(i)) return; if (a === LINK.cur) next.add(b); if (b === LINK.cur) next.add(a); });
    // 아직 이을 선이 남은 별은 은은한 빛무리로 또렷하게 (이어 가다 남은 별을 놓치지 않게)
    const left = new Set();
    c.lines.forEach(([a, b], i) => { if (!c.linked.has(i) && !autoLine(c, i)) { left.add(a); left.add(b); } });
    for (const id of left) {
      const A = scr[id]; if (!A.on) continue;
      const rr = busy ? 18 : 12, al = (busy ? 0.62 : 0.3) * k * (0.85 + 0.15 * Math.sin(T * 3 + id.length));
      const g = x.createRadialGradient(A.x, A.y, 0, A.x, A.y, rr);
      g.addColorStop(0, `rgba(235,242,255,${al})`); g.addColorStop(0.35, `rgba(200,215,255,${al * 0.45})`); g.addColorStop(1, 'rgba(200,215,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(A.x, A.y, rr, 0, Math.PI * 2); x.fill();
    }
    for (const id of c.stars) {
      const A = scr[id]; if (!A.on) continue;
      const cur = id === LINK.cur && (LINK.c === c || (LINK.cands && LINK.cands.includes(c)));
      const nx = next.has(id), pulse = 0.5 + 0.5 * Math.sin(T * 5);
      const r = cur ? 7 : nx ? 6 + pulse * 2.5 : 4;
      x.strokeStyle = cur ? `rgba(255,236,200,${0.85 * k})` : nx ? `rgba(225,235,255,${(0.4 + 0.4 * pulse) * k})` : `rgba(205,215,240,${(left.has(id) ? (busy ? 0.88 : 0.5) : available(id) ? 0.32 : 0.16) * k})`;
      x.lineWidth = cur ? 1.4 : left.has(id) && busy ? 1.4 : 1;
      x.beginPath(); x.arc(A.x, A.y, r, 0, Math.PI * 2); x.stroke();
    }
  };
  if (G.state === 'play' || G.state === 'opening') {
    const shown = new Set();
    if (LINK.c) shown.add(LINK.c); else if (LINK.cands) LINK.cands.forEach((c) => shown.add(c));
    if (hoverCon && !hoverCon.active) shown.add(hoverCon);
    if (conById.UMi.guide && !G.firstSummon && G.hintShown) shown.add(conById.UMi);
    for (const c of shown) if (!c.active && conReady(c)) guide(c, c === LINK.c || c === conById.UMi ? 1 : 0.8);
  }
  // 별을 하나 이을 때마다 그 별에서 작은 빛이 퍼짐
  if (G.linkPops) {
    for (const p of G.linkPops) { p.t += dt; const a = 1 - p.t / 0.45; if (a <= 0) continue; x.strokeStyle = `rgba(255,236,200,${a * 0.8})`; x.lineWidth = 1.2; x.beginPath(); x.arc(p.x, p.y, 6 + p.t * 40, 0, Math.PI * 2); x.stroke(); }
    G.linkPops = G.linkPops.filter((p) => p.t < 0.45);
  }
  drawCombat(x, dt);
  // 겨울의 대삼각형 결계
  if (G.combos.triangle) {
    const tri = ['Ori', 'CMa', 'CMi'].map((id) => G.beasts.find((b) => b.alive && b.con.id === id));
    if (tri.every(Boolean)) {
      const ps = tri.map((b) => project(new THREE.Vector3(b.x, b.y + 0.5, b.z)));
      if (ps.every((p) => p.on)) {
        x.strokeStyle = `rgba(190,210,255,${0.35 + 0.15 * Math.sin(T * 4)})`; x.lineWidth = 2;
        x.beginPath(); x.moveTo(ps[0].x, ps[0].y); x.lineTo(ps[1].x, ps[1].y); x.lineTo(ps[2].x, ps[2].y); x.closePath(); x.stroke();
        x.fillStyle = 'rgba(150,180,255,0.05)'; x.fill();
      }
    }
  }
}

// 시험용 손잡이 (자동 화면 점검에 씀)
window.__game = {
  G, S, view, sky, demons, skipOpening, conById, summon: (id) => summon(conById[id]),
  riseAll: () => { while (G.queue.length) { const id = G.queue.shift(); startRise(id, rollGrade(id), 0.2); } },
  setGrade: (id, g) => { S[id].grade = g; S[id].target = GRADE_VIS[g]; },
  start: startGame, spawn: (type, az) => spawnDemon(type, az), setT: (t) => { G.t = t; },
  look: (yaw, pitch, fov) => { view.yaw = yaw; view.pitch = pitch; if (fov) view.fov = fov; view.tYaw = null; },
  screen: (id) => scr[id], win, lose, conInfo, CONSTELLATIONS,
};
// 주소 뒤에 ?dev 를 붙이면 화면 점검용 장면을 바로 만듦 (게임 플레이에는 영향 없음)
const DEV = new URLSearchParams(location.search);
G.speed = +(DEV.get('speed') || 1);
if (DEV.has('nometeor')) G.nextMeteor = 1e9;
if (DEV.has('nobloom')) bloom.enabled = false;
if (DEV.has('bloom')) bloom.strength = +DEV.get('bloom');
if (DEV.has('dev')) {
  startGame(); skipOpening();
  window.__game.riseAll();
  const deg = (k, d) => (DEV.has(k) ? (+DEV.get(k) * Math.PI) / 180 : d);
  view.yaw = deg('yaw', 0); view.pitch = deg('pitch', DEFAULT_PITCH); view.fov = +(DEV.get('fov') || 62);
  const g = DEV.has('g') ? +DEV.get('g') : null;
  setTimeout(() => {
    for (const id of (DEV.get('beasts') || '').split(',').filter(Boolean)) {
      const c = conById[id]; if (!c) continue;
      for (const sid of c.stars) { const s = S[sid]; s.risen = true; s.rise = -1; s.vis = 1; if (g != null) { s.grade = g; s.target = GRADE_VIS[g]; } }
      summon(c, false);
    }
    for (const part of (DEV.get('demons') || '').split(',').filter(Boolean)) {
      const [type, n] = part.split(':');
      for (let k = 0; k < (+n || 1); k++) { const a = -view.yaw + rand(-0.35, 0.35), r = rand(+(DEV.get('dmin') || 90), +(DEV.get('dmax') || 160)); demons.spawn(type, Math.sin(a) * r, -Math.cos(a) * r); }
    }
    // 시뮬레이션만 미리 돌려 둠 (그리기 없이)
    if (DEV.has('play')) { G.state = 'play'; G.paused = false; G.t = DEV.has('t') ? +DEV.get('t') : 1; G.wave = Math.max(0, WAVES.filter((w) => w.at <= G.t).length - 1); G.spawns = []; }
    const adv = +(DEV.get('adv') || 0);
    for (let k = 0; k < adv * 20; k++) step(0.05, false);
    if (DEV.has('front')) {
      const D = +(DEV.get('front') || 45), list = G.beasts.filter((b) => b.alive), n = list.length;
      list.forEach((b, i) => {
        const a = -view.yaw + (n > 1 ? (i / (n - 1) - 0.5) * 0.9 : 0), r = D + (i % 2) * 8;
        b.pin = { x: Math.sin(a) * r, z: -Math.cos(a) * r, yaw: +(DEV.get('byaw') || 0) * Math.PI / 180 - view.yaw + Math.PI / 2, move: +(DEV.get('move') || 0) };
        b.landAt = 0; b.born = Math.max(b.born, 4);
      });
    }
    if (DEV.has('step')) G.fixedDt = +DEV.get('step');
    if (DEV.has('relic')) offerRelic(() => {});
    window.__dbg = { pickMove, startDuel, hurtBeast, startUlt, hiddenStar, autoLine, checkDone, conReady, litStar, world, terrainH, demons, G, camera, sky, S, STARS, conById, fx, attackFx, damageDemon, step, summon, view, GRADE_VIS, bloom, LINK, startLink, moveLink, updateScreen, scr, drag: (d) => { drag = d; } };
    if (DEV.has('hidehud')) document.querySelectorAll('#hint,#label,#banner,#clock,#hud,#compass,#hill,#skip,#shards,#titleText,#title,.edge').forEach((e) => (e.style.display = 'none'));
  }, 200);
}
applyView();
updateHud();
frame();
