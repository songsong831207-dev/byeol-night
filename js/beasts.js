// 신수의 몸: 종마다 따로 만든 관절 뼈대 + 빛 입자로 채운 반투명한 몸 + 몸속에 박힌 별(등급대로 빛남)
// 프로토타입은 코드로 깎은 몸. 무료 3D 모델·Meshy 모델이 들어오면 Rig만 바꾸면 됨.
import * as THREE from 'three';
import { clamp } from './util.js';
import { STARS } from './data.js';

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const LK = +(new URLSearchParams(location.search).get('lk') || 18);
const tmpM = new THREE.Matrix4();
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpU = new THREE.Vector3(), tmpW = new THREE.Vector3(), UP = V(0, 1, 0);

// 2D 관절 회전 (앞=x, 위=y). 각도 0 = 아래로 뻗음
function limb(out, from, len, ang) { return out.set(from.x + Math.sin(ang) * len, from.y - Math.cos(ang) * len, from.z); }

// ---------- 몸 정의: pose(anim) → 마디 목록 [a, b, r0, r1, 밝기가중치]
function quadruped(p) {
  return (A) => {
    const S = [];
    const ph = A.phase, mv = A.move, atk = A.atk, br = 1 + Math.sin(A.t * 1.6) * 0.025;
    const bob = Math.abs(Math.sin(ph)) * 0.025 * mv + (p.hop ? Math.max(0, Math.sin(ph)) * 0.18 * mv : 0);
    const lunge = atk * p.lunge;
    const hip = V(p.hip[0] + lunge, p.hip[1] + bob, 0), sh = V(p.sh[0] + lunge, p.sh[1] + bob + (p.stomp ? atk * 0.12 : 0), 0);
    // 엉덩이 → 잘록한 허리 → 넓은 가슴 (통나무 같은 몸통 대신)
    const waist = hip.clone().lerp(sh, 0.45); waist.y += 0.02;
    const rw = Math.min(p.torso[0], p.torso[1]) * (p.belly > 0.05 ? 0.92 : 0.8) * br;
    S.push([hip, waist, p.torso[0] * br, rw, 1], [waist, sh, rw, p.torso[1] * br, 1]);
    if ((p.belly || 0) > 0.05) { const mid = hip.clone().lerp(sh, 0.5); mid.y -= p.belly; S.push([hip.clone().lerp(sh, 0.2), mid, p.torso[0] * 0.85 * br, p.torso[1] * 0.9 * br, 0.6]); }
    const headDip = atk * (p.headDip || 0.1);
    // 깊은 가슴 (어깨 아래로 내려온 흉곽)
    S.push([V(sh.x - 0.1, sh.y - 0.02, 0), V(sh.x + 0.04, sh.y - p.torso[1] * 0.35, 0), p.torso[1] * 0.92 * br, p.torso[1] * 0.7 * br, 0.8]);
    const neckTop = V(sh.x + p.neck[0], sh.y + p.neck[1] - headDip, 0);
    S.push([sh, neckTop, p.neckR[0], p.neckR[1], 0.9]);
    const snout = V(neckTop.x + p.head[0], neckTop.y + p.head[1] - headDip * 0.5, 0);
    // 머리뼈(둥근 정수리) + 주둥이
    S.push([neckTop, neckTop.clone().lerp(snout, 0.3), p.headR[0] * 1.08, p.headR[0] * 0.95, 1.2]);
    S.push([neckTop.clone().lerp(snout, 0.25), snout, p.headR[0] * 0.8, p.headR[1], 1.2]);
    for (const e of p.ears || []) S.push([V(neckTop.x + e[0], neckTop.y + e[1], e[2]), V(neckTop.x + e[3], neckTop.y + e[4], e[5]), e[6], e[7], 0.8]);
    for (const h of p.horns || []) {
      const b = V(neckTop.x + h[0], neckTop.y + h[1], h[2]);
      const m = V(neckTop.x + h[3], neckTop.y + h[4], h[5]);
      const t = V(neckTop.x + h[6], neckTop.y + h[7], h[8]);
      S.push([b, m, 0.05, 0.035, 1.1, 0.4], [m, t, 0.035, 0.01, 1.3, 0.4]); // 뿔은 머리에 덜 녹아들게
    }
    if (p.hump) S.push([V(sh.x - 0.2, sh.y + 0.08, 0), V(sh.x + 0.02, sh.y + 0.16, 0), p.hump * 0.8, p.hump, 0.9]); // 황소 어깨 혹
    // 다리
    const legs = [[hip, -p.legZ, 0], [hip, p.legZ, Math.PI], [sh, -p.legZ, Math.PI * 0.5], [sh, p.legZ, Math.PI * 1.5]];
    legs.forEach(([root, z, off], i) => {
      const front = i >= 2;
      let a1, a2;
      if (p.hop) {
        const s = Math.sin(ph) * mv;
        a1 = front ? -0.3 + s * 0.6 : (0.9 - s * 0.9);
        a2 = front ? -0.1 + s * 0.3 : -1.4 + s * 1.2;
      } else {
        const s = Math.sin(ph + off);
        a1 = s * 0.45 * mv + (front ? -0.05 : 0.08);
        a2 = a1 - Math.max(0, Math.cos(ph + off)) * 0.7 * mv + (front ? 0.0 : -0.25);
      }
      if (p.stomp && front) { a1 -= atk * 0.9; a2 -= atk * 0.5; }
      const j = V(root.x + (front ? -0.03 : 0.04), root.y - 0.05, z);
      const k = limb(new THREE.Vector3(), j, p.leg[0], a1);
      const f = limb(new THREE.Vector3(), k, p.leg[1], a2);
      S.push([j, k, p.legR[0], p.legR[1], 0.7], [k, f, p.legR[1], p.legR[2], 0.6]);
      // 허벅지·어깨 근육 덩어리와 발
      if (!front) S.push([V(j.x + 0.04, j.y + 0.06, z * 0.8), j.clone().lerp(k, 0.55), p.legR[0] * 1.55, p.legR[0] * 1.05, 0.65]);
      else S.push([V(j.x - 0.02, j.y + 0.1, z * 0.8), j.clone().lerp(k, 0.45), p.legR[0] * 1.25, p.legR[0] * 0.95, 0.65]);
      S.push([f, V(f.x + (p.hoof ? 0.02 : p.leg[1] * 0.2), f.y - 0.005, f.z), p.legR[2] * (p.hoof ? 1.25 : 1.15), p.legR[2] * (p.hoof ? 1.1 : 0.85), 0.55]);
    });
    if (p.mane >= 0.15) {
      // 사자 갈기: 공 하나가 아니라, 목과 머리 둘레로 뻗친 털뭉치 여러 갈래(바람에 살짝 흔들림)
      const c = V(neckTop.x - 0.04, neckTop.y - 0.02, 0);
      S.push([V(sh.x - 0.04, sh.y + 0.02, 0), c, p.mane * 0.6, p.mane * 0.72, 0.9, 1.5], [c, V(sh.x + 0.06, sh.y - 0.16, 0), p.mane * 0.6, p.mane * 0.4, 0.85, 1.5]); // 갈기 뿌리 + 앞가슴 털
      for (let i = 0; i < 9; i++) {
        const a = -1.5 + i * (3.4 / 8); const zz = (i % 2 ? 1 : -1) * 0.9;
        const sw = Math.sin(A.t * 1.3 + i) * 0.03;
        const dir = V(-Math.sin(a) * 0.45 - 0.6, Math.cos(a) * 0.8, zz).normalize();
        S.push([c.clone().addScaledVector(dir, p.mane * 0.3), c.clone().addScaledVector(dir, p.mane * 0.95).add(V(sw - 0.04, 0, 0)), p.mane * 0.42, p.mane * 0.17, 0.85, 1.6]);
      }
    } else if (p.mane) { S.push([V(sh.x - 0.04, sh.y + 0.1, 0), V(neckTop.x - 0.05, neckTop.y + 0.04, 0), p.mane * 0.85, p.mane * 1.05, 0.9]); S.push([V(neckTop.x - 0.04, neckTop.y - 0.12, 0), V(neckTop.x - 0.02, neckTop.y + 0.1, 0), p.mane * 0.95, p.mane * 0.9, 0.9]); }
    if (p.wings) wingPair(S, V(sh.x - 0.05, sh.y + 0.08, 0), A, p.wings, 1);
    // 꼬리
    if (p.tail) {
      const w = Math.sin(A.t * (p.tailSpeed || 3)) * 0.2;
      const t0 = V(hip.x - 0.05, hip.y + 0.04, 0);
      const t1 = V(t0.x - p.tail[0], t0.y + p.tail[1], w * 0.5);
      const t2 = V(t1.x - p.tail[2], t1.y + p.tail[3], w);
      S.push([t0, t1, p.tailR[0], p.tailR[1], 0.7], [t1, t2, p.tailR[1], p.tailR[2], 0.7]);
    }
    return S;
  };
}

