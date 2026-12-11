// 소리: 풀벌레·바람·별 음계·화음·악귀의 낮은 웅웅 소리 (지금은 전부 합성음, 자연 소리는 녹음 파일로 교체 예정)
export class Audio {
  constructor() { this.ok = false; }
  start() {
    if (this.ok) return;
    try {
      const C = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
      this.master = C.createGain(); this.master.gain.value = 0.8; this.master.connect(C.destination);
      // 잔향
      const len = C.sampleRate * 3.2, ir = C.createBuffer(2, len, C.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
      this.verb = C.createConvolver(); this.verb.buffer = ir;
      this.verbGain = C.createGain(); this.verbGain.gain.value = 0.55;
      this.verb.connect(this.verbGain).connect(this.master);
      this.noiseBuf = C.createBuffer(1, C.sampleRate * 2, C.sampleRate);
      const nd = this.noiseBuf.getChannelData(0); let b = 0;
      for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; nd[i] = b * 3.5; }
      this._wind(); this._crickets(); this._drone();
      this.ok = true;
    } catch (e) { this.ok = false; }
  }
  _wind() {
    const C = this.ctx;
    const src = C.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; f.Q.value = 0.4;
    const g = C.createGain(); g.gain.value = 0.18;
    const lfo = C.createOscillator(); lfo.frequency.value = 0.07; const lg = C.createGain(); lg.gain.value = 0.1;
    lfo.connect(lg).connect(g.gain); lfo.start();
    const lfo2 = C.createOscillator(); lfo2.frequency.value = 0.11; const lg2 = C.createGain(); lg2.gain.value = 260;
    lfo2.connect(lg2).connect(f.frequency); lfo2.start();
    src.connect(f).connect(g).connect(this.master); src.start();
    this.windGain = g;
  }
  _crickets() {
    const C = this.ctx;
    this.cricketBus = C.createGain(); this.cricketBus.gain.value = 0.05; this.cricketBus.connect(this.master);
    const voices = [];
    for (let i = 0; i < 6; i++) {
      const o = C.createOscillator(); o.type = 'sine'; o.frequency.value = 4200 + Math.random() * 1300;
      const g = C.createGain(); g.gain.value = 0;
      const p = C.createStereoPanner ? C.createStereoPanner() : null;
      if (p) { p.pan.value = Math.random() * 1.6 - 0.8; o.connect(g).connect(p).connect(this.cricketBus); } else o.connect(g).connect(this.cricketBus);
      o.start();
      voices.push({ g, rate: 0.45 + Math.random() * 0.5, next: C.currentTime + Math.random(), vol: 0.3 + Math.random() * 0.7 });
    }
    this.cricketTimer = setInterval(() => {
      const now = C.currentTime;
      for (const v of voices) {
        while (v.next < now + 0.6) {
          const pulses = 2 + Math.floor(Math.random() * 3);
          for (let k = 0; k < pulses; k++) {
            const t0 = v.next + k * 0.045;
            v.g.gain.setValueAtTime(0, t0); v.g.gain.linearRampToValueAtTime(v.vol, t0 + 0.006); v.g.gain.linearRampToValueAtTime(0, t0 + 0.03);
          }
          v.next += v.rate * (0.85 + Math.random() * 0.3);
        }
      }
    }, 250);
  }
  _drone() {
    const C = this.ctx;
    this.droneGain = C.createGain(); this.droneGain.gain.value = 0;
    const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180;
    for (const fr of [41, 41.6, 61.8]) { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(f); o.start(); }
    f.connect(this.droneGain).connect(this.master);
  }
  setDanger(x) { if (this.ok) this.droneGain.gain.setTargetAtTime(Math.min(0.22, x * 0.22), this.ctx.currentTime, 0.4); }
  setNature(x) { if (!this.ok) return; this.cricketBus.gain.setTargetAtTime(0.05 * x, this.ctx.currentTime, 1); this.windGain.gain.setTargetAtTime(0.18 * Math.max(0.3, x), this.ctx.currentTime, 1); }

