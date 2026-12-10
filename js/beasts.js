// 신수의 몸: 종마다 따로 만든 관절 뼈대 + 빛 입자로 채운 반투명한 몸 + 몸속에 박힌 별(등급대로 빛남)
// 프로토타입은 코드로 깎은 몸. 무료 3D 모델·Meshy 모델이 들어오면 Rig만 바꾸면 됨.
import * as THREE from 'three';
import { clamp } from './util.js';
import { STARS } from './data.js';

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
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
    S.push([hip, sh, p.torso[0] * br, p.torso[1] * br, 1]);
    const mid = hip.clone().lerp(sh, 0.5); mid.y -= p.belly || 0;
    S.push([hip.clone().lerp(sh, 0.15), mid, p.torso[0] * 0.9 * br, p.torso[1] * 0.95 * br, 0.6]);
    const headDip = atk * (p.headDip || 0.1);
    const neckTop = V(sh.x + p.neck[0], sh.y + p.neck[1] - headDip, 0);
    S.push([sh, neckTop, p.neckR[0], p.neckR[1], 0.9]);
    const snout = V(neckTop.x + p.head[0], neckTop.y + p.head[1] - headDip * 0.5, 0);
    S.push([neckTop, snout, p.headR[0], p.headR[1], 1.2]);
    for (const e of p.ears || []) S.push([V(neckTop.x + e[0], neckTop.y + e[1], e[2]), V(neckTop.x + e[3], neckTop.y + e[4], e[5]), e[6], e[7], 0.8]);
    for (const h of p.horns || []) {
      const b = V(neckTop.x + h[0], neckTop.y + h[1], h[2]);
      const m = V(neckTop.x + h[3], neckTop.y + h[4], h[5]);
      const t = V(neckTop.x + h[6], neckTop.y + h[7], h[8]);
      S.push([b, m, 0.05, 0.035, 1.1], [m, t, 0.035, 0.012, 1.3]);
    }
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
    });
    if (p.mane) S.push([V(sh.x - 0.02, sh.y + 0.05, 0), V(neckTop.x - 0.02, neckTop.y + 0.02, 0), p.mane, p.mane * 0.8, 0.9]);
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
    S.push([neck, head, 0.1, 0.11, 1.2]);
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
      if (side < 0 && p.shield) S.push([V(hand.x + 0.05, hand.y + 0.25, hand.z - 0.05), V(hand.x + 0.05, hand.y - 0.3, hand.z - 0.05), 0.2, 0.18, 0.55]);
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
    for (let k = 0; k < 4; k++) { // 깃털
      const q = 0.25 + k * 0.25; const b = V(root.x + (e.x - root.x) * q * 2, 0, 0); b.y = root.y + (t.y - root.y) * q; b.z = root.z + (t.z - root.z) * q;
      S.push([b, V(b.x - 0.28 * span, b.y - 0.04, b.z + side * 0.02), 0.03 * span, 0.008, 0.55]);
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
      const wave = Math.sin(A.t * 2.2 + A.phase - f * 7) * (0.18 + 0.12 * A.move) * (0.3 + f);
      const lift = i < 3 ? (3 - i) * 0.12 + A.atk * 0.12 : 0;
      const cur = V(x, 0.08 + lift + (p.fly ? 0.35 + Math.sin(A.t + f * 4) * 0.06 : 0), wave);
      const r = (0.09 + 0.05 * Math.sin(f * Math.PI)) * (1 - f * 0.7) * p.b;
      if (prev) S.push([prev, cur, prev.r, r, i < 2 ? 1.2 : 0.8]);
      cur.r = r; prev = cur;
    }
    const h = V(1.0, 0.45 + A.atk * 0.12 + (p.fly ? 0.35 : 0), 0);
    S.push([V(0.9, 0.44 + A.atk * 0.12 + (p.fly ? 0.35 : 0), 0), h, 0.08 * p.b, 0.05 * p.b, 1.3]);
    if (p.horns) for (const z of [-1, 1]) S.push([V(0.94, h.y + 0.04, z * 0.04), V(0.86, h.y + 0.16, z * 0.09), 0.02, 0.006, 1.2]);
    if (p.fly) wingPair(S, V(0.65, 0.75, 0), A, 0.7, 0.6);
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
  return (A) => {
    const S = []; const y = 0.14;
    S.push([V(-0.25, y, 0), V(0.25, y + 0.02, 0), 0.13, 0.16, 1]);
    for (let i = 0; i < 4; i++) for (const z of [-1, 1]) {
      const x = 0.15 - i * 0.12; const s = Math.sin(A.phase * 2 + i + (z > 0 ? 1.5 : 0)) * 0.05 * A.move;
      const k = V(x + s, y + 0.08, z * 0.28), f = V(x + 0.05 + s, 0, z * 0.42);
      S.push([V(x, y, z * 0.1), k, 0.03, 0.025, 0.5], [k, f, 0.025, 0.012, 0.5]);
    }
    for (const z of [-1, 1]) { // 집게
      const a = V(0.48, y + 0.03 + A.atk * 0.08, z * 0.22), c = V(0.68, y + 0.05 + A.atk * 0.12, z * 0.16);
      S.push([V(0.25, y, z * 0.1), a, 0.035, 0.03, 0.8], [a, c, 0.07, 0.03, 1.1]);
    }
    if (!p.crab) {
      let prev = V(-0.25, y, 0);
      for (let i = 1; i <= 6; i++) {
        const ang = (i / 6) * (2.4 + A.atk * 0.5) + Math.sin(A.t * 1.5) * 0.05;
        const cur = V(-0.25 - Math.sin(ang) * 0.2 * i * 0.5, y + (1 - Math.cos(ang)) * 0.17 * i * 0.5, 0);
        S.push([prev, cur, 0.06 * (1 - i * 0.08), 0.05 * (1 - i * 0.08), 0.9]); prev = cur;
      }
      S.push([prev, V(prev.x + 0.12, prev.y - 0.06, 0), 0.03, 0.005, 1.5]);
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
// 사물 별자리: 별 배치를 그대로 깎아 만든, 천천히 돌며 떠 있는 빛의 유물
function relic(con) {
  const loc = con.stars.map((id) => STARS[id].local.clone().normalize());
  const c = loc.reduce((a, v) => a.add(v), new THREE.Vector3()).normalize();
  const e = new THREE.Vector3(0, 0, 1).cross(c).normalize(); const nn = c.clone().cross(e).normalize();
  const p2 = loc.map((v) => [-v.dot(e), v.dot(nn)]);
  const xs = p2.map((p) => p[0]), ys = p2.map((p) => p[1]);
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const sc = 1 / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1e-3);
  const P = Object.fromEntries(con.stars.map((id, i) => [id, [(p2[i][0] - cx) * sc, (p2[i][1] - cy) * sc]]));
  return (A) => {
    const S = []; const spin = A.t * 0.35; const y0 = 0.75 + Math.sin(A.t * 0.9) * 0.06;
    const tw = (x, y) => V(Math.cos(spin) * x, y0 + y, Math.sin(spin) * x);
    for (const [a, b] of con.lines) { const pa = P[a], pb = P[b]; S.push([tw(pa[0], pa[1]), tw(pb[0], pb[1]), 0.045, 0.045, 1]); }
    for (const id of con.stars) { const q = P[id]; const v = tw(q[0], q[1]); S.push([v, V(v.x, v.y + 0.001, v.z), 0.07, 0.07, 1.3]); }
    S.push([V(0, 0.05, 0), V(0, y0 - 0.45, 0), 0.01, 0.06, 0.25]); // 아래로 흐르는 빛줄기
    return S;
  };
}
const HORSE = { hip: [-0.45, 0.92], sh: [0.35, 0.98], torso: [0.19, 0.22], belly: 0.03, neck: [0.2, 0.36], neckR: [0.12, 0.08], head: [0.24, -0.14], headR: [0.09, 0.05],
  ears: [[0.0, 0.05, -0.04, -0.02, 0.14, -0.05, 0.025, 0.01], [0.0, 0.05, 0.04, -0.02, 0.14, 0.05, 0.025, 0.01]], legZ: 0.12, leg: [0.46, 0.46], legR: [0.08, 0.05, 0.035],
  tail: [0.16, -0.2, 0.1, -0.3], tailR: [0.05, 0.04, 0.02], tailSpeed: 2, lunge: 0.2, headDip: 0.15, mane: 0.07 };

const RIGS = {
  bear: quadruped({ hip: [-0.48, 0.56], sh: [0.34, 0.64], torso: [0.27, 0.31], belly: 0.04, neck: [0.2, 0.04], neckR: [0.2, 0.15], head: [0.24, -0.04], headR: [0.15, 0.07],
    ears: [[0.02, 0.12, -0.08, 0.0, 0.2, -0.09, 0.05, 0.03], [0.02, 0.12, 0.08, 0.0, 0.2, 0.09, 0.05, 0.03]], legZ: 0.17, leg: [0.3, 0.27], legR: [0.13, 0.1, 0.085],
    tail: [0.08, 0.04, 0.04, -0.02], tailR: [0.05, 0.04, 0.02], lunge: 0.12, stomp: true, headDip: 0.08 }),
  dog: quadruped({ hip: [-0.42, 0.62], sh: [0.3, 0.66], torso: [0.14, 0.19], belly: 0.06, neck: [0.17, 0.22], neckR: [0.11, 0.08], head: [0.27, -0.05], headR: [0.09, 0.035],
    ears: [[-0.02, 0.06, -0.05, -0.04, 0.2, -0.06, 0.035, 0.01], [-0.02, 0.06, 0.05, -0.04, 0.2, 0.06, 0.035, 0.01]], legZ: 0.1, leg: [0.33, 0.32], legR: [0.07, 0.05, 0.035],
    tail: [0.22, 0.12, 0.2, 0.06], tailR: [0.045, 0.03, 0.012], tailSpeed: 6, lunge: 0.22, headDip: 0.14 }),
  bull: quadruped({ hip: [-0.5, 0.62], sh: [0.34, 0.7], torso: [0.27, 0.32], belly: 0.08, neck: [0.2, -0.02], neckR: [0.24, 0.17], head: [0.2, -0.17], headR: [0.14, 0.1],
    ears: [[-0.02, 0.04, -0.12, -0.04, 0.05, -0.22, 0.04, 0.02], [-0.02, 0.04, 0.12, -0.04, 0.05, 0.22, 0.04, 0.02]],
    horns: [[0.0, 0.08, -0.1, 0.02, 0.18, -0.3, 0.14, 0.32, -0.26], [0.0, 0.08, 0.1, 0.02, 0.18, 0.3, 0.14, 0.32, 0.26]],
    legZ: 0.17, leg: [0.32, 0.3], legR: [0.11, 0.08, 0.06], tail: [0.05, -0.2, 0.03, -0.25], tailR: [0.03, 0.02, 0.03], lunge: 0.3, headDip: 0.2 }),
  hare: quadruped({ hip: [-0.22, 0.36], sh: [0.14, 0.4], torso: [0.21, 0.16], belly: 0.0, neck: [0.1, 0.12], neckR: [0.09, 0.1], head: [0.16, -0.02], headR: [0.11, 0.05],
    ears: [[-0.03, 0.08, -0.04, -0.12, 0.5, -0.07, 0.045, 0.02], [-0.03, 0.08, 0.04, -0.1, 0.48, 0.08, 0.045, 0.02]], legZ: 0.1, leg: [0.17, 0.2], legR: [0.07, 0.05, 0.03],
    tail: [0.07, 0.04, 0.03, 0.02], tailR: [0.06, 0.05, 0.02], hop: true, lunge: 0.1 }),
  hunter: biped({ waist: 0.15, chest: 0.2, club: true, shield: true }),
  queen: biped({ waist: 0.12, chest: 0.15, robe: true, crown: true, armOut: 0.25 }),
  twins: twins({}),
  perseus: biped({ waist: 0.14, chest: 0.19, club: true, shield: true, cape: true }),
  charioteer: biped({ waist: 0.14, chest: 0.18, armOut: 0.5, cape: true }),
  king: biped({ waist: 0.15, chest: 0.19, robe: true, crown: true, armOut: 0.2 }),
  lion: quadruped({ hip: [-0.45, 0.6], sh: [0.32, 0.66], torso: [0.2, 0.25], belly: 0.03, neck: [0.16, 0.14], neckR: [0.2, 0.16], head: [0.2, -0.06], headR: [0.12, 0.07],
    ears: [[0.0, 0.08, -0.07, -0.02, 0.14, -0.08, 0.03, 0.02], [0.0, 0.08, 0.07, -0.02, 0.14, 0.08, 0.03, 0.02]], legZ: 0.13, leg: [0.32, 0.3], legR: [0.1, 0.075, 0.055],
    tail: [0.25, -0.05, 0.25, 0.05], tailR: [0.035, 0.03, 0.05], tailSpeed: 2, lunge: 0.22, headDip: 0.1, mane: 0.24, stomp: true }),
  wolf: quadruped({ hip: [-0.42, 0.62], sh: [0.3, 0.66], torso: [0.15, 0.2], belly: 0.06, neck: [0.17, 0.2], neckR: [0.12, 0.08], head: [0.25, -0.06], headR: [0.09, 0.03],
    ears: [[-0.02, 0.06, -0.05, -0.03, 0.18, -0.06, 0.035, 0.01], [-0.02, 0.06, 0.05, -0.03, 0.18, 0.06, 0.035, 0.01]], legZ: 0.1, leg: [0.33, 0.32], legR: [0.07, 0.05, 0.035],
    tail: [0.25, -0.12, 0.2, -0.05], tailR: [0.07, 0.08, 0.03], tailSpeed: 3, lunge: 0.22, headDip: 0.14 }),
  horse: quadruped(HORSE),
  pegasus: quadruped({ ...HORSE, wings: 1.3 }),
  unicorn: quadruped({ ...HORSE, horns: [[0.06, 0.06, 0, 0.14, 0.2, 0, 0.22, 0.36, 0]] }),
  goat: quadruped({ hip: [-0.36, 0.55], sh: [0.28, 0.6], torso: [0.15, 0.19], belly: 0.04, neck: [0.14, 0.2], neckR: [0.1, 0.07], head: [0.18, -0.1], headR: [0.08, 0.04],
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
const RIG_HEIGHT = { bear: 0.86, dog: 1.0, bull: 0.95, hare: 1.0, hunter: 2.0, queen: 2.0, twins: 2.0, perseus: 2.0, charioteer: 2.0, king: 2.0,
  lion: 1.0, wolf: 0.95, horse: 1.45, pegasus: 1.6, unicorn: 1.6, goat: 0.95, giraffe: 2.6, lizard: 0.4, bird: 0.85, swan: 0.95, peacock: 0.85,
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
        c = mix(c, c * vec3(1.6, 0.45, 0.4), uHurt * 0.7);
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
        gl_PointSize = clamp(uPx * 420.0 * (0.018 + 0.03 * aSeed) * uScale / -mv.z, 1.0, 9.0 * uPx);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uAlpha, uBright, uHurt;
      varying float vI; varying float vSeed;
      void main(){
        vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q);
        float e = exp(-r * 4.0) * vI * uAlpha * uBright;
        vec3 c = mix(vec3(0.62, 0.74, 1.0), vec3(1.0, 0.9, 0.72), vSeed * vSeed);
        c = mix(c, vec3(1.0, 0.35, 0.3), uHurt * 0.6);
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
        if (vSp > 0.0) { sp = (exp(-abs(uv.y) * vS * 0.2) * (1.0 - abs(uv.x)) + exp(-abs(uv.x) * vS * 0.2) * (1.0 - abs(uv.y))) * vSp; }
        float e = (core * (0.4 + vI * 1.4) + halo + sp) * uAlpha;
        if (e < 0.003) discard;
        gl_FragColor = vec4(vC * e, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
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
    // 빛의 몸 부피
    const nseg = rest.length;
    const vg = new THREE.InstancedBufferGeometry();
    vg.setIndex(CAPSULE.index.clone()); vg.setAttribute('position', CAPSULE.attributes.position.clone()); vg.setAttribute('normal', CAPSULE.attributes.normal.clone());
    vg.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(nseg * 3), 3));
    vg.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(nseg * 3), 3));
    vg.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(nseg * 2), 2));
    vg.setAttribute('aW', new THREE.InstancedBufferAttribute(new Float32Array(nseg), 1));
    vg.instanceCount = nseg;
    this.volMat = volumeMaterial();
    this.vol = new THREE.Mesh(vg, this.volMat);
    this.vol.frustumCulled = false;
    this.vol.renderOrder = 4;
    this.group.add(this.vol);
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
      const vg = this.vol.geometry, VA = vg.attributes.aA.array, VB = vg.attributes.aB.array, VR = vg.attributes.aR.array, VW = vg.attributes.aW.array;
      const n = Math.min(segs.length, vg.instanceCount);
      const e = form < 1 ? clamp((form - 0.35) / 0.65, 0, 1) : 1;
      const lift = this.dissolve > 0 ? (this.dissolve * this.dissolve * 10) / this.size : 0;
      for (let i = 0; i < n; i++) {
        const sg = segs[i];
        VA[i * 3] = sg[0].x; VA[i * 3 + 1] = sg[0].y + lift; VA[i * 3 + 2] = sg[0].z;
        VB[i * 3] = sg[1].x; VB[i * 3 + 1] = sg[1].y + lift; VB[i * 3 + 2] = sg[1].z;
        VR[i * 2] = sg[2] * 0.92 * e; VR[i * 2 + 1] = sg[3] * 0.92 * e; VW[i] = sg[4];
      }
      vg.attributes.aA.needsUpdate = vg.attributes.aB.needsUpdate = vg.attributes.aR.needsUpdate = vg.attributes.aW.needsUpdate = true;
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
    this.group.position.copy(st.pos);
    this.group.rotation.set(0, st.yaw, 0);
    this.group.scale.setScalar(this.size);
    const a = st.alpha * (0.45 + 0.55 * (st.hp ?? 1));
    this.mat.uniforms.uAlpha.value = a;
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
      this.light.position.set(st.pos.x, st.pos.y + this.h * 0.6 * this.size, st.pos.z);
      this.light.intensity = st.alpha * (18 + 30 * this.bright) * (0.5 + 0.5 * (st.hp ?? 1));
      this.light.distance = 26 * this.scaleK;
    }
  }
  setPx(px) { this.mat.uniforms.uPx.value = px; this.starMat.uniforms.uPx.value = px; }
  dispose() {
    if (this.light) this.light.intensity = 0;
    this.scene.remove(this.group);
    this.points.geometry.dispose(); this.starPts.geometry.dispose(); this.lines.geometry.dispose();
    this.mat.dispose(); this.starMat.dispose(); this.lineMat.dispose(); this.vol.geometry.dispose(); this.volMat.dispose();
  }
}
