// 악귀: 빛을 빨아들이는 검은 연기가 형체를 이룸. 붉은 눈만 또렷함.
import * as THREE from 'three';
import { terrainH } from './util.js';

export const DEMON_TYPES = {
  crawler: { ko: '기어 오는 그림자', hp: 19, speed: 4.2, dmg: 5, size: 1.8, n: 110, atkInterval: 1.2, range: 2.6 },
  wolf: { ko: '연기 늑대', hp: 15, speed: 9.5, dmg: 4, size: 2.0, n: 130, atkInterval: 0.8, range: 2.6 },
  wraith: { ko: '덩치 망령', hp: 150, speed: 2.6, dmg: 14, size: 4.2, n: 260, atkInterval: 1.6, range: 3.6 },
  bat: { ko: '별 먹는 박쥐', hp: 16, speed: 11, dmg: 0, size: 1.6, n: 90, atkInterval: 1, range: 2, fly: true },
  giant: { ko: '그믐 거인', hp: 1400, speed: 2.6, dmg: 40, size: 14, n: 900, atkInterval: 2.2, range: 8, boss: true },
  lord: { ko: '밤의 군주', hp: 3600, speed: 3.2, dmg: 60, size: 18, n: 1300, atkInterval: 2.0, range: 10, boss: true },
};

const R = () => Math.random();
function gauss() { return (R() + R() + R() - 1.5) / 1.5; }

