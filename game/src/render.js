// Crashyard — the renderer: sky, hills, ground and every body, drawn on
// one canvas. Bodies are drawn from their particles, so what you see is
// exactly what the simulation is doing — no separate visual state to drift.

import { FIELD, PALETTE } from './config.js';
import { GAP, SKY_LINE_Y, NEST, BUCKET, FAR_BANK_X } from './world.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.clouds = [
      { x: 120, y: 90, s: 1.1, v: 6 },
      { x: 520, y: 60, s: 0.8, v: 9 },
      { x: 900, y: 120, s: 1.3, v: 5 },
      { x: 1150, y: 70, s: 0.9, v: 8 },
    ];
    this.time = 0;
  }

  resize(w, h, dpr) {
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w;
    this.h = h;
    this.scale = Math.min(w / FIELD.width, h / FIELD.height);
    this.ox = (w - FIELD.width * this.scale) / 2;
    this.oy = (h - FIELD.height * this.scale) / 2;
  }

  addShake(amount) {
    this.shake = Math.min(18, this.shake + amount);
  }

  draw(world, effects, tools, time) {
    this.time = time;
    const ctx = this.ctx;
    const { w, h } = this;
    ctx.clearRect(0, 0, w, h);
    this.shakeX = (Math.random() - 0.5) * this.shake;
    this.shakeY = (Math.random() - 0.5) * this.shake;
    this.shake *= 0.86;
    if (this.shake < 0.2) this.shake = 0;
    ctx.save();
    ctx.translate(this.ox + this.shakeX, this.oy + this.shakeY);
    ctx.scale(this.scale, this.scale);
    this.drawSky(ctx, world);
    this.drawTerrain(ctx, world);
    this.drawMarkers(ctx, world);
    for (const body of world.engine.bodies) this.drawBody(ctx, body, world);
    this.drawSprings(ctx, world);
    this.drawLoose(ctx, world);
    this.drawEffects(ctx, effects);
    this.drawDragPreview(ctx, tools);
    ctx.restore();
    if (world.won) this.drawWinBanner(ctx, world);
  }

  drawSky(ctx, world) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.55, PALETTE.skyMid);
    g.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(-40, -40, FIELD.width + 80, FIELD.height + 80);
    // Sun with a soft halo.
    ctx.save();
    ctx.fillStyle = PALETTE.sun;
    ctx.shadowColor = 'rgba(255,217,77,0.9)';
    ctx.shadowBlur = 50;
    ctx.beginPath();
    ctx.arc(1120, 110, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (const c of this.clouds) {
      const x = ((c.x + this.time * c.v) % (FIELD.width + 320)) - 160;
      ctx.beginPath();
      ctx.ellipse(x, c.y, 62 * c.s, 22 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 34 * c.s, c.y + 6, 40 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(x - 36 * c.s, c.y + 7, 36 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hills.
    ctx.fillStyle = PALETTE.hillFar;
    ctx.beginPath();
    ctx.moveTo(-40, FIELD.groundY);
    ctx.quadraticCurveTo(300, 480, 640, FIELD.groundY);
    ctx.quadraticCurveTo(1000, 520, 1320, FIELD.groundY);
    ctx.lineTo(1320, FIELD.groundY + 4);
    ctx.lineTo(-40, FIELD.groundY + 4);
    ctx.fill();
    ctx.fillStyle = PALETTE.hillNear;
    ctx.beginPath();
    ctx.moveTo(-40, FIELD.groundY);
    ctx.quadraticCurveTo(420, 560, 820, FIELD.groundY);
    ctx.quadraticCurveTo(1100, 580, 1320, FIELD.groundY);
    ctx.lineTo(1320, FIELD.groundY + 4);
    ctx.lineTo(-40, FIELD.groundY + 4);
    ctx.fill();
  }

  drawTerrain(ctx, world) {
    const g = FIELD.groundY;
    // Pit walls and floor.
    ctx.fillStyle = PALETTE.cliff;
    ctx.fillRect(GAP.left - 4, g, 8, GAP.floorY - g);
    ctx.fillRect(GAP.right - 4, g, 8, GAP.floorY - g);
    ctx.fillRect(GAP.left, GAP.floorY - 6, GAP.right - GAP.left, 10);
    // Ground slabs.
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(-40, g, GAP.left + 40, FIELD.height - g + 40);
    ctx.fillRect(GAP.right, g, 1340 - GAP.right, FIELD.height - g + 40);
    // Grass tops.
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(-40, g, GAP.left + 40, 14);
    ctx.fillRect(GAP.right, g, 1340 - GAP.right, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(-40, g, GAP.left + 40, 3);
    ctx.fillRect(GAP.right, g, 1340 - GAP.right, 3);
    // Ramp.
    ctx.strokeStyle = PALETTE.groundTop;
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(60, g);
    ctx.lineTo(260, g - 70);
    ctx.lineTo(320, g - 70);
    ctx.stroke();
    // High shelf.
    ctx.fillStyle = PALETTE.woodDark;
    ctx.fillRect(980, 560, 200, 12);
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(980, 560, 200, 4);
    // Bounce pads.
    for (const seg of world.pads) {
      ctx.strokeStyle = '#ff8a80';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(seg.x1 + 8, seg.y1 - 3);
      ctx.lineTo(seg.x2 - 8, seg.y2 - 3);
      ctx.stroke();
    }
  }

  drawMarkers(ctx, world) {
    if (world.challenge === 'tower') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,217,77,0.95)';
      ctx.lineWidth = 4;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.moveTo(0, SKY_LINE_Y);
      ctx.lineTo(FIELD.width, SKY_LINE_Y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = PALETTE.accent;
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText('☁ SKY LINE — touch it to win!', 24, SKY_LINE_Y - 12);
      ctx.restore();
    }
    if (world.challenge === 'egg') {
      ctx.save();
      ctx.strokeStyle = 'rgba(125,219,138,0.9)';
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 8]);
      ctx.strokeRect(NEST.x0, NEST.y - 40, NEST.x1 - NEST.x0, 40);
      ctx.setLineDash([]);
      ctx.fillStyle = PALETTE.good;
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText('🪺 NEST — land the egg here, gently', NEST.x0 - 40, NEST.y - 52);
      ctx.restore();
    }
    if (world.challenge === 'bucket') {
      ctx.save();
      ctx.strokeStyle = '#8a5c28';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(BUCKET.x0, BUCKET.yTop);
      ctx.lineTo(BUCKET.x0, BUCKET.yBottom);
      ctx.lineTo(BUCKET.x1, BUCKET.yBottom);
      ctx.lineTo(BUCKET.x1, BUCKET.yTop);
      ctx.stroke();
      ctx.fillStyle = '#8a5c28';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText('🪣 BUCKET', BUCKET.x0 - 10, BUCKET.yTop - 14);
      ctx.restore();
    }
    if (world.challenge === 'bridge') {
      ctx.save();
      ctx.fillStyle = PALETTE.accent;
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText('🏁 Drive the cart past here →', FAR_BANK_X - 330, 120);
      ctx.strokeStyle = 'rgba(255,217,77,0.9)';
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(FAR_BANK_X, 90);
      ctx.lineTo(FAR_BANK_X, FIELD.groundY);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawBody(ctx, body, world) {
    const kind = body.kind;
    if (kind === 'ball') this.drawBall(ctx, body);
    else if (kind === 'crate' || kind === 'tnt') this.drawCrate(ctx, body);
    else if (kind === 'plank' || kind === 'cart') this.drawPlank(ctx, body);
    else if (kind === 'wheel') this.drawWheel(ctx, body);
    else if (kind === 'rope') this.drawRope(ctx, body);
    else if (kind === 'pin') this.drawPin(ctx, body);
    else if (kind === 'domino') this.drawCrate(ctx, body, true);
    else if (kind === 'egg') this.drawEgg(ctx, body, world);
    else if (kind === 'magnet') this.drawMagnet(ctx, body);
    else if (kind === 'fan') this.drawFan(ctx, body);
    // Springs are drawn separately, after all bodies.
    if (kind === 'spring') return;
    void world;
  }

  drawSprings(ctx, world) {
    for (const s of world.springs) {
      const a = s.a;
      const b = s.b;
      ctx.strokeStyle = PALETTE.spring;
      ctx.lineWidth = 4;
      ctx.beginPath();
      const coils = 7;
      for (let i = 0; i <= coils * 2; i++) {
        const t = i / (coils * 2);
        const px = a.x + (b.x - a.x) * t;
        const py = a.y + (b.y - a.y) * t;
        const off = (i % 2 === 0 ? 1 : -1) * 7 * Math.sin(t * Math.PI);
        const nx = -(b.y - a.y);
        const ny = b.x - a.x;
        const nl = Math.hypot(nx, ny) || 1;
        const x = px + (nx / nl) * off;
        const y = py + (ny / nl) * off;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  poly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  }

  drawBall(ctx, body) {
    const p = body.particles[0];
    const r = body.data.radius;
    const hue = body.data.hue ?? 200;
    const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
    g.addColorStop(0, `hsl(${hue}, 85%, 72%)`);
    g.addColorStop(1, `hsl(${hue}, 75%, 45%)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(p.x - r * 0.35, p.y - r * 0.4, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  drawCrate(ctx, body, isDomino = false) {
    const pts = body.particles;
    const mat = body.data.material || 'wood';
    this.poly(ctx, pts);
    if (body.kind === 'tnt') {
      ctx.fillStyle = PALETTE.tnt;
    } else if (mat === 'metal') {
      ctx.fillStyle = PALETTE.metal;
    } else if (mat === 'glass') {
      ctx.fillStyle = PALETTE.glass;
    } else if (isDomino) {
      ctx.fillStyle = '#f5efe0';
    } else {
      ctx.fillStyle = PALETTE.wood;
    }
    ctx.fill();
    ctx.strokeStyle = mat === 'glass' ? PALETTE.glassEdge : 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();
    if (body.kind === 'tnt') {
      const cx = body.x;
      const cy = body.y;
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TNT', cx, cy);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      if (body.data.fuse >= 0) {
        ctx.fillStyle = '#ffdd00';
        ctx.beginPath();
        ctx.arc(cx, cy - 26, 5 + Math.sin(this.time * 20) * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (mat === 'wood') {
      ctx.strokeStyle = 'rgba(0,0,0,0.2)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.moveTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[3].x, pts[3].y);
      ctx.stroke();
    } else if (mat === 'metal') {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (isDomino) {
      ctx.fillStyle = '#2b2b33';
      ctx.beginPath();
      ctx.arc(body.x, body.y - 8, 3, 0, Math.PI * 2);
      ctx.arc(body.x, body.y + 8, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawPlank(ctx, body) {
    const pts = body.particles;
    if (body.data.cart) {
      // A cart is one body: the first 3 particles are the chassis plank and
      // pts[3] / pts[12] are the two wheel hubs. Drawing a line through all
      // 21 particles would be a zigzag, so draw the chassis and the wheels
      // separately.
      const chassis = pts.slice(0, 3);
      ctx.strokeStyle = '#c0392b';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(chassis[0].x, chassis[0].y);
      for (let i = 1; i < chassis.length; i++) ctx.lineTo(chassis[i].x, chassis[i].y);
      ctx.stroke();
      // Little flag on the cart.
      const mid = chassis[1];
      ctx.strokeStyle = '#3b4252';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(mid.x, mid.y - 6);
      ctx.lineTo(mid.x, mid.y - 34);
      ctx.stroke();
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.moveTo(mid.x, mid.y - 34);
      ctx.lineTo(mid.x + 22, mid.y - 27);
      ctx.lineTo(mid.x, mid.y - 20);
      ctx.closePath();
      ctx.fill();
      this.drawWheelAt(ctx, pts[3], body.data.wheelR || 16);
      this.drawWheelAt(ctx, pts[12], body.data.wheelR || 16);
      return;
    }
    ctx.strokeStyle = PALETTE.wood;
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.woodLight;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y - 3);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y - 3);
    ctx.stroke();
  }

  drawWheelAt(ctx, hub, r) {
    ctx.fillStyle = '#2b2f3a';
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.metalLight;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, r - 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.accent;
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  drawWheel(ctx, body) {
    const c = body.particles[0];
    const r = body.data.radius;
    ctx.fillStyle = '#2b2f3a';
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.metalLight;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r - 4, 0, Math.PI * 2);
    ctx.stroke();
    const a = Math.atan2(body.particles[1].y - c.y, body.particles[1].x - c.x);
    ctx.strokeStyle = PALETTE.metalLight;
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const ang = a + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + Math.cos(ang) * (r - 3), c.y + Math.sin(ang) * (r - 3));
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.accent;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  drawRope(ctx, body) {
    const pts = body.particles;
    ctx.strokeStyle = PALETTE.rope;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    if (body.data.wrecking) {
      const last = pts[pts.length - 1];
      const r = 26;
      const g = ctx.createRadialGradient(last.x - 8, last.y - 8, 4, last.x, last.y, r);
      g.addColorStop(0, '#8a93a5');
      g.addColorStop(1, '#3a4152');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(last.x, last.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  drawPin(ctx, body) {
    const p = body.particles[0];
    ctx.fillStyle = PALETTE.pin;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawEgg(ctx, body, world) {
    const p = body.particles[0];
    const r = body.data.radius;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = world.eggBroken ? '#e8dcc0' : PALETTE.egg;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.85, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (!world.eggBroken) {
      ctx.fillStyle = '#2b2b33';
      ctx.beginPath();
      ctx.arc(-4, -3, 2.5, 0, Math.PI * 2);
      ctx.arc(5, -3, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2b2b33';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 4, 4, 0.2, Math.PI - 0.2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#8a5c28';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, -8);
      ctx.lineTo(0, 0);
      ctx.lineTo(8, -6);
      ctx.moveTo(-6, 6);
      ctx.lineTo(2, 10);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawMagnet(ctx, body) {
    const p = body.particles[0];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.strokeStyle = PALETTE.magnet;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(0, 0, 16, Math.PI, 0);
    ctx.stroke();
    ctx.strokeStyle = '#c8ccd4';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(-16, 12);
    ctx.moveTo(16, 0);
    ctx.lineTo(16, 12);
    ctx.stroke();
    ctx.restore();
    // Pull radius hint.
    ctx.strokeStyle = 'rgba(229,83,75,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 60 + Math.sin(this.time * 3) * 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawFan(ctx, body) {
    const p = body.particles[0];
    const angle = body.data.angle || 0;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = PALETTE.fan;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(angle + this.time * 9);
    ctx.fillStyle = '#a7b4c6';
    for (let i = 0; i < 3; i++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath();
      ctx.ellipse(8, 0, 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Wind cone hint.
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);
    ctx.strokeStyle = 'rgba(167,180,198,0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(20, -30);
    ctx.lineTo(150, -70);
    ctx.moveTo(20, 30);
    ctx.lineTo(150, 70);
    ctx.stroke();
    ctx.restore();
  }

  drawLoose(ctx, world) {
    for (const g of world.sand) {
      ctx.fillStyle = `rgba(226,192,120,${g.shade})`;
      ctx.fillRect(g.x - 2, g.y - 2, 4, 4);
    }
    for (const g of world.water) {
      ctx.fillStyle = `rgba(63,167,224,${0.75 * g.shade})`;
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const d of world.debris) {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.globalAlpha = Math.max(0, d.life);
      ctx.fillStyle = d.color;
      ctx.fillRect(-d.r, -d.r, d.r * 2, d.r * 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawEffects(ctx, effects) {
    for (const p of effects.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const ring of effects.rings) {
      ctx.globalAlpha = Math.max(0, ring.life);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const t of effects.texts) {
      ctx.globalAlpha = Math.max(0, t.life);
      ctx.fillStyle = t.color;
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t.text, t.x, t.y);
      ctx.textAlign = 'left';
    }
    ctx.globalAlpha = 1;
  }

  drawDragPreview(ctx, tools) {
    if (!tools.down) return;
    const tool = tools.tool;
    if (tool === 'plank' || tool === 'rope') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(tools.startX, tools.startY);
      ctx.lineTo(tools.x, tools.y);
      ctx.stroke();
      ctx.restore();
    } else if (tool === 'ball' || tool === 'wheel') {
      const drag = Math.hypot(tools.x - tools.startX, tools.y - tools.startY);
      const r = tool === 'ball' ? 10 + Math.min(32, drag * 0.25) : 12 + Math.min(22, drag * 0.2);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(tools.x, tools.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (tool === 'fan') {
      const drag = Math.hypot(tools.x - tools.startX, tools.y - tools.startY);
      if (drag > 10) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(tools.startX, tools.startY);
        ctx.lineTo(tools.x, tools.y);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  drawWinBanner(ctx, world) {
    const { w, h } = this;
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,26,0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffd94d';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🎉 ' + world.winText, w / 2, h / 2 - 20);
    ctx.fillStyle = '#f2f4f7';
    ctx.font = '600 26px system-ui, sans-serif';
    ctx.fillText('Press R to play again, or pick another challenge above', w / 2, h / 2 + 30);
    ctx.textAlign = 'left';
    ctx.restore();
  }
}
