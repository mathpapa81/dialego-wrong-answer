/* ============================================================
   DIALEGO 3D DRIVE — 확장 모듈
   1) Songdo FM  : Web Audio 합성 BGM(외부 음원 요청 0건)
   2) 완주 인증샷 : Canvas 2D 카드 생성(학생 개인정보 없음)
   ============================================================ */

/* ---------------- Songdo FM ---------------- */
/* 트랙 10종 — 조성·템포·파형만으로 구분되는 짧은 순환 루프 */
export const FM_TRACKS = [
  { name: 'Bay Sunrise', bpm: 82, root: 57, scale: [0, 2, 4, 7, 9], wave: 'triangle', bassWave: 'sine', arp: 0.040, bass: 0.085, pad: 0.026, hat: 0.020, swing: 0 },
  { name: 'Neon Circuit', bpm: 118, root: 52, scale: [0, 3, 5, 7, 10], wave: 'square', bassWave: 'sawtooth', arp: 0.032, bass: 0.070, pad: 0.018, hat: 0.026, swing: 0 },
  { name: 'Blue Current', bpm: 94, root: 55, scale: [0, 2, 3, 7, 8], wave: 'sine', bassWave: 'triangle', arp: 0.044, bass: 0.080, pad: 0.028, hat: 0.014, swing: 0.02 },
  { name: 'Central Park', bpm: 88, root: 60, scale: [0, 2, 4, 5, 7, 9], wave: 'triangle', bassWave: 'sine', arp: 0.038, bass: 0.078, pad: 0.030, hat: 0.016, swing: 0 },
  { name: 'Night Shift', bpm: 104, root: 48, scale: [0, 3, 5, 6, 10], wave: 'sawtooth', bassWave: 'square', arp: 0.026, bass: 0.062, pad: 0.020, hat: 0.024, swing: 0.01 },
  { name: 'Gold Rush', bpm: 126, root: 59, scale: [0, 2, 4, 7, 9, 11], wave: 'square', bassWave: 'triangle', arp: 0.030, bass: 0.072, pad: 0.016, hat: 0.028, swing: 0 },
  { name: 'Slow Tide', bpm: 70, root: 53, scale: [0, 2, 5, 7, 10], wave: 'sine', bassWave: 'sine', arp: 0.046, bass: 0.086, pad: 0.034, hat: 0.010, swing: 0 },
  { name: 'Skyline Run', bpm: 112, root: 50, scale: [0, 2, 4, 7, 9], wave: 'triangle', bassWave: 'sawtooth', arp: 0.034, bass: 0.076, pad: 0.020, hat: 0.024, swing: 0 },
  { name: 'Glass Bridge', bpm: 96, root: 62, scale: [0, 2, 3, 7, 9], wave: 'sine', bassWave: 'triangle', arp: 0.042, bass: 0.074, pad: 0.030, hat: 0.014, swing: 0.015 },
  { name: 'Finish Lights', bpm: 120, root: 56, scale: [0, 2, 4, 7, 11], wave: 'square', bassWave: 'triangle', arp: 0.028, bass: 0.070, pad: 0.018, hat: 0.026, swing: 0 },
];
/* 자동 모드: 센트럴파크(낮) → 인천대교(노을) → 송도 학원가(야간·빗길) */
const AUTO_TRACKS = [3, 0, 4];
const PROG = [0, 5, 3, 4];       // 도수 진행(스케일 인덱스)
const TRIAD = [0, 2, 4, 2];      // 아르페지오 화음 순서
const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class Radio {
  constructor(getCtx) {
    this.getCtx = getCtx;          // () => AudioContext | null
    this.mode = 'auto';            // 'off' | 'auto' | 'track'
    this.track = AUTO_TRACKS[0];
    this.zone = 0;
    this.master = null;
    this.playing = false;
    this.timer = null;
    this.step = 0;
    this.next = 0;
    this.vol = 0.0;
    this.target = 0.0;
    this.noiseBuf = null;
    this.ctx = null;
  }

  ensure() {
    const ctx = this.getCtx();
    if (!ctx) return null;
    this.ctx = ctx;
    if (!this.master) {
      this.master = ctx.createGain();
      this.master.gain.value = 0.0001;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 6800;
      lp.Q.value = 0.4;
      this.master.connect(lp).connect(ctx.destination);
    }
    if (!this.noiseBuf) {
      const len = Math.floor(ctx.sampleRate * 0.22);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      this.noiseBuf = buf;
    }
    return ctx;
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === 'off') { this.stop(); return; }
    if (mode === 'auto') this.track = AUTO_TRACKS[this.zone] == null ? 0 : AUTO_TRACKS[this.zone];
    this.play();
  }

  select(i) {
    if (i < 0 || i >= FM_TRACKS.length) return;
    this.track = i;
    this.mode = 'track';
    this.play();
  }

  setZone(z) {
    this.zone = z;
    if (this.mode === 'auto') {
      const t = AUTO_TRACKS[z] == null ? 0 : AUTO_TRACKS[z];
      if (t !== this.track) { this.track = t; if (this.playing) this.step = 0; }
    }
  }

  play() {
    if (this.mode === 'off') return;
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    this.playing = true;
    this.target = 0.10;
    this.next = Math.max(this.next, ctx.currentTime + 0.06);
    if (!this.timer) this.timer = setInterval(() => this.sched(), 40);
    this.sched();
  }

  stop() {
    this.playing = false;
    this.target = 0.0;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  setMuted() { /* 볼륨은 tick()에서 매번 반영 */ }

  tick() {
    if (!this.ctx || !this.master) return;
    const want = (this.playing && !this.muted) ? this.target : 0;
    this.vol += (want - this.vol) * 0.08;
    const t = this.ctx.currentTime;
    try { this.master.gain.setTargetAtTime(Math.max(0.0001, this.vol), t, 0.15); } catch (e) {}
  }

  sched() {
    const ctx = this.ctx;
    if (!ctx || !this.playing) return;
    if (this.mode === 'off') return;
    const T = FM_TRACKS[this.track];
    const spb = 60 / T.bpm / 4;                       // 16분음표 길이
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.03;
    while (this.next < ctx.currentTime + 0.28) {
      this.emit(this.step, this.next, T, spb);
      this.next += spb;
      this.step = (this.step + 1) % 64;
    }
  }

  emit(step, t0, T, spb) {
    const ctx = this.ctx;
    const bar = Math.floor(step / 16) % 4;
    const s = step % 16;
    const deg = PROG[bar];
    const base = T.root + deg * 2;

    // 베이스 — 한 마디에 두 번
    if (s === 0 || s === 8 || s === 6) {
      this.tone(midiHz(base - 12), spb * (s === 6 ? 1.6 : 3.2), T.bassWave, T.bass, t0, null);
    }
    // 아르페지오 — 8분 간격
    if (s % 2 === 0) {
      const k = TRIAD[(s / 2 + bar) % TRIAD.length];
      this.tone(midiHz(T.root + T.scale[k % T.scale.length] + 12 + (k >= T.scale.length ? 12 : 0)),
        spb * 1.5, T.wave, T.arp, t0, null);
    }
    // 하이햇
    if (s % 2 === 1 && T.hat > 0) this.hat(t0, T.hat, 5200 + (s % 4) * 400);
    // 패드 — 마디 시작
    if (s === 0) {
      this.pad(midiHz(T.root + T.scale[deg % T.scale.length]), spb * 15, T.pad, t0);
      this.pad(midiHz(T.root + T.scale[(deg + 2) % T.scale.length] + 12), spb * 15, T.pad * 0.7, t0);
    }
    // 스네어 느낌 — 2·4박
    if ((s === 4 || s === 12) && T.hat > 0.015) this.hat(t0, T.hat * 0.9, 1900);
  }

  tone(freq, dur, type, gain, t0, slideTo) {
    if (this.ctx.state !== 'running') return;
    try {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(this.master);
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) { /* 무시 */ }
  }

  pad(freq, dur, gain, t0) {
    if (this.ctx.state !== 'running') return;
    try {
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + dur * 0.22);
      g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
      g.connect(this.master);
      for (const det of [-0.6, 0.6]) {
        const o = this.ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(freq * Math.pow(2, det / 12), t0);
        o.connect(g);
        o.start(t0); o.stop(t0 + dur + 0.05);
      }
    } catch (e) { /* 무시 */ }
  }

  hat(t0, gain, freq) {
    if (!this.noiseBuf || this.ctx.state !== 'running') return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 1.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
      src.connect(bp).connect(g).connect(this.master);
      src.start(t0);
    } catch (e) { /* 무시 */ }
  }
}

