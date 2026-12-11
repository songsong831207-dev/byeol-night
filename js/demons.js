// 악귀: 빛을 빨아들이는 검은 연기가 형체를 이룸. 붉은 눈만 또렷함.
import * as THREE from 'three';
import { terrainH } from './util.js';

export const DEMON_TYPES = {
  // 전부 사람 꼴의 악귀. 잔챙이는 떼로 빠르게 달려오고, 센 놈(검귀·거인·군주)은 칼을 씀
  crawler: { ko: '그림자 졸개', hp: 17, speed: 7.2, dmg: 4, size: 2.5, n: 200, atkInterval: 1.0, range: 2.4 },
  wolf: { ko: '질주귀', hp: 13, speed: 11.5, dmg: 3, size: 2.3, n: 180, atkInterval: 0.7, range: 2.4 },
  wraith: { ko: '검귀', hp: 200, speed: 6.5, dmg: 13, size: 6.6, n: 320, atkInterval: 1.3, range: 3.4, sword: true, named: true },
  bat: { ko: '날개 악귀', hp: 16, speed: 11, dmg: 0, size: 2.0, n: 160, atkInterval: 1, range: 2, fly: true },
  giant: { ko: '그믐 거인', hp: 1500, speed: 3.6, dmg: 40, size: 13, n: 900, atkInterval: 2.0, range: 8, boss: true, sword: true, named: true },
  lord: { ko: '밤의 군주', hp: 3800, speed: 4, dmg: 60, size: 16, n: 1300, atkInterval: 1.8, range: 10, boss: true, sword: true, named: true },
};

const R = () => Math.random();
function gauss() { return (R() + R() + R() - 1.5) / 1.5; }