// 종마다 연기 입자가 모이는 자리 (앞=x, 위=y). 크기 1 기준
function anchors(type, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    let p, edge = R() < 0.25;
    const k = R();
    switch (type) {
      case 'crawler':
        // 등이 굽은 낮은 몸 + 앞으로 길게 뻗어 땅을 짚는 두 팔과 벌어진 손가락 (늑대와 윤곽이 다르게)
        if (k < 0.55) { const u = gauss(); p = [u * 0.6 - 0.1, 0.16 + Math.abs(gauss()) * 0.22 + Math.max(0, 0.25 - Math.abs(u + 0.15) * 0.4), gauss() * 0.42]; }
        else if (k < 0.85) { const side = R() < 0.5 ? -1 : 1, u = R(); p = [0.2 + u * 0.75, 0.42 * Math.sin((1 - u) * 2.2) * (1 - u * 0.5) + 0.04, side * (0.22 + u * 0.2) + gauss() * 0.03]; edge = u > 0.7; }
        else { const side = R() < 0.5 ? -1 : 1, f = Math.floor(R() * 4) - 1.5, u = R(); p = [0.95 + u * 0.22, 0.03, side * 0.42 + f * 0.07 * (0.5 + u)]; edge = true; }
        break;
      case 'wolf':
        // 등줄기 몸통, 앞으로 내민 머리와 긴 주둥이, 쫑긋한 두 귀, 네 다리, 부푼 꼬리
        if (k < 0.42) p = [gauss() * 0.5, 0.62 + gauss() * 0.11, gauss() * 0.15];
        else if (k < 0.55) p = [0.62 + R() * 0.24, 0.8 + gauss() * 0.06, gauss() * 0.09];
        else if (k < 0.61) { const u = R(); p = [0.85 + u * 0.24, 0.76 - u * 0.06 + gauss() * 0.025, gauss() * 0.04]; }
        else if (k < 0.66) { const side = R() < 0.5 ? -1 : 1, u = R(); p = [0.66 + u * 0.03, 0.9 + u * 0.16, side * (0.07 - u * 0.03)]; edge = true; }
        else if (k < 0.88) { const leg = Math.floor(R() * 4); p = [(leg < 2 ? 0.4 : -0.4) + gauss() * 0.04, R() * 0.55, (leg % 2 ? 0.13 : -0.13)]; }
        else { const u = R(); p = [-0.5 - u * 0.55, 0.62 - u * 0.12 + gauss() * 0.05, gauss() * (0.05 + u * 0.06)]; }
        break;
      case 'wraith': case 'giant': case 'lord': {
        if (k < 0.5) { const y = R(); p = [gauss() * (0.18 + (1 - y) * 0.22), y * 0.78, gauss() * (0.14 + (1 - y) * 0.2)]; }
        else if (k < 0.62) p = [0.04 + gauss() * 0.08, 0.86 + gauss() * 0.06, gauss() * 0.08];
        else if (k < 0.92) { const side = R() < 0.5 ? -1 : 1, u = R(); p = [0.12 + u * 0.38, 0.72 - u * 0.32, side * (0.2 + u * 0.12)]; if (u > 0.85) edge = true; }
        else { p = [gauss() * 0.3, R() * 0.1, gauss() * 0.3]; }
        if (type === 'lord' && R() < 0.05) { const a = R() * 6.28; p = [Math.cos(a) * 0.07, 0.97 + R() * 0.07, Math.sin(a) * 0.07]; edge = true; }
        break;
      }
      case 'bat':
        if (k < 0.3) p = [gauss() * 0.15, gauss() * 0.1, gauss() * 0.1];
        else { const side = R() < 0.5 ? -1 : 1, u = R(); p = [-u * 0.25 + gauss() * 0.05, gauss() * 0.04, side * (0.12 + u * 0.75)]; }
        break;
    }
    out.push({ p, edge, seed: R() });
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
      const flap = d.type === 'bat' ? Math.sin(t * 14 + d.seed) : 0;
      // 근처 신수에게서 받는 빛 (가까울수록, 신수가 클수록)
      let lit = 0;
      for (const L of this.lights) { const dx = d.x - L.x, dy = d.y + d.alt + sz * 0.5 - L.y, dz = d.z - L.z; lit += (L.r * L.r) / (dx * dx + dy * dy + dz * dz + 1); }
      lit = Math.min(1, lit * 0.9) * (d.alive ? 1 : 0.5);
      for (let i = (d.seed | 0) % step; i < an.length && k < this.max; i += step) {
        const a = an[i];
        let lx = a.p[0], ly = a.p[1], lz = a.p[2];
        if (d.type === 'bat') ly += Math.abs(lz) * flap * 0.6;
        if (d.type === 'wolf' && a.p[1] < 0.55 && Math.abs(a.p[0]) > 0.2) lx += Math.sin(t * 9 + (a.p[0] > 0 ? 0 : 3) + (a.p[2] > 0 ? 1.5 : 0)) * 0.12;
        if (d.type === 'crawler') lx += Math.sin(t * 3 + a.seed * 6) * 0.06;
        // 연기가 위로 피어오르다 사라짐
        const life = (t * (0.25 + a.seed * 0.35) + a.seed * 7) % 1;
        const tx = Math.sin(t * 1.9 + a.seed * 30) * 0.08 + Math.sin(t * 0.7 + a.seed * 11) * 0.06;
        const tz = Math.cos(t * 1.6 + a.seed * 21) * 0.08;
        lx += tx; lz += tz; ly += life * (a.edge ? 0.35 : 0.12);
        let wx = lx * sz, wy = ly * sz, wz = lz * sz;
        if (!d.alive) { const s = 1 + d.dead * 2.5; wx *= s; wz *= s; wy = wy * (1 + d.dead) + d.dead * 3 * a.seed * sz; }
        P[k * 3] = d.x + wx * cy + wz * sy;
        P[k * 3 + 1] = d.y + d.alt + wy;
        P[k * 3 + 2] = d.z - wx * sy + wz * cy;
        A[k] = fade * (1 - life * life) * (a.edge ? 0.6 : 0.95) * (d.hitFlash > 0 ? 0.9 : 1);
        // 맞은 자리는 연기 몸 전체가 아니라 조각조각 타들어 감: 잉걸 몇 점이 깜박이며 옮겨 다님
        const burn = d.hitFlash > 0 ? ((a.seed * 13.7 + Math.floor(t * 9) * 0.618) % 1 < (a.edge ? 0.8 : 0.4) ? 1 : 0.1) : 0;
        E[k] = d.alive ? (a.edge ? 0.8 : 0.14) + d.hitFlash * 10 * burn : 0; // 가장자리 연기의 검붉은 기운을 조금 더: 어두운 숲 앞에서도 무리의 윤곽이 읽히게
        Lt[k] = lit * (a.edge ? 0.9 : 0.12);
        S[k] = sz * (0.095 + a.seed * 0.1) * (d.type === 'bat' ? 0.7 : 1) * sk;
        k++;
      }
      // 몸에서 풀려 나와 바람에 흩어지는 연기 꼬리 (형체 경계를 흐림)
      const nw = Math.round(an.length * (d.T.boss ? 0.35 : 0.5));
      for (let i = 0; i < nw && k < this.max; i += step) {
        const a = an[(i * 7) % an.length], sd = (a.seed * 13.7 + i * 0.618) % 1;
        const life = (t * (0.16 + sd * 0.18) + sd * 11) % 1;
        let lx = a.p[0], ly = a.p[1], lz = a.p[2];
        const curl = life * 0.22;
        lx += Math.sin(life * 7 + sd * 20) * curl; lz += Math.cos(life * 6 + sd * 15) * curl;
        ly += life * (0.22 + sd * 0.3) + life * life * 0.18;
        let wx = lx * sz, wy = ly * sz, wz = lz * sz;
        if (!d.alive) { const sc = 1 + d.dead * 2.5; wx *= sc; wz *= sc; wy = wy * (1 + d.dead) + d.dead * 3 * sd * sz; }
        const drift = life * life * sz * 0.9;
        P[k * 3] = d.x + wx * cy + wz * sy + drift * 0.8;
        P[k * 3 + 1] = d.y + d.alt + wy;
        P[k * 3 + 2] = d.z - wx * sy + wz * cy + drift * 0.35;
        A[k] = fade * Math.sin(Math.PI * life) * (0.16 + 0.12 * (1 - sd)) * (d.hitFlash > 0 ? 0.9 : 1);
        E[k] = d.alive ? 0.22 * (1 - life) : 0;
        Lt[k] = lit * 0.8;
        S[k] = sz * (0.08 + 0.2 * life + sd * 0.05) * (d.type === 'bat' ? 0.7 : 1) * sk;
        k++;
      }
      // 눈
      if (ek < EYE_MAX - 2 && fade > 0.02) {
        const ex = d.type === 'wolf' ? 0.86 : d.type === 'crawler' ? 0.55 : d.type === 'bat' ? 0.15 : 0.1;
        const ey = d.type === 'wolf' ? 0.82 : d.type === 'crawler' ? 0.3 : d.type === 'bat' ? 0.05 : 0.88;
        const ez = d.type === 'bat' ? 0.05 : d.type === 'wolf' ? 0.06 : 0.07;
        const blink = Math.sin(t * 0.9 + d.seed) > 0.97 ? 0.1 : 1;
        for (const s of [-1, 1]) {
          const wx = ex * sz, wy = ey * sz, wz = s * ez * sz;
          EP[ek * 3] = d.x + this._rx(wx, wz, d.yaw); EP[ek * 3 + 1] = d.y + d.alt + wy; EP[ek * 3 + 2] = d.z + this._rz(wx, wz, d.yaw);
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
  // 로컬(앞=x) → 세계 회전 (yaw: +x축 기준 반시계)
  _rx(x, z, yaw) { return x * Math.cos(yaw) + z * Math.sin(yaw); }
  _rz(x, z, yaw) { return -x * Math.sin(yaw) + z * Math.cos(yaw); }
  setPx(px) { this.mat.uniforms.uPx.value = px; this.eyeMat.uniforms.uPx.value = px; }
}