function biped(p) {
  return (A) => {
    const S = [];
    const ph = A.phase, mv = A.move, atk = A.atk;
    const br = 1 + Math.sin(A.t * 1.4) * 0.02;
    const z0 = p.z || 0;
    const bob = Math.abs(Math.cos(ph)) * 0.03 * mv;
    const pelvis = V(0, 0.98 + bob, z0), chest = V(0.02 + atk * 0.06, 1.42 + bob, z0), neck = V(0.03 + atk * 0.08, 1.6 + bob, z0), head = V(0.04 + atk * 0.1, 1.76 + bob, z0);
    S.push([pelvis, chest, p.waist * br, p.chest * br, 1]);
    S.push([chest, neck, 0.07, 0.06, 0.8]);
    S.push([neck, head, 0.085, 0.105, 1.2]);
    S.push([head, V(head.x + 0.06, head.y - 0.07, z0), 0.075, 0.055, 1.1]);
    S.push([V(chest.x - 0.01, 1.47 + bob, z0 - 0.19), V(chest.x - 0.01, 1.47 + bob, z0 + 0.19), 0.075, 0.075, 0.8]);
    S.push([V(0, 0.97 + bob, z0 - 0.1), V(0, 0.97 + bob, z0 + 0.1), p.waist * 0.85, p.waist * 0.85, 0.8]);
    if (p.cape) S.push([V(-0.08, 1.52 + bob, z0), V(-0.28 - mv * 0.2, 0.55, z0), 0.2, 0.3, 0.45]);
    if (p.robe) S.push([V(0, 1.02, z0), V(0.03, 0.05, z0), 0.16, 0.46, 0.75]);
    if (p.crown) for (let i = -2; i <= 2; i++) S.push([V(0.04, 1.86, z0 + i * 0.04), V(0.04, 1.97 + (i % 2 ? 0 : 0.04), z0 + i * 0.045), 0.015, 0.006, 1.6]);
    // 다리
    for (const side of [-1, 1]) {
      const s = Math.sin(ph + (side > 0 ? 0 : Math.PI)) * mv;
      const hipJ = V(0, 0.96 + bob, z0 + side * 0.1);
      const a1 = s * 0.5, a2 = a1 - Math.max(0, Math.cos(ph + (side > 0 ? 0 : Math.PI))) * 0.8 * mv;
      const knee = limb(new THREE.Vector3(), hipJ, 0.47, a1);
      const foot = limb(new THREE.Vector3(), knee, 0.47, a2);
      if (!p.robe) S.push([hipJ, knee, 0.085, 0.065, 0.7], [knee, foot, 0.065, 0.045, 0.6]);
      S.push([foot, V(foot.x + 0.13, foot.y, foot.z), 0.04, 0.03, 0.5]);
    }
    // 팔
    for (const side of [-1, 1]) {
      const shJ = V(chest.x, 1.5 + bob, z0 + side * 0.21);
      let a1, a2;
      if (side > 0 && p.club) { // 곤봉 든 팔: 들어 올렸다 내려침
        const sw = atk > 0 ? Math.sin(atk * Math.PI) : 0;
        a1 = -2.6 + sw * 3.4 + Math.sin(A.t) * 0.05; a2 = a1 + 0.3;
      } else if (side < 0 && p.shield) {
        a1 = -1.2; a2 = -1.6;
      } else {
        const s = Math.sin(ph + (side > 0 ? Math.PI : 0)) * mv;
        a1 = s * 0.4 + (p.armOut || 0.08); a2 = a1 - 0.25;
      }
      const elbow = limb(new THREE.Vector3(), shJ, 0.32, a1);
      const hand = limb(new THREE.Vector3(), elbow, 0.3, a2);
      S.push([shJ, elbow, 0.06, 0.05, 0.7], [elbow, hand, 0.05, 0.035, 0.7]);
      if (side > 0 && p.club) { const tip = limb(new THREE.Vector3(), hand, 0.75, a2 + 0.2); S.push([hand, tip, 0.04, 0.085, 1.3]); }
      if (side < 0 && p.shield) S.push([V(hand.x + 0.06, hand.y + 0.1, hand.z - 0.06), V(hand.x + 0.06, hand.y - 0.12, hand.z - 0.06), 0.15, 0.15, 0.55]);
      if (side < 0 && p.lyre) S.push([hand, V(hand.x + 0.1, hand.y + 0.25, hand.z), 0.05, 0.08, 1.2]);
    }
    return S;
  };
}

function twins(p) {
  const a = biped({ ...p, z: -0.32, club: true, waist: 0.13, chest: 0.16 }), b = biped({ ...p, z: 0.32, lyre: true, waist: 0.13, chest: 0.16 });
  return (A) => a(A).concat(b({ ...A, phase: A.phase + 0.6 }));
}