// 사람 꼴 뼈대 (키 1 기준, 앞=x, 위=y, 옆=z). 부위: 0 몸통 1 머리 2 왼팔 3 오른팔 4 왼다리 5 오른다리 6 칼 7·8 날개 9 망토
export const PART = { torso: 0, head: 1, armL: 2, armR: 3, legL: 4, legR: 5, blade: 6, wingL: 7, wingR: 8, cloak: 9 };
const BODY = {
  //        엉덩이 어깨  어깨폭 팔길이 몸폭  몸두께 굵기  기본숙임 칼길이
  crawler: { hip: 0.42, sh: 0.74, shW: 0.2, arm: 0.42, tw: 0.15, td: 0.1, bulk: 1.25, lean: 0.55, blade: 0 },
  wolf: { hip: 0.5, sh: 0.8, shW: 0.15, arm: 0.36, tw: 0.1, td: 0.07, bulk: 0.85, lean: 0.25, blade: 0 },
  wraith: { hip: 0.48, sh: 0.8, shW: 0.17, arm: 0.36, tw: 0.12, td: 0.08, bulk: 1, lean: 0.12, blade: 0.62 },
  bat: { hip: 0.5, sh: 0.78, shW: 0.13, arm: 0.33, tw: 0.09, td: 0.07, bulk: 0.8, lean: 0.2, blade: 0 },
  giant: { hip: 0.46, sh: 0.79, shW: 0.2, arm: 0.38, tw: 0.15, td: 0.1, bulk: 1.3, lean: 0.15, blade: 0.75 },
  lord: { hip: 0.48, sh: 0.8, shW: 0.18, arm: 0.37, tw: 0.13, td: 0.09, bulk: 1.1, lean: 0.05, blade: 0.85 },
};
export function bodyOf(type) { return BODY[type]; }
function anchors(type, n) {
  const B = BODY[type], out = [];
  const W = { torso: 0.3, head: 0.1, arm: 0.2, leg: 0.22, extra: 0.18 };
  for (let i = 0; i < n; i++) {
    let p, part, edge = R() < 0.18;
    const k = R(), side = R() < 0.5 ? -1 : 1;
    if (k < W.torso) { // 몸통: 어깨 쪽이 넓은 상체
      const u = R(); part = 0;
      p = [gauss() * B.td * (0.8 + 0.3 * u), B.hip + u * (B.sh - B.hip + 0.04), gauss() * B.tw * (0.7 + 0.45 * u)];
    } else if (k < W.torso + W.head) { // 머리 (+ 뿔·왕관)
      part = 1; const hr = 0.062 * (type === 'crawler' ? 1.15 : 1);
      p = [0.02 + gauss() * hr * 0.8, B.sh + 0.11 + gauss() * hr * 0.8, gauss() * hr * 0.75];
      if (R() < 0.22 && type !== 'bat') { // 뿔 두 개 (군주는 왕관)
        const u = R(); edge = true;
        if (type === 'lord') { const a = R() * 6.283; p = [Math.cos(a) * 0.06, B.sh + 0.18 + u * 0.07 * (0.5 + 0.5 * Math.abs(Math.sin(a * 3))), Math.sin(a) * 0.06]; }
        else p = [0.01 - u * 0.05, B.sh + 0.16 + u * 0.1, side * (0.04 + u * 0.035)];
      }
    } else if (k < W.torso + W.head + W.arm) { // 팔 (어깨→손), 졸개는 긴 손톱
      part = side < 0 ? 2 : 3; const u = R(), r = 0.032 * B.bulk * (1 - u * 0.3);
      p = [gauss() * r, B.sh - 0.02 - u * B.arm, side * B.shW + gauss() * r];
      if (!B.blade && R() < 0.25) { const f = Math.floor(R() * 3) - 1, v = R(); p = [0.02 + v * 0.08, B.sh - B.arm - 0.02 - v * 0.09, side * B.shW + f * 0.022]; edge = true; }
    } else if (k < W.torso + W.head + W.arm + W.leg) { // 다리 (엉덩이→발)
      part = side < 0 ? 4 : 5; const u = R(), r = 0.04 * B.bulk * (1 - u * 0.35);
      p = [gauss() * r + (u > 0.93 ? (u - 0.93) * 1.2 : 0), B.hip - u * B.hip, side * 0.075 * B.bulk + gauss() * r];
    } else if (B.blade) { // 오른손에 쥔 칼: 손에서 앞으로 (팔 기준), 날은 검붉게 탐
      part = 6; const u = R(), hand = [0, B.sh - B.arm - 0.02];
      if (u < 0.1) p = [hand[0] + gauss() * 0.015, hand[1] + gauss() * 0.02, B.shW + gauss() * 0.04]; // 손잡이·코등이
      else { const L = (u - 0.1) / 0.9 * B.blade, be = -0.55; p = [hand[0] + Math.cos(be) * L + gauss() * 0.006, hand[1] + Math.sin(be) * L + gauss() * 0.012, B.shW + gauss() * 0.006]; edge = R() < 0.6; }
      if (R() < 0.4) { part = 9; const v = R(); p = [-0.06 - v * 0.1, B.sh - v * (B.sh - 0.15), gauss() * B.tw * (1 + v * 0.6)]; edge = v > 0.8; } // 너덜너덜한 망토 자락
    } else if (type === 'bat') { // 등에서 펼친 날개
      part = side < 0 ? 7 : 8; const u = R(), v = R();
      p = [-0.06 - u * 0.08, B.sh + 0.1 - u * 0.22 - v * (0.3 - u * 0.15), side * (0.08 + u * 0.62)]; edge = v > 0.85 || u > 0.9;
    } else if (type === 'crawler') { // 굽은 등에 솟은 가시 연기
      part = 0; const u = R(); p = [-0.05 - R() * 0.06, B.sh - u * 0.25 + 0.05, gauss() * 0.05]; edge = true;
    } else { // 질주귀: 머리 뒤로 흩날리는 갈기
      part = 1; const u = R(); p = [-0.04 - u * 0.2, B.sh + 0.12 - u * 0.08, gauss() * 0.05]; edge = u > 0.5;
    }
    out.push({ p, part, edge, seed: R() });
  }
  return out;
}

