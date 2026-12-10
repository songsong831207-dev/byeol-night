// 유물 카드 그림: 카드마다 다른 밤하늘 장면을 캔버스에 직접 그림 (외부 그림 파일 없이)
const R = (a = 0, b = 1) => a + Math.random() * (b - a);

function skyBase(g, W, H, top = '#05070f', bot = '#141c33') {
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, top); gr.addColorStop(1, bot);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
}
function stars(g, W, H, n, maxR = 1.3, y1 = H) {
  for (let i = 0; i < n; i++) {
    const x = R(0, W), y = R(0, y1), m = Math.pow(Math.random(), 3);
    const r = 0.25 + m * maxR;
    const c = Math.random() < 0.7 ? `rgba(225,232,255,${0.35 + m * 0.65})` : `rgba(255,${210 + R(0, 40) | 0},${170 + R(0, 50) | 0},${0.35 + m * 0.6})`;
    g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    if (m > 0.6) glow(g, x, y, r * 6, `rgba(200,215,255,${0.12 * m})`);
  }
}
function glow(g, x, y, r, c) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}
function spikes(g, x, y, L, c, w = 1.2) {
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const gr = g.createLinearGradient(x - dx * L, y - dy * L, x + dx * L, y + dy * L);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, c); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.strokeStyle = gr; g.lineWidth = w; g.beginPath(); g.moveTo(x - dx * L, y - dy * L); g.lineTo(x + dx * L, y + dy * L); g.stroke();
  }
  g.restore();
}
function nebula(g, x, y, r, cols, n = 60) {
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const a = R(0, 6.28), d = Math.pow(Math.random(), 0.7) * r;
    glow(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, R(r * 0.12, r * 0.4), cols[i % cols.length]);
  }
  g.restore();
}
function hills(g, W, H, y0, col, amp = 14, seed = 1) {
  g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W; x += 3) {
    const y = y0 - Math.sin(x * 0.012 * seed + seed) * amp - Math.sin(x * 0.041 + seed * 3) * amp * 0.35 - Math.sin(x * 0.13 + seed) * 2;
    g.lineTo(x, y);
  }
  g.lineTo(W, H); g.closePath(); g.fill();
}
function trees(g, W, y0, n, col) {
  g.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const x = R(0, W), h = R(10, 28), w = h * 0.32;
    g.beginPath(); g.moveTo(x, y0 - h);
    for (let k = 0; k < 5; k++) { const yy = y0 - h + (k + 1) * h / 5; g.lineTo(x + w * (k + 1) / 5 + R(1, 3), yy); g.lineTo(x + w * (k + 1) / 9, yy - 1); }
    for (let k = 4; k >= 0; k--) { const yy = y0 - h + (k + 1) * h / 5; g.lineTo(x - w * (k + 1) / 9, yy - 1); g.lineTo(x - w * (k + 1) / 5 - R(1, 3), yy); }
    g.closePath(); g.fill();
  }
}