/* ---------------- 완주 인증샷 카드 ---------------- */
const RANK_COLOR = { S: ['#ffe27a', '#ffb020'], A: ['#8bf0ff', '#1ea6e0'], B: ['#8dffc4', '#19a86a'], C: ['#ffd7a1', '#d98a3a'], D: ['#c8d2e4', '#7d8a9e'] };
const FONT_STACK = '"Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo","Noto Sans CJK KR",sans-serif';

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function track(g, text, cx, cy, size, spacing, weight) {
  g.font = `${weight || 700} ${size}px ${FONT_STACK}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const chars = [...text];
  const ws = chars.map((ch) => g.measureText(ch).width);
  const total = ws.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let x = cx - total / 2;
  for (let i = 0; i < chars.length; i++) {
    g.fillText(chars[i], x + ws[i] / 2, cy);
    x += ws[i] + spacing;
  }
  return total;
}

/* d: { gradeLabel, stageNo, stageTitle, correct, total, maxCombo, seconds, score, rank, coins } */
export function drawCert(canvas, d) {
  const W = canvas.width, H = canvas.height;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, W, H);

  // 배경
  const bg = g.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, '#070d1a');
  bg.addColorStop(0.55, '#0a1526');
  bg.addColorStop(1, '#05080f');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);

  // 도로 원근 그리드
  g.save();
  g.globalAlpha = 0.16;
  g.strokeStyle = '#41e3ff'; g.lineWidth = 2;
  for (let i = 0; i <= 14; i++) {
    const y = H * 0.30 + Math.pow(i / 14, 2.1) * H * 0.78;
    g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
  }
  for (let i = -7; i <= 7; i++) {
    g.beginPath();
    g.moveTo(W / 2 + i * W * 0.02, H * 0.30);
    g.lineTo(W / 2 + i * W * 0.20, H);
    g.stroke();
  }
  g.restore();

  // 상단 글로우
  const gl = g.createRadialGradient(W / 2, -H * 0.06, 10, W / 2, -H * 0.06, H * 0.62);
  gl.addColorStop(0, 'rgba(65,227,255,0.30)');
  gl.addColorStop(1, 'rgba(65,227,255,0)');
  g.fillStyle = gl; g.fillRect(0, 0, W, H * 0.7);

  // 액자
  g.strokeStyle = 'rgba(96,214,255,0.30)'; g.lineWidth = 4;
  rr(g, 40, 40, W - 80, H - 80, 44); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 2;
  rr(g, 58, 58, W - 116, H - 116, 36); g.stroke();

  // 헤더
  g.fillStyle = '#7fe9ff';
  track(g, 'DIALEGO MATH LAB', W / 2, 132, 30, 11, 800);
  g.fillStyle = '#ffffff';
  g.font = `900 78px ${FONT_STACK}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('3D DRIVE', W / 2, 218);
  g.fillStyle = 'rgba(233,244,255,0.72)';
  g.font = `700 28px ${FONT_STACK}`;
  g.fillText('완주 인증서 · FINISH CERTIFICATE', W / 2, 274);

  // 랭크 배지
  const cy = 486;
  const col = RANK_COLOR[d.rank] || RANK_COLOR.B;
  const ring = g.createLinearGradient(W / 2 - 150, cy - 150, W / 2 + 150, cy + 150);
  ring.addColorStop(0, col[0]); ring.addColorStop(1, col[1]);
  g.save();
  g.shadowColor = col[1]; g.shadowBlur = 60;
  g.strokeStyle = ring; g.lineWidth = 14;
  g.beginPath(); g.arc(W / 2, cy, 150, 0, Math.PI * 2); g.stroke();
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 2;
  g.beginPath(); g.arc(W / 2, cy, 168, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.04)';
  g.beginPath(); g.arc(W / 2, cy, 144, 0, Math.PI * 2); g.fill();

  const rg = g.createLinearGradient(0, cy - 90, 0, cy + 90);
  rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.5, col[0]); rg.addColorStop(1, col[1]);
  g.fillStyle = rg;
  g.font = `900 190px ${FONT_STACK}`;
  g.fillText(d.rank, W / 2, cy + 6);
  g.fillStyle = 'rgba(233,244,255,0.6)';
  g.font = `800 24px ${FONT_STACK}`;
  track(g, 'RANK', W / 2, cy + 196, 22, 7, 800);

  // 스테이지
  g.fillStyle = '#ffffff';
  g.font = `800 40px ${FONT_STACK}`;
  const stageLine = `${d.gradeLabel} · STAGE ${d.stageNo}`;
  g.fillText(stageLine, W / 2, 726);
  g.fillStyle = 'rgba(233,244,255,0.66)';
  g.font = `700 30px ${FONT_STACK}`;
  g.fillText(String(d.stageTitle || ''), W / 2, 772);

  // 스탯 3칸
  const cells = [
    ['정답률', `${Math.round((d.correct / d.total) * 100)}%`],
    ['완주 시간', `${Math.round(d.seconds)}초`],
    ['최고 콤보', `${d.maxCombo}`],
  ];
  const cw = 268, chh = 156, gap = 26;
  const x0 = W / 2 - (cw * 3 + gap * 2) / 2;
  cells.forEach(([label, val], i) => {
    const x = x0 + i * (cw + gap), y = 840;
    g.fillStyle = 'rgba(255,255,255,0.055)';
    rr(g, x, y, cw, chh, 26); g.fill();
    g.strokeStyle = 'rgba(96,214,255,0.26)'; g.lineWidth = 2;
    rr(g, x, y, cw, chh, 26); g.stroke();
    g.fillStyle = col[0];
    g.font = `900 62px ${FONT_STACK}`;
    g.fillText(val, x + cw / 2, y + 62);
    g.fillStyle = 'rgba(233,244,255,0.6)';
    g.font = `700 26px ${FONT_STACK}`;
    g.fillText(label, x + cw / 2, y + 118);
  });

  // 획득 코인
  g.fillStyle = '#ffd166';
  g.font = `800 30px ${FONT_STACK}`;
  g.fillText(`+${d.coins || 0} C`, W / 2, 1054);

  // 하단 루트
  g.strokeStyle = 'rgba(96,214,255,0.22)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(120, 1120); g.lineTo(W - 120, 1120); g.stroke();
  g.fillStyle = 'rgba(233,244,255,0.72)';
  g.font = `700 27px ${FONT_STACK}`;
  g.fillText('센트럴파크  →  인천대교  →  송도 학원가', W / 2, 1168);
  g.fillStyle = 'rgba(233,244,255,0.40)';
  g.font = `700 24px ${FONT_STACK}`;
  g.fillText('정답 차선으로 질주하는 수학 드라이브', W / 2, 1212);
  g.fillStyle = 'rgba(127,233,255,0.75)';
  track(g, 'DIALEGO MATH LAB · SONGDO', W / 2, 1268, 22, 6, 800);
}
