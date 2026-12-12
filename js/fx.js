// 빛 효과 입자: 별빛 실, 소환 빛줄기, 타격 불꽃, 새벽에 하늘로 돌아가는 빛
import * as THREE from 'three';

export class FX {
  constructor(scene, max = 12000, o = {}) {
    this.max = max;
    this.p = [];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(max), 1));
    g.setAttribute('aMin', new THREE.BufferAttribute(new Float32Array(max), 1));
    g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uPx: { value: 1 } },
      vertexShader: `attribute vec3 aColor; attribute float aSize; attribute float aMin; uniform float uPx; varying vec3 vC;
        void main(){ vC = aColor; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = clamp(uPx * 500.0 * aSize / -mv.z, aMin * uPx, 150.0 * uPx); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; void main(){ vec2 q = gl_PointCoord*2.0-1.0; float r = dot(q,q); if (r > 1.0) discard; float e = (exp(-r*5.0) - 0.0067) * (1.0 - r); gl_FragColor = vec4(vC * e, 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 7;
    scene.add(this.points);
    // 어둠 입자: 빛에 찢겨 흩어지는 악귀의 검은 조각 (덧셈이 아닌 보통 섞기라 실제로 어둡게 가림)
    this.dmax = Math.round(max * 0.35);
    this.d = [];
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.dmax * 3), 3));
    dg.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(this.dmax), 1));
    dg.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(this.dmax), 1));
    dg.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(this.dmax), 1));
    dg.setAttribute('aR', new THREE.BufferAttribute(new Float32Array(this.dmax), 1));
    dg.setDrawRange(0, 0);
    this.darkMat = new THREE.ShaderMaterial({
      uniforms: { uPx: { value: 1 } },
      vertexShader: `attribute float aA, aSize, aE, aR; uniform float uPx; varying float vA, vE, vR;
        void main(){ vA = aA; vE = aE; vR = aR; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = clamp(uPx * 500.0 * aSize / -mv.z, 1.5 * uPx, 90.0 * uPx); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA, vE, vR; void main(){ vec2 q = gl_PointCoord*2.0-1.0; float r = dot(q,q); float a = exp(-r*3.2) * vA; if (a < 0.01) discard;
        // 가장자리가 빛에 타들어 가는 붉은 잉걸
        vec3 c = mix(vec3(0.006,0.004,0.008), vec3(0.75,0.22,0.05), clamp(vE * 0.6 * smoothstep(0.35, 0.85, r) * smoothstep(0.55, 1.0, cos(atan(q.y, q.x) - vE * 23.0)), 0.0, 1.0)); // 악귀의 공격: 검붉은 핏빛 (보통 섞기라 신수의 하얀 빛 위에서도 붉게 보임)
        c = mix(c, mix(vec3(0.2, 0.0, 0.015), vec3(0.58, 0.025, 0.03), exp(-r * 5.0)), vR); gl_FragColor = vec4(c, a); }`,
      transparent: true, depthWrite: false,
    });
    this.darkPts = new THREE.Points(dg, this.darkMat);
    this.darkPts.frustumCulled = false;
    this.darkPts.renderOrder = 9; // 빛 위에 그려져서 빛 속에서 어둠 조각이 튀는 게 보임
    scene.add(this.darkPts);
    // 번쩍임 조명: 공격이 닿을 때 주변 땅·나무를 잠깐 밝힘
    this.flashes = [];
    for (let i = 0; i < (o.flashLights ?? 4); i++) { const l = new THREE.PointLight(0xffffff, 0, 40, 1.7); scene.add(l); this.flashes.push({ l, t: 0, life: 0, I: 0, delay: 0 }); }
    // 빛기둥: 하늘에서 땅으로 내리꽂히는 한 줄기 빛 (카메라를 향해 세운 판)
    this.pillars = [];
    const pg = new THREE.PlaneGeometry(1, 1, 1, 24); pg.translate(0, 0.5, 0);
    for (let i = 0; i < 34; i++) {
      const m = new THREE.ShaderMaterial({
        uniforms: { uA: { value: 0 }, uC: { value: new THREE.Color(1, 0.9, 0.7) }, uF: { value: 0 }, uW: { value: 1 }, uH: { value: 100 }, uT: { value: 0 }, uDir: { value: new THREE.Vector3(0, 1, 0) }, uWT: { value: 1 }, uSoft: { value: 0 }, uK: { value: 0 } },
        vertexShader: /* glsl */`
          uniform float uW, uH, uWT; uniform vec3 uDir; varying vec2 vUv;
          void main(){
            vUv = uv;
            vec3 base = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            vec3 up = normalize(uDir); // 기둥 방향: 기본은 곧게 위, 소환 때는 땅에서 별자리 중앙 쪽
            vec3 p = base + up * position.y * uH;
            vec3 toCam = normalize(cameraPosition - p); vec3 side = normalize(cross(up, toCam));
            vec3 wp = p + side * position.x * uW * mix(1.0, uWT, position.y); // 먼 위쪽은 굵게 해서 화면에서 가늘어지지 않게
            gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
          }`,
        fragmentShader: /* glsl */`
          uniform float uA, uF, uT, uSoft, uK; uniform vec3 uC; varying vec2 vUv;
          void main(){
            float x = abs(vUv.x - 0.5) * 2.0;
            float y = vUv.y;
            // 내려오는 빛의 앞머리(uF)까지만 보임, 앞머리는 밝고 위로 갈수록 옅어짐
            float sH = pow(1.0 - uF, 3.0); if (uK > 0.0) { float sg = 1.0 - uF; sH = sg * uK / ((1.0 - sg) + sg * uK); } // uK: 가까운 끝/먼 끝 거리 비 → 화면에서 고르게 다가옴
            float head = smoothstep(sH - 0.01 - sH * 0.04, sH + 0.002, y); // 먼 위쪽은 화면에서 짧게 보이니 머리가 땅 가까이로 갈수록 천천히 (화면에서 고르게 내려옴)
            float core = exp(-x * x * 60.0) * 1.2 + exp(-x * x * 7.0) * 0.35 + exp(-x * 2.5) * 0.08;
            float flick = 0.85 + 0.15 * sin(y * 40.0 - uT * 30.0);
            float fade = smoothstep(0.0, 0.08, y) * (0.35 + 0.65 * smoothstep(1.0, 0.0, y)) * mix(1.0, pow(smoothstep(1.0, 0.0, y), 1.5), uSoft); // uSoft: 짧은 빛은 위끝이 완전히 사라짐
            float glowBase = exp(-y * 28.0) * 0.6;
            vec3 c = uC * (core * flick * fade + glowBase * exp(-x * 3.0)) * head * uA * smoothstep(1.0, 0.6, x); // 판 가장자리 전에 0이 되어 네모난 빛기둥 테두리가 안 보임
            gl_FragColor = vec4(c, 1.0);
          }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(pg, m); mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 8;
      scene.add(mesh);
      this.pillars.push({ mesh, t: 0, life: 0, delay: 0, on: false });
    }
  }
  // 빛기둥 하나 (x,y,z 땅 위치, h 높이, w 굵기)
  pillar(x, y, z, o = {}) {
    const p = this.pillars.find((q) => !q.on) || this.pillars[0];
    p.on = true; p.t = 0; p.life = o.life || 1.6; p.delay = o.delay || 0; p.fall = o.fall || 0.35; p.hold = o.hold || 0;
    p.mesh.position.set(x, y, z);
    const u = p.mesh.material.uniforms;
    u.uH.value = o.h || 400; u.uW.value = o.w || 6; u.uWT.value = o.wt || 1; u.uSoft.value = o.soft || 0; u.uK.value = o.persp || 0; u.uDir.value.copy(o.dir || new THREE.Vector3(0, 1, 0)); u.uC.value.setRGB(...(o.c || [1, 0.9, 0.7])); u.uA.value = 0; u.uF.value = 0;
  }
  // 별에서 출발해 꼬리를 끌며 흐르는 빛줄기 하나 (점을 촘촘히 이어 하나의 선처럼)
  streak(o) {
    const M = o.n || 26;
    for (let j = 0; j < M; j++) {
      const k = j / M, fall = Math.pow(1 - k, 1.6);
      this.path({ p0: o.p0, p1: o.p1, p2: o.p2, p3: o.p3, life: o.life || 1.8, delay: (o.delay || 0) + j * (o.gap || 0.007), s: (o.s || 0.5) * (0.25 + 0.75 * fall), min: (o.min || 2.4) * (0.35 + 0.65 * fall), c: (o.c || [1, 0.9, 0.7]).map((v) => v * (0.15 + 0.85 * fall)), ease: o.ease ?? 1, persp: o.persp || 0 });
    }
  }
  // 어둠 조각 하나
  dark(o) {
    if (this.d.length >= this.dmax) return;
    this.d.push({ x: o.x, y: o.y, z: o.z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, life: 0, max: o.life || 1, s: o.s || 0.5, grow: o.grow ?? 1.5, a: o.a ?? 0.8, e: o.e ?? 0.6, drag: o.drag ?? 0.88, g: o.g ?? 0.5, delay: o.delay || 0, r: o.r || 0 });
  }
  // 어둠이 찢겨 사방으로 흩어짐 (dir 쪽으로 더 많이)
  darkBurst(x, y, z, n, speed = 7, s = 0.5, life = 1.1, dir = null, delay = 0, ember = 0.45, spread = s) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, b = Math.random() * 2 - 1, r = Math.sqrt(1 - b * b), v = speed * (0.25 + Math.random());
      let vx = Math.cos(a) * r * v, vy = b * v * 0.3 + 0.6, vz = Math.sin(a) * r * v;
      if (dir) { vx += dir[0] * speed * 0.9; vz += dir[1] * speed * 0.9; }
      this.dark({ x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread * 0.6, z: z + (Math.random() - 0.5) * spread, vx, vy, vz, s: s * (0.5 + Math.random()), life: life * (0.6 + Math.random() * 0.8), e: Math.random() < ember ? 0.8 + Math.random() * 0.8 : 0, delay }); // 몇 조각만 가장자리가 타들어 감 (전부 그러면 주황 고리 덩어리가 됨)
    }
  }
  // 번쩍임 조명
  flash(x, y, z, c = [1, 0.92, 0.75], I = 600, range = 45, life = 0.35, delay = 0) {
    if (!this.flashes.length) return;
    const f = this.flashes.reduce((m, q) => (q.t / Math.max(q.life, 1e-3) > m.t / Math.max(m.life, 1e-3) || !q.life ? q : m), this.flashes[0]);
    f.l.position.set(x, y, z); f.l.color.setRGB(c[0], c[1], c[2]); f.l.distance = range; f.t = 0; f.life = life; f.I = I; f.delay = delay;
  }
  // 빛의 베기: 중심 c에서 평면(u,v) 위 반지름 R인 호를 a0→a1로 쓸고 지나감
  slash(o) {
    const T = o.sweep ?? 0.12, arc = o.R * Math.abs(o.a1 - o.a0);
    const M = Math.min(200, Math.max(o.n || 34, Math.ceil(arc / ((o.s || 0.35) * 0.12)))); // 가는 끝자락도 점선으로 끊기지 않게 촘촘히
    const c = o.c, u = o.u, v = o.v, R = o.R;
    const col = o.col || [1, 0.92, 0.75];
    for (let j = 0; j < M; j++) {
      const k = j / (M - 1), th = o.a0 + (o.a1 - o.a0) * k;
      const w = Math.sin(Math.PI * Math.min(1, k * 1.15)) ** 0.7; // 가운데 굵고 양끝 가늘게
      const rr = R * (1 + (o.taper || 0) * (k - 0.5));
      const x = c.x + (u.x * Math.cos(th) + v.x * Math.sin(th)) * rr, y = c.y + (u.y * Math.cos(th) + v.y * Math.sin(th)) * rr, z = c.z + (u.z * Math.cos(th) + v.z * Math.sin(th)) * rr;
      const d = (o.delay || 0) + k * T;
      this.spawn({ x, y, z, s: (o.s || 0.35) * (0.3 + 0.7 * w), min: (o.min || 3) * (0.3 + 0.7 * w), life: o.life || 0.28, c: col, drag: 1, delay: d });
      this.spawn({ x, y, z, s: (o.s || 0.35) * 2.6 * w, min: 4, life: (o.life || 0.28) * 0.8, c: col.map((q) => q * 0.16), drag: 1, delay: d });
    }
  }
  // 핏빛 베기: slash와 같은 호를 검붉은 보통 섞기 입자로 (밝은 신수 몸 위에서도 붉게 보임)
  redSlash(o) {
    const T = o.sweep ?? 0.1, arc = o.R * Math.abs(o.a1 - o.a0);
    const M = Math.min(120, Math.max(o.n || 30, Math.ceil(arc / ((o.s || 0.35) * 0.25))));
    const c = o.c, u = o.u, v = o.v, R = o.R;
    for (let j = 0; j < M; j++) {
      const k = j / (M - 1), th = o.a0 + (o.a1 - o.a0) * k, w = Math.sin(Math.PI * Math.min(1, k * 1.15)) ** 0.7;
      const x = c.x + (u.x * Math.cos(th) + v.x * Math.sin(th)) * R, y = c.y + (u.y * Math.cos(th) + v.y * Math.sin(th)) * R, z = c.z + (u.z * Math.cos(th) + v.z * Math.sin(th)) * R;
      this.dark({ x, y, z, s: (o.s || 0.35) * (0.35 + 0.65 * w), life: o.life || 0.4, a: o.a ?? 0.9, e: 0, r: 1, grow: 0.3, drag: 1, g: -1.5, delay: (o.delay || 0) + k * T });
    }
  }
  // 자유 입자
  spawn(o) {
    if (this.p.length >= this.max) return;
    this.p.push({ x: o.x, y: o.y, z: o.z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, life: 0, max: o.life || 1, c: o.c || [1, 0.9, 0.7], s: o.s || 0.1,
      min: o.min ?? 1.5, drag: o.drag ?? 0.9, g: o.g || 0, fade: o.fade ?? 1, delay: o.delay || 0 });
  }
  // 곡선을 따라 흐르는 빛 (3차 베지어)
  path(o) {
    if (this.p.length >= this.max) return;
    this.p.push({ path: [o.p0, o.p1, o.p2, o.p3], life: 0, max: o.life || 1.5, delay: o.delay || 0, c: o.c || [1, 0.88, 0.62], s: o.s || 0.2, min: o.min ?? 2, jitter: o.jitter || 0, seed: Math.random(), x: 0, y: 0, z: 0, ease: o.ease ?? 1, persp: o.persp || 0, solid: o.solid || 0, onEnd: o.onEnd });
  }
  burst(x, y, z, n, c, speed = 6, s = 0.12, life = 0.7, delay = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, b = Math.random() * 2 - 1, r = Math.sqrt(1 - b * b), v = speed * (0.3 + Math.random());
      this.spawn({ x, y, z, vx: Math.cos(a) * r * v, vy: Math.abs(b) * v * 0.8 + 1, vz: Math.sin(a) * r * v, c, s: s * (0.5 + Math.random()), life: life * (0.6 + Math.random() * 0.8), drag: 0.92, g: -4, delay });
    }
  }
  update(dt) {
    for (const p of this.pillars) {
      if (!p.on) continue;
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.t += dt; p.mesh.visible = true;
      const u = p.mesh.material.uniforms, f = p.t / p.life;
      u.uF.value = Math.min(1, p.t / p.fall);
      const fh = p.hold ? Math.max(0, (p.t - p.hold) / Math.max(0.01, p.life - p.hold)) : f; // hold: 그때까지는 밝게 있다가 사라짐
      u.uA.value = Math.min(1, p.t * 12) * Math.pow(Math.max(0, 1 - fh), 1.5);
      u.uT.value = p.t;
      if (f >= 1) { p.on = false; p.mesh.visible = false; }
    }
    for (const f of this.flashes) {
      if (f.delay > 0) { f.delay -= dt; continue; }
      if (!f.life) continue;
      f.t += dt; const q = f.t / f.life;
      f.l.intensity = q >= 1 ? 0 : f.I * Math.min(1, f.t * 30) * Math.pow(1 - q, 2);
      if (q >= 1) f.life = 0;
    }
    {
      const DP = this.darkPts.geometry.attributes.position.array, DA = this.darkPts.geometry.attributes.aA.array, DS = this.darkPts.geometry.attributes.aSize.array, DE = this.darkPts.geometry.attributes.aE.array, DR = this.darkPts.geometry.attributes.aR.array;
      let k = 0; const alive = [];
      for (const p of this.d) {
        if (p.delay > 0) { p.delay -= dt; if (p.delay > 0) { alive.push(p); continue; } p.life = -p.delay - dt; p.delay = 0; }
        p.life += dt; if (p.life >= p.max) continue; alive.push(p);
        const f = p.life / p.max, dr = Math.pow(p.drag, dt * 60);
        p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr + p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        DP[k * 3] = p.x; DP[k * 3 + 1] = p.y; DP[k * 3 + 2] = p.z;
        DA[k] = p.a * Math.min(1, f * 10) * (1 - f) * (1 - f); DS[k] = p.s * (1 + p.grow * f); DE[k] = p.e * (1 - f); DR[k] = p.r;
        k++;
      }
      this.d = alive;
      const g = this.darkPts.geometry; g.setDrawRange(0, k);
      for (const n of ['position', 'aA', 'aSize', 'aE', 'aR']) g.attributes[n].needsUpdate = true;
    }
    const P = this.points.geometry.attributes.position.array, C = this.points.geometry.attributes.aColor.array;
    const S = this.points.geometry.attributes.aSize.array, M = this.points.geometry.attributes.aMin.array;
    let k = 0;
    const alive = [];
    for (const p of this.p) {
      // 대기 시간이 프레임 중간에 끝나면 남은 시간만큼 먼저 진행 (프레임마다 알갱이가 뭉쳐 구슬처럼 끊겨 보이지 않게)
      if (p.delay > 0) { p.delay -= dt; if (p.delay > 0) { alive.push(p); continue; } p.life = -p.delay - dt; p.delay = 0; }
      p.life += dt;
      if (p.life >= p.max) { if (p.onEnd) p.onEnd(p); continue; }
      alive.push(p);
      let f = p.life / p.max;
      if (p.path) {
        let s = p.ease === 3 ? f * (0.45 + 0.55 * f) : p.ease === 2 ? f * f * (0.35 + 0.65 * f) : p.ease ? f * f * (3 - 2 * f) : f; // 2: 떨어지듯 처음엔 느리게 점점 빠르게
        // persp: 먼 하늘에서 가까운 땅 쪽으로 곧게 오는 빛 — 화면에서 고른 빠르기로 보이게 (먼 쪽은 순식간에 지나감)
        const [a, b, c, d] = p.path;
        if (p.persp) { s = f / (p.persp * (1 - f) + f); p.x = a.x + (d.x - a.x) * s; p.y = a.y + (d.y - a.y) * s; p.z = a.z + (d.z - a.z) * s; } else {
          const u = 1 - s, w0 = u * u * u, w1 = 3 * u * u * s, w2 = 3 * u * s * s, w3 = s * s * s;
          p.x = a.x * w0 + b.x * w1 + c.x * w2 + d.x * w3;
          p.y = a.y * w0 + b.y * w1 + c.y * w2 + d.y * w3;
          p.z = a.z * w0 + b.z * w1 + c.z * w2 + d.z * w3;
        }
        if (p.jitter) { p.x += Math.sin(p.life * 9 + p.seed * 40) * p.jitter; p.z += Math.cos(p.life * 8 + p.seed * 30) * p.jitter; }
      } else {
        const dr = Math.pow(p.drag, dt * 60);
        p.vx *= dr; p.vy = p.vy * dr + p.g * dt; p.vz *= dr;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      }
      const a = p.path ? (p.solid ? 1 : Math.min(1, (1 - f) * 4) * Math.min(1, f * 8)) : (p.fade ? (1 - f) * (1 - f) : 1);
      P[k * 3] = p.x; P[k * 3 + 1] = p.y; P[k * 3 + 2] = p.z;
      C[k * 3] = p.c[0] * a; C[k * 3 + 1] = p.c[1] * a; C[k * 3 + 2] = p.c[2] * a;
      S[k] = p.s; M[k] = p.min;
      k++;
      if (k >= this.max) break;
    }
    this.p = alive;
    const g = this.points.geometry;
    g.setDrawRange(0, k);
    for (const n of ['position', 'aColor', 'aSize', 'aMin']) g.attributes[n].needsUpdate = true;
  }
  setPx(px) { this.mat.uniforms.uPx.value = px; this.darkMat.uniforms.uPx.value = px; }
}
