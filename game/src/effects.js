// Crashyard — juice: synthesized WebAudio sounds (no audio files), burst
// particles, expanding rings and floating score texts. Everything is
// generated at runtime so the game ships zero assets.

export class Effects {
  constructor() {
    this.particles = [];
    this.rings = [];
    this.texts = [];
    this.muted = false;
    this.audio = null;
    this.confetti = [];
  }

  ensureAudio() {
    if (this.audio) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.audio = new AC();
    } catch {
      this.audio = null;
    }
  }

  tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null) {
    if (this.muted || !this.audio) return;
    try {
      const t = this.audio.currentTime;
      const osc = this.audio.createOscillator();
      const g = this.audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(this.audio.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      // Audio is decoration; a failure must never break the game.
    }
  }

  noise(dur, gain = 0.25, lowpass = 1200) {
    if (this.muted || !this.audio) return;
    try {
      const t = this.audio.currentTime;
      const len = Math.floor(this.audio.sampleRate * dur);
      const buf = this.audio.createBuffer(1, len, this.audio.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.audio.createBufferSource();
      src.buffer = buf;
      const filter = this.audio.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      const g = this.audio.createGain();
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.audio.destination);
      src.start(t);
    } catch {
      // Audio is decoration.
    }
  }

  thud(speed) {
    const v = Math.min(1, speed / 22);
    if (v < 0.15) return;
    this.tone(90 + v * 40, 0.12, 'sine', 0.1 + v * 0.14, 45);
  }

  boing() {
    this.tone(180, 0.22, 'triangle', 0.14, 520);
  }

  pop() {
    this.tone(520, 0.09, 'square', 0.08, 900);
  }

  shatter() {
    this.noise(0.25, 0.2, 4200);
    this.tone(1400, 0.15, 'triangle', 0.06, 500);
  }

  explosion() {
    this.noise(0.6, 0.4, 900);
    this.tone(70, 0.5, 'sine', 0.3, 30);
  }

  win() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => {
      setTimeout(() => this.tone(n, 0.35, 'triangle', 0.16), i * 110);
    });
  }

  burst(x, y, color, n = 12, speed = 200) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 60,
        r: 2 + Math.random() * 3.5,
        life: 1,
        decay: 0.02 + Math.random() * 0.03,
        color,
      });
    }
  }

  ring(x, y, color = '#ffd94d') {
    this.rings.push({ x, y, r: 12, life: 1, color });
  }

  floatText(x, y, text, color = '#ffd94d') {
    this.texts.push({ x, y, text, color, life: 1 });
  }

  celebrate(w, h) {
    const colors = ['#ffd94d', '#e5534b', '#7ddb8a', '#5fb2f0', '#ff8a80'];
    for (let i = 0; i < 120; i++) {
      this.particles.push({
        x: Math.random() * w,
        y: -20 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 60,
        vy: 60 + Math.random() * 140,
        r: 3 + Math.random() * 4,
        life: 1,
        decay: 0.006 + Math.random() * 0.008,
        color: colors[i % colors.length],
      });
    }
  }

  update() {
    for (const p of this.particles) {
      p.x += p.vx / 60;
      p.y += p.vy / 60;
      p.vy += 320 / 60;
      p.life -= p.decay;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const r of this.rings) {
      r.r += 9;
      r.life -= 0.05;
    }
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const t of this.texts) {
      t.y -= 0.9;
      t.life -= 0.02;
    }
    this.texts = this.texts.filter((t) => t.life > 0);
  }
}