// 날개 한 쌍: 어깨 → 팔꿈치 → 끝, 깃털 부채
function wingPair(S, root, A, span, flapSpeed) {
  const f = Math.sin(A.t * 3.2 * flapSpeed + A.phase * 0.3);
  for (const side of [-1, 1]) {
    const up = 0.35 + f * 0.55;
    const e = V(root.x - 0.05, root.y + Math.sin(up) * span * 0.45, root.z + side * Math.cos(up) * span * 0.45);
    const up2 = up + 0.25 + f * 0.25;
    const t = V(root.x - 0.18, e.y + Math.sin(up2) * span * 0.55, e.z + side * Math.cos(up2) * span * 0.55);
    S.push([V(root.x, root.y, root.z + side * 0.06), e, 0.07 * span, 0.05 * span, 0.9], [e, t, 0.05 * span, 0.012, 0.9]);
    for (let k = 0; k < 6; k++) { // 겹친 깃털이 이어져 넓은 날개면이 됨 (끝으로 갈수록 길고 가늘게)
      const q = 0.1 + k * 0.15; const b = V(root.x + (t.x - root.x) * q, root.y + (t.y - root.y) * q, root.z + (t.z - root.z) * q);
      const L = (0.24 + 0.16 * q) * span;
      // 가는 깃털을 크게 녹여 붙여 한 장의 날개면처럼
      S.push([b, V(b.x - L, b.y - 0.08 * span, b.z + side * 0.04 * span), (0.06 - 0.02 * q) * span, (0.02 - 0.008 * q) * span, 0.55, 4.5]);
    }
  }
}
function bird(p) {
  return (A) => {
    const S = []; const fly = 0.55 + Math.sin(A.t * 1.3) * 0.05;
    const tilt = A.move * 0.12;
    const body0 = V(-0.22, fly + tilt, 0), body1 = V(0.18, fly + 0.05, 0);
    S.push([body0, body1, 0.1 * p.b, 0.12 * p.b, 1]);
    const neck = V(0.18 + p.neck[0], fly + 0.05 + p.neck[1] - A.atk * 0.08, 0);
    S.push([body1, neck, 0.06 * p.b, 0.045 * p.b, 0.9]);
    const head = V(neck.x + 0.06, neck.y + 0.02, 0);
    S.push([neck, head, 0.05 * p.b, 0.045 * p.b, 1.2]);
    S.push([head, V(head.x + p.beak, head.y - 0.02 - A.atk * 0.03, 0), 0.025, 0.004, 1.3]);
    wingPair(S, V(0.05, fly + 0.08, 0), A, p.span, p.flap || 1);
    for (let k = -2; k <= 2; k++) S.push([body0, V(body0.x - p.tail, body0.y - 0.05 + (p.fan ? Math.abs(k) * -0.02 + 0.12 : 0), k * (p.fan ? 0.09 : 0.03)), 0.04, 0.012, 0.6]);
    // 접은 다리
    for (const z of [-0.04, 0.04]) S.push([V(0, fly - 0.08, z), V(-0.08, fly - 0.22, z), 0.015, 0.01, 0.4]);
    return S;
  };
}
function serpent(p) {
  return (A) => {
    const S = []; const N = 16; let prev = null;
    for (let i = 0; i <= N; i++) {
      const f = i / N;
      const x = 0.9 - f * 1.9;
      let wave = Math.sin(A.t * 2.2 + A.phase - f * 7) * (0.18 + 0.12 * A.move) * (0.3 + f);
      const lift = i < 3 ? (3 - i) * 0.12 + A.atk * 0.12 : 0;
      // 나는 용: 몸이 위아래로 물결치며 하늘을 헤엄침
      const fy = p.fly ? 0.5 + Math.sin(f * 7.5 - A.t * 1.6) * 0.16 * (0.4 + f) + (1 - f) * 0.15 : 0;
      if (p.fly) wave *= 0.35;
      const cur = V(x, 0.08 + lift + fy, wave);
      const r = (0.09 + 0.05 * Math.sin(f * Math.PI)) * (1 - f * 0.7) * p.b;
      if (prev) S.push([prev, cur, prev.r, r, i < 2 ? 1.2 : 0.8]);
      cur.r = r; prev = cur;
      if (i === 0) var first = cur;
    }
    const hy = p.fly ? first.y + 0.04 : 0.45 + A.atk * 0.12;
    const h = V(1.08, hy - (p.fly ? 0.03 : 0), first.z);
    S.push([V(0.9, hy, first.z), h, 0.08 * p.b, 0.05 * p.b, 1.3]);
    if (p.horns) for (const z of [-1, 1]) S.push([V(0.94, h.y + 0.04, z * 0.04), V(0.86, h.y + 0.16, z * 0.09), 0.02, 0.006, 1.2]);
    if (p.fly) {
      wingPair(S, V(0.6, 0.85, 0), A, 0.75, 0.6);
      for (const [fx, fz] of [[0.55, -1], [0.55, 1], [-0.1, -1], [-0.1, 1]]) { // 짧은 네 다리와 발톱
        const cy = 0.08 + 0.5 + Math.sin(((0.9 - fx) / 1.9) * 7.5 - A.t * 1.6) * 0.16 * (0.4 + (0.9 - fx) / 1.9) + (1 - (0.9 - fx) / 1.9) * 0.15;
        const k = V(fx + 0.04, cy - 0.16, fz * 0.1), ft = V(fx + 0.1, cy - 0.26, fz * 0.1);
        S.push([V(fx, cy, fz * 0.04), k, 0.045 * p.b, 0.03 * p.b, 0.8], [k, ft, 0.03 * p.b, 0.012, 0.8]);
      }
    }
    return S;
  };
}
function fish(p) {
  return (A) => {
    const S = []; const y = 0.45 + Math.sin(A.t * 1.1) * 0.05;
    const sw = Math.sin(A.t * 4 + A.phase) * 0.12;
    const nose = V(0.5, y, 0), mid = V(0.05, y, sw * 0.3), tail = V(-0.45, y, sw);
    S.push([nose, mid, 0.06 * p.b, 0.17 * p.b, 1.2], [mid, tail, 0.17 * p.b, 0.05 * p.b, 1]);
    S.push([tail, V(-0.68, y + 0.16, sw * 1.6), 0.04, 0.01, 0.7], [tail, V(-0.68, y - 0.16, sw * 1.6), 0.04, 0.01, 0.7]);
    S.push([V(0.08, y + 0.12 * p.b, 0), V(-0.12, y + 0.3 * p.b, sw * 0.4), 0.04, 0.008, 0.6]);
    for (const z of [-1, 1]) S.push([V(0.25, y - 0.04, z * 0.08 * p.b), V(0.1, y - 0.12, z * (0.22 + (p.wing || 0))), 0.03, 0.006, 0.6]);
    if (p.sword) S.push([nose, V(0.95, y + 0.02, 0), 0.025, 0.004, 1.2]);
    if (p.twin) for (const z of [-1, 1]) { const o = z * 0.5; S.push([V(0.3, y + 0.3, o), V(-0.2, y + 0.3, o + sw * 0.4), 0.1, 0.03, 0.8]); }
    return S;
  };
}
function scorpion(p) {
  // 몸통·꼬리를 마디마디 따로 보이게(녹아 붙는 정도를 낮춤), 집게는 손과 두 손가락으로
  return (A) => {
    const S = []; const y = 0.13;
    if (p.crab) S.push([V(0.02, y, -0.13), V(0.02, y + 0.01, 0.13), 0.15, 0.15, 1]); // 게: 옆으로 넓은 등딱지
    else {
      const R = [0.1, 0.115, 0.12, 0.115, 0.1, 0.085];
      for (let i = 0; i < 5; i++) { const x0 = 0.3 - i * 0.12; S.push([V(x0, y, 0), V(x0 - 0.12, y + 0.005, 0), R[i], R[i + 1], 1, 0.35]); }
    }
    for (let i = 0; i < 4; i++) for (const z of [-1, 1]) {
      const x = 0.15 - i * 0.12; const s = Math.sin(A.phase * 2 + i + (z > 0 ? 1.5 : 0)) * 0.05 * A.move;
      const k = V(x + s, y + 0.1, z * 0.26), f = V(x + 0.05 + s, 0, z * 0.42);
      S.push([V(x, y, z * 0.08), k, 0.028, 0.022, 0.5, 0.6], [k, f, 0.022, 0.01, 0.5, 0.6]);
    }
    for (const z of [-1, 1]) { // 집게: 팔, 불룩한 손, 벌어졌다 닫히는 두 손가락
      const op = 0.05 + A.atk * 0.06;
      const a = V(0.46, y + 0.04 + A.atk * 0.06, z * 0.24), h = V(0.58, y + 0.05 + A.atk * 0.08, z * 0.22);
      S.push([V(0.28, y, z * 0.08), a, 0.035, 0.03, 0.8, 0.6], [a, h, 0.055, 0.065, 1.1, 0.8],
        [h, V(0.76, h.y + 0.01, z * (0.2 - op)), 0.035, 0.008, 0.9, 0.6], [h, V(0.75, h.y + 0.02, z * (0.24 + op)), 0.03, 0.008, 0.9, 0.6]);
    }
    if (!p.crab) {
      // 꼬리: 구슬처럼 이어진 여섯 마디가 뒤로 뻗었다 위로 말려 몸 위로 넘어오고, 끝에 독주머니와 독침
      let prev = V(-0.3, y + 0.02, 0);
      const curl = A.atk * 0.35 + Math.sin(A.t * 1.5) * 0.04;
      for (let i = 0; i < 6; i++) {
        const th = (2.8 - i * (0.52 + curl * 0.15));
        const cur = V(prev.x + Math.cos(th) * 0.12, prev.y + Math.sin(th) * 0.12, 0);
        S.push([prev, cur, 0.045 - i * 0.004, 0.038 - i * 0.004, 0.9, 0.25]); prev = cur;
      }
      S.push([prev, V(prev.x + 0.04, prev.y - 0.04, 0), 0.045, 0.035, 1.2, 0.5]); // 독주머니
      S.push([V(prev.x + 0.04, prev.y - 0.04, 0), V(prev.x + 0.02, prev.y - 0.22, 0), 0.026, 0.002, 1.5, 0.6]); // 아래로 휜 긴 독침
    }
    return S;
  };
}
function insect() {
  return (A) => {
    const S = []; const y = 0.5 + Math.sin(A.t * 3) * 0.06;
    S.push([V(-0.2, y, 0), V(0.05, y, 0), 0.07, 0.09, 1], [V(0.05, y, 0), V(0.17, y + 0.01, 0), 0.07, 0.06, 1.2]);
    const f = Math.sin(A.t * 40) * 0.6;
    for (const z of [-1, 1]) S.push([V(0.02, y + 0.06, z * 0.04), V(-0.15, y + 0.15 + f * 0.1, z * 0.35), 0.08, 0.02, 0.6]);
    for (let i = 0; i < 3; i++) for (const z of [-1, 1]) S.push([V(0.05 - i * 0.06, y - 0.04, z * 0.04), V(0.07 - i * 0.08, y - 0.2, z * 0.14), 0.012, 0.006, 0.4]);
    return S;
  };
}
function centaur(p) {
  const horse = quadruped(HORSE);
  const man = biped({ waist: 0.13, chest: 0.18, club: !p.bow, lyre: false });
  return (A) => {
    const S = horse(A);
    const up = man({ ...A, move: 0 }).filter((sg) => sg[0].y > 0.95 && sg[1].y > 0.9);
    for (const sg of up) S.push([V(sg[0].x * 0.9 + 0.38, sg[0].y + 0.02, sg[0].z), V(sg[1].x * 0.9 + 0.38, sg[1].y + 0.02, sg[1].z), sg[2], sg[3], sg[4]]);
    if (p.bow) { const c = V(0.75, 1.55, -0.1); S.push([V(c.x, c.y + 0.35, c.z), c, 0.02, 0.02, 1.2], [c, V(c.x, c.y - 0.35, c.z), 0.02, 0.02, 1.2]); }
    return S;
  };
}
// 사물 별자리: 그 별자리가 뜻하는 물건(거문고·잔·화살·제단…)을 빛으로 빚고, 안에 실제 별 배치를 품은 채 천천히 돌며 떠 있는 유물
// 모양은 대략 높이 1 안에서 (x 좌우, y 위아래, z 앞뒤)로 그린다. 없는 것은 별 배치를 그대로 깎아 만든다.
const arc = (S, cx, cy, r, a0, a1, n, rad, z = 0, w = 1, k) => {
  let prev = null;
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; const q = [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z]; if (prev) S.push([prev, q, rad, rad, w, k]); prev = q; }
};
const OBJ = {
  // 거문고: 아래 울림통, 양쪽으로 휘어 오르는 두 팔, 위 가로대, 가는 현 네 줄
  lyre: (S, t) => {
    S.push([[0, -0.42, 0], [0, -0.3, 0], 0.17, 0.2, 1, 2]);
    for (const sx of [-1, 1]) {
      S.push([[sx * 0.12, -0.34, 0], [sx * 0.3, -0.12, 0], 0.06, 0.05, 1, 2], [[sx * 0.3, -0.12, 0], [sx * 0.27, 0.15, 0], 0.05, 0.045, 1, 2],
        [[sx * 0.27, 0.15, 0], [sx * 0.33, 0.38, 0], 0.045, 0.035, 1, 2], [[sx * 0.33, 0.38, 0], [sx * 0.42, 0.44, 0], 0.035, 0.02, 1, 2]);
    }
    S.push([[-0.31, 0.3, 0], [0.31, 0.3, 0], 0.03, 0.03, 1, 2]);
    for (let i = 0; i < 4; i++) { const x = -0.12 + i * 0.08; S.push([[x, -0.3, 0], [x, 0.3, 0], 0.008, 0.008, 0.6, 0.3]); }
  },
  // 잔: 둥근 받침, 가는 대, 위로 벌어지는 잔
  cup: (S) => {
    // 둥근 구는 납작한 판이 못 되므로, 받침과 잔 테두리는 고리로 빚는다
    const ring = (y, r, rad, n) => { let pv = null; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; const q = [Math.cos(a) * r, y, Math.sin(a) * r]; if (pv) S.push([pv, q, rad, rad, 1, 1.2]); pv = q; } };
    ring(-0.45, 0.15, 0.03, 7);
    S.push([[0, -0.44, 0], [0, -0.1, 0], 0.03, 0.035, 1, 1.5], [[0, -0.12, 0], [0, 0.1, 0], 0.04, 0.17, 1, 1.5]);
    ring(0.3, 0.24, 0.025, 9);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; S.push([[Math.cos(a) * 0.12, 0.08, Math.sin(a) * 0.12], [Math.cos(a) * 0.24, 0.3, Math.sin(a) * 0.24], 0.03, 0.022, 0.8, 1.5]); }
  },
  // 화살: 긴 화살대, 날카로운 촉, 뒤쪽 깃 넉 장
  arrow: (S, t) => {
    S.push([[-0.5, 0, 0], [0.32, 0, 0], 0.04, 0.04, 1, 2], [[0.28, 0, 0], [0.55, 0, 0], 0.11, 0.004, 1, 2]);
    for (const [dy, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) S.push([[-0.26, 0, 0], [-0.5, dy * 0.13, dz * 0.13], 0.04, 0.015, 0.7, 2]);
  },
  // 제단: 굵은 돌기둥, 위아래 판, 위로 흔들리며 오르는 불꽃
  altar: (S, t) => {
    // 네 기둥과 위아래 테두리로 된 돌 제단, 그 위로 흔들리며 오르는 불꽃
    const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * 0.2, z * 0.2]);
    for (let i = 0; i < 4; i++) {
      const [x, z] = C[i], [x2, z2] = C[(i + 1) % 4];
      S.push([[x, -0.45, z], [x, -0.06, z], 0.05, 0.05, 1, 1], [[x, -0.06, z], [x2, -0.06, z2], 0.045, 0.045, 1, 1], [[x, -0.45, z], [x2, -0.45, z2], 0.04, 0.04, 1, 1]);
    }
    for (let i = 0; i < 3; i++) { const ph = t * 4 + i * 2.1, x = (i - 1) * 0.09; S.push([[x, -0.04, 0], [x + Math.sin(ph) * 0.05, 0.3 + 0.06 * Math.sin(ph * 1.3) - Math.abs(i - 1) * 0.1, 0], 0.08, 0.004, 0.8, 3]); }
  },
  // 왕관: 둥근 고리와 위로 솟은 뾰족 장식
  crown: (S) => {
    const n = 9; let prev = null;
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; const q = [Math.cos(a) * 0.32, -0.15, Math.sin(a) * 0.32]; if (prev) S.push([prev, q, 0.05, 0.05, 1, 2]); prev = q; }
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; S.push([[Math.cos(a) * 0.32, -0.12, Math.sin(a) * 0.32], [Math.cos(a) * 0.3, 0.12 + (i % 2) * 0.06, Math.sin(a) * 0.3], 0.04, 0.008, 1, 2]); }
  },
  // 천칭: 가운데 기둥, 가로대, 줄에 매달려 흔들리는 두 접시
  scales: (S, t) => {
    const tl = Math.sin(t * 0.8) * 0.12;
    S.push([[0, -0.46, 0], [0, -0.42, 0], 0.18, 0.15, 1, 1.5], [[0, -0.42, 0], [0, 0.36, 0], 0.035, 0.03, 1, 2], [[0, 0.36, 0], [0, 0.44, 0], 0.04, 0.005, 1, 2]);
    const L = [-0.4, 0.3 - tl], R = [0.4, 0.3 + tl];
    S.push([[L[0], L[1], 0], [R[0], R[1], 0], 0.025, 0.025, 1, 2]);
    for (const e of [L, R]) {
      const py = e[1] - 0.42;
      S.push([[e[0], e[1], 0], [e[0] - 0.1, py, 0], 0.006, 0.006, 0.6, 0.5], [[e[0], e[1], 0], [e[0] + 0.1, py, 0], 0.006, 0.006, 0.6, 0.5],
        [[e[0], py - 0.03, 0], [e[0], py, 0], 0.05, 0.15, 1, 2]);
    }
  },
  // 방패: 두툼한 둥근 판과 가운데 돌기
  shield: (S) => {
    arc(S, 0, 0, 0.36, 0, Math.PI * 2, 12, 0.04, 0, 1, 1.5);
    S.push([[-0.34, 0, 0], [0.34, 0, 0], 0.025, 0.025, 1, 1.5], [[0, -0.34, 0], [0, 0.34, 0], 0.025, 0.025, 1, 1.5], [[0, 0, -0.02], [0, 0, 0.06], 0.09, 0.03, 1, 2]);
  },
  // 십자: 세로대와 가로대
  cross: (S) => { S.push([[0, -0.46, 0], [0, 0.46, 0], 0.05, 0.05, 1, 2], [[-0.3, 0.14, 0], [0.3, 0.14, 0], 0.05, 0.05, 1, 2]); },
  // 컴퍼스·직각자처럼 두 다리로 된 도구
  compass: (S) => { S.push([[0, 0.4, 0], [-0.22, -0.44, 0], 0.035, 0.012, 1, 2], [[0, 0.4, 0], [0.22, -0.44, 0], 0.035, 0.012, 1, 2], [[0, 0.4, 0], [0, 0.48, 0], 0.05, 0.04, 1, 2]); },
  square: (S) => { S.push([[-0.3, -0.4, 0], [-0.3, 0.42, 0], 0.045, 0.045, 1, 1.5], [[-0.3, -0.4, 0], [0.36, -0.4, 0], 0.045, 0.045, 1, 1.5]); },
  // 삼각형
  triangle: (S) => { const P = [[0, 0.42, 0], [-0.4, -0.3, 0], [0.4, -0.3, 0]]; for (let i = 0; i < 3; i++) S.push([P[i], P[(i + 1) % 3], 0.05, 0.05, 1, 2]); },
  // 배(용골·고물·돛): 휜 선체, 돛대, 바람에 부푼 돛
  ship: (S, t) => {
    const H = [[-0.45, -0.12], [-0.25, -0.3], [0.2, -0.3], [0.45, -0.08]];
    for (let i = 0; i < 3; i++) for (const z of [-0.09, 0.09]) S.push([[H[i][0], H[i][1], z], [H[i + 1][0], H[i + 1][1], z], 0.05, 0.05, 1, 1.2]);
    S.push([[-0.45, -0.12, 0], [0.45, -0.08, 0], 0.035, 0.035, 1, 1], [[0, -0.28, 0], [0, 0.46, 0], 0.025, 0.02, 1, 1.5]);
    const b = 0.08 + Math.sin(t * 1.2) * 0.02;
    for (let i = 0; i < 4; i++) { const y0 = -0.08 + i * 0.12; S.push([[0.03, y0, 0], [0.03 + b * Math.sin((i + 0.5) / 4 * Math.PI), y0 + 0.12, 0.3 - i * 0.05], 0.03, 0.03, 0.7, 2.5], [[0.03, y0, 0], [0.03, y0 + 0.12, 0.32 - i * 0.05], 0.02, 0.02, 0.6, 2.5]); }
  },
  // 망원경: 세 다리 받침과 비스듬한 통
  telescope: (S) => {
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; S.push([[0, -0.05, 0], [Math.cos(a) * 0.25, -0.46, Math.sin(a) * 0.25], 0.025, 0.02, 1, 1]); }
    S.push([[-0.32, -0.2, 0], [0.12, 0.1, 0], 0.06, 0.07, 1, 1.2], [[0.12, 0.1, 0], [0.38, 0.28, 0], 0.08, 0.09, 1, 1.2]);
  },
  // 현미경: 받침, 굽은 팔, 경통
  microscope: (S) => {
    S.push([[-0.2, -0.45, 0], [0.2, -0.45, 0], 0.06, 0.06, 1, 1], [[-0.1, -0.42, 0], [-0.12, 0.05, 0], 0.04, 0.035, 1, 1.5], [[-0.12, 0.05, 0], [0.02, 0.3, 0], 0.035, 0.03, 1, 1.5],
      [[0.08, -0.12, 0], [0.04, 0.4, 0], 0.06, 0.05, 1, 1.2], [[-0.08, -0.2, 0], [0.2, -0.2, 0], 0.025, 0.025, 1, 1]);
  },
  // 육분의·팔분의: 부채꼴 테와 두 팔
  sextant: (S) => {
    arc(S, 0, 0.4, 0.8, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5, 6, 0.03, 0, 1, 1);
    S.push([[0, 0.4, 0], [Math.sin(-0.5) * 0.8, 0.4 - Math.cos(0.5) * 0.8, 0], 0.03, 0.03, 1, 1], [[0, 0.4, 0], [Math.sin(0.5) * 0.8, 0.4 - Math.cos(0.5) * 0.8, 0], 0.03, 0.03, 1, 1], [[0, 0.4, 0], [0.1, -0.38, 0], 0.025, 0.02, 1, 1]);
  },
  // 시계: 둥근 테, 두 바늘(천천히 돎), 아래 흔들리는 추
  clock: (S, t) => {
    arc(S, 0, 0.12, 0.3, 0, Math.PI * 2, 12, 0.035, 0, 1, 1.5);
    S.push([[0, 0.12, 0], [Math.sin(t * 0.3) * 0.22, 0.12 + Math.cos(t * 0.3) * 0.22, 0.02], 0.02, 0.01, 1, 1], [[0, 0.12, 0], [Math.sin(t * 0.05) * 0.14, 0.12 + Math.cos(t * 0.05) * 0.14, 0.02], 0.025, 0.012, 1, 1]);
    const sw = Math.sin(t * 2.2) * 0.25; S.push([[0, -0.18, 0], [Math.sin(sw) * 0.25, -0.18 - Math.cos(sw) * 0.25, 0], 0.012, 0.012, 0.6, 0.5], [[Math.sin(sw) * 0.25, -0.18 - Math.cos(sw) * 0.25, 0], [Math.sin(sw) * 0.26, -0.19 - Math.cos(sw) * 0.26, 0], 0.06, 0.06, 1, 1]);
  },
  // 나침반: 둥근 통과 흔들리는 바늘
  compassBox: (S, t) => {
    arc(S, 0, 0, 0.32, 0, Math.PI * 2, 12, 0.045, 0, 1, 1.5);
    const a = Math.sin(t * 0.7) * 0.3; S.push([[-Math.sin(a) * 0.26, -Math.cos(a) * 0.26, 0.02], [Math.sin(a) * 0.26, Math.cos(a) * 0.26, 0.02], 0.012, 0.04, 1, 1]);
  },
  // 그물: 마름모 테와 엇갈린 줄
  net: (S) => {
    const P = [[0, 0.45], [0.35, 0], [0, -0.45], [-0.35, 0]];
    for (let i = 0; i < 4; i++) S.push([[...P[i], 0], [...P[(i + 1) % 4], 0], 0.035, 0.035, 1, 1]);
    for (let k = 1; k < 4; k++) { const f = k / 4; S.push([[-0.35 * (1 - f), 0.45 * f, 0], [0.35 * f, -0.45 * (1 - f), 0], 0.012, 0.012, 0.6, 0.4], [[0.35 * (1 - f), 0.45 * f, 0], [-0.35 * f, -0.45 * (1 - f), 0], 0.012, 0.012, 0.6, 0.4]); }
  },
  // 화가의 이젤: 세 다리와 기댄 화판
  easel: (S) => {
    S.push([[0, 0.46, 0], [-0.28, -0.46, 0.08], 0.025, 0.02, 1, 1], [[0, 0.46, 0], [0.28, -0.46, 0.08], 0.025, 0.02, 1, 1], [[0, 0.4, 0], [0, -0.46, -0.3], 0.02, 0.018, 1, 1]);
    const B = [[-0.24, -0.12], [0.24, -0.12], [0.22, 0.3], [-0.22, 0.3]];
    for (let i = 0; i < 4; i++) S.push([[B[i][0], B[i][1], 0.06], [B[(i + 1) % 4][0], B[(i + 1) % 4][1], 0.06], 0.03, 0.03, 1, 1]);
  },
  // 조각칼: 손잡이와 납작한 날
  chisel: (S) => { S.push([[0, -0.45, 0], [0, -0.05, 0], 0.06, 0.05, 1, 1.2], [[0, -0.05, 0], [0, 0.4, 0], 0.03, 0.03, 1, 1], [[0, 0.36, 0], [0, 0.46, 0], 0.035, 0.005, 1, 1.5]); },
  // 공기펌프: 원통과 위 손잡이
  pump: (S, t) => {
    const h = Math.sin(t * 1.5) * 0.06;
    S.push([[0, -0.45, 0], [0, 0.15, 0], 0.12, 0.12, 1, 1], [[0, 0.15, 0], [0, 0.32 + h, 0], 0.025, 0.025, 1, 1], [[-0.18, 0.32 + h, 0], [0.18, 0.32 + h, 0], 0.03, 0.03, 1, 1.5], [[0.1, -0.2, 0], [0.38, -0.4, 0], 0.025, 0.02, 1, 1]);
  },
  // 테이블산: 윗면이 평평한 산
  mesa: (S) => { S.push([[-0.45, -0.45, 0], [-0.22, 0.18, 0], 0.06, 0.05, 1, 1.5], [[-0.22, 0.18, 0], [0.22, 0.18, 0], 0.05, 0.05, 1, 1.5], [[0.22, 0.18, 0], [0.45, -0.45, 0], 0.05, 0.06, 1, 1.5], [[-0.45, -0.45, 0], [0.45, -0.45, 0], 0.04, 0.04, 1, 1]); },
  // 머리털: 바람에 흔들리는 물결 머리칼 다섯 가닥
  hair: (S, t) => {
    for (let k = 0; k < 5; k++) { let pv = [(k - 2) * 0.08, 0.42, 0]; for (let i = 1; i <= 5; i++) { const y = 0.42 - i * 0.17; const q = [(k - 2) * (0.08 + i * 0.02) + Math.sin(i * 1.3 + t * 1.2 + k) * 0.06, y, 0]; S.push([pv, q, 0.035 - i * 0.004, 0.03 - i * 0.004, 0.8, 1.5]); pv = q; } }
  },
  // 조각가의 작업대: 받침대 위 둥근 머리상
  bust: (S) => { S.push([[0, -0.45, 0], [0, -0.1, 0], 0.12, 0.09, 1, 1], [[0, -0.08, 0], [0, 0.02, 0], 0.18, 0.1, 1, 2], [[0, 0.06, 0], [0, 0.22, 0], 0.05, 0.05, 1, 2], [[0, 0.28, 0], [0, 0.32, 0], 0.12, 0.1, 1, 2]); },
};
const OBJ_OF = { Lyr: 'lyre', Crt: 'cup', Sge: 'arrow', Ara: 'altar', For: 'altar', CrB: 'crown', CrA: 'crown', Lib: 'scales', Sct: 'shield', Cru: 'cross',
  Cir: 'compass', Nor: 'square', TrA: 'triangle', Tri: 'triangle', Car: 'ship', Pup: 'ship', Vel: 'ship', Tel: 'telescope', Mic: 'microscope',
  Sex: 'sextant', Oct: 'sextant', Hor: 'clock', Pyx: 'compassBox', Ret: 'net', Pic: 'easel', Cae: 'chisel', Ant: 'pump', Men: 'mesa', Com: 'hair', Scl: 'bust' };