const ART = {
  polaris(g, W, H) {
    skyBase(g, W, H, '#03050c', '#0f1830');
    const cx = W * 0.5, cy = H * 0.32;
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 260; i++) { // 별의 일주 궤적
      const r = R(8, W * 1.1), a0 = R(0, 6.28), L = R(0.3, 0.7);
      g.strokeStyle = `rgba(${200 + R(0, 55) | 0},${210 + R(0, 40) | 0},255,${R(0.08, 0.35)})`; g.lineWidth = R(0.4, 1.2);
      g.beginPath(); g.arc(cx, cy, r, a0, a0 + L); g.stroke();
    }
    g.restore();
    glow(g, cx, cy, 70, 'rgba(255,240,210,0.35)'); glow(g, cx, cy, 18, 'rgba(255,255,240,0.9)');
    spikes(g, cx, cy, 70, 'rgba(255,245,225,0.9)', 1.4);
    hills(g, W, H, H * 0.86, '#04060a', 12, 1.3); trees(g, W, H * 0.86, 22, '#020305');
  },
  comet(g, W, H) {
    skyBase(g, W, H, '#04060e', '#16203a'); stars(g, W, H, 380, 1.2, H * 0.85);
    const hx = W * 0.72, hy = H * 0.28;
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 90; i++) { // 휘어진 먼지 꼬리
      const t = i / 90; const x = hx - t * W * 0.75, y = hy + t * H * 0.38 + t * t * 40;
      glow(g, x, y, 6 + t * 40, `rgba(255,230,190,${0.09 * (1 - t)})`);
    }
    for (let i = 0; i < 70; i++) { // 곧은 푸른 이온 꼬리
      const t = i / 70; glow(g, hx - t * W * 0.8, hy + t * H * 0.25, 3 + t * 14, `rgba(120,170,255,${0.1 * (1 - t)})`);
    }
    g.restore();
    glow(g, hx, hy, 26, 'rgba(210,240,255,0.8)'); glow(g, hx, hy, 6, 'rgba(255,255,255,1)');
    hills(g, W, H, H * 0.88, '#05070b', 10, 2.1);
  },
  wave(g, W, H) {
    skyBase(g, W, H, '#03040a', '#101629');
    g.save(); g.translate(W / 2, H / 2); g.rotate(-0.85); g.translate(-W / 2, -H / 2);
    nebula(g, W / 2, H / 2, W * 0.55, ['rgba(160,175,230,0.05)', 'rgba(255,225,190,0.05)', 'rgba(130,150,210,0.04)'], 140);
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 40; i++) { const x = R(-W * 0.2, W * 1.2); g.fillStyle = 'rgba(2,3,8,0.1)'; g.beginPath(); g.ellipse(x, H / 2 + R(-6, 6), R(10, 40), R(2, 6), 0, 0, 7); g.fill(); }
    g.restore();
    stars(g, W, H, 700, 1.0);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 4; k++) { // 물결
      g.strokeStyle = `rgba(190,210,255,${0.16 - k * 0.03})`; g.lineWidth = 1.2; g.beginPath();
      for (let x = 0; x <= W; x += 4) { const y = H * 0.72 + k * 9 + Math.sin(x * 0.05 + k) * 5; x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
    g.restore();
    hills(g, W, H, H * 0.9, '#04050a', 8, 0.7);
  },
  supernova(g, W, H) {
    skyBase(g, W, H, '#05040c', '#120f24'); stars(g, W, H, 420, 1.1);
    const cx = W * 0.5, cy = H * 0.42;
    nebula(g, cx, cy, W * 0.42, ['rgba(255,90,70,0.06)', 'rgba(255,170,90,0.05)', 'rgba(110,160,255,0.05)', 'rgba(170,110,255,0.04)'], 160);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 160; i++) { // 퍼져 나가는 껍질 실타래
      const a = R(0, 6.28), r0 = W * R(0.22, 0.34);
      g.strokeStyle = `rgba(${R(200, 255) | 0},${R(120, 200) | 0},${R(120, 255) | 0},${R(0.05, 0.22)})`; g.lineWidth = R(0.5, 1.5);
      g.beginPath(); g.arc(cx, cy, r0, a, a + R(0.05, 0.3)); g.stroke();
    }
    g.restore();
    glow(g, cx, cy, 80, 'rgba(255,230,200,0.45)'); glow(g, cx, cy, 14, 'rgba(255,255,255,1)');
    spikes(g, cx, cy, 110, 'rgba(255,240,230,0.85)', 1.6);
  },
  clear(g, W, H) {
    skyBase(g, W, H, '#020309', '#0d1428');
    g.save(); g.translate(W / 2, H * 0.45); g.rotate(1.1); g.translate(-W / 2, -H * 0.45); // 비스듬히 가로지르는 은하수
    nebula(g, W / 2, H * 0.45, W * 0.6, ['rgba(160,175,230,0.045)', 'rgba(255,225,190,0.035)'], 120);
    g.restore();
    stars(g, W, H, 650, 1.4, H * 0.82);
    hills(g, W, H, H * 0.84, '#06080e', 18, 0.9); hills(g, W, H, H * 0.9, '#030407', 10, 1.7); trees(g, W, H * 0.9, 30, '#020204');
  },
};
export function drawRelicArt(canvas, id) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = 240, H = 360, HS = Math.round(H * 0.74); // 카드 2:3 전체를 채우는 그림, 아래쪽은 글씨 자리라 땅
  canvas.width = W * dpr; canvas.height = H * dpr;
  const g = canvas.getContext('2d');
  if (!g) return;
  g.scale(dpr, dpr);
  g.fillStyle = '#030407'; g.fillRect(0, 0, W, H);
  g.save(); g.beginPath(); g.rect(0, 0, W, HS + 2); g.clip();
  (ART[id] || ART.clear)(g, W, HS);
  g.restore();
  const mist = g.createLinearGradient(0, HS - 30, 0, HS + 40); // 땅 위로 낮게 깔린 밤안개
  mist.addColorStop(0, 'rgba(90,110,160,0)'); mist.addColorStop(0.45, 'rgba(90,110,160,0.10)'); mist.addColorStop(1, 'rgba(3,4,7,0)');
  g.fillStyle = mist; g.fillRect(0, HS - 30, W, 70);
  const gr = g.createLinearGradient(0, HS, 0, H);
  gr.addColorStop(0, '#05060b'); gr.addColorStop(1, '#020205');
  g.fillStyle = gr; g.fillRect(0, HS + 1, W, H - HS);
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75); // 가장자리 어둡게
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
}
