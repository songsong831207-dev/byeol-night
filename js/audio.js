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
  polaris() { if (this.ok) this._bell(392, this.ctx.currentTime, 0.35, 4.5); }
  chord(power) {
    if (!this.ok) return;
    const C = this.ctx, t0 = C.currentTime;
    const roots = [261.63, 329.63, 392.0, 493.88, 587.33];
    const n = power > 200 ? 5 : power > 60 ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const o = C.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = roots[i] * (power > 200 ? 0.5 : 1);
      const g = C.createGain(); g.gain.value = 0;
      g.gain.linearRampToValueAtTime(0.07, t0 + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 4.5);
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