const EYE_MAX = 1600;
export class DemonSystem {
  constructor(scene, quality) {
    this.scene = scene;
    this.max = quality.high ? 30000 : 16000;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.max * 3), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(this.max), 1));
    g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(this.max), 1));
    g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(this.max), 1));
    g.setAttribute('aL', new THREE.BufferAttribute(new Float32Array(this.max), 1));
    g.setDrawRange(0, 0);
    this.lights = [];
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uPx: { value: 1 }, uTime: { value: 0 } },
      vertexShader: /* glsl */`
        attribute float aA; attribute float aE; attribute float aS; attribute float aL; uniform float uPx;
        varying float vA; varying float vE; varying float vS; varying float vL;
        void main(){ vA = aA; vE = aE; vS = aS; vL = aL; vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_PointSize = clamp(uPx * 900.0 * aS / -mv.z, 1.5, 90.0 * uPx); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */`
        uniform float uTime; varying float vA; varying float vE; varying float vS; varying float vL;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q);
          float sm = n(q * 2.5 + vS * 40.0 + uTime * 0.4) * 0.6 + n(q * 5.0 - uTime * 0.7) * 0.4;
          float a = exp(-r * r * (2.2 + 2.0 * sm)) * (0.45 + 0.9 * sm * sm) * vA * 1.25; // 테두리 없는 부드러운 연기 덩이
          a *= smoothstep(1.0, 0.75, r); // 점 상자 모서리까지 번지지 않게
          if (a < 0.01) discard;
          // 가장자리 연기엔 꺼져 가는 불씨 같은 검붉은 기운: 어두운 땅 위에서도 형체가 읽히게
          float em = vE * sm * sm;
          vec3 c = mix(vec3(0.002, 0.001, 0.004), vec3(0.07, 0.01, 0.018), clamp(em, 0.0, 1.0));
          float burn = smoothstep(0.45, 1.8, em);
          c += vec3(0.17, 0.19, 0.23) * vL * sm * sm * 1.6 * (1.0 - burn); // 가까운 신수 빛을 받아 연기 가장자리가 희미하게 드러남 (속은 짙게 남음)
          c += vec3(0.62, 0.035, 0.03) * burn * 0.85; // 빛에 맞은 자리는 검붉게 타들어 감 (주황 불꽃처럼 보이지 않게)
          gl_FragColor = vec4(c, clamp(a, 0.0, 0.92));
        }`,
      transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5; // 신수 빛 몸 앞에 선 악귀는 그 빛을 가림
    scene.add(this.points);
    // 붉은 눈
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(EYE_MAX * 3), 3));
    eg.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(EYE_MAX), 1));
    eg.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(EYE_MAX), 1));
    eg.setDrawRange(0, 0);
    this.eyeMat = new THREE.ShaderMaterial({
      uniforms: { uPx: { value: 1 } },
      vertexShader: `attribute float aA; attribute float aS; uniform float uPx; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); float far = smoothstep(60.0, 230.0, -mv.z); vA = aA * (1.0 + far * 0.9); gl_PointSize = clamp(uPx * 300.0 * aS / -mv.z, (4.0 + far * 4.0) * uPx, 44.0 * uPx); gl_Position = projectionMatrix * mv; }`, // 멀리 숲 속 악귀도 붉은 눈 한 쌍은 또렷이 보이게
      fragmentShader: `varying float vA; void main(){ vec2 q = gl_PointCoord*2.0-1.0; float r = length(q); float e = (exp(-r*r*30.0)*2.2 + exp(-r*r*5.0)*0.6) * vA; if (e < 0.01) discard; gl_FragColor = vec4(vec3(1.0, 0.12, 0.05) * e, 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.eyes = new THREE.Points(eg, this.eyeMat);
    this.eyes.frustumCulled = false;
    this.eyes.renderOrder = 6;
    scene.add(this.eyes);
    // 땅에 번지는 어둠: 악귀 아래의 빛을 빨아들인 듯한 검은 웅덩이
    const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
    this.poolA = new THREE.InstancedBufferAttribute(new Float32Array(300), 1);
    pg.setAttribute('aA', this.poolA);
    this.poolMat = new THREE.ShaderMaterial({
      vertexShader: `attribute float aA; varying vec2 vUv; varying float vA; void main(){ vUv = uv; vA = aA; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv; varying float vA; void main(){ float r = length(vUv * 2.0 - 1.0); float a = pow(max(1.0 - r, 0.0), 1.6) * vA; if (a < 0.004) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, a); }`,
      transparent: true, depthWrite: false,
    });
    this.pools = new THREE.InstancedMesh(pg, this.poolMat, 300);
    this.pools.frustumCulled = false; this.pools.count = 0; this.pools.renderOrder = 3;
    scene.add(this.pools);
    this._m4 = new THREE.Matrix4();
    this.list = [];
    this.omens = []; // 큰 무리 앞에 숲 속에서 먼저 뜨는 붉은 눈 {x,y,z,a,s}
    this.anchorCache = {};
    this._q = [0, 0, 0];
  }

  spawn(type, x, z) {
    const T = DEMON_TYPES[type];
    if (!this.anchorCache[type]) this.anchorCache[type] = anchors(type, Math.round(T.n * 2.2));
    const d = {
      type, T, x, z, y: terrainH(x, z), yaw: Math.atan2(z, -x), hp: T.hp, maxHp: T.hp,
      size: T.size * (0.85 + Math.random() * 0.3), alive: true, dead: 0, spawnT: 0, atkCd: Math.random(), stun: 0, slow: 0, hitFlash: 0,
      seed: Math.random() * 100, alt: T.fly ? 2 : 0, flyUp: 0, target: null, id: Math.random(),
    };
    this.list.push(d);
    return d;
  }

  update(dt, t, camera) {
    dt = dt || 0;
    const P = this.points.geometry.attributes.position.array, A = this.points.geometry.attributes.aA.array;
    const E = this.points.geometry.attributes.aE.array, S = this.points.geometry.attributes.aS.array, Lt = this.points.geometry.attributes.aL.array;
    const EP = this.eyes.geometry.attributes.position.array, EA = this.eyes.geometry.attributes.aA.array, ES = this.eyes.geometry.attributes.aS.array;
    let k = 0, ek = 0, need = 0;
    for (const d of this.list) need += this.anchorCache[d.type].length * (d.T.boss ? 1.35 : 1.5);
    const step = Math.max(1, Math.ceil(need / (this.max * 0.98))), sk = Math.sqrt(step);
    for (const d of this.list) {
      const an = this.anchorCache[d.type];
      const cy = Math.cos(d.yaw), sy = Math.sin(d.yaw);
      const sz = d.size * (d.alive ? 0.62 + 0.38 * Math.max(0, d.hp / d.maxHp) : 1); // 빛에 맞을수록 깎여 작아짐
      const grow = Math.min(1, d.spawnT * 0.8);
      const fade = d.alive ? grow : Math.max(0, 1 - d.dead);
      const ps = this._pose(d, dt, t);
      // 근처 신수에게서 받는 빛 (가까울수록, 신수가 클수록)
      let lit = 0;
      for (const L of this.lights) { const dx = d.x - L.x, dy = d.y + d.alt + sz * 0.5 - L.y, dz = d.z - L.z; lit += (L.r * L.r) / (dx * dx + dy * dy + dz * dz + 1); }
      lit = Math.min(1, lit * 0.9) * (d.alive ? 1 : 0.5);
      if (this.debugLit) lit = this.debugLit; // 화면 확인용
      const by = d.y + d.alt + ps.bob * sz;
      for (let i = (d.seed | 0) % step; i < an.length && k < this.max; i += step) {
        const a = an[i];
        const q = this._tf(a, ps, this._q);
        let lx = q[0], ly = q[1], lz = q[2];
        // 연기가 위로 피어오르다 사라짐
        const life = (t * (0.25 + a.seed * 0.35) + a.seed * 7) % 1;
        const jit = a.part === 6 ? 0.004 : a.part === 9 || a.part >= 7 ? 0.03 : 0.014; // 팔다리·칼은 또렷하게, 망토·날개는 너울거림
        const tx = Math.sin(t * 1.9 + a.seed * 30) * jit + Math.sin(t * 0.7 + a.seed * 11) * jit * 0.7;
        const tz = Math.cos(t * 1.6 + a.seed * 21) * jit;
        lx += tx; lz += tz; ly += life * (a.part === 6 ? 0.01 : a.edge ? 0.12 : 0.035);
        let wx = lx * sz, wy = ly * sz, wz = lz * sz;
        if (!d.alive) { const s = 1 + d.dead * 2.5; wx *= s; wz *= s; wy = wy * (1 + d.dead) + d.dead * 3 * a.seed * sz; }
        P[k * 3] = d.x + wx * cy + wz * sy;
        P[k * 3 + 1] = by + wy;
        P[k * 3 + 2] = d.z - wx * sy + wz * cy;
        A[k] = fade * (1 - life * life) * (a.part === 6 ? 0.9 : a.edge ? 0.6 : 0.95) * (d.hitFlash > 0 ? 0.9 : 1);
        // 맞은 자리는 연기 몸 전체가 아니라 조각조각 타들어 감: 잉걸 몇 점이 깜박이며 옮겨 다님
        const burn = d.hitFlash > 0 ? ((a.seed * 13.7 + Math.floor(t * 9) * 0.618) % 1 < (a.edge ? 0.8 : 0.4) ? 1 : 0.1) : 0;
        E[k] = d.alive ? (a.part === 6 ? (a.edge ? 2.2 : 1.1) + ps.swingGlow : a.edge ? 0.8 : 0.14) + d.hitFlash * 10 * burn : 0; // 가장자리 연기의 검붉은 기운을 조금 더: 어두운 숲 앞에서도 무리의 윤곽이 읽히게
        Lt[k] = lit * (a.edge ? 0.9 : 0.12);
        S[k] = sz * (a.part === 6 ? 0.022 + a.seed * 0.014 : a.part === 0 || a.part === 9 || a.part >= 7 ? 0.045 + a.seed * 0.045 : 0.03 + a.seed * 0.028) * sk;
        k++;
      }
      // 몸에서 풀려 나와 바람에 흩어지는 연기 꼬리 (형체 경계를 흐림)
      const nw = Math.round(an.length * (d.T.boss ? 0.16 : 0.1));
      for (let i = 0; i < nw && k < this.max; i += step) {
        const a = an[(i * 7) % an.length], sd = (a.seed * 13.7 + i * 0.618) % 1;
        if (a.part === 6) continue;
        const life = (t * (0.16 + sd * 0.18) + sd * 11) % 1;
        const q = this._tf(a, ps, this._q);
        let lx = q[0], ly = q[1], lz = q[2];
        const curl = life * 0.16;
        lx += Math.sin(life * 7 + sd * 20) * curl; lz += Math.cos(life * 6 + sd * 15) * curl;
        ly += life * (0.14 + sd * 0.2) + life * life * 0.12;
        let wx = lx * sz, wy = ly * sz, wz = lz * sz;
        if (!d.alive) { const sc = 1 + d.dead * 2.5; wx *= sc; wz *= sc; wy = wy * (1 + d.dead) + d.dead * 3 * sd * sz; }
        const drift = life * life * sz * 0.45;
        P[k * 3] = d.x + wx * cy + wz * sy + drift * 0.8;
        P[k * 3 + 1] = by + wy;
        P[k * 3 + 2] = d.z - wx * sy + wz * cy + drift * 0.35;
        A[k] = fade * Math.sin(Math.PI * life) * (0.16 + 0.12 * (1 - sd)) * (d.hitFlash > 0 ? 0.9 : 1);
        E[k] = d.alive ? 0.22 * (1 - life) : 0;
        Lt[k] = lit * 0.8;
        S[k] = sz * (0.04 + 0.12 * life + sd * 0.03) * sk;
        k++;
      }
      // 눈
      if (ek < EYE_MAX - 2 && fade > 0.02) {
        const B = bodyOf(d.type);
        const blink = Math.sin(t * 0.9 + d.seed) > 0.97 ? 0.1 : 1;
        for (const s of [-1, 1]) {
          const q = this._tf({ p: [0.075, B.sh + 0.12, s * 0.026], part: 1 }, ps, this._q);
          const wx = q[0] * sz, wy = q[1] * sz, wz = q[2] * sz;
          EP[ek * 3] = d.x + this._rx(wx, wz, d.yaw); EP[ek * 3 + 1] = by + wy; EP[ek * 3 + 2] = d.z + this._rz(wx, wz, d.yaw);
          EA[ek] = fade * blink * (d.T.boss ? 1.5 : 1); ES[ek] = Math.max(0.5, sz * 0.22);
          ek++;
        }
      }
    }
    // 큰 무리가 오기 전, 숲 속 어둠에서 먼저 깜박이는 눈들
    for (const o of this.omens) {
      if (ek >= EYE_MAX - 2) break;
      const blink = Math.sin(t * 0.8 + o.seed * 9) > 0.93 ? 0.05 : 1;
      const yaw = Math.atan2(o.z, -o.x) + Math.PI * 0.5, dx = Math.cos(yaw) * o.s * 0.35, dz = Math.sin(yaw) * o.s * 0.35;
      for (const s of [-1, 1]) { EP[ek * 3] = o.x + dx * s; EP[ek * 3 + 1] = o.y; EP[ek * 3 + 2] = o.z + dz * s; EA[ek] = o.a * blink; ES[ek] = o.s * 0.25; ek++; }
    }
    let pk = 0;
    for (const d of this.list) {
      if (pk >= 300) break;
      const grow = Math.min(1, d.spawnT * 0.8), fade = d.alive ? grow : Math.max(0, 1 - d.dead);
      if (fade < 0.02) continue;
      const r = d.size * (d.T.boss ? 2.2 : 2.6) * (1 + 0.06 * Math.sin(t * 1.7 + d.seed));
      this._m4.makeScale(r, 1, r).setPosition(d.x, d.y + 0.35, d.z);
      this.pools.setMatrixAt(pk, this._m4);
      this.poolA.array[pk] = fade * (d.alt > 6 ? 0.25 : 0.72);
      pk++;
    }
    this.pools.count = pk;
    this.pools.instanceMatrix.needsUpdate = true; this.poolA.needsUpdate = true;
    const g = this.points.geometry;
    g.setDrawRange(0, k);
    for (const n of ['position', 'aA', 'aE', 'aS', 'aL']) g.attributes[n].needsUpdate = true;
    this.eyes.geometry.setDrawRange(0, ek);
    for (const n of ['position', 'aA', 'aS']) this.eyes.geometry.attributes[n].needsUpdate = true;
    this.mat.uniforms.uTime.value = t;
  }
  // 자세: 달리기(팔다리 엇갈려 흔듦), 칼 휘두르기(머리 위로 들었다 내리벰), 공중에 뜨면 다리 접기, 날개 퍼덕임
  _pose(d, dt, t) {
    const B = BODY[d.type], ps = d.ps || (d.ps = { bob: 0, swingGlow: 0, H: B.hip, S: B.sh });
    if (d.px === undefined) { d.px = d.x; d.pz = d.z; d.ph = d.seed; d.runK = 0; }
    const v = dt > 0 ? Math.hypot(d.x - d.px, d.z - d.pz) / dt : 0; d.px = d.x; d.pz = d.z;
    const vk = Math.min(1.3, v / Math.max(2, d.T.speed));
    d.runK += (Math.min(1, vk) - d.runK) * Math.min(1, dt * 8);
    d.ph += dt * Math.min(30, v) / (d.size * 0.42);
    const run = d.runK, sp = Math.sin(d.ph);
    let legL = sp * 0.8 * run, legR = -legL;
    let lean = B.lean + run * (d.type === 'wolf' ? 0.45 : 0.25);
    let armL = -legL * 0.9 + 0.15, armR = -legR * 0.9 + 0.15;
    if (d.type === 'wolf' && run > 0.5) { armL = -1.1 + sp * 0.2; armR = -1.1 - sp * 0.2; } // 팔을 뒤로 젖히고 내달림
    if (B.blade) armR = 0.55 + legL * 0.3; // 칼은 앞으로 낮게 겨눔
    if (d.type === 'crawler') { armL += 0.35; armR += 0.35; }
    ps.bob = Math.abs(Math.sin(d.ph)) * 0.035 * run;
    // 공격: d.swing 0→0.5초. 0~0.15 들어 올림, 0.15~0.27 내리침, 그 뒤 거둠
    ps.swingGlow = 0;
    if (d.swing !== undefined && d.swing < 0.6) {
      d.swing += dt; const w = d.swing;
      const up = 2.7, down = -0.35;
      const ang = w < 0.15 ? (w / 0.15) * up : w < 0.27 ? up + (down - up) * ((w - 0.15) / 0.12) : down * (1 - Math.min(1, (w - 0.27) / 0.3));
      const k = w < 0.27 ? 1 : 1 - Math.min(1, (w - 0.27) / 0.3);
      armR = armR * (1 - k) + ang * k;
      if (!B.blade) armL = armL * (1 - k) + (ang - 0.3) * k; // 맨손은 두 팔로 할퀴기
      lean += (w > 0.12 && w < 0.4 ? 0.35 : -0.1) * k;
      if (B.blade && w > 0.12 && w < 0.32) ps.swingGlow = 2.5;
    }
    if (d.clash) { armR = 1.5 + Math.sin(t * 40) * 0.05; armL = 1.3; lean = 0.45; legL = 0.5; legR = -0.6; } // 힘겨루기: 칼을 맞대고 버팀
    if (d.alt > 0.5 && d.type !== 'bat') { legL = 0.9; legR = 0.3; } // 공중: 다리 접음
    if (d.hitFlash > 0.15 && !d.T.boss) lean -= 0.3 * d.hitFlash; // 맞으면 몸이 젖혀짐
    if (d.type === 'bat') { lean = 0.9 + 0.2 * Math.sin(t * 2 + d.seed); legL = 0.3; legR = 0.2; armL = 0.6; armR = 0.6; }
    ps.lean = lean; ps.cl = Math.cos(lean); ps.sl = Math.sin(lean);
    ps.caL = Math.cos(armL); ps.saL = Math.sin(armL); ps.caR = Math.cos(armR); ps.saR = Math.sin(armR);
    ps.clL = Math.cos(legL); ps.slL = Math.sin(legL); ps.clR = Math.cos(legR); ps.slR = Math.sin(legR);
    ps.flap = d.type === 'bat' ? Math.sin(t * 13 + d.seed) : 0;
    ps.cloak = 0.15 + run * 0.6;
    ps.H = B.hip; ps.S = B.sh;
    return ps;
  }
  _tf(a, ps, out) {
    let x = a.p[0], y = a.p[1], z = a.p[2];
    const pt = a.part, H = ps.H, S = ps.S;
    if (pt === 2 || pt === 3 || pt === 6) { const c = pt === 2 ? ps.caL : ps.caR, s = pt === 2 ? ps.saL : ps.saR, dy = y - S; const nx = x * c - dy * s; y = S + x * s + dy * c; x = nx; }
    else if (pt === 4 || pt === 5) { const c = pt === 4 ? ps.clL : ps.clR, s = pt === 4 ? ps.slL : ps.slR, dy = y - H; const nx = x * c - dy * s; y = H + x * s + dy * c; x = nx; }
    else if (pt === 7 || pt === 8) y += Math.abs(z) * ps.flap * 0.7;
    else if (pt === 9) x -= (S - y) * ps.cloak * 0.5;
    if (pt !== 4 && pt !== 5) { const dy = y - H; const nx = x * ps.cl + dy * ps.sl; y = H - x * ps.sl + dy * ps.cl; x = nx; }
    out[0] = x; out[1] = y; out[2] = z; return out;
  }
  // 로컬(앞=x) → 세계 회전 (yaw: +x축 기준 반시계)
  _rx(x, z, yaw) { return x * Math.cos(yaw) + z * Math.sin(yaw); }
  _rz(x, z, yaw) { return -x * Math.sin(yaw) + z * Math.cos(yaw); }
  setPx(px) { this.mat.uniforms.uPx.value = px; this.eyeMat.uniforms.uPx.value = px; }
}