function relic(con) {
  const loc = con.stars.map((id) => STARS[id].local.clone().normalize());
  const c = loc.reduce((a, v) => a.add(v), new THREE.Vector3()).normalize();
  const e = new THREE.Vector3(0, 0, 1).cross(c).normalize(); const nn = c.clone().cross(e).normalize();
  const p2 = loc.map((v) => [-v.dot(e), v.dot(nn)]);
  const xs = p2.map((p) => p[0]), ys = p2.map((p) => p[1]);
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const sc = 1 / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1e-3);
  const P = Object.fromEntries(con.stars.map((id, i) => [id, [(p2[i][0] - cx) * sc, (p2[i][1] - cy) * sc]]));
  const obj = OBJ[OBJ_OF[con.id]];
  return (A) => {
    const S = []; const spin = A.t * 0.35; const y0 = 0.75 + Math.sin(A.t * 0.9) * 0.06;
    const cs = Math.cos(spin), sn = Math.sin(spin);
    const tw = (x, y, z = 0) => V(cs * x - sn * z, y0 + y, sn * x + cs * z);
    if (obj) {
      // 물건의 몸 (몸속 별과 금빛 선은 _placeStars가 실제 배치대로 얹는다)
      const O = []; obj(O, A.t);
      for (const o of O) S.push([tw(...o[0]), tw(...o[1]), o[2], o[3], o[4], o[5]]);
    } else {
      for (const [a, b] of con.lines) { const pa = P[a], pb = P[b]; S.push([tw(pa[0], pa[1]), tw(pb[0], pb[1]), 0.045, 0.045, 1]); }
      for (const id of con.stars) { const q = P[id]; const v = tw(q[0], q[1]); S.push([v, V(v.x, v.y + 0.001, v.z), 0.07, 0.07, 1.3]); }
    }
    S.push([V(0, 0.05, 0), V(0, y0 - 0.45, 0), 0.01, 0.06, 0.25]); // 아래로 흐르는 빛줄기
    return S.slice(0, 48);
  };
}
const HORSE = { hoof: true, hip: [-0.45, 0.92], sh: [0.35, 0.98], torso: [0.19, 0.22], belly: 0.03, neck: [0.2, 0.36], neckR: [0.12, 0.08], head: [0.24, -0.14], headR: [0.09, 0.05],
  ears: [[0.0, 0.05, -0.04, -0.02, 0.14, -0.05, 0.025, 0.01], [0.0, 0.05, 0.04, -0.02, 0.14, 0.05, 0.025, 0.01]], legZ: 0.12, leg: [0.46, 0.46], legR: [0.08, 0.05, 0.035],
  tail: [0.16, -0.2, 0.1, -0.3], tailR: [0.05, 0.04, 0.02], tailSpeed: 2, lunge: 0.2, headDip: 0.15, mane: 0.07 };

