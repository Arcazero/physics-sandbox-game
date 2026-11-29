// Tumbleworks — juice: dust puffs, debris sparks, shockwave rings, floating
// score text, and tiny synthesized sounds (WebAudio, no audio files).

import { makeRng } from './random.js';

/** One short-lived visual particle. */
export class FxParticle {
  constructor(x, y, vx, vy, life, size, color) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.life = life;
    this.maxLife = life;
    this.size = size;
    this.color = color;
    this.gravity = 500;
  }
}

export class Effects {
  constructor() {
    this.particles = [];
    this.rings = [];
    this.floaters = [];
    this.muted = false;
    this.audio = null;
    this.thudCooldown = 0;
  }

  ensureAudio() {
    if (this.audio) return this.audio;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      this.audio = new Ctor();
    } catch {
      this.audio = null;
    }
    return this.audio;
  }

  /** A filtered noise burst: the thud of a hard landing. */
  thud(strength) {
    if (this.muted || strength < 0.25) return;
    const now = performance.now();
    if (now - this.thudCooldown < 90) return;
    this.thudCooldown = now;
    const ctx = this.ensureAudio();
    if (!ctx || ctx.state === 'suspended') return;
    const dur = 0.09 + strength * 0.08;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220 + strength * 420;
    const gain = ctx.createGain();
    gain.gain.value = Math.min(0.5, 0.12 + strength * 0.35);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }

  /** A short two-tone pop when something spawns. */
  pop() {
    if (this.muted) return;
    const ctx = this.ensureAudio();
    if (!ctx || ctx.state === 'suspended') return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.07);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
  }

  /** A deep boom for a bomb: noise plus a falling sine. */
  boom() {
    if (this.muted) return;
    const ctx = this.ensureAudio();
    if (!ctx || ctx.state === 'suspended') return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(38, ctx.currentTime + 0.45);
    gain.gain.setValueAtTime(0.5, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  }

  /** A bright arpeggio when a challenge is won. */
  fanfare() {
    if (this.muted) return;
    const ctx = this.ensureAudio();
    if (!ctx || ctx.state === 'suspended') return;
    [523, 659, 784, 1047].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.11;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  dust(x, y, count, color = '#cbb98f') {
    const rng = makeRng((Math.random() * 1e9) | 0);
    for (let i = 0; i < count; i++) {
      const angle = rng() * Math.PI * 2;
      const speed = 20 + rng() * 90;
      this.particles.push(
        new FxParticle(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed - 30, 0.4 + rng() * 0.5, 2 + rng() * 4, color),
      );
    }
  }

  explosion(x, y, radius) {
    const rng = makeRng((Math.random() * 1e9) | 0);
    const colors = ['#ff9a3d', '#ffd94d', '#ff6b5e', '#5a5a66', '#ffb347'];
    for (let i = 0; i < 46; i++) {
      const angle = rng() * Math.PI * 2;
      const speed = 120 + rng() * 520;
      const p = new FxParticle(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, 0.5 + rng() * 0.7, 3 + rng() * 6, colors[i % colors.length]);
      p.gravity = 700;
      this.particles.push(p);
    }
    this.rings.push({ x, y, radius: 8, maxRadius: radius, life: 0.45, maxLife: 0.45 });
    this.boom();
  }

  floater(x, y, text, color = '#ffd94d') {
    this.floaters.push({ x, y, text, color, life: 1.4, maxLife: 1.4 });
  }

  update(dt) {
    for (const p of this.particles) {
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.985;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const r of this.rings) {
      r.radius += (r.maxRadius - r.radius) * dt * 9;
      r.life -= dt;
    }
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const f of this.floaters) {
      f.y -= 34 * dt;
      f.life -= dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }
}
