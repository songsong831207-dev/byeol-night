// 빛 효과 입자: 별빛 실, 소환 빛줄기, 타격 불꽃, 새벽에 하늘로 돌아가는 빛
import * as THREE from 'three';

export class FX {
  constructor(scene, max = 12000) {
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
        void main(){ vC = aColor; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = clamp(uPx * 500.0 * aSize / -mv.z, aMin * uPx, 60.0 * uPx); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; void main(){ vec2 q = gl_PointCoord*2.0-1.0; float r = dot(q,q); float e = exp(-r*5.0); if (e < 0.01) discard; gl_FragColor = vec4(vC * e, 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 7;
    scene.add(this.points);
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
    this.p.push({ path: [o.p0, o.p1, o.p2, o.p3], life: 0, max: o.life || 1.5, delay: o.delay || 0, c: o.c || [1, 0.88, 0.62], s: o.s || 0.2, min: o.min ?? 2, jitter: o.jitter || 0, seed: Math.random(), x: 0, y: 0, z: 0, ease: o.ease ?? 1, onEnd: o.onEnd });
  }
  burst(x, y, z, n, c, speed = 6, s = 0.12, life = 0.7) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, b = Math.random() * 2 - 1, r = Math.sqrt(1 - b * b), v = speed * (0.3 + Math.random());
      this.spawn({ x, y, z, vx: Math.cos(a) * r * v, vy: Math.abs(b) * v * 0.8 + 1, vz: Math.sin(a) * r * v, c, s: s * (0.5 + Math.random()), life: life * (0.6 + Math.random() * 0.8), drag: 0.92, g: -4 });
    }
  }
  update(dt) {
    const P = this.points.geometry.attributes.position.array, C = this.points.geometry.attributes.aColor.array;
    const S = this.points.geometry.attributes.aSize.array, M = this.points.geometry.attributes.aMin.array;
    let k = 0;
    const alive = [];
    for (const p of this.p) {
      if (p.delay > 0) { p.delay -= dt; alive.push(p); continue; }
      p.life += dt;
      if (p.life >= p.max) { if (p.onEnd) p.onEnd(p); continue; }
      alive.push(p);
      let f = p.life / p.max;
      if (p.path) {
        const s = p.ease ? f * f * (3 - 2 * f) : f;
        const [a, b, c, d] = p.path, u = 1 - s;
        const w0 = u * u * u, w1 = 3 * u * u * s, w2 = 3 * u * s * s, w3 = s * s * s;
        p.x = a.x * w0 + b.x * w1 + c.x * w2 + d.x * w3;
        p.y = a.y * w0 + b.y * w1 + c.y * w2 + d.y * w3;
        p.z = a.z * w0 + b.z * w1 + c.z * w2 + d.z * w3;
        if (p.jitter) { p.x += Math.sin(p.life * 9 + p.seed * 40) * p.jitter; p.z += Math.cos(p.life * 8 + p.seed * 30) * p.jitter; }
      } else {
        const dr = Math.pow(p.drag, dt * 60);
        p.vx *= dr; p.vy = p.vy * dr + p.g * dt; p.vz *= dr;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      }
      const a = p.path ? Math.min(1, (1 - f) * 4) * Math.min(1, f * 8) : (p.fade ? (1 - f) * (1 - f) : 1);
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
  setPx(px) { this.mat.uniforms.uPx.value = px; }
}
