// 땅: 언덕·들판·먼 산 능선(실사, 어둡게), 바람에 흔들리는 풀, 바위, 나무 실루엣, 반딧불, 달빛
import * as THREE from 'three';
import { terrainH, fbm, mulberry, smooth } from './util.js';


// 같은 자리 꼭짓점을 하나로 합쳐 이음새 없는 면으로
function weld(g) {
  const p = g.attributes.position; const map = new Map(); const pos = []; const idx = [];
  for (let i = 0; i < p.count; i++) {
    const key = `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
    let j = map.get(key);
    if (j === undefined) { j = pos.length / 3; map.set(key, j); pos.push(p.getX(i), p.getY(i), p.getZ(i)); }
    idx.push(j);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setIndex(idx);
  return out;
}
function h3(x, y, z) { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }
function n3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let xf = x - xi, yf = y - yi, zf = z - zi;
  xf = xf * xf * (3 - 2 * xf); yf = yf * yf * (3 - 2 * yf); zf = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h3(xi, yi, zi), h3(xi + 1, yi, zi), xf), L(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), xf), yf),
    L(L(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), xf), L(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), xf), yf), zf) * 2 - 1;
}
// 높이 1, 밑동 0의 침엽수 한 그루
function conifer(rnd, tiers, RS = 22) {
  const pos = [], col = [], idx = [];
  const push = (x, y, z, c) => { pos.push(x, y, z); col.push(c[0], c[1], c[2]); return pos.length / 3 - 1; };
  // 줄기
  const bark = [0.09, 0.07, 0.05];
  const b0 = pos.length / 3;
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; push(Math.cos(a) * 0.022, 0, Math.sin(a) * 0.022, bark); push(Math.cos(a) * 0.008, 0.9, Math.sin(a) * 0.008, bark); }
  for (let i = 0; i < 6; i++) { const a = b0 + i * 2, b = b0 + ((i + 1) % 6) * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  // 가지 층
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const y0 = 0.12 + f * 0.8 + (rnd() - 0.5) * 0.02;
    const R = (0.36 * (1 - f) + 0.035) * (0.85 + rnd() * 0.3);
    const droop = R * (0.55 + rnd() * 0.25);
    const top = y0 + R * 0.6;
    const dark = [0.045, 0.07, 0.05], light = [0.075, 0.1, 0.065];
    const c = push(0, top, 0, light);
    const ring = [];
    const off = rnd() * 6.28;
    for (let i = 0; i < RS; i++) {
      const a = off + (i / RS) * 6.283;
      const j = 0.62 + 0.38 * Math.abs(Math.sin(a * (3 + (t % 3)) + t)) + (rnd() - 0.5) * 0.3; // 들쭉날쭉한 가지 끝
      const rr = R * j;
      // 가지 중간(위로 볼록)과 끝(아래로 처짐)
      const m = push(Math.cos(a) * rr * 0.55, top - droop * 0.35, Math.sin(a) * rr * 0.55, light);
      const e = push(Math.cos(a) * rr, top - droop * (0.9 + (rnd() - 0.5) * 0.3), Math.sin(a) * rr, dark);
      const u = push(Math.cos(a) * rr * 0.5, top - droop * 0.75, Math.sin(a) * rr * 0.5, dark);
      ring.push([m, e, u]);
    }
    for (let i = 0; i < RS; i++) {
      const A = ring[i], B = ring[(i + 1) % RS];
      idx.push(c, B[0], A[0], A[0], B[0], A[1], B[0], B[1], A[1], A[1], B[1], A[2], B[1], B[2], A[2]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// 둥근 잎 덩어리 여러 개로 된 활엽수
function broadleaf(rnd) {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.018, 0.035, 0.5, 7, 1, true); trunk.translate(0, 0.25, 0);
  parts.push([trunk, [0.08, 0.065, 0.05]]);
  for (let i = 0; i < 9; i++) {
    const s = 0.14 + rnd() * 0.12;
    const g = weld(new THREE.IcosahedronGeometry(s, 3));
    const p = g.attributes.position; const v = new THREE.Vector3(); const o = rnd() * 50;
    for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); v.multiplyScalar(1 + n3(v.x * 18 + o, v.y * 18, v.z * 18) * 0.25 + n3(v.x * 50, v.y * 50 + o, v.z * 50) * 0.08); p.setXYZ(k, v.x, v.y, v.z); }
    const a = rnd() * 6.28, rr = rnd() * 0.18;
    g.translate(Math.cos(a) * rr, 0.55 + rnd() * 0.35, Math.sin(a) * rr);
    parts.push([g, [0.05 + rnd() * 0.02, 0.075 + rnd() * 0.02, 0.05]]);
  }
  const pos = [], col = [], idx = [];
  for (const [g, c] of parts) {
    const base = pos.length / 3; const gi = g.index ? g : weld(g);
    const p = gi.attributes.position;
    for (let k = 0; k < p.count; k++) { pos.push(p.getX(k), p.getY(k), p.getZ(k)); col.push(...c); }
    const ix = gi.index.array; for (let k = 0; k < ix.length; k++) idx.push(ix[k] + base);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 가문비 가지 한 줄기 그림 (투명 배경 위 바늘잎 다발): 나무를 이 가지 판 수십 장으로 엮어 실루엣이 사진처럼 들쭉날쭉하게
let BRANCH_TEX = null;
function branchTexture() {
  if (BRANCH_TEX) return BRANCH_TEX;
  const W = 256, H = 128, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'); const rnd = mulberry(77);
  const needle = (x, y, a, L, c) => { g.strokeStyle = c; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); };
  const twig = (x0, y0, ang, len, depth) => {
    const steps = Math.round(len / 3);
    let x = x0, y = y0;
    for (let i = 0; i < steps; i++) {
      const k = i / steps;
      x += Math.cos(ang) * 3; y += Math.sin(ang) * 3; ang += (rnd() - 0.5) * 0.12;
      const L = (depth ? 9 : 13) * (1 - k * 0.55) * (0.7 + rnd() * 0.5);
      for (const sd of [-1, 1]) {
        const v = 30 + rnd() * 40;
        g.lineWidth = 1.8 + rnd() * 1.2;
        needle(x, y, ang + sd * (0.85 + rnd() * 0.5), L, `rgba(${v * 0.55 | 0},${v | 0},${v * 0.55 | 0},${0.85 + rnd() * 0.15})`);
        if (rnd() < 0.6) needle(x, y, ang + sd * (0.4 + rnd() * 0.3), L * 0.8, `rgba(${v * 0.6 | 0},${v * 1.1 | 0},${v * 0.6 | 0},0.9)`);
      }
      if (!depth && i > 3 && i % 5 === 0 && k < 0.8) twig(x, y, ang + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.3), len * (0.45 - k * 0.3), 1);
    }
    g.lineWidth = depth ? 1.2 : 2.2; g.strokeStyle = 'rgba(40,30,22,0.9)'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x, y); g.stroke();
  };
  twig(4, H / 2, 0, W - 30, 0);
  // 밉맵을 직접 만들며 알파를 키움: 멀리서 작아져도 바늘잎이 투명해져 사라지지 않게
  const mips = [cv]; let prev = cv;
  while (prev.width > 1 || prev.height > 1) {
    const c2 = document.createElement('canvas'); c2.width = Math.max(1, prev.width >> 1); c2.height = Math.max(1, prev.height >> 1);
    const g2 = c2.getContext('2d'); g2.imageSmoothingEnabled = true; g2.imageSmoothingQuality = 'high'; g2.drawImage(prev, 0, 0, c2.width, c2.height);
    const im = g2.getImageData(0, 0, c2.width, c2.height), d = im.data;
    for (let i = 3; i < d.length; i += 4) d[i] = Math.min(255, d[i] * 1.55);
    g2.putImageData(im, 0, 0); mips.push(c2); prev = c2;
  }
  const t = new THREE.CanvasTexture(cv); t.mipmaps = mips; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  BRANCH_TEX = t; return t;
}
// 가지 판으로 엮은 침엽수 (높이 1). 층마다 가지 여러 장이 줄기에서 비스듬히 처져 뻗음
function coniferCards(rnd, tiers, per) {
  const pos = [], uv = [], col = [], nor = [], idx = [];
  const add = (x, y, z, u, v, c, nx, ny, nz) => { pos.push(x, y, z); uv.push(u, v); col.push(c, c, c); nor.push(nx, ny, nz); return pos.length / 3 - 1; };
  // 속을 채우는 어두운 원뿔 (가지 사이로 하늘이 숭숭 비치지 않게)
  const cs = 8, b0 = pos.length / 3;
  for (let i = 0; i <= cs; i++) { const a = (i / cs) * 6.283, c = Math.cos(a), s = Math.sin(a); add(c * 0.21, 0.1, s * 0.21, 0, 0.5, 0.16, c, 0.3, s); add(0, 0.98, 0, 1, 0.5, 0.16, c, 0.3, s); }
  for (let i = 0; i < cs; i++) { const a = b0 + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const y = 0.1 + f * 0.86 + (rnd() - 0.5) * 0.015;
    const R = (0.34 * Math.pow(1 - f, 0.95) + 0.04) * (0.85 + rnd() * 0.3);
    const n = Math.max(3, Math.round(per * (0.55 + 0.45 * (1 - f))));
    const off = rnd() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * 6.283 + (rnd() - 0.5) * 0.5;
      const L = R * (0.85 + rnd() * 0.35), Wd = L * 0.8;
      const ca = Math.cos(a), sa = Math.sin(a);
      const roll = (rnd() - 0.5) * 1.6; // 판을 가지 축으로 비틀어 여러 방향에서 보이게
      // 옆 방향(판의 폭): 수평 접선을 roll만큼 세움
      const tx = -sa * Math.cos(roll), ty = Math.sin(roll), tz = ca * Math.cos(roll);
      const lift = 0.1 + rnd() * 0.12, droop = 0.35 + rnd() * 0.25;
      const pts = [[0, 0], [0.5, lift * 0.5], [1, -droop * 0.45]]; // 가지 축을 따라 위로 살짝 올랐다 끝이 처짐
      const ring = [];
      pts.forEach(([k, dy], j) => {
        const x = ca * L * k, z = sa * L * k, yy = y + dy * L;
        const w = Wd * (j === 0 ? 0.35 : j === 1 ? 1 : 0.8) * 0.5;
        const c = 0.45 + 0.55 * k;
        const nx = ca * 0.6, ny = 0.75, nz = sa * 0.6;
        ring.push([add(x - tx * w, yy - ty * w, z - tz * w, k, 0, c, nx, ny, nz), add(x + tx * w, yy + ty * w, z + tz * w, k, 1, c, nx, ny, nz)]);
      });
      for (let j = 0; j < 2; j++) { const A = ring[j], B = ring[j + 1]; idx.push(A[0], B[0], A[1], A[1], B[0], B[1]); }
    }
  }
  // 줄기
  const bark = 0.12, s0 = pos.length / 3;
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * 6.283, c = Math.cos(a), s = Math.sin(a); add(c * 0.02, -0.02, s * 0.02, 0, 0, bark, c, 0, s); add(c * 0.008, 0.6, s * 0.008, 0, 0, bark, c, 0, s); }
  for (let i = 0; i < 5; i++) { const a = s0 + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

function smoothEdge(r, a, b) { const t = Math.min(1, Math.max(0, (r - a) / (b - a))); return 0.35 + 0.65 * t * t * (3 - 2 * t); }

export class World {
  constructor(scene, quality) {
    this.scene = scene;
    this.q = quality;
    this.uniforms = { uTime: { value: 0 }, uWind: { value: 1 } };
    this._terrain();
    this._grass();
    this._rocks();
    this._trees();
    this._fireflies();
    this._mist();
    this._lights();
  }

  _terrain() {
    const RINGS = this.q.high ? 300 : 240, SEG = this.q.high ? 640 : 480, RMAX = 2600;
    const pos = [], col = [], idx = [];
    const rings = [0];
    for (let i = 1; i <= RINGS; i++) rings.push(RMAX * Math.pow(i / RINGS, 2.3));
    const cDark = new THREE.Color(0x10140c), cGrass = new THREE.Color(0x1d2614), cDry = new THREE.Color(0x2a2a1c), cRock = new THREE.Color(0x24262a), cFar = new THREE.Color(0x0c1018);
    const tmp = new THREE.Color();
    for (let i = 0; i <= RINGS; i++) {
      const r = rings[i];
      const segs = i === 0 ? 1 : SEG;
      for (let j = 0; j < segs; j++) {
        const a = (j / SEG) * Math.PI * 2;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const y = terrainH(x, z);
        pos.push(x, y, z);
        const e = 0.8;
        const sx = terrainH(x + e, z) - terrainH(x - e, z), sz = terrainH(x, z + e) - terrainH(x, z - e);
        const slope = Math.hypot(sx, sz) / (2 * e);
        const n1 = fbm(x * 0.06, z * 0.06, 3), n2 = fbm(x * 0.4 + 9, z * 0.4, 2);
        tmp.copy(cGrass).lerp(cDark, 0.5 + 0.5 * n1).lerp(cDry, Math.max(0, n2) * 0.5);
        tmp.lerp(cRock, smooth(0.45, 0.9, slope));
        tmp.lerp(cFar, smooth(300, 1200, r));
        col.push(tmp.r, tmp.g, tmp.b);
      }
    }
    // 인덱스
    const ringStart = (i) => (i === 0 ? 0 : 1 + (i - 1) * SEG);
    for (let j = 0; j < SEG; j++) idx.push(0, 1 + ((j + 1) % SEG), 1 + j);
    for (let i = 1; i < RINGS; i++) {
      const a0 = ringStart(i), b0 = ringStart(i + 1);
      for (let j = 0; j < SEG; j++) {
        const j1 = (j + 1) % SEG;
        idx.push(a0 + j, a0 + j1, b0 + j, a0 + j1, b0 + j1, b0 + j);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWp;
        float th(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        float tn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(th(i),th(i+vec2(1,0)),f.x), mix(th(i+vec2(0,1)),th(i+vec2(1,1)),f.x), f.y); }
        // 먼 산의 침식 골짜기 결 (능선형 노이즈)
        float rg(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { float n = 1.0 - abs(tn(p) * 2.0 - 1.0); s += a * n * n; p = p * 2.07 + vec2(3.1, 1.7); a *= 0.5; } return s; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float dd = length(vWp.xz);
          float grain = tn(vWp.xz * 3.1) * 0.5 + tn(vWp.xz * 11.0) * 0.3 + tn(vWp.xz * 0.7) * 0.2;
          diffuseColor.rgb *= mix(1.0, 0.7 + 0.6 * grain, 1.0 - smoothstep(60.0, 300.0, dd));
          float mk = smoothstep(260.0, 700.0, dd);
          vec2 mq = vWp.xz * 0.011;
          float m0 = rg(mq);
          diffuseColor.rgb *= mix(1.0, 0.55 + 0.8 * m0, mk);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          if (mk > 0.001) {
            float me = 0.03;
            float mx = rg(mq + vec2(me, 0.0)), mz = rg(mq + vec2(0.0, me));
            vec3 gw = vec3(-(mx - m0), 0.0, -(mz - m0)) / me * 0.22 * mk;
            normal = normalize(normal + (viewMatrix * vec4(gw, 0.0)).xyz);
          }`)
        .replace('#include <fog_fragment>', `#include <fog_fragment>
          float mist = smoothstep(400.0, 1100.0, dd) * exp(-max(vWp.y + 4.0, 0.0) / 30.0); // 산자락 골짜기에 낮게 깔린 밤안개
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * 1.05, mist * 0.3);
          // 먼 산은 공기에 묻혀 면 음영이 흐려짐: 각진 면 대신 겹겹의 어두운 능선 실루엣처럼
          float farK = smoothstep(450.0, 1300.0, dd);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * (0.42 + 0.3 * mist), farK * 0.6);`);
    };
    this.terrain = new THREE.Mesh(g, m);
    this.terrain.receiveShadow = false;
    this.scene.add(this.terrain);
  }

  _grass() {
    const N = this.q.high ? 110000 : 45000;
    const blade = new THREE.BufferGeometry();
    const SEGS = 4, W = 0.07, Hh = 1;
    const p = [], uv = [], ix = [];
    for (let i = 0; i <= SEGS; i++) {
      const t = i / SEGS, w = W * (1 - t * 0.92);
      p.push(-w, t * Hh, 0, w, t * Hh, 0);
      uv.push(0, t, 1, t);
    }
    for (let i = 0; i < SEGS; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    blade.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    blade.setIndex(ix);
    blade.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0x1f2a16, roughness: 0.85, side: THREE.DoubleSide });
    const U = this.uniforms;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind; varying float vH;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float k = uv.y * uv.y;
          float w = sin(uTime * 1.3 + ip.x * 0.21 + ip.z * 0.17) * 0.6 + sin(uTime * 2.7 + ip.x * 0.9) * 0.25 + sin(uTime*0.4 + ip.z*0.05)*0.5;
          transformed.x += k * (0.18 + 0.22 * w) * uWind;
          transformed.z += k * 0.12 * sin(uTime * 1.9 + ip.z * 0.5) * uWind;
          vH = uv.y;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(0.3, 1.5, vH);');
    };
    const mesh = new THREE.InstancedMesh(blade, mat, N);
    const rnd = mulberry(42);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3();
    const col = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const r = 0.9 + 140 * Math.pow(rnd(), 1.9), a = rnd() * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = terrainH(x, z) - 0.05;
      const h = (0.35 + rnd() * 0.75) * (1 + 0.4 * fbm(x * 0.05, z * 0.05, 2));
      e.set((rnd() - 0.5) * 0.35, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.35);
      q.setFromEuler(e);
      s.set(1 + r * 0.012, h * (1 + r * 0.004), 1);
      m4.compose(v.set(x, y, z), q, s);
      mesh.setMatrixAt(i, m4);
      col.setHSL(0.18 + rnd() * 0.08, 0.25 + rnd() * 0.2, 0.32 + rnd() * 0.25);
      mesh.setColorAt(i, col);
    }
    mesh.frustumCulled = false;
    this.grass = mesh;
    this.scene.add(mesh);
  }

  _rocks() {
    // 이음새 없는 바위: 꼭짓점을 합친 뒤 노이즈로 깎아 매끈하게 음영 (예전엔 면마다 따로 흩어져 세모 조각이 됐음)
    const rnd = mulberry(99);
    const geos = [];
    for (let k = 0; k < 5; k++) {
      const g = weld(new THREE.IcosahedronGeometry(1, this.q.high ? 6 : 5));
      const p = g.attributes.position;
      const v = new THREE.Vector3();
      const sq = 0.55 + rnd() * 0.3, stretch = 0.9 + rnd() * 0.5, o = k * 13.7;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const big = n3(v.x * 1.1 + o, v.y * 1.1, v.z * 1.1) * 0.32;
        const mid = n3(v.x * 3.2 + o, v.y * 3.2 + 5, v.z * 3.2) * 0.1;
        const fine = n3(v.x * 9 + o, v.y * 9, v.z * 9 + 3) * 0.025;
        const cut = Math.max(0, n3(v.x * 2 + 40 + o, v.y * 2, v.z * 2) - 0.15) * 0.35; // 깨진 면
        v.multiplyScalar(1 + big + mid + fine - cut);
        v.x *= stretch; v.y *= sq;
        if (v.y < -0.15) v.y = -0.15 + (v.y + 0.15) * 0.3; // 땅에 박힌 바닥
        p.setXYZ(i, v.x, v.y, v.z);
      }
      g.computeVertexNormals();
      geos.push(g);
    }
    const mat = new THREE.MeshStandardMaterial({ color: 0x3c3c3e, roughness: 0.95 });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp; varying vec3 vWn;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp = position * 1.7 + vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]) * 0.37; vWn = normalize(mat3(instanceMatrix) * normal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vOp; varying vec3 vWn;
        float rh(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float rn(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(rh(i),rh(i+vec3(1,0,0)),f.x), mix(rh(i+vec3(0,1,0)),rh(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(rh(i+vec3(0,0,1)),rh(i+vec3(1,0,1)),f.x), mix(rh(i+vec3(0,1,1)),rh(i+vec3(1,1,1)),f.x),f.y), f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float g1 = rn(vOp * 2.0) * 0.5 + rn(vOp * 6.0) * 0.3 + rn(vOp * 19.0) * 0.2;
          vec3 stone = mix(vec3(0.075, 0.075, 0.08), vec3(0.2, 0.195, 0.185), g1);
          float lich = smoothstep(0.62, 0.72, rn(vOp * 4.5 + 7.0)) * 0.6;
          stone = mix(stone, vec3(0.2, 0.21, 0.16), lich * 0.7);
          float moss = smoothstep(0.45, 0.85, vWn.y) * smoothstep(0.35, 0.6, rn(vOp * 1.3 + 3.0));
          stone = mix(stone, vec3(0.04, 0.06, 0.03), moss * 0.9);
          float crev = smoothstep(0.32, 0.18, rn(vOp * 3.0 + 11.0));
          diffuseColor.rgb = stone * (1.0 - crev * 0.5);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = 0.82 + 0.16 * rn(vOp * 8.0);');
    };
    this.rocks = [];
    const counts = this.q.high ? 60 : 36;
    geos.forEach((g) => {
      const mesh = new THREE.InstancedMesh(g, mat, counts);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
      for (let i = 0; i < counts; i++) {
        const r = 9 + 230 * Math.pow(rnd(), 1.3), a = rnd() * Math.PI * 2;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        // 눈앞(언덕 위)엔 작은 돌만, 큰 바위는 멀리
        const maxS = r < 25 ? 0.7 : r < 60 ? 1.8 : 4;
        const sc = Math.min(maxS, (0.25 + Math.pow(rnd(), 3) * 3.2) * (1 + r * 0.004));
        q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.3, rnd() * 6.28, (rnd() - 0.5) * 0.3));
        s.set(sc * (0.85 + rnd() * 0.4), sc, sc * (0.85 + rnd() * 0.4));
        m4.compose(v.set(x, terrainH(x, z) - sc * 0.3, z), q, s);
        mesh.setMatrixAt(i, m4);
      }
      this.scene.add(mesh);
      this.rocks.push(mesh);
    });
  }

  _trees() {
    // 침엽수: 가지 층이 아래로 처지고 끝이 들쭉날쭉한 실루엣 + 둥근 활엽수
    const rnd = mulberry(5);
    const hi0 = this.q.high;
    const kinds = [coniferCards(mulberry(11), hi0 ? 15 : 11, 7), coniferCards(mulberry(23), hi0 ? 12 : 9, 6), coniferCards(mulberry(37), hi0 ? 18 : 12, 7), broadleaf(mulberry(41))];
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTp;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTp = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vTp; float th(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
        float tv(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(th(i),th(i+vec3(1,0,0)),f.x), mix(th(i+vec3(0,1,0)),th(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(th(i+vec3(0,0,1)),th(i+vec3(1,0,1)),f.x), mix(th(i+vec3(0,1,1)),th(i+vec3(1,1,1)),f.x),f.y), f.z); }
        float needles(vec3 p){ return tv(p * 38.0) * 0.55 + tv(p * 105.0 + 7.0) * 0.45; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          // 잎·바늘 뭉치: 뭉친 곳은 밝고 사이 틈은 깊게 어두움, 줄기 쪽(안쪽)은 그늘
          float nd = needles(vTp);
          float rim = smoothstep(0.02, 0.22, length(vTp.xz) / max(0.08, 1.0 - vTp.y * 0.85));
          diffuseColor.rgb *= (0.35 + 1.0 * nd * nd) * (0.55 + 0.55 * rim) * (0.85 + 0.3 * th(floor(vTp * 3.0)));`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { float ne = 0.006; vec3 gq = vec3(needles(vTp + vec3(ne,0,0)), needles(vTp + vec3(0,ne,0)), needles(vTp + vec3(0,0,ne))) - nd;
            normal = normalize(normal - (viewMatrix * vec4(gq / ne * 0.012, 0.0)).xyz); }`)
        .replace('#include <opaque_fragment>', `
          // 번쩍임에 바로 맞아도 종이처럼 하얗게 타지 않게: 센 빛만 부드럽게 눌러 바늘잎 결과 초록이 남게
          { float L = dot(outgoingLight, vec3(0.3, 0.5, 0.2)); float k = 1.0 / (1.0 + L * 2.2);
            outgoingLight = mix(vec3(L), outgoingLight, 1.0 + 0.8 * (1.0 - k)) * k; outgoingLight = max(outgoingLight, 0.0);
            outgoingLight *= mix(vec3(1.0), vec3(0.78, 1.0, 0.5), smoothstep(0.03, 0.4, L)); } // 센 빛을 받은 바늘잎은 눈 덮인 듯 하얗지 않고 짙은 초록이 살아남
          #include <opaque_fragment>`);
    };
    const cardMat = new THREE.MeshStandardMaterial({ map: branchTexture(), vertexColors: true, alphaTest: 0.38, alphaToCoverage: !!this.q.high, side: THREE.DoubleSide, roughness: 0.95, color: 0x76846e }); // 달빛에 잿빛 판자처럼 뜨지 않게 조금 더 짙게
    cardMat.onBeforeCompile = (sh) => {
      // 안쪽·아래쪽 가지는 그늘, 바깥 끝은 달빛을 받음 (+ 나무마다 색 조금씩 다르게)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vTint;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = fract(sin(dot(vec2(instanceMatrix[3][0], instanceMatrix[3][2]), vec2(12.9898,78.233))) * 43758.5453);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTint;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(vec3(0.85,0.95,0.9), vec3(1.1,1.0,0.85), vTint);')
        .replace('#include <opaque_fragment>', `
          // 번쩍임에 바로 맞아도 종이처럼 하얗게 타지 않게: 센 빛만 부드럽게 눌러 바늘잎 결과 초록이 남게
          { float L = dot(outgoingLight, vec3(0.3, 0.5, 0.2)); float k = 1.0 / (1.0 + L * 2.2);
            outgoingLight = mix(vec3(L), outgoingLight, 1.0 + 0.8 * (1.0 - k)) * k; outgoingLight = max(outgoingLight, 0.0);
            outgoingLight *= mix(vec3(1.0), vec3(0.78, 1.0, 0.5), smoothstep(0.03, 0.4, L)); } // 센 빛을 받은 바늘잎은 눈 덮인 듯 하얗지 않고 짙은 초록이 살아남
          #include <opaque_fragment>`);
    };
    // 가까운 숲은 자세한 나무, 먼 숲은 가지 층을 줄인 나무로 빽빽하게 (빈 공터가 보이지 않게)
    kinds.push(coniferCards(mulberry(51), 13, 5), coniferCards(mulberry(63), 11, 5));
    const hi = this.q.high;
    const NEAR = hi ? 3000 : 1000, FAR = hi ? 7000 : 2400;
    const caps = [NEAR * 0.3, NEAR * 0.3, NEAR * 0.25, NEAR * 0.2, FAR * 0.5, FAR * 0.5].map(Math.round);
    const meshes = kinds.map((g, i) => new THREE.InstancedMesh(g, i === 3 ? mat : cardMat, caps[i]));
    const cnt = kinds.map(() => 0);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3();
    const place = (k, x, z, h, w) => {
      if (cnt[k] >= caps[k]) return false;
      q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.07, rnd() * 6.28, (rnd() - 0.5) * 0.07));
      s.set(h * w, h, h * w);
      m4.compose(pos.set(x, terrainH(x, z) - 0.3, z), q, s);
      meshes[k].setMatrixAt(cnt[k]++, m4);
      return true;
    };
    // 1) 들판의 작은 숲덩이·외딴 나무 (전장은 트이게, 덩어리로 모여 남)
    let guard = 0, n = 0;
    while (n < (hi ? 200 : 90) && guard++ < 60000) {
      const r = 55 + 85 * rnd(), a = rnd() * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const cl = fbm(x * 0.025 + 50, z * 0.025, 3);
      if (cl < 0.28 && rnd() > 0.03) continue;
      const k = rnd() < 0.1 ? 3 : Math.floor(rnd() * 3);
      if (place(k, x, z, (k === 3 ? 5 : 6) + rnd() * 8, 0.8 + rnd() * 0.35)) n++;
    }
    // 2) 숲 가장자리부터 이어지는 빽빽한 숲 (가까운 띠)
    guard = 0;
    while (guard++ < 200000) {
      const r = 148 + 140 * Math.pow(rnd(), 0.8), a = rnd() * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const edge = smoothEdge(r, 148, 185);
      if (rnd() > edge * (0.75 + 0.25 * fbm(x * 0.02, z * 0.02 + 9, 2))) continue;
      const k = rnd() < 0.06 ? 3 : Math.floor(rnd() * 3);
      if (cnt[k] >= caps[k]) { if (cnt.slice(0, 4).every((c, i) => c >= caps[i])) break; continue; }
      place(k, x, z, (k === 3 ? 7 : 9) + rnd() * 11, 0.75 + rnd() * 0.4);
    }
    // 3) 먼 숲: 산자락까지 덮음
    guard = 0;
    while (guard++ < 300000) {
      const r = 280 + 770 * Math.pow(rnd(), 1.1), a = rnd() * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const k = 4 + (rnd() < 0.5 ? 0 : 1);
      if (cnt[4] >= caps[4] && cnt[5] >= caps[5]) break;
      if (cnt[k] >= caps[k]) continue;
      const big = 1 + r * 0.0012;
      place(k, x, z, (10 + rnd() * 12) * big, 0.7 + rnd() * 0.35);
    }
    meshes.forEach((m, i) => { m.count = cnt[i]; this.scene.add(m); });
  }

  _mist() {
    // 숲 가장자리와 들판 낮은 곳에 깔린 밤안개: 땅에 닿는 아랫단은 흐려져 경계가 안 보이고, 천천히 흘러감
    const N = this.q.high ? 140 : 70;
    const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);
    const off = new Float32Array(N * 4), rnd = mulberry(77);
    const mesh = new THREE.InstancedMesh(g, null, N);
    const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const band = rnd() < 0.7, r = band ? 120 + rnd() * 120 : 45 + rnd() * 80, a = rnd() * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, w = band ? 70 + rnd() * 70 : 35 + rnd() * 40, h = w * (0.14 + rnd() * 0.08);
      m4.compose(v.set(x, terrainH(x, z) - h * 0.25, z), q, s.set(w, h, 1)); mesh.setMatrixAt(i, m4);
      off[i * 4] = rnd() * 100; off[i * 4 + 1] = band ? 1 : 0.6; off[i * 4 + 2] = 0.4 + rnd() * 0.6; off[i * 4 + 3] = rnd();
    }
    g.setAttribute('aO', new THREE.InstancedBufferAttribute(off, 4));
    const U = this.uniforms;
    mesh.material = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uCol: { value: new THREE.Color(0.075, 0.1, 0.15) }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 } },
      vertexShader: `attribute vec4 aO; varying vec2 vUv; varying vec4 vO; varying float vD;
        void main(){ vUv = uv; vO = aO; vec3 c = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float sw = length(instanceMatrix[0].xyz), sh = length(instanceMatrix[1].xyz);
          vec3 toC = cameraPosition - c; toC.y = 0.0; vec3 f = normalize(toC); vec3 rt = vec3(f.z, 0.0, -f.x); // 세로로 선 채 카메라를 봄
          vec3 wp = c + rt * position.x * sw + vec3(0.0, position.y * sh, 0.0);
          vec4 mv = viewMatrix * vec4(wp, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uTime; uniform vec3 uCol; varying vec2 vUv; varying vec4 vO; varying float vD;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec2 p = vec2(vUv.x * 3.0 + vO.x + uTime * 0.02 * vO.z, vUv.y * 1.2);
          float m = n(p * 1.7) * 0.6 + n(p * 4.1 + 3.0) * 0.4;
          float a = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.45, vUv.y) * smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
          a *= smoothstep(0.25, 0.75, m) * 0.105 * vO.y * smoothstep(8.0, 40.0, vD); // 코앞에선 안 보이게
          if (a < 0.003) discard;
          gl_FragColor = vec4(uCol * (0.8 + 0.4 * m), a); }`,
      transparent: true, depthWrite: false,
    });
    mesh.frustumCulled = false; mesh.renderOrder = 2;
    this.mist = mesh; this.scene.add(mesh);
  }

  _fireflies() {
    const N = 70;
    const g = new THREE.BufferGeometry();
    this.ff = [];
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const r = 4 + Math.random() * 60, a = Math.random() * 6.28;
      this.ff.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, ph: Math.random() * 10, sp: 0.3 + Math.random() * 0.6 });
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(N), 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uPx: { value: 1 } },
      vertexShader: `attribute float aA; varying float vA; uniform float uPx; void main(){ vA = aA; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = uPx * clamp(60.0 / -mv.z, 1.5, 10.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord*2.0-1.0); float e = exp(-r*r*5.0) * vA; gl_FragColor = vec4(vec3(0.75,0.95,0.35) * e, 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.ffMat = m;
    this.ffPts = new THREE.Points(g, m);
    this.ffPts.frustumCulled = false;
    this.scene.add(this.ffPts);
  }

  _lights() {
    this.hemi = new THREE.HemisphereLight(0x34466e, 0x0a0c08, 0.36); // 달이 없어도 별빛·하늘빛에 들판이 아주 희미하게 보임 (완전한 검정은 오히려 가짜 같음)
    this.scene.add(this.hemi);
    this.moonLight = new THREE.DirectionalLight(0xa9bce6, 0.9);
    this.scene.add(this.moonLight);
    this.scene.add(this.moonLight.target);
    this.scene.fog = new THREE.FogExp2(0x0a1222, 0.00085);
  }

  update(dt, t, moonDir, dawn, px) {
    this.uniforms.uTime.value = t;
    this.moonLight.position.copy(moonDir).multiplyScalar(500);
    this.moonLight.intensity = (0.09 + 0.4 * Math.max(0, Math.min(1, moonDir.y * 4))) * (1 - dawn * 0.3) + dawn * 1.4;
    this.moonLight.color.setRGB(0.66 + dawn * 0.34, 0.74 + dawn * 0.06, 0.9 - dawn * 0.3);
    this.hemi.intensity = 0.36 + dawn * 1.5;
    this.scene.fog.color.setRGB(0.039 + dawn * 0.2, 0.07 + dawn * 0.17, 0.133 + dawn * 0.2);
    // 반딧불
    const P = this.ffPts.geometry.attributes.position.array, A = this.ffPts.geometry.attributes.aA.array;
    this.ff.forEach((f, i) => {
      f.x += Math.sin(t * f.sp + f.ph) * dt * 0.6; f.z += Math.cos(t * f.sp * 0.8 + f.ph * 2) * dt * 0.6;
      const y = terrainH(f.x, f.z) + 0.6 + Math.sin(t * 0.7 + f.ph) * 0.4;
      P[i * 3] = f.x; P[i * 3 + 1] = y; P[i * 3 + 2] = f.z;
      A[i] = Math.max(0, Math.sin(t * 1.4 + f.ph * 3)) ** 6 * 0.5 * (1 - dawn);
    });
    this.ffPts.geometry.attributes.position.needsUpdate = true;
    this.ffPts.geometry.attributes.aA.needsUpdate = true;
    this.ffMat.uniforms.uPx.value = px;
  }
}