  _bell(freq, t0, vol = 0.25, dur = 2.2) {
    const C = this.ctx;
    const out = C.createGain(); out.gain.value = 0;
    out.gain.setValueAtTime(0, t0); out.gain.linearRampToValueAtTime(vol, t0 + 0.005); out.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    for (const [m, a] of [[1, 1], [2.76, 0.35], [5.4, 0.12]]) {
      if (freq * m > 16000) continue; // 들리지 않는 높은 배음은 뺌
      const o = C.createOscillator(); o.type = 'sine'; o.frequency.value = freq * m;
      const g = C.createGain(); g.gain.value = a; o.connect(g).connect(out); o.start(t0); o.stop(t0 + dur + 0.1);
    }
    out.connect(this.master); out.connect(this.verb);
  }
  // 별이 떠서 멈출 때: 밝을수록 높은 음
  star(grade) {
    if (!this.ok) return;
    const scale = [0, 2, 4, 7, 9];
    const base = 523.25; // C5
    const step = (6 - grade) * 2 + Math.floor(Math.random() * 2);
    const semis = scale[step % 5] + 12 * Math.floor(step / 5);
    const f = base * Math.pow(2, semis / 12);
    this._bell(f, this.ctx.currentTime, grade <= 2 ? 0.3 : 0.14, grade <= 2 ? 3 : 1.6);
    if (grade <= 2) this._bell(f * 1.5, this.ctx.currentTime + 0.08, 0.12, 3);
  }
  // 소리 한 줄기: 잡음을 거른 '쉬익' (f0→f1 주파수, 길이 dur)
  _noise(t0, dur, f0, f1, vol, type = 'bandpass', q = 1.2, out = this.master) {
    const C = this.ctx;
    const s = C.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = C.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = C.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.05, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(out); s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05);
    return g;
  }
  _lim() {
    if (!this.limiter) { const C = this.ctx; this.limiter = C.createDynamicsCompressor(); this.limiter.threshold.value = -10; this.limiter.ratio.value = 8; this.limiter.attack.value = 0.003; this.limiter.release.value = 0.25; this.limiter.connect(this.master); }
    return this.limiter;
  }
  // 소환: 별마다 띵·띵·띵 (이을수록 높아짐) → 빛줄기가 뻗는 소리 → 허공에 빛이 모이며 차오르는 소리
  //   → 내리꽂히는 소리 → 땅을 울리는 쿵 + 터지는 소리 + 화음
  summon(grades, gap, T1, T2, T3, T0, power) {
    if (!this.ok) return;
    const C = this.ctx, t = C.currentTime, L = this._lim();
    const P = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5, 1568, 1760, 2093];
    grades.forEach((g, i) => {
      const f = P[Math.min(P.length - 1, Math.round(i * (P.length - 1) / Math.max(1, grades.length - 1)))];
      const v = g <= 1 ? 0.3 : g <= 3 ? 0.22 : 0.15;
      this._bell(f, t + i * gap, v, 1.6);
      this._bell(f * 2, t + i * gap + 0.004, v * 0.35, 0.7);
    });
    // 빛줄기가 뻗어 나감
    this._noise(t + T1, T2 - T1 + 0.1, 6000, 1400, 0.16, 'bandpass', 0.9, L);
    this._bell(1568, t + T1, 0.08, 1.2);
    // 허공에서 빛이 차오름: 점점 높아지는 소리
    const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(110, t + T2); o.frequency.exponentialRampToValueAtTime(440, t + T3);
    const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(300, t + T2); lp.frequency.exponentialRampToValueAtTime(2400, t + T3);
    const og = C.createGain(); og.gain.setValueAtTime(0.0001, t + T2); og.gain.exponentialRampToValueAtTime(0.09, t + T3); og.gain.exponentialRampToValueAtTime(0.0001, t + T0 + 0.05);
    o.connect(lp).connect(og); og.connect(L); og.connect(this.verb); o.start(t + T2); o.stop(t + T0 + 0.1);
    this._noise(t + T2, T3 - T2, 400, 3000, 0.1, 'bandpass', 2, L);
    // 내리꽂힘
    this._noise(t + T3, T0 - T3 + 0.08, 5000, 500, 0.3, 'bandpass', 0.8, L);
    // 착지: 낮게 울리는 쿵
    const k = Math.min(1, power / 260);
    const b = C.createOscillator(); b.type = 'sine'; b.frequency.setValueAtTime(110, t + T0); b.frequency.exponentialRampToValueAtTime(30, t + T0 + 0.9);
    const bg = C.createGain(); bg.gain.setValueAtTime(0.0001, t + T0); bg.gain.exponentialRampToValueAtTime(0.75 + 0.25 * k, t + T0 + 0.01); bg.gain.exponentialRampToValueAtTime(0.0001, t + T0 + 1.4);
    b.connect(bg).connect(L); b.start(t + T0); b.stop(t + T0 + 1.5);
    const b2 = C.createOscillator(); b2.type = 'triangle'; b2.frequency.setValueAtTime(220, t + T0); b2.frequency.exponentialRampToValueAtTime(55, t + T0 + 0.3);
    const bg2 = C.createGain(); bg2.gain.setValueAtTime(0.0001, t + T0); bg2.gain.exponentialRampToValueAtTime(0.35, t + T0 + 0.005); bg2.gain.exponentialRampToValueAtTime(0.0001, t + T0 + 0.35);
    b2.connect(bg2).connect(L); b2.start(t + T0); b2.stop(t + T0 + 0.4);
    // 터지는 소리 (짧고 날카로움 + 넓게 퍼지는 우르릉)
    this._noise(t + T0, 0.12, 4000, 1500, 0.45, 'highpass', 0.7, L);
    const rg = this._noise(t + T0, 1.6, 1400, 120, 0.4, 'lowpass', 0.6, L); void rg;
    this._noise(t + T0 + 0.02, 2.2, 900, 200, 0.12, 'lowpass', 0.5, this.verb);
    this._bell(1046.5, t + T0, 0.16, 3); this._bell(1568, t + T0 + 0.03, 0.1, 3);
    this.chord(power, T0);
  }
  // 칼과 칼(빛과 어둠)이 맞부딪치는 '깡': 짧은 금속성 울림 + 날카로운 잡음
  clang(k = 1, delay = 0) {
    if (!this.ok) return;
    const C = this.ctx, t = C.currentTime + delay, L = this._lim();
    this._noise(t, 0.09, 7000, 3000, 0.28 * k, 'highpass', 0.8, L);
    for (const [f, v, d] of [[1870, 0.07, 0.9], [2650, 0.05, 0.7], [3420, 0.035, 0.5], [1240, 0.05, 1.1]]) {
      const o = C.createOscillator(); o.type = 'sine'; o.frequency.value = f * (0.97 + Math.random() * 0.06);
      const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * k, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(L); g.connect(this.verb); o.start(t); o.stop(t + d + 0.05);
    }
    const b = C.createOscillator(); b.type = 'triangle'; b.frequency.setValueAtTime(180, t); b.frequency.exponentialRampToValueAtTime(60, t + 0.15);
    const bg = C.createGain(); bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(0.2 * k, t + 0.004); bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    b.connect(bg).connect(L); b.start(t); b.stop(t + 0.2);
  }
  // 힘겨루기: 맞댄 칼이 긁히며 떨리는 소리
  grind(dur) {
    if (!this.ok) return;
    const C = this.ctx, t = C.currentTime, L = this._lim();
    const g = this._noise(t, dur, 2600, 1800, 0.09, 'bandpass', 6, L); void g;
    const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(95, t + dur);
    const lfo = C.createOscillator(); lfo.frequency.value = 23; const lg = C.createGain(); lg.gain.value = 0.03; lfo.connect(lg);
    const og = C.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.05, t + 0.2); og.gain.setValueAtTime(0.05, t + dur - 0.1); og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    lg.connect(og.gain); const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
    o.connect(lp).connect(og).connect(L); o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  }
  // 땅을 내려찍는 쿵 (광역 공격·공중전 마무리)
  slam(k = 1, delay = 0) {
    if (!this.ok) return;
    const C = this.ctx, t = C.currentTime + delay, L = this._lim();
    const b = C.createOscillator(); b.type = 'sine'; b.frequency.setValueAtTime(95, t); b.frequency.exponentialRampToValueAtTime(32, t + 0.6);
    const bg = C.createGain(); bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(0.5 * k, t + 0.008); bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    b.connect(bg).connect(L); b.start(t); b.stop(t + 0.85);
    this._noise(t, 0.1, 3500, 1200, 0.25 * k, 'highpass', 0.7, L);
    this._noise(t, 0.9, 900, 100, 0.25 * k, 'lowpass', 0.6, L);
  }
  // 휘두르는 바람 소리 (빠르게 긋는 '휙')
  swish(k = 1, delay = 0) {
    if (!this.ok) return;
    const t = this.ctx.currentTime + delay;
    this._noise(t, 0.22, 1200, 5000, 0.12 * k, 'bandpass', 1.5, this._lim());
  }
  polaris() { if (this.ok) this._bell(392, this.ctx.currentTime, 0.35, 4.5); }
  chord(power, delay = 0) {
    if (!this.ok) return;
    const C = this.ctx, t0 = C.currentTime + delay;
    const roots = [261.63, 329.63, 392.0, 493.88, 587.33];
    const n = power > 200 ? 5 : power > 60 ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const o = C.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = roots[i] * (power > 200 ? 0.5 : 1);
      const g = C.createGain(); g.gain.value = 0;
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.07, t0 + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 4.5);
      o.connect(g); g.connect(this.master); g.connect(this.verb); o.start(t0); o.stop(t0 + 4.6);
    }
  }
  whoosh(red) {
    if (!this.ok) return;
    const C = this.ctx, t0 = C.currentTime;
    const s = C.createBufferSource(); s.buffer = this.noiseBuf;
    const f = C.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(red ? 900 : 2500, t0); f.frequency.exponentialRampToValueAtTime(400, t0 + 1.6);
    const g = C.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.12, t0 + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.8);
    s.connect(f).connect(g).connect(this.master); s.start(t0); s.stop(t0 + 2);
    this._bell(red ? 659 : 1046, t0 + 0.05, 0.06, 1.2);
  }
  sparkle() { if (this.ok) { const t = this.ctx.currentTime; this._bell(1318, t, 0.08, 1); this._bell(1760, t + 0.07, 0.06, 1.2); } }
  hit(heavy) {
    if (!this.ok) return;
    const C = this.ctx, t0 = C.currentTime;
    const o = C.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(heavy ? 120 : 200, t0); o.frequency.exponentialRampToValueAtTime(50, t0 + 0.2);
    const g = C.createGain(); g.gain.setValueAtTime(heavy ? 0.12 : 0.04, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
    o.connect(g).connect(this.master); o.start(t0); o.stop(t0 + 0.3);
  }
  dawn() {
    if (!this.ok) return;
    const t0 = this.ctx.currentTime;
    [261.63, 329.63, 392, 523.25, 659.25].forEach((f, i) => this._bell(f, t0 + i * 0.35, 0.15, 5));
  }
  dark() { if (this.ok) this._bell(98, this.ctx.currentTime, 0.3, 5); }
  // 별 하나를 이을 때: 이을수록 한 음씩 올라가는 맑은 소리
  link(n) { if (!this.ok) return; const P = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5]; this._bell(P[n % P.length] * (n >= P.length ? 2 : 1), this.ctx.currentTime, 0.09, 1.4); }
  // 언덕의 빛이 약할 때 낮게 두 번 뛰는 심장 소리
  heart(k = 1) {
    if (!this.ok) return;
    const C = this.ctx, t0 = C.currentTime;
    for (const [dt, v] of [[0, 1], [0.24, 0.7]]) {
      const o = C.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(70, t0 + dt); o.frequency.exponentialRampToValueAtTime(38, t0 + dt + 0.16);
      const g = C.createGain(); g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.32 * v * k, t0 + dt + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.22);
      o.connect(g).connect(this.master); o.start(t0 + dt); o.stop(t0 + dt + 0.3);
    }
  }
}