const RIGS = {
  bear: quadruped({ hip: [-0.48, 0.56], sh: [0.34, 0.64], torso: [0.27, 0.31], belly: 0.04, neck: [0.22, 0.05], neckR: [0.18, 0.13], head: [0.28, -0.08], headR: [0.15, 0.06],
    ears: [[0.02, 0.12, -0.08, 0.0, 0.2, -0.09, 0.05, 0.03], [0.02, 0.12, 0.08, 0.0, 0.2, 0.09, 0.05, 0.03]], legZ: 0.17, leg: [0.3, 0.27], legR: [0.13, 0.1, 0.085],
    tail: [0.08, 0.04, 0.04, -0.02], tailR: [0.05, 0.04, 0.02], lunge: 0.12, stomp: true, headDip: 0.08 }),
  dog: quadruped({ hip: [-0.42, 0.62], sh: [0.3, 0.66], torso: [0.14, 0.19], belly: 0.06, neck: [0.17, 0.22], neckR: [0.11, 0.08], head: [0.27, -0.05], headR: [0.09, 0.035],
    ears: [[-0.02, 0.06, -0.05, -0.04, 0.2, -0.06, 0.035, 0.01], [-0.02, 0.06, 0.05, -0.04, 0.2, 0.06, 0.035, 0.01]], legZ: 0.1, leg: [0.33, 0.32], legR: [0.07, 0.05, 0.035],
    tail: [0.22, 0.12, 0.2, 0.06], tailR: [0.045, 0.03, 0.012], tailSpeed: 6, lunge: 0.22, headDip: 0.14 }),
  bull: quadruped({ hoof: true, hip: [-0.5, 0.67], sh: [0.34, 0.75], torso: [0.24, 0.31], belly: 0.08, neck: [0.2, -0.04], neckR: [0.21, 0.16], head: [0.25, -0.2], headR: [0.15, 0.115],
    ears: [[-0.02, 0.04, -0.12, -0.04, 0.05, -0.22, 0.04, 0.02], [-0.02, 0.04, 0.12, -0.04, 0.05, 0.22, 0.04, 0.02]],
    horns: [[0.0, 0.1, -0.1, 0.0, 0.2, -0.32, 0.18, 0.42, -0.3], [0.0, 0.1, 0.1, 0.0, 0.2, 0.32, 0.18, 0.42, 0.3]], hump: 0.2,
    legZ: 0.17, leg: [0.35, 0.33], legR: [0.1, 0.068, 0.055], tail: [0.05, -0.2, 0.03, -0.25], tailR: [0.03, 0.02, 0.03], lunge: 0.3, headDip: 0.2 }),
  hare: quadruped({ hip: [-0.22, 0.36], sh: [0.14, 0.4], torso: [0.21, 0.16], belly: 0.0, neck: [0.1, 0.12], neckR: [0.09, 0.1], head: [0.16, -0.02], headR: [0.11, 0.05],
    ears: [[-0.03, 0.08, -0.04, -0.12, 0.5, -0.07, 0.045, 0.02], [-0.03, 0.08, 0.04, -0.1, 0.48, 0.08, 0.045, 0.02]], legZ: 0.1, leg: [0.17, 0.2], legR: [0.07, 0.05, 0.03],
    tail: [0.07, 0.04, 0.03, 0.02], tailR: [0.06, 0.05, 0.02], hop: true, lunge: 0.1 }),
  hunter: biped({ waist: 0.15, chest: 0.2, club: true, shield: true }),
  queen: biped({ waist: 0.12, chest: 0.15, robe: true, crown: true, armOut: 0.25 }),
  twins: twins({}),
  perseus: biped({ waist: 0.14, chest: 0.19, club: true, shield: true, cape: true }),
  charioteer: biped({ waist: 0.14, chest: 0.18, armOut: 0.5, cape: true }),
  king: biped({ waist: 0.15, chest: 0.19, robe: true, crown: true, armOut: 0.2 }),
  lion: quadruped({ hip: [-0.46, 0.66], sh: [0.32, 0.72], torso: [0.15, 0.21], belly: 0.02, neck: [0.18, 0.14], neckR: [0.15, 0.12], head: [0.29, -0.09], headR: [0.14, 0.085],
    ears: [[0.0, 0.08, -0.07, -0.02, 0.14, -0.08, 0.03, 0.02], [0.0, 0.08, 0.07, -0.02, 0.14, 0.08, 0.03, 0.02]], legZ: 0.13, leg: [0.35, 0.34], legR: [0.085, 0.064, 0.05],
    tail: [0.25, -0.12, 0.25, 0.0], tailR: [0.026, 0.02, 0.045], tailSpeed: 2, lunge: 0.22, headDip: 0.1, mane: 0.32, stomp: true }),
  wolf: quadruped({ hip: [-0.42, 0.62], sh: [0.3, 0.66], torso: [0.15, 0.2], belly: 0.06, neck: [0.17, 0.2], neckR: [0.12, 0.08], head: [0.25, -0.06], headR: [0.09, 0.03],
    ears: [[-0.02, 0.06, -0.05, -0.03, 0.18, -0.06, 0.035, 0.01], [-0.02, 0.06, 0.05, -0.03, 0.18, 0.06, 0.035, 0.01]], legZ: 0.1, leg: [0.33, 0.32], legR: [0.07, 0.05, 0.035],
    tail: [0.25, -0.12, 0.2, -0.05], tailR: [0.07, 0.08, 0.03], tailSpeed: 3, lunge: 0.22, headDip: 0.14 }),
  horse: quadruped(HORSE),
  pegasus: quadruped({ ...HORSE, wings: 1.3 }),
  unicorn: quadruped({ ...HORSE, horns: [[0.06, 0.06, 0, 0.14, 0.2, 0, 0.22, 0.36, 0]] }),
  goat: quadruped({ hoof: true, hip: [-0.36, 0.55], sh: [0.28, 0.6], torso: [0.15, 0.19], belly: 0.04, neck: [0.14, 0.2], neckR: [0.1, 0.07], head: [0.18, -0.1], headR: [0.08, 0.04],
    ears: [[0.0, 0.03, -0.06, -0.06, 0.0, -0.13, 0.025, 0.01], [0.0, 0.03, 0.06, -0.06, 0.0, 0.13, 0.025, 0.01]],
    horns: [[0.0, 0.07, -0.05, -0.1, 0.22, -0.12, -0.2, 0.05, -0.16], [0.0, 0.07, 0.05, -0.1, 0.22, 0.12, -0.2, 0.05, 0.16]],
    legZ: 0.1, leg: [0.3, 0.28], legR: [0.06, 0.045, 0.03], tail: [0.06, 0.08, 0.03, 0.04], tailR: [0.03, 0.02, 0.01], lunge: 0.28, headDip: 0.2 }),
  giraffe: quadruped({ hip: [-0.4, 1.1], sh: [0.3, 1.25], torso: [0.17, 0.2], belly: 0.02, neck: [0.32, 0.9], neckR: [0.1, 0.06], head: [0.2, -0.05], headR: [0.07, 0.04],
    horns: [[0.0, 0.06, -0.03, 0.0, 0.12, -0.03, 0.0, 0.14, -0.03], [0.0, 0.06, 0.03, 0.0, 0.12, 0.03, 0.0, 0.14, 0.03]],
    legZ: 0.1, leg: [0.6, 0.55], legR: [0.06, 0.045, 0.03], tail: [0.1, -0.3, 0.04, -0.2], tailR: [0.025, 0.02, 0.03], lunge: 0.15, headDip: 0.3, stomp: true }),
  lizard: quadruped({ hip: [-0.3, 0.16], sh: [0.25, 0.17], torso: [0.08, 0.09], belly: 0.0, neck: [0.1, 0.02], neckR: [0.06, 0.05], head: [0.14, 0.0], headR: [0.05, 0.02],
    legZ: 0.13, leg: [0.12, 0.12], legR: [0.03, 0.025, 0.015], tail: [0.35, -0.06, 0.4, 0.0], tailR: [0.06, 0.03, 0.008], tailSpeed: 5, lunge: 0.15, headDip: 0.05 }),
  bird: bird({ b: 1, neck: [0.08, 0.06], beak: 0.08, span: 1.0, tail: 0.2 }),
  swan: bird({ b: 1.1, neck: [0.2, 0.22], beak: 0.07, span: 1.2, tail: 0.15, flap: 0.8 }),
  peacock: bird({ b: 1, neck: [0.06, 0.14], beak: 0.05, span: 0.8, tail: 0.55, fan: true }),
  serpent: serpent({ b: 1 }),
  dragon: serpent({ b: 1.2, horns: true, fly: true }),
  fish: fish({ b: 1 }),
  twinfish: fish({ b: 0.7, twin: true }),
  swordfish: fish({ b: 0.9, sword: true }),
  flyfish: fish({ b: 0.8, wing: 0.3 }),
  whale: fish({ b: 1.6 }),
  scorpion: scorpion({}),
  crab: scorpion({ crab: true }),
  insect: insect(),
  centaur: centaur({}),
  archer: centaur({ bow: true }),
  hero: biped({ waist: 0.15, chest: 0.2, club: true }),
  maiden: biped({ waist: 0.11, chest: 0.14, robe: true, armOut: 0.3 }),
};
const RIG_HEIGHT = { bear: 0.86, dog: 1.0, bull: 1.0, hare: 1.0, hunter: 2.0, queen: 2.0, twins: 2.0, perseus: 2.0, charioteer: 2.0, king: 2.0,
  lion: 1.05, wolf: 0.95, horse: 1.45, pegasus: 1.6, unicorn: 1.6, goat: 0.95, giraffe: 2.6, lizard: 0.4, bird: 0.85, swan: 0.95, peacock: 0.85,
  serpent: 0.7, dragon: 1.2, fish: 0.75, twinfish: 0.95, swordfish: 0.75, flyfish: 0.8, whale: 0.85, scorpion: 0.5, crab: 0.35, insect: 0.75,
  centaur: 2.0, archer: 2.0, hero: 2.0, maiden: 2.0, relic: 1.3 };


