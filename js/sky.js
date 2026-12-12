// 밤하늘: 하늘 돔, 은하수, 별(배경·게임), 별자리 선, 달, 유성
import * as THREE from 'three';
import { eqVec, bvColor, mulberry, clamp } from './util.js';
import { STARS } from './data.js';
import { CATALOG } from './catalog.js';

export const LAT = 37.5; // 한국 위도
export const SKY_R = 4000;
const D2R = Math.PI / 180;



function makeStarMaterial(boost = 1) {
  // 실제 별 사진처럼: 아주 작은 흰 심(포화) + 색이 실린 긴 꼬리 빛번짐(Moffat), 테두리 없이 사라짐.
  // 지평선 가까울수록 대기 때문에 반짝임과 색 번쩍임이 커짐. 아주 밝은 별만 가는 회절 십자.
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uFade: { value: 1 }, uBoost: { value: boost } },
    vertexShader: /* glsl */`
      attribute vec3 aColor; attribute float aBright; attribute float aSeed; attribute float aSleep;
      uniform float uTime, uPx, uFade, uBoost;
      varying vec3 vColor; varying float vI; varying float vSize; varying float vSpike; varying float vTw; varying float vSeed; varying float vSc;
      void main(){
        vec4 wp = modelMatrix * vec4(position,1.0);
        vec3 d = normalize(wp.xyz - cameraPosition);
        float alt = d.y;
        float ext = smoothstep(-0.03, 0.35, alt) * 0.7 + 0.3 * step(0.0, alt);
        float sc = 0.12 + 0.88 * (1.0 - smoothstep(0.0, 0.75, alt));
        float t = uTime;
        float n1 = sin(t * (11.0 + aSeed * 13.0) + aSeed * 40.0) * sin(t * (4.3 + aSeed * 5.0) + aSeed * 13.0);
        float n2 = sin(t * (23.0 + aSeed * 7.0) + aSeed * 71.0);
        float tw = 1.0 + sc * (0.5 * n1 + 0.18 * n2);
        float I = aBright * uBoost * ext * (1.0 - 0.8 * aSleep) * uFade;
        vI = I; vTw = tw; vSeed = aSeed; vSc = sc;
        vSpike = smoothstep(1.05, 1.8, I);
        // 지평선 근처는 붉게(대기 소광), 반짝일 때 색이 살짝 흔들림
        // 별 고유색을 사진처럼 분명하게: 뜨거운 별은 맑은 청백, 차가운 별은 주황 (초록·보라로 새지 않게 정해진 색으로)
        float w = aColor.r - aColor.b;
        vec3 base = mix(vec3(1.0, 0.97, 0.93), vec3(0.5, 0.65, 1.0), smoothstep(0.0, -0.11, w));
        base = mix(base, vec3(1.0, 0.9, 0.72), smoothstep(0.05, 0.2, w));
        base = mix(base, vec3(1.0, 0.66, 0.38), smoothstep(0.2, 0.42, w));
        vec3 c = mix(base, base * vec3(1.12, 0.9, 0.72), (1.0 - smoothstep(0.0, 0.25, alt)) * 0.7);
        c *= 1.0 + sc * 0.11 * vec3(sin(t * 17.0 + aSeed * 9.0), sin(t * 19.0 + aSeed * 5.0 + 2.0), sin(t * 15.0 + aSeed * 3.0 + 4.0));
        vColor = mix(c, vec3(0.72, 0.76, 0.84), aSleep * 0.8);
        float s = uPx * (3.0 + 34.0 * pow(max(I, 0.0), 0.85) + vSpike * 30.0);
        vSize = clamp(s, 2.0, 180.0);
        gl_PointSize = vSize;
        gl_Position = projectionMatrix * viewMatrix * wp;
        if (I < 0.003) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uPx, uTime;
      varying vec3 vColor; varying float vI; varying float vSize; varying float vSpike; varying float vTw; varying float vSeed; varying float vSc;
      void main(){
        vec2 uv = gl_PointCoord * 2.0 - 1.0;
        float r = length(uv);
        float px = r * vSize * 0.5 / uPx;              // 중심에서 (기준 해상도) 픽셀 거리
        float I = max(vI, 0.0);
        // 심: 1~2픽셀의 포화된 점 (밝을수록 조금 넓게 번짐)
        float cw = 0.55 + 0.9 * sqrt(min(I, 3.0));
        float core = exp(-px * px / (cw * cw));
        // 빛번짐: Moffat 꼬리 (가운데는 밝고 바깥으로 길게, 원판 테두리 없이)
        float aM = 1.3 + 1.4 * sqrt(min(I, 3.0));
        float moff = pow(1.0 + (px * px) / (aM * aM), -1.55);
        // 넓고 아주 옅은 대기 산란 (밝은 별만)
        float scat = exp(-r * 2.6) * smoothstep(0.5, 2.0, I) * 0.07;
        float sp = 0.0;
        if (vSpike > 0.0) {
          float w = 0.6;
          float h = exp(-abs(uv.y) * vSize * 0.5 / w) * pow(max(1.0 - abs(uv.x), 0.0), 2.2);
          float v = exp(-abs(uv.x) * vSize * 0.5 / w) * pow(max(1.0 - abs(uv.y), 0.0), 2.2);
          sp = (h + v * 0.85) * vSpike * 0.22 * (0.8 + 0.4 * vTw);
        }
        float tw = vTw;
        vec3 white = mix(vec3(1.0, 0.98, 0.95), vColor, 0.35);
        vec3 col = white * core * min(I * 1.6 + 0.12, 2.6) * tw
                 + vColor * 1.15 * moff * I * 0.55 * (0.85 + 0.15 * tw)
                 + vColor * (scat + sp);
        if (r > 1.0) discard;
        float fade = 1.0 - r * r; col *= fade * fade;   // 점 상자 가장자리에서 0으로 (모서리는 버려서 네모 번짐이 안 생기게)
        if (max(col.r, max(col.g, col.b)) < 0.002) discard;
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.lst = 5.4; // 지방항성시 (시)
    this.lat = LAT; // 밤이 깊을수록 하늘이 남쪽으로 기울어 남반구 별자리까지 떠오름 (게임 설정)
    this.celestial = new THREE.Group();
    this.celestial.matrixAutoUpdate = false;
    scene.add(this.celestial);
    this.dawn = 0; this.flash = 0; this.dark = 0;
    this.moonT = 0;
    this._buildDome();
    this._buildBackground();
    this._buildGameStars();
    this._buildMoon();
    this._buildMeteorTrail();
    this.update(0, 0);
  }

  // 천구 → 세계 좌표 행렬 (북=-z, 동=+x, 위=+y)
  basis(lstH) {
    const phi = this.lat * D2R;
    const pole = new THREE.Vector3(0, Math.sin(phi), -Math.cos(phi));
    const m0 = new THREE.Vector3(0, Math.cos(phi), Math.sin(phi));
    const w = new THREE.Vector3(-1, 0, 0);
    const L = (lstH / 24) * Math.PI * 2;
    const c1 = m0.clone().multiplyScalar(Math.cos(L)).add(w.clone().multiplyScalar(Math.sin(L)));
    const c2 = m0.clone().multiplyScalar(Math.sin(L)).add(w.clone().multiplyScalar(-Math.cos(L)));
    return new THREE.Matrix4().makeBasis(c1, c2, pole);
  }
  eqToWorld(raH, decD, out = new THREE.Vector3()) {
    const v = eqVec(raH, decD);
    return out.set(v[0], v[1], v[2]).applyMatrix4(this.rot);
  }

  _buildDome() {
    const geo = new THREE.SphereGeometry(SKY_R * 1.2, 64, 32);
    this.domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: {
        uGalPole: { value: new THREE.Vector3() }, uGalCenter: { value: new THREE.Vector3() },
        uMoon: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Vector3(1, -0.3, 0) },
        uDawn: { value: 0 }, uFlash: { value: 0 }, uDark: { value: 0 }, uTime: { value: 0 }, uMoonLit: { value: 1 },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
      fragmentShader: /* glsl */`
        uniform vec3 uGalPole, uGalCenter, uMoon, uSun; uniform float uDawn, uFlash, uDark, uTime, uMoonLit;
        varying vec3 vDir;
        float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float n3(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(h3(i+vec3(0,0,0)),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y), f.z); }
        float fbm(vec3 p){ float s=0.0, a=0.5; for(int i=0;i<6;i++){ s+=a*n3(p); p*=2.02; a*=0.5; } return s; }
        void main(){
          vec3 d = normalize(vDir);
          float h = d.y;
          float hp = clamp(h, 0.0, 1.0);
          vec3 zen = vec3(0.0035, 0.0055, 0.016);
          vec3 hor = vec3(0.022, 0.036, 0.075);
          vec3 c = mix(hor, zen, pow(hp, 0.42));
          c += vec3(0.010, 0.020, 0.016) * exp(-hp * 16.0);              // 대기광
          // 은하수: 별구름(겹친 노이즈) + 가운데를 가르는 먼지띠 + 은하 중심 쪽이 더 밝고 따뜻함
          float b = dot(d, uGalPole);
          float cen = dot(d, uGalCenter);
          vec3 wq = d * 3.0 + vec3(fbm(d * 2.0 + 1.7), fbm(d * 2.0 - 4.1), fbm(d * 2.0 + 8.3)) * 0.9;
          float cloud = fbm(wq * 2.2);
          float grain = fbm(d * 24.0) * 0.7 + fbm(d * 55.0) * 0.3; // 잘게 부서진 먼지 결은 줄이고 부드러운 별빛 구름으로
          float width = 0.11 + 0.07 * fbm(d * 1.5 + 2.0) + 0.06 * smoothstep(0.2, 1.0, cen);
          float band = exp(-b * b / (width * width));
          float core = exp(-b * b / (width * width * 0.25));
          float db = (b + 0.012 * sin(cen * 9.0)) / (width * 0.35);
          float dust = smoothstep(0.42, 0.7, fbm(wq * 3.5 + 11.0)) * exp(-db * db);
          float mw = band * (0.18 + 1.0 * cloud * cloud) + core * 0.35 * cloud;
          mw *= (0.75 + 0.35 * grain) * (0.6 + 0.4 * pow(cen * 0.5 + 0.5, 3.0));
          mw *= 1.0 - 0.45 * dust;
          mw *= smoothstep(-0.02, 0.3, h);
          vec3 mwC = mix(vec3(0.66, 0.74, 0.98), vec3(0.9, 0.86, 0.82), smoothstep(0.4, 0.98, cen)); // 베이지 먼지색 대신 푸른 기 도는 희미한 빛
          c += mwC * 0.06 * mw * (1.0 - uDawn) * (1.0 - uDark * 0.8); // 별보다 한참 뒤의 배경 빛: 별을 덮거나 번져 보이지 않게 낮춤
          // 대기광(초록빛 띠)과 먼 도시 불빛, 지평선 아지랑이
          float ag = (h - 0.13) / 0.09;
          c += vec3(0.004, 0.011, 0.006) * exp(-ag * ag) * (1.0 - uDawn);
          vec2 dxz = normalize(d.xz + 1e-5);
          c += vec3(0.035, 0.022, 0.012) * exp(-max(h, 0.0) * 9.0) * (0.25 + 0.75 * pow(max(dot(dxz, normalize(vec2(0.7, 0.7))), 0.0), 3.0)) * (1.0 - uDawn);
          c += vec3(0.012, 0.016, 0.026) * exp(-abs(h) * 22.0);
          // 달빛 번짐
          float m = max(dot(d, uMoon), 0.0);
          c += (vec3(0.18, 0.22, 0.32) * pow(m, 90.0) + vec3(0.028, 0.038, 0.065) * pow(m, 7.0)) * uMoonLit * step(-0.05, uMoon.y);
          // 새벽
          float e = max(dot(d, normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0);
          float hb = exp(-max(h, 0.0) * 5.5);
          vec3 dawnC = mix(vec3(0.05, 0.1, 0.22), vec3(0.95, 0.42, 0.18), hb * pow(e, 3.0));
          dawnC += vec3(1.0, 0.72, 0.38) * pow(e, 40.0) * hb * 1.6;
          c = mix(c, dawnC + vec3(0.05, 0.11, 0.24) * pow(hp, 0.6), uDawn * (0.35 + 0.65 * hb));
          // 번쩍임: 하늘 전체가 회색으로 뜨지 않게, 지평선 쪽이 잠깐 푸르게 밝아졌다 금방 가라앉음
          c += vec3(0.03, 0.045, 0.085) * uFlash * (0.35 + 0.65 * hb);
          c *= 1.0 - uDark * 0.65;
          if (h < 0.0) c *= 0.6;
          c += (h3(vec3(gl_FragCoord.xy, uTime)) - 0.5) / 255.0;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.dome = new THREE.Mesh(geo, this.domeMat);
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    this.scene.add(this.dome);
  }

  _buildBackground() {
    const rnd = mulberry(7);
    const pos = [], col = [], bri = [], seed = [], sleep = [];
    const add = (v, mag, bv, factor) => {
      pos.push(v[0] * SKY_R, v[1] * SKY_R, v[2] * SKY_R);
      const c = bvColor(bv); col.push(...c);
      bri.push(Math.pow(2.512, (2.0 - mag)) * factor * 0.55);
      seed.push(rnd()); sleep.push(0);
    };
    // 실제 맨눈 별 (6등급까지, 게임 별과 겹치는 별은 뺌)
    const game = Object.values(STARS).map((s) => eqVec(s.ra, s.dec));
    const gp = eqVec(12.857, 27.13), gc = eqVec(17.76, -28.94);
    for (let i = 0; i < CATALOG.length; i += 4) {
      const v = eqVec(CATALOG[i], CATALOG[i + 1]);
      if (game.some((g) => g[0] * v[0] + g[1] * v[1] + g[2] * v[2] > 0.999998)) continue;
      add(v, CATALOG[i + 2], CATALOG[i + 3], 0.95);
    }
    // 맨눈 한계 바로 아래 아주 흐린 별 (은하수 쪽에 몰림) — 하늘의 깊이감
    let n = 0;
    while (n < 9000) {
      let v;
      if (rnd() < 0.6) {
        const u = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1];
        const dp = u[0] * gp[0] + u[1] * gp[1] + u[2] * gp[2];
        const lat = (rnd() + rnd() + rnd() - 1.5) * 0.22;
        v = [u[0] - gp[0] * dp + gp[0] * lat, u[1] - gp[1] * dp + gp[1] * lat, u[2] - gp[2] * dp + gp[2] * lat];
      } else {
        const z = rnd() * 2 - 1, t = rnd() * Math.PI * 2, rr = Math.sqrt(1 - z * z);
        v = [rr * Math.cos(t), rr * Math.sin(t), z];
      }
      const L = Math.hypot(...v); v = v.map((x) => x / L);
      const mag = 6.1 + rnd() * 1.4;
      const bv = rnd() < 0.7 ? rnd() * 0.9 - 0.1 : 0.9 + rnd() * 0.8;
      add(v, mag, bv, 0.8 + 0.25 * (v[0] * gc[0] + v[1] * gc[1] + v[2] * gc[2]));
      n++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aBright', new THREE.Float32BufferAttribute(bri, 1));
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    g.setAttribute('aSleep', new THREE.Float32BufferAttribute(sleep, 1));
    this.bgMat = makeStarMaterial(1);
    this.bgMat.uniforms.uFade.value = 0;
    this.bg = new THREE.Points(g, this.bgMat);
    this.bg.frustumCulled = false;
    this.celestial.add(this.bg);
  }

  _buildGameStars() {
    const ids = Object.keys(STARS);
    this.starIds = ids;
    this.starIndex = {};
    const n = ids.length;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const bri = new Float32Array(n), seed = new Float32Array(n), sl = new Float32Array(n);
    ids.forEach((id, i) => {
      const s = STARS[id];
      const v = eqVec(s.ra, s.dec);
      pos.set([v[0] * SKY_R * 0.999, v[1] * SKY_R * 0.999, v[2] * SKY_R * 0.999], i * 3);
      col.set(bvColor(s.bv), i * 3);
      seed[i] = Math.random();
      this.starIndex[id] = i;
      s.local = new THREE.Vector3(v[0], v[1], v[2]).multiplyScalar(SKY_R * 0.999);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aBright', new THREE.BufferAttribute(bri, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    g.setAttribute('aSleep', new THREE.BufferAttribute(sl, 1));
    this.gsMat = makeStarMaterial(1);
    this.gs = new THREE.Points(g, this.gsMat);
    this.gs.frustumCulled = false;
    this.gs.renderOrder = 2;
    this.celestial.add(this.gs);
  }
  setStarVisual(id, bright, sleep) {
    const i = this.starIndex[id];
    const g = this.gs.geometry;
    g.attributes.aBright.array[i] = bright;
    g.attributes.aSleep.array[i] = sleep;
    g.attributes.aBright.needsUpdate = true;
    g.attributes.aSleep.needsUpdate = true;
  }

  // 별자리 선 (펼침 진행도와 밝기 조절)
  makeConstellationLines(con) {
    // 화면에서 일정한 굵기의 부드러운 빛 띠. 별 근처는 비워 두고(별 앞에서 끊김), 가운데로 갈수록 은은함.
    if (!this.lineU) this.lineU = { uRes: { value: new THREE.Vector2(1280, 720) }, uPx: { value: 1 } };
    const pos = [], other = [], seg = [], end = [], side = [], idx = [];
    con.lines.forEach(([a, b], i) => {
      const A = STARS[a].local, B = STARS[b].local, k = i * 4;
      for (const [P, Q, e] of [[A, B, 0], [B, A, 1]]) for (const sd of [-1, 1]) {
        pos.push(P.x, P.y, P.z); other.push(Q.x, Q.y, Q.z); seg.push(i); end.push(e); side.push(sd);
      }
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aOther', new THREE.Float32BufferAttribute(other, 3));
    g.setAttribute('aSeg', new THREE.Float32BufferAttribute(seg, 1));
    g.setAttribute('aEnd', new THREE.Float32BufferAttribute(end, 1));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
    // 선마다 이어진 정도(0~1)와 어느 쪽 별에서 이어졌는지: 플레이어가 별을 하나씩 이을 때 그 선만 자라남
    g.setAttribute('aOn', new THREE.Float32BufferAttribute(new Float32Array(con.lines.length * 4), 1));
    g.setAttribute('aRev', new THREE.Float32BufferAttribute(new Float32Array(con.lines.length * 4), 1));
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      uniforms: { uReveal: { value: 1 }, uN: { value: con.lines.length }, uAlpha: { value: 0 }, uSweep: { value: -1 }, uFlash: { value: 0 }, uColor: { value: new THREE.Color(1, 0.85, 0.55) }, uTime: { value: 0 }, uRes: this.lineU.uRes, uPx: this.lineU.uPx },
      vertexShader: /* glsl */`
        attribute vec3 aOther; attribute float aSeg; attribute float aEnd; attribute float aSide; attribute float aOn; attribute float aRev;
        uniform float uReveal, uN, uPx; uniform vec2 uRes;
        varying float vF; varying float vT; varying float vS; varying float vLen;
        void main(){
          float f = clamp(uReveal * uN - aSeg, 0.0, 1.0) * aOn; vF = f;
          float isEnd = aRev > 0.5 ? 1.0 - aEnd : aEnd;      // 거꾸로 이었으면 반대쪽 별에서 자라남
          vec3 A = isEnd > 0.5 ? aOther : position;          // 선의 시작
          vec3 B = isEnd > 0.5 ? position : aOther;          // 선의 끝
          vec3 Bf = mix(A, B, f);
          vec3 me = isEnd > 0.5 ? Bf : A, ot = isEnd > 0.5 ? A : Bf;
          vec4 c0 = projectionMatrix * modelViewMatrix * vec4(me, 1.0);
          vec4 c1 = projectionMatrix * modelViewMatrix * vec4(ot, 1.0);
          if (c0.w <= 0.0 || c1.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec2 s0 = c0.xy / c0.w * uRes * 0.5, s1 = c1.xy / c1.w * uRes * 0.5;
          vec2 dir = (isEnd > 0.5 ? s0 - s1 : s1 - s0); float L = length(dir);   // 항상 시작→끝 방향 (띠가 꼬이지 않게)
          dir = L > 0.001 ? dir / L : vec2(1.0, 0.0);
          vec2 nrm = vec2(-dir.y, dir.x);
          float w = 5.5 * uPx;                                  // 띠 반폭 (픽셀): 가는 빛줄기 + 둘레 번짐
          vec2 sp = s0 + nrm * aSide * w;
          vLen = L; vT = isEnd; vS = aSide;
          gl_Position = vec4(sp / (uRes * 0.5) * c0.w, c0.z, c0.w);
        }`,
      fragmentShader: /* glsl */`
        uniform float uAlpha, uTime, uPx, uSweep, uFlash; uniform vec3 uColor;
        varying float vF; varying float vT; varying float vS; varying float vLen;
        void main(){
          if (vF <= 0.0) discard;
          // 가로 단면: 가는 심 + 옅은 번짐
          float x = abs(vS);
          float prof = exp(-x * x * 110.0) * 0.95 + exp(-x * x * 12.0) * 0.14 + exp(-x * x * 2.5) * 0.04; // 8차: 더 가는 심 (굵은 막대처럼 번지지 않게) // 실처럼 가는 빛의 심 + 은은한 번짐
          prof *= smoothstep(1.0, 0.75, x);
          // 별 근처는 비워 둠 (화면에서 약 9픽셀), 끝으로 갈수록 서서히 나타남
          float px = vT * vLen, rem = (1.0 - vT) * vLen;
          float gap = 6.0 * uPx;
          float ends = smoothstep(gap, gap + 5.0 * uPx, px) * smoothstep(gap, gap + 5.0 * uPx, rem);
          // 아주 느리게 흐르는 빛
          float flow = 0.78 + 0.22 * sin(vT * 6.2832 * 1.5 - uTime * 1.6);
          // 선을 따라 흘러가는 작은 빛 알갱이 (별과 별 사이로 빛이 오가는 느낌)
          float bead = pow(0.5 + 0.5 * sin(px / (11.0 * uPx) - uTime * 2.4), 24.0) * exp(-x * x * 18.0) * 1.4;
          // 8차: 별자리가 완성되는 순간 선마다 빛 한 줄기가 이은 방향으로 달려감 (별자리가 불이 켜지듯 나타남)
          float sw = exp(-pow((vT - uSweep) * 4.5, 2.0)) * uFlash;
          float lit = (prof + exp(-x * x * 16.0) * 0.5) * sw * 1.5 + prof * uFlash * 0.25;
          gl_FragColor = vec4((uColor * uAlpha * (prof * flow + bead) * 0.9 + mix(uColor, vec3(1.0), 0.6) * lit) * ends, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const lines = new THREE.Mesh(g, m);
    lines.frustumCulled = false;
    lines.renderOrder = 1;
    this.celestial.add(lines);
    return lines;
  }
  // 선 하나의 이어진 정도 (on 0~1, rev: 두 번째 별에서 이어 왔으면 true)
  setSeg(lines, i, on, rev) {
    const g = lines.geometry, A = g.attributes.aOn, R = g.attributes.aRev;
    for (let k = 0; k < 4; k++) { A.array[i * 4 + k] = on; R.array[i * 4 + k] = rev ? 1 : 0; }
    A.needsUpdate = true; R.needsUpdate = true;
  }
  setAllSegs(lines, on) { const A = lines.geometry.attributes.aOn; A.array.fill(on); A.needsUpdate = true; }
  setLineRes(w, h, px) { if (this.lineU) { this.lineU.uRes.value.set(w * px, h * px); this.lineU.uPx.value = px; } }

  _buildMoon() {
    const geo = new THREE.PlaneGeometry(1, 1);
    this.moonMat = new THREE.ShaderMaterial({
      uniforms: { uPhase: { value: new THREE.Vector3(0.7, 0.2, 0.68).normalize() }, uFade: { value: 1 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: /* glsl */`
        uniform vec3 uPhase; uniform float uFade; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          vec3 col = vec3(0.0); float a = 0.0;
          float glow = exp(-r * 2.2) * 0.55 + exp(-r * 7.0) * 0.5;
          if (r < 0.34) {
            vec2 q = p / 0.34;
            vec3 nrm = vec3(q, sqrt(max(1.0 - dot(q, q), 0.0)));
            float lit = clamp(dot(nrm, uPhase) * 1.4 + 0.1, 0.0, 1.0);
            float mar = n(q * 3.0 + 4.0) * 0.6 + n(q * 7.0) * 0.3 + n(q * 19.0) * 0.1;
            float tone = 0.62 + 0.38 * smoothstep(0.42, 0.62, mar);
            float limb = 0.75 + 0.25 * nrm.z;
            col = vec3(1.0, 0.97, 0.9) * tone * limb * lit * 2.2 + vec3(0.02, 0.025, 0.035);
            a = 1.0;
            glow *= 0.0;
          }
          col += vec3(0.55, 0.62, 0.8) * glow * 0.35;
          gl_FragColor = vec4(col * uFade, max(a, glow) * uFade);
        }`,
      transparent: true, depthWrite: false,
    });
    this.moon = new THREE.Mesh(geo, this.moonMat);
    this.moon.scale.setScalar(SKY_R * 0.075);
    this.moon.renderOrder = 0;
    this.moon.frustumCulled = false;
    this.scene.add(this.moon);
    this.moonDir = new THREE.Vector3();
  }

  _buildMeteorTrail() {
    const N = 48;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('aBright', new THREE.BufferAttribute(new Float32Array(N), 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(N).fill(0.5), 1));
    g.setAttribute('aSleep', new THREE.BufferAttribute(new Float32Array(N), 1));
    this.metMat = makeStarMaterial(1);
    this.meteorPts = new THREE.Points(g, this.metMat);
    this.meteorPts.frustumCulled = false;
    this.meteorPts.renderOrder = 3;
    this.scene.add(this.meteorPts);
    this.meteorN = N;
  }
  // 유성 표시: head(세계 방향), dir(이동 방향), 진행 t, red 여부
  drawMeteor(m) {
    const g = this.meteorPts.geometry;
    const P = g.attributes.position.array, C = g.attributes.aColor.array, B = g.attributes.aBright.array;
    const N = this.meteorN;
    if (!m) { B.fill(0); g.attributes.aBright.needsUpdate = true; return; }
    const head = m.head, R = SKY_R * 0.8;
    for (let i = 0; i < N; i++) {
      const k = i / (N - 1);
      const p = head.clone().addScaledVector(m.vel, -k * m.len).normalize().multiplyScalar(R);
      P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z;
      const c = m.red ? [1.0, 0.45 - k * 0.2, 0.3] : [0.85 + 0.15 * (1 - k), 0.92, 1.0];
      C[i * 3] = c[0]; C[i * 3 + 1] = c[1]; C[i * 3 + 2] = c[2];
      B[i] = (i === 0 ? 1.6 : 0.55 * Math.pow(1 - k, 1.6)) * m.alpha;
    }
    g.attributes.position.needsUpdate = true; g.attributes.aColor.needsUpdate = true; g.attributes.aBright.needsUpdate = true;
  }

  update(dt, t, camera, px) {
    this.rot = this.basis(this.lst);
    this.celestial.matrix.copy(this.rot);
    this.celestial.matrixWorldNeedsUpdate = true;
    if (camera) {
      this.dome.position.copy(camera.position);
      this.celestial.matrix.copy(new THREE.Matrix4().makeTranslation(camera.position.x, camera.position.y, camera.position.z).multiply(this.rot));
    }
    const u = this.domeMat.uniforms;
    u.uGalPole.value.copy(this.eqToWorld(12.857, 27.13));
    u.uGalCenter.value.copy(this.eqToWorld(17.76, -28.94));
    // 달: 동남쪽에서 떠서 서쪽으로 기울며 시간을 알려 줌
    const az = (125 + this.moonT * 130) * D2R, alt = (44 - Math.pow(this.moonT - 0.25, 2) * 50 - this.moonT * 18) * D2R;
    this.moonDir.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
    u.uMoon.value.copy(this.moonDir);
    u.uDawn.value = this.dawn; u.uFlash.value = this.flash; u.uDark.value = this.dark; u.uTime.value = t;
    const sunAz = 112 * D2R;
    u.uSun.value.set(Math.sin(sunAz), -0.2 + this.dawn * 0.2, -Math.cos(sunAz));
    if (camera) {
      this.moon.position.copy(camera.position).addScaledVector(this.moonDir, SKY_R * 0.9);
      this.moon.quaternion.copy(camera.quaternion);
    }
    for (const m of [this.bgMat, this.gsMat, this.metMat]) { m.uniforms.uTime.value = t; m.uniforms.uPx.value = px || 1; }
    this.moonMat.uniforms.uFade.value = 1 - this.dawn * 0.6;
  }
}
