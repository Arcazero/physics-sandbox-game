// Tumbleworks — the renderer. Canvas 2D, one pass: sky and hills, the
// terrain, every body in its material, the drag preview, the challenge
// markers and the effects layer on top.

import { FIELD, PALETTE, SKY_LINE_Y, FAR_BANK_X } from './config.js';

const GAP = { left: 700, right: 940 };

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.clouds = [
      { x: 140, y: 90, s: 1.2 },
      { x: 520, y: 60, s: 0.9 },
      { x: 900, y: 110, s: 1.4 },
      { x: 1150, y: 70, s: 0.8 },
    ];
  }

  resize(cssWidth, cssHeight, dpr) {
    this.canvas.width = Math.round(cssWidth * dpr);
    this.canvas.height = Math.round(cssHeight * dpr);
    this.scale = Math.min(this.canvas.width / FIELD.width, this.canvas.height / FIELD.height);
    this.offsetX = (this.canvas.width - FIELD.width * this.scale) / 2;
    this.offsetY = (this.canvas.height - FIELD.height * this.scale) / 2;
  }

  draw(world, tools, effects, ui) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.translate(this.offsetX, this.offsetY);
    ctx.scale(this.scale, this.scale);
    this.drawSky(ctx);
    this.drawTerrain(ctx);
    this.drawChallengeMarkers(ctx, world, ui);
    for (const body of world.engine.bodies) this.drawBody(ctx, body, world);
    this.drawDragPreview(ctx, tools);
    this.drawEffects(ctx, effects);
    ctx.restore();
  }

  drawSky(ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.55, PALETTE.skyMid);
    grad.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(-40, -40, FIELD.width + 80, FIELD.height + 80);
    // Sun.
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(1120, 84, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 217, 77, 0.25)';
    ctx.beginPath();
    ctx.arc(1120, 84, 62, 0, Math.PI * 2);
    ctx.fill();
    // Clouds drift slowly with time.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (const c of this.clouds) {
      const x = ((c.x + performance.now() * 0.004) % (FIELD.width + 240)) - 120;
      cloud(ctx, x, c.y, c.s);
    }
    // Hills.
    ctx.fillStyle = PALETTE.hillFar;
    ctx.beginPath();
    ctx.moveTo(-40, FIELD.groundY);
    ctx.quadraticCurveTo(300, 480, 640, FIELD.groundY);
    ctx.quadraticCurveTo(980, 520, 1320, FIELD.groundY);
    ctx.lineTo(1320, FIELD.groundY + 40);
    ctx.lineTo(-40, FIELD.groundY + 40);
    ctx.closePath();
    ctx.fill();
  }

  drawTerrain(ctx) {
    const g = FIELD.groundY;
    // Pit walls and floor.
    ctx.fillStyle = PALETTE.cliff;
    ctx.fillRect(GAP.left, g, GAP.right - GAP.left, FIELD.height - g);
    ctx.fillStyle = '#5d4836';
    ctx.fillRect(GAP.left, g, 10, FIELD.height - g);
    ctx.fillRect(GAP.right - 10, g, 10, FIELD.height - g);
    // Ground slabs.
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(-40, g, GAP.left + 40, FIELD.height - g);
    ctx.fillRect(GAP.right, g, 1320 - GAP.right, FIELD.height - g);
    // Grass tops.
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(-40, g, GAP.left + 40, 12);
    ctx.fillRect(GAP.right, g, 1320 - GAP.right, 12);
    // Ramp on the left bank.
    ctx.fillStyle = PALETTE.ground;
    ctx.beginPath();
    ctx.moveTo(60, g);
    ctx.lineTo(260, g - 70);
    ctx.lineTo(300, g - 70);
    ctx.lineTo(300, g);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.groundTop;
    ctx.beginPath();
    ctx.moveTo(60, g);
    ctx.lineTo(260, g - 70);
    ctx.lineTo(300, g - 70);
    ctx.lineTo(300, g - 58);
    ctx.lineTo(264, g - 58);
    ctx.lineTo(76, g);
    ctx.closePath();
    ctx.fill();
    // Pit warning stripes.
    ctx.fillStyle = '#e8b93c';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(GAP.left + 8 + i * 14, g - 4, 7, 4);
      ctx.fillRect(GAP.right - 8 - (i + 1) * 14, g - 4, 7, 4);
    }
  }

  drawChallengeMarkers(ctx, world, ui) {
    if (world.challenge === 'tower') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 217, 77, 0.9)';
      ctx.setLineDash([10, 8]);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, SKY_LINE_Y);
      ctx.lineTo(FIELD.width, SKY_LINE_Y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#7a5b00';
      ctx.font = 'bold 20px ' + 'system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('SKY LINE — reach it!', 16, SKY_LINE_Y - 10);
      ctx.restore();
    }
    if (world.challenge === 'bridge') {
      ctx.save();
      ctx.strokeStyle = 'rgba(125, 219, 138, 0.9)';
      ctx.setLineDash([10, 8]);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(FAR_BANK_X, 0);
      ctx.lineTo(FAR_BANK_X, FIELD.groundY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#1e5c2a';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('FINISH', FAR_BANK_X + 10, 40);
      ctx.restore();
    }
    if (world.won && ui.showWin) {
      ctx.save();
      ctx.fillStyle = 'rgba(20, 24, 30, 0.55)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.fillStyle = PALETTE.accent;
      ctx.font = 'bold 54px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CHALLENGE COMPLETE!', FIELD.width / 2, 300);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '26px system-ui, sans-serif';
      ctx.fillText(world.winText, FIELD.width / 2, 350);
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('Press R to play again, or switch challenge above', FIELD.width / 2, 396);
      ctx.restore();
    }
  }

  drawBody(ctx, body, world) {
    if (body.kind === 'ball') this.drawBall(ctx, body);
    else if (body.kind === 'box') this.drawBox(ctx, body);
    else if (body.kind === 'plank') this.drawPlank(ctx, body);
    else if (body.kind === 'wheel') this.drawWheel(ctx, body);
    else if (body.kind === 'rope') this.drawRope(ctx, body);
    else if (body.kind === 'spring') this.drawSpring(ctx, body);
    else if (body.kind === 'pin') this.drawPin(ctx, body);
    else if (body.kind === 'cart') this.drawCart(ctx, body);
  }

  drawBall(ctx, body) {
    const p = body.particles[0];
    const r = p.radius;
    const hue = body.data.hue ?? 0;
    const grad = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
    grad.addColorStop(0, `hsl(${hue}, 85%, 72%)`);
    grad.addColorStop(1, `hsl(${hue}, 75%, 45%)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(p.x - r * 0.35, p.y - r * 0.4, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  drawBox(ctx, body) {
    const pts = body.particles;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = PALETTE.metal;
    ctx.fill();
    ctx.strokeStyle = PALETTE.metalDark;
    ctx.lineWidth = 3;
    ctx.stroke();
    // Cross brace so the crate reads as a crate, not a grey square.
    ctx.strokeStyle = PALETTE.metalDark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.moveTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.stroke();
    const cx = body.x;
    const cy = body.y;
    ctx.fillStyle = PALETTE.metalLight;
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawPlank(ctx, body) {
    const a = body.particles[0];
    const b = body.particles[1];
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(angle);
    ctx.fillStyle = PALETTE.wood;
    roundRect(ctx, 0, -5, len, 10, 4);
    ctx.fill();
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(6, -1.5);
    ctx.lineTo(len - 6, -1.5);
    ctx.moveTo(6, 2);
    ctx.lineTo(len - 6, 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.woodDark;
    ctx.beginPath();
    ctx.arc(4, 0, 2.5, 0, Math.PI * 2);
    ctx.arc(len - 4, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawWheel(ctx, body) {
    const p = body.particles[0];
    const r = p.radius;
    const spin = Math.atan2(p.y - p.py, p.x - p.px);
    ctx.fillStyle = '#2b2f38';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.metalLight;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2b2f38';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const a = spin * 2 + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(a) * r * 0.9, p.y + Math.sin(a) * r * 0.9);
      ctx.stroke();
    }
  }

  drawRope(ctx, body) {
    const pts = body.particles;
    ctx.strokeStyle = PALETTE.rope;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.fillStyle = '#a98f5f';
    for (const p of pts) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawSpring(ctx, body) {
    const c = body.constraints[0];
    if (!c) return;
    const a = c.a;
    const b = c.b;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const coils = 7;
    const nx = -dy / (len || 1);
    const ny = dx / (len || 1);
    ctx.strokeStyle = PALETTE.spring;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    for (let i = 1; i < coils * 2; i++) {
      const t = i / (coils * 2);
      const off = (i % 2 === 0 ? 1 : -1) * 8;
      ctx.lineTo(a.x + dx * t + nx * off, a.y + dy * t + ny * off);
    }
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  drawPin(ctx, body) {
    const p = body.particles[0];
    ctx.fillStyle = PALETTE.pin;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f2f4f7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawCart(ctx, body) {
    const pts = body.particles;
    // Box part: first four particles.
    const boxBody = { particles: pts.slice(0, 4), x: body.x, y: body.y };
    this.drawBox(ctx, boxBody);
    // Wheels: the last two particles.
    for (const wp of body.data.wheelParticles ?? []) {
      this.drawWheel(ctx, { particles: [wp] });
    }
    // Flag on the cart so the bridge goal reads at a glance.
    ctx.strokeStyle = '#3b4252';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(body.x, body.y - 22);
    ctx.lineTo(body.x, body.y - 52);
    ctx.stroke();
    ctx.fillStyle = PALETTE.danger;
    ctx.beginPath();
    ctx.moveTo(body.x, body.y - 52);
    ctx.lineTo(body.x + 26, body.y - 44);
    ctx.lineTo(body.x, body.y - 36);
    ctx.closePath();
    ctx.fill();
  }

  drawDragPreview(ctx, tools) {
    const preview = tools.dragPreview();
    if (!preview) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 3;
    if (preview.kind === 'plank') {
      ctx.beginPath();
      ctx.moveTo(preview.x1, preview.y1);
      ctx.lineTo(preview.x2, preview.y2);
      ctx.stroke();
      const len = Math.round(Math.hypot(preview.x2 - preview.x1, preview.y2 - preview.y1));
      ctx.setLineDash([]);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(`${len}px`, (preview.x1 + preview.x2) / 2 + 12, (preview.y1 + preview.y2) / 2 - 10);
    } else {
      ctx.beginPath();
      ctx.moveTo(preview.x1, preview.y1);
      ctx.lineTo(preview.x2, preview.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawEffects(ctx, effects) {
    for (const p of effects.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const r of effects.rings) {
      ctx.globalAlpha = Math.max(0, r.life / r.maxLife) * 0.8;
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const f of effects.floaters) {
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.fillStyle = f.color;
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  /** Convert a client (screen) point to field coordinates. */
  toField(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = this.canvas.width / rect.width;
    return {
      x: ((clientX - rect.left) * dpr - this.offsetX) / this.scale,
      y: ((clientY - rect.top) * dpr - this.offsetY) / this.scale,
    };
  }
}

function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
  ctx.arc(x + 24 * s, y + 4 * s, 18 * s, 0, Math.PI * 2);
  ctx.arc(x - 26 * s, y + 6 * s, 16 * s, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