// ---------- 빛의 몸(부피): 마디마다 끝이 둥근 관을 세우고, 가운데는 두껍게 빛나고 가장자리는 테두리 빛, 속은 천천히 흐르는 빛결
const CAPSULE = new THREE.CapsuleGeometry(1, 1, 6, 16);
function volumeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uAlpha: { value: 0 }, uBright: { value: 1 }, uTime: { value: 0 }, uHurt: { value: 0 } },
    vertexShader: /* glsl */`
      attribute vec3 aA; attribute vec3 aB; attribute vec2 aR; attribute float aW;
      varying vec3 vN; varying vec3 vV; varying vec3 vObj; varying float vW;
      void main(){
        float yy = position.y; float t; float cap = 0.0;
        if (yy > 0.5) { t = 1.0; cap = yy - 0.5; } else if (yy < -0.5) { t = 0.0; cap = yy + 0.5; } else { t = yy + 0.5; }
        float r = mix(aR.x, aR.y, t);
        vec3 D = aB - aA; float L = length(D); D = L > 1e-5 ? D / L : vec3(1.0, 0.0, 0.0);
        vec3 U = normalize(cross(D, abs(D.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
        vec3 W = cross(U, D);
        vec3 p = aA + D * (t * L + cap * r) + (U * position.x + W * position.z) * r;
        vec3 n = normalize(U * normal.x + W * normal.z + D * normal.y);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * n); vV = normalize(-mv.xyz); vObj = p; vW = aW;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uAlpha, uBright, uTime, uHurt;
      varying vec3 vN; varying vec3 vV; varying vec3 vObj; varying float vW;
      float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y), f.z); }
      void main(){
        float ndv = abs(dot(normalize(vN), normalize(vV)));
        float core = pow(ndv, 1.7);
        float rim = pow(1.0 - ndv, 3.0);
        vec3 q = vObj * 6.0 + vec3(0.0, -uTime * 0.7, uTime * 0.2);
        float fl = n3(q) * 0.55 + n3(q * 2.3 + 7.0) * 0.3 + n3(q * 5.1 - 3.0) * 0.15;
        float flow = 0.45 + 1.1 * fl * fl;
        vec3 coreC = vec3(1.0, 0.94, 0.82), rimC = vec3(0.55, 0.72, 1.0);
        vec3 c = coreC * core * 0.5 * flow + rimC * rim * 0.42;
        c *= 1.0 - uHurt * (0.4 + 0.25 * sin(uTime * 37.0));   // 맞으면 분홍이 아니라 어둠에 먹혀 빛이 깜박이며 꺼짐
        c *= uAlpha * uBright * (0.55 + 0.45 * min(vW, 1.3));
        gl_FragColor = vec4(c, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

// ---------- 몸 입자 재질
function bodyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uPx: { value: 1 }, uAlpha: { value: 0 }, uBright: { value: 1 }, uTime: { value: 0 }, uHurt: { value: 0 }, uScale: { value: 1 } },
    vertexShader: /* glsl */`
      attribute float aSeed; attribute float aW;
      uniform float uPx, uTime, uScale, uBright;
      varying float vI; varying float vSeed;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float sh = 0.65 + 0.35 * sin(uTime * (1.5 + aSeed * 3.0) + aSeed * 30.0);
        vI = aW * sh;
        vSeed = aSeed;
        gl_PointSize = clamp(uPx * 360.0 * (0.015 + 0.026 * aSeed) * uScale / -mv.z, 1.0, 9.0 * uPx);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uAlpha, uBright, uHurt;
      varying float vI; varying float vSeed;
      void main(){
        vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q);
        float e = exp(-r * 4.0) * vI * uAlpha * uBright;
        vec3 c = mix(vec3(0.62, 0.74, 1.0), vec3(1.0, 0.9, 0.72), vSeed * vSeed);
        c *= 1.0 - uHurt * 0.5;
        gl_FragColor = vec4(c * e * 0.3, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}
function innerStarMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uPx: { value: 1 }, uAlpha: { value: 0 }, uTime: { value: 0 } },
    vertexShader: /* glsl */`
      attribute float aBright; attribute vec3 aColor; attribute float aSeed;
      uniform float uPx, uTime; varying float vI; varying vec3 vC; varying float vS; varying float vSp;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float tw = 1.0 + 0.18 * sin(uTime * (4.0 + aSeed * 6.0) + aSeed * 20.0);
        vI = aBright * tw; vC = aColor;
        vSp = smoothstep(0.95, 1.5, vI);
        float dist = clamp(70.0 / -mv.z, 0.55, 2.2);
        vS = clamp(uPx * (3.0 + 12.0 * pow(vI, 1.2) + vSp * 30.0) * dist, 1.0, 150.0);
        gl_PointSize = vS;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uAlpha, uPx; varying float vI; varying vec3 vC; varying float vS; varying float vSp;
      void main(){
        vec2 uv = gl_PointCoord * 2.0 - 1.0; float r = length(uv); float px = r * vS * 0.5;
        float core = exp(-px * px / (2.2 * uPx * uPx + 0.6));
        float halo = exp(-r * r * 6.0) * vI * 0.35;
        float sp = 0.0;
        // 아주 밝은 별만 가늘고 옅은 십자 (반짝이 스티커처럼 굵게 번지지 않게)
        if (vSp > 0.0) { sp = (exp(-abs(uv.y) * vS * 0.42) * pow(max(1.0 - abs(uv.x), 0.0), 2.0) + exp(-abs(uv.x) * vS * 0.42) * pow(max(1.0 - abs(uv.y), 0.0), 2.0)) * vSp * 0.3; }
        float e = (core * (0.4 + min(vI, 1.6) * 1.1) + halo + sp) * uAlpha * smoothstep(1.0, 0.7, r);
        if (e < 0.003) discard;
        gl_FragColor = vec4(vC * e, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

// ---------- 빛의 몸 2: 마디들을 부드럽게 녹여 붙인 하나의 매끈한 형체를 광선 추적으로 그림
// (관을 겹쳐 그리면 풍선 인형처럼 보여서, 거리장(SDF)을 부드럽게 합쳐 살결이 이어지게 함)
const MAXSEG = 48;
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
function lightBodyMaterial(high = true) {
  const arr = (n) => Array.from({ length: n }, () => new THREE.Vector3());
  return new THREE.ShaderMaterial({
    uniforms: {
      uA: { value: arr(MAXSEG) }, uB: { value: arr(MAXSEG) }, uR: { value: arr(MAXSEG) }, uN: { value: 0 },
      uCen: { value: new THREE.Vector3() }, uExt: { value: new THREE.Vector3(1, 1, 1) }, uWorld: { value: new THREE.Matrix4() },
      uCam: { value: new THREE.Vector3() }, uPad: { value: 0.1 }, uVP: { value: new THREE.Matrix4() }, uK: { value: 0.07 }, uAlpha: { value: 0 }, uBright: { value: 1 }, uTime: { value: 0 }, uHurt: { value: 0 },
      uWarm: { value: new THREE.Color(1.0, 0.9, 0.72) }, uCool: { value: new THREE.Color(0.62, 0.78, 1.0) }, uSoft: { value: 0.5 }, uGain: { value: 1 }, uSat: { value: 1 },
    },
    vertexShader: /* glsl */`
      uniform vec3 uCen, uExt; uniform mat4 uWorld;
      varying vec3 vRig;
      void main(){
        vRig = uCen + position * uExt;
        gl_Position = projectionMatrix * viewMatrix * uWorld * vec4(vRig, 1.0);
      }`,
    fragmentShader: /* glsl */`
      #define MAXSEG ${MAXSEG}
      uniform vec3 uA[MAXSEG]; uniform vec3 uB[MAXSEG]; uniform vec3 uR[MAXSEG]; uniform int uN;
      uniform vec3 uCen, uExt, uCam; uniform mat4 uWorld, uVP; uniform float uPad, uK, uAlpha, uBright, uTime, uHurt, uSoft, uGain, uSat;
      uniform vec3 uWarm, uCool;
      varying vec3 vRig;
      float sdRC(vec3 p, vec3 a, vec3 b, float r1, float r2){
        vec3 ba = b - a; float l2 = dot(ba, ba);
        if (l2 < 1e-6) return length(p - a) - max(r1, r2);
        float rr = r1 - r2; float a2 = l2 - rr * rr; float il2 = 1.0 / l2;
        vec3 pa = p - a; float y = dot(pa, ba); float z = y - l2;
        vec3 xv = pa * l2 - ba * y; float x2 = dot(xv, xv);
        float y2 = y * y * l2; float z2 = z * z * l2;
        float k = sign(rr) * rr * rr * x2;
        if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
        if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
        return (sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
      }
      float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
      float map(vec3 p){
        float d = 1e5;
        for (int i = 0; i < MAXSEG; i++) {
          if (i >= uN) break;
          d = smin(d, sdRC(p, uA[i], uB[i], uR[i].x, uR[i].y), uK * uR[i].z);
        }
        return d;
      }
      float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y), f.z); }
      vec2 box(vec3 ro, vec3 rd, vec3 bmin, vec3 bmax){
        vec3 inv = 1.0 / rd; vec3 t0 = (bmin - ro) * inv, t1 = (bmax - ro) * inv;
        vec3 tmin = min(t0, t1), tmax = max(t0, t1);
        return vec2(max(max(tmin.x, tmin.y), tmin.z), min(min(tmax.x, tmax.y), tmax.z));
      }
      float fbm(vec3 p){ return n3(p) * 0.55 + n3(p * 2.03 + 7.1) * 0.3 + n3(p * 4.1 + 2.3) * 0.15; }
      void main(){
        // 빛이 뭉친 덩어리: 몸 안을 지나며 빛을 쌓아 올림. 가장자리는 흐르는 잡음으로 흐트러져 테두리가 보이지 않음.
        vec3 ro = uCam; vec3 rd = normalize(vRig - uCam);
        vec2 tb = box(ro, rd, uCen - uExt * 0.5, uCen + uExt * 0.5);
        float t = max(tb.x, 0.0), tEnd = tb.y;
        float band = uK * uSoft;                 // 흐릿한 가장자리 두께
        float flowT = uTime * 0.5;
        float jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        float E = 0.0, Ew = 0.0, minD = 1e5, tFirst = -1.0, core = 0.0, ft = 0.0;
        vec3 acc = vec3(0.0);
        for (int i = 0; i < ${high ? 72 : 40}; i++) {
          if (t > tEnd) break;
          vec3 p = ro + rd * t;
          float d = map(p);
          minD = min(minD, d);
          if (d > band * 1.2) { t += d - band * 0.9; continue; }   // 빈 곳은 건너뜀
          // 흐르는 잡음으로 표면을 흐트러뜨림 (위로 피어오르는 빛)
          vec3 w = p * (4.2 / uK * 0.07) + vec3(0.0, -flowT * 2.2, flowT * 0.5);
          float nz = fbm(w);
          float dn = d + (nz - 0.5) * band * 2.4;
          float dens = smoothstep(band, -band * 0.8, dn);
          if (dens > 0.001) {
            if (tFirst < 0.0 && dens > 0.15) tFirst = t;
            float deep = smoothstep(0.0, -uK * 7.0, d);            // 안쪽일수록 빛이 진함
            vec3 w2 = p * (4.0 / uK * 0.07) + vec3(flowT * 0.9, -flowT * 3.0, flowT * 0.3);
            float fl = fbm(w2);
            float vein = 1.0 - smoothstep(0.0, 0.06, abs(fl - 0.5));  // 몸속을 흐르는 빛 가닥
            float st = band * ${high ? '0.5' : '0.85'};
            float fl4 = fl * fl; fl4 *= fl4;
            float e = dens * st * (0.06 + 1.2 * fl4 + 1.5 * deep * deep + 3.2 * vein * (0.3 + deep));
            vec3 c = mix(mix(uCool, uWarm, 0.3), mix(uWarm, vec3(1.0), 0.4), clamp(0.1 + 0.3 * fl * fl + 0.8 * deep, 0.0, 1.0));
            acc += c * e; E += e; core += dens * deep * st; ft += e * (fl + 0.8 * vein);
            t += st * (0.9 + 0.2 * jit);
          } else {
            t += band * 0.45;
          }
        }
        // 쌓인 빛을 부드럽게 눌러 줌 (두꺼운 곳은 밝게 차오르고 얇은 가장자리는 옅게)
        float k = 1.1 * uSat / (uK / 0.035);
        vec3 col = E > 0.0 ? acc / E * (1.0 - exp(-E * k * 0.5)) * 0.8 : vec3(0.0); // 덜 눌러서 두꺼운 곳에서도 빛결의 밝고 어두움이 남음
        col += mix(uWarm, vec3(1.0), 0.5) * (1.0 - exp(-core * k * 0.5)) * 0.1;   // 가운데 뭉친 밝은 심
        // 빛이 꽉 차서 평평한 흰 덩어리가 되는 곳(날개를 옆에서 볼 때 등)에도 흐르는 빛결 얼룩을 남김
        if (E > 0.0) { float tx = ft / E; float mc = max(col.r, max(col.g, col.b)); col *= mix(1.0, 0.45 + 1.1 * clamp(tx, 0.0, 1.0), smoothstep(0.45, 0.85, mc)); }
        // 몸 둘레로 번지는 옅은 빛무리 (테두리 대신 퍼지는 빛)
        float hk = 1.0 / (uK * 2.2);
        col += mix(uWarm, uCool, 0.4) * exp(-max(minD, 0.0) * hk) * 0.022 * smoothstep(uPad * 0.95, uPad * 0.35, minD);   // 상자 끝에 닿기 전에 0이 되어 네모 테두리가 안 생김
        col *= 1.0 - uHurt * (0.4 + 0.25 * sin(uTime * 37.0));
        col *= uAlpha * (0.5 + 0.45 * uBright) * uGain;
        { float mx = max(col.r, max(col.g, col.b)); if (mx > 1.2) col *= (1.2 + log(1.0 + (mx - 1.2) * 0.8)) / mx; } // 날개 뿌리처럼 빛이 겹겹이 쌓이는 곳도 하얀 판이 되지 않게 부드럽게 눌러 줌
        col = clamp(col, 0.0, 16.0); // 너무 센 값(무한대)이 번짐 단계에서 네모로 퍼지지 않게
        if (max(col.r, max(col.g, col.b)) < 0.002) discard;
        vec3 pHit = ro + rd * (tFirst > 0.0 ? tFirst : clamp(t, tb.x, tEnd));
        vec4 cp = uVP * uWorld * vec4(pHit, 1.0);
        gl_FragDepth = clamp((cp.z / cp.w) * 0.5 + 0.5, 0.0, 1.0);
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

// 등급 → 몸속 별 밝기
const GRADE_BRIGHT = { 6: 0.16, 5: 0.28, 4: 0.48, 3: 0.75, 2: 1.15, 1: 1.7 };

export class BeastBody {
  constructor(scene, con, stars, light, quality, plight) {
    this.scene = scene;
    this.con = con;
    this.rig = con.body === 'relic' ? relic(con) : RIGS[con.body];
    this.h = RIG_HEIGHT[con.body];
    this.group = new THREE.Group();
    scene.add(this.group);
    this.anim = { phase: Math.random() * 6, move: 0, atk: 0, t: 0 };
    // 입자 표본 뽑기
    const rest = this.rig(this.anim);
    const vols = rest.map((s) => s[0].distanceTo(s[1]) * (s[2] * s[2] + s[3] * s[3] + s[2] * s[3]) + 0.0004);
    const total = vols.reduce((a, b) => a + b, 0);
    const N = quality.high ? 1100 : 600;
    this.parts = [];
    rest.forEach((s, si) => {
      const n = Math.max(12, Math.round((vols[si] / total) * N));
      for (let i = 0; i < n; i++) {
        const u = Math.random();
        this.parts.push({ s: si, t: Math.random(), th: Math.random() * Math.PI * 2, rho: 0.35 + 0.65 * Math.sqrt(u), seed: Math.random(), w: s[4] * (0.5 + Math.random() * 0.8) });
      }
    });
    const n = this.parts.length;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(this.parts.map((p) => p.seed)), 1));
    g.setAttribute('aW', new THREE.BufferAttribute(new Float32Array(this.parts.map((p) => p.w)), 1));
    this.mat = bodyMaterial();
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.group.add(this.points);
    // 빛의 몸 (하나로 이어진 매끈한 형체)
    this.volMat = lightBodyMaterial(!quality || quality.high !== false);
    if (con.body === 'relic') { this.volMat.uniforms.uSoft.value = 0.3; this.volMat.uniforms.uGain.value = 1.1; this.volMat.uniforms.uSat.value = 7; }
    this.vol = new THREE.Mesh(UNIT_BOX, this.volMat);
    this.vol.frustumCulled = false;
    this.vol.renderOrder = 4;
    scene.add(this.vol);
    // 몸속 별: 하늘의 별자리 모양 그대로 몸에 배치
    this._placeStars(rest, stars);
    // 별자리 선 (몸속 별을 잇는 금빛 뼈대)
    const lp = new Float32Array(con.lines.length * 6);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
    this.lineMat = new THREE.LineBasicMaterial({ color: 0xffd48a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.lines = new THREE.LineSegments(lg, this.lineMat);
    this.lines.frustumCulled = false;
    this.group.add(this.lines);
    // 빛: 신수가 주변 풀과 땅을 비춤
    this.light = plight;
    this.setLight(light);
    this.alpha = 0; this.form = 0; this.dissolve = 0;
    this.landing = new THREE.Vector3();
  }

  setLight(light) {
    this.lightSum = light;
    // 크기: 강할수록 적당히 커짐 (하늘을 가리지 않게)
    this.scaleK = clamp(0.85 + 0.42 * Math.log10(1 + light / 10), 0.85, 1.9);
    this.size = (this.con.size * this.scaleK) / this.h;
    this.bright = clamp(0.55 + 0.45 * Math.log10(1 + light / 8), 0.55, 1.6);
  }

  _placeStars(rest, starStates) {
    const con = this.con;
    const loc = con.stars.map((id) => STARS[id].local.clone().normalize());
    const c = loc.reduce((a, v) => a.add(v), new THREE.Vector3()).normalize();
    const e = new THREE.Vector3(0, 0, 1).cross(c).normalize();
    const nn = c.clone().cross(e).normalize();
    const pts2 = loc.map((v) => [-v.dot(e) * (con.facing || 1), v.dot(nn)]);
    const bx = [Infinity, -Infinity], by = [Infinity, -Infinity];
    pts2.forEach(([x, y]) => { bx[0] = Math.min(bx[0], x); bx[1] = Math.max(bx[1], x); by[0] = Math.min(by[0], y); by[1] = Math.max(by[1], y); });
    // 몸 옆모습 범위
    const P = this.parts.map((p) => this._partPos(rest, p, new THREE.Vector3()));
    const ox = [Infinity, -Infinity], oy = [Infinity, -Infinity];
    P.forEach((v) => { ox[0] = Math.min(ox[0], v.x); ox[1] = Math.max(ox[1], v.x); oy[0] = Math.min(oy[0], v.y); oy[1] = Math.max(oy[1], v.y); });
    const pad = 0.12;
    this.inner = con.stars.map((id, i) => {
      const [x, y] = pts2[i];
      const fx = bx[1] > bx[0] ? (x - bx[0]) / (bx[1] - bx[0]) : 0.5, fy = by[1] > by[0] ? (y - by[0]) / (by[1] - by[0]) : 0.5;
      const tx = ox[0] + (ox[1] - ox[0]) * (pad + fx * (1 - 2 * pad)), ty = oy[0] + (oy[1] - oy[0]) * (pad + fy * (1 - 2 * pad));
      let best = 0, bd = Infinity;
      P.forEach((v, k) => { const d = (v.x - tx) ** 2 + (v.y - ty) ** 2 + Math.abs(v.z) * 0.02; if (d < bd) { bd = d; best = k; } });
      const p = this.parts[best];
      return { id, s: p.s, t: p.t, th: p.th, rho: 0.15, grade: starStates[id].grade };
    });
    const n = this.inner.length;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const col = new Float32Array(n * 3); const br = new Float32Array(n); const sd = new Float32Array(n);
    this.inner.forEach((s, i) => { const c = starStates[s.id].color; col.set(c, i * 3); br[i] = GRADE_BRIGHT[s.grade]; sd[i] = Math.random(); });
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aBright', new THREE.BufferAttribute(br, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
    this.starMat = innerStarMaterial();
    this.starPts = new THREE.Points(g, this.starMat);
    this.starPts.frustumCulled = false;
    this.starPts.renderOrder = 5;
    this.group.add(this.starPts);
    this.innerIdx = Object.fromEntries(this.inner.map((s, i) => [s.id, i]));
  }

  _partPos(segs, p, out) {
    const s = segs[p.s];
    const a = s[0], b = s[1];
    tmpA.subVectors(b, a);
    const len = tmpA.length() || 1e-4;
    tmpA.divideScalar(len);
    tmpU.crossVectors(tmpA, Math.abs(tmpA.y) > 0.95 ? V(1, 0, 0) : UP).normalize();
    tmpW.crossVectors(tmpU, tmpA);
    const r = s[2] + (s[3] - s[2]) * p.t;
    out.copy(a).addScaledVector(tmpA, len * p.t);
    out.addScaledVector(tmpU, Math.cos(p.th) * r * p.rho).addScaledVector(tmpW, Math.sin(p.th) * r * p.rho);
    return out;
  }

  update(dt, t, st) {
    // st: { pos, yaw, move, atk, hp(0..1), alpha, hurt }
    const A = this.anim;
    A.t = t; A.move += ((st.move || 0) - A.move) * Math.min(1, dt * 5); A.atk = st.atk || 0;
    A.phase += dt * (1.2 + 7.5 * A.move * (this.con.body === 'hare' ? 0.8 : 1)) * (st.speedMul || 1);
    const segs = this.rig(A);
    const g = this.points.geometry, P = g.attributes.position.array;
    const out = new THREE.Vector3();
    const form = this.form; // 0: 빛 한 점 → 1: 몸
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      this._partPos(segs, p, out);
      // 은은하게 일렁이는 빛 입자
      out.x += Math.sin(t * 1.7 + p.seed * 50) * 0.008; out.y += Math.cos(t * 1.3 + p.seed * 40) * 0.008;
      if (form < 1) {
        const k = clamp(form * 1.6 - p.seed * 0.6, 0, 1);
        const e = k * k * (3 - 2 * k);
        const sy = this.h * 0.5;
        out.set(out.x * e, sy + (out.y - sy) * e + (1 - e) * 6 / this.size, out.z * e);
      }
      if (this.dissolve > 0) out.y += this.dissolve * this.dissolve * (6 + p.seed * 30) / this.size;
      P[i * 3] = out.x; P[i * 3 + 1] = out.y; P[i * 3 + 2] = out.z;
    }
    g.attributes.position.needsUpdate = true;
    {
      const U = this.volMat.uniforms;
      const n = Math.min(segs.length, MAXSEG);
      const e = form < 1 ? clamp((form - 0.25) / 0.75, 0, 1) : 1;
      const lift = this.dissolve > 0 ? (this.dissolve * this.dissolve * 10) / this.size : 0;
      const mn = new THREE.Vector3(Infinity, Infinity, Infinity), mx = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
      for (let i = 0; i < n; i++) {
        const sg = segs[i];
        U.uA.value[i].set(sg[0].x, sg[0].y + lift, sg[0].z);
        U.uB.value[i].set(sg[1].x, sg[1].y + lift, sg[1].z);
        const r0 = sg[2] * e, r1 = sg[3] * e;
        U.uR.value[i].set(r0, r1, sg[5] || 1); // z: 이 마디가 이웃과 녹아 붙는 정도
        for (const [pp, rr] of [[U.uA.value[i], r0], [U.uB.value[i], r1]]) {
          mn.x = Math.min(mn.x, pp.x - rr); mn.y = Math.min(mn.y, pp.y - rr); mn.z = Math.min(mn.z, pp.z - rr);
          mx.x = Math.max(mx.x, pp.x + rr); mx.y = Math.max(mx.y, pp.y + rr); mx.z = Math.max(mx.z, pp.z + rr);
        }
      }
      U.uN.value = n;
      const pad = 0.12 * this.h;
      U.uCen.value.addVectors(mn, mx).multiplyScalar(0.5);
      U.uExt.value.subVectors(mx, mn).addScalar(pad * 2);
      U.uK.value = 0.035 * this.h; U.uPad.value = pad;
      // 가는 몸(사람·뱀·전갈 등)은 빛이 덜 쌓여 흐려 보이므로 굵기에 맞춰 빛을 더 모음
      if (this._gainK == null && e >= 1) {
        let acc = 0, wsum = 0;
        for (let i = 0; i < n; i++) { const sg = segs[i], L = sg[0].distanceTo(sg[1]) + 0.02 * this.h; acc += L * (sg[2] + sg[3]) * 0.5; wsum += L; }
        this._rr = acc / wsum / this.h;
        this._gainK = clamp(Math.pow(0.075 / Math.max(this._rr, 0.015), 0.75), 1, 2.3);
        U.uGain.value *= Math.sqrt(this._gainK); U.uSat.value *= this._gainK * (1 + clamp((this._gainK - 1) / 0.5, 0, 1)); // 가는 몸은 덜 눌린 만큼 다시 채움
      }
    }
    const SP = this.starPts.geometry.attributes.position.array;
    this.inner.forEach((s, i) => {
      this._partPos(segs, s, out);
      if (form < 1) out.multiplyScalar(clamp(form * 1.3, 0, 1));
      if (this.dissolve > 0) out.y += this.dissolve * this.dissolve * 20 / this.size;
      SP[i * 3] = out.x; SP[i * 3 + 1] = out.y; SP[i * 3 + 2] = out.z;
    });
    this.starPts.geometry.attributes.position.needsUpdate = true;
    const LP = this.lines.geometry.attributes.position.array;
    this.con.lines.forEach(([a, b], i) => {
      const ia = this.innerIdx[a], ib = this.innerIdx[b];
      LP.set([SP[ia * 3], SP[ia * 3 + 1], SP[ia * 3 + 2], SP[ib * 3], SP[ib * 3 + 1], SP[ib * 3 + 2]], i * 6);
    });
    this.lines.geometry.attributes.position.needsUpdate = true;
    // 배치
    // 역동적 움직임: 공중으로 뜸(air), 몸을 숙이고 젖힘(tilt), 돌기(spin), 옆으로 기욺(roll), 눌림·늘어남(sq)
    this.group.position.copy(st.pos); this.group.position.y += st.air || 0;
    this.group.rotation.order = 'YZX';
    this.group.rotation.set(st.roll || 0, st.yaw + (st.spin || 0), st.tilt || 0);
    { const q = st.sq || 0; this.group.scale.set(this.size * (1 - q * 0.5), this.size * (1 + q), this.size * (1 - q * 0.5)); }
    this.group.updateMatrixWorld(true);
    this.volMat.uniforms.uWorld.value.copy(this.group.matrixWorld);
    if (st.vp) this.volMat.uniforms.uVP.value.copy(st.vp);
    if (st.cam) this.volMat.uniforms.uCam.value.copy(st.cam).applyMatrix4(tmpM.copy(this.group.matrixWorld).invert());
    const a = st.alpha * (0.45 + 0.55 * (st.hp ?? 1));
    this.mat.uniforms.uAlpha.value = a * 0.07; // 몸속 반짝이: 털처럼 보이지 않게 옅게
    this.mat.uniforms.uBright.value = this.bright;
    this.mat.uniforms.uTime.value = t;
    this.mat.uniforms.uHurt.value = st.hurt || 0;
    this.mat.uniforms.uScale.value = this.size;
    this.volMat.uniforms.uAlpha.value = a * (1 - this.dissolve) * clamp(form * 1.5 - 0.5, 0, 1);
    this.volMat.uniforms.uBright.value = this.bright;
    this.volMat.uniforms.uTime.value = t;
    this.volMat.uniforms.uHurt.value = st.hurt || 0;
    this.starMat.uniforms.uAlpha.value = st.alpha;
    this.starMat.uniforms.uTime.value = t;
    this.lineMat.opacity = st.alpha * 0.22;
    if (this.light) {
      this.light.position.set(st.pos.x, st.pos.y + (st.air || 0) + this.h * 0.6 * this.size, st.pos.z);
      this.light.intensity = LK * st.alpha * (8 + 14 * this.bright) * (0.5 + 0.5 * (st.hp ?? 1));
      this.light.distance = 26 * this.scaleK;
    }
  }
  setPx(px) { this.mat.uniforms.uPx.value = px; this.starMat.uniforms.uPx.value = px; }
  dispose() {
    if (this.light) this.light.intensity = 0;
    this.scene.remove(this.group);
    this.points.geometry.dispose(); this.starPts.geometry.dispose(); this.lines.geometry.dispose();
    this.mat.dispose(); this.starMat.dispose(); this.lineMat.dispose(); this.scene.remove(this.vol); this.volMat.dispose();
  }
}
