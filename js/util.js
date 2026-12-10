// 공용 수학·노이즈·지형 높이
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// 시드 고정 난수 (지형·풀·바위 배치용)
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 2D 값 노이즈 + fbm
function hash2(x, y) {
  let h = x * 374761393 + y * 668265263;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v) * 2 - 1;
}
export function fbm(x, y, oct = 5) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += amp * noise2(x * f, y * f); f *= 2.03; amp *= 0.5; }
  return s;
}
export function ridge(x, y, oct = 5) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { const n = 1 - Math.abs(noise2(x * f + 17.3 * i, y * f)); s += amp * n * n; f *= 2.1; amp *= 0.5; }
  return s;
}

// 지형: 가운데 언덕(내가 누운 곳), 들판, 먼 산 능선
export const HILL_TOP = 14;
export function terrainH(x, z) {
  const r = Math.hypot(x, z);
  const hill = HILL_TOP * Math.exp(-Math.pow(r / 40, 2.0));
  const top = smooth(0, 6, r);
  const plain = (fbm(x * 0.007 + 3, z * 0.007 - 5, 4) * 7 + fbm(x * 0.04, z * 0.04, 3) * 1.1) * smooth(8, 90, r);
  const knoll = fbm(x * 0.02 + 11, z * 0.02 + 7, 3) * 2.2 * top;
  const mount = smooth(450, 1100, r) * (ridge(x * 0.0022 + 4, z * 0.0022, 5) * 230 - 30);
  return hill + plain + knoll + Math.max(mount, -10);
}

// 천구 좌표(적경 시, 적위 도) → 천구 단위 벡터 (그룹 내부 좌표)
export function eqVec(raH, decD) {
  const a = (raH / 24) * Math.PI * 2, d = (decD * Math.PI) / 180;
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
}

// B-V 색지수 → 은은한 별빛 색 (채도 낮춤)
export function bvColor(bv) {
  bv = clamp(bv, -0.4, 2.0);
  let r, g, b;
  if (bv < 0) { r = 0.78 + 0.2 * (bv + 0.4) / 0.4; g = 0.86 + 0.1 * (bv + 0.4) / 0.4; b = 1.0; }
  else if (bv < 0.6) { r = 1.0; g = 0.97 - 0.05 * bv; b = 1.0 - 0.32 * bv; }
  else { r = 1.0; g = 0.94 - 0.14 * (bv - 0.6); b = 0.8 - 0.28 * (bv - 0.6); }
  const s = 0.75; // 채도 줄이기
  const m = (r + g + b) / 3;
  return [lerp(m, r, s), lerp(m, g, s), lerp(m, b, s)];
}
