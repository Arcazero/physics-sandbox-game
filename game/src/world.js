// Crashyard — the world: terrain, body factories, loose materials (sand,
// water, debris), field gadgets (magnets, fans, bounce pads) and the six
// challenges. Factories are the only place that knows what a ball, a crate
// or a wrecking ball is made of; everything the player builds is a Body
// from a factory here.

import { FIELD, STEP } from './config.js';
import { Engine, Particle, Constraint, Body, StaticSegment } from './engine.js';
import { makeRng, randRange, clamp } from './util.js';

export const GAP = { left: 700, right: 940, floorY: 720 };
export const SKY_LINE_Y = 150;
export const FAR_BANK_X = 1010;
export const TOPPLE_DIST = 70;
export const NEST = { x0: 540, x1: 740, y: 600 };
export const BUCKET = { x0: 1010, x1: 1110, yTop: 500, yBottom: 560 };

const SAND_CAP = 520;
const WATER_CAP = 380;
const DEBRIS_CAP = 220;

export class World {
  constructor(callbacks = {}) {
    this.cb = callbacks; // { onWin, onScore, onExplode, onShatter }
    this.engine = new Engine();
    this.challenge = 'free';
    this.score = 0;
    this.won = false;
    this.winText = '';
    this.seed = 7;
    this.undoStack = [];
    this.knockdownHomes = new Map();
    this.sand = [];
    this.water = [];
    this.debris = [];
    this.magnets = [];
    this.fans = [];
    this.pads = [];
    this.springs = [];
    this.egg = null;
    this.eggBroken = false;
    this.eggDropped = false;
    this.cart = null;
    this.buildTerrain();
  }

  buildTerrain() {
    const e = this.engine;
    const g = FIELD.groundY;
    e.segments.push(new StaticSegment(-60, g, GAP.left, g, 0.35, 0.05, true));
    e.segments.push(new StaticSegment(GAP.right, g, 1340, g, 0.35, 0.05, true));
    // Pit walls run past the floor and the floor runs past the walls, so a
    // fast part cannot slip through the joint between them.
    e.segments.push(new StaticSegment(GAP.left, g, GAP.left, GAP.floorY + 12, 0.1, 0.05, true));
    e.segments.push(new StaticSegment(GAP.right, g, GAP.right, GAP.floorY + 12, 0.1, 0.05, true));
    e.segments.push(new StaticSegment(GAP.left - 12, GAP.floorY, GAP.right + 12, GAP.floorY, 0.35, 0.05, true));
    e.segments.push(new StaticSegment(-60, -60, -60, 780, 0.1, 0.05, true));
    e.segments.push(new StaticSegment(1340, -60, 1340, 780, 0.1, 0.05, true));
    e.segments.push(new StaticSegment(-60, -60, 1340, -60, 0.1, 0.05, true));
    // Gentle ramp on the left bank so balls roll down into play. The slope
    // runs below the ground line so a rolling ball cannot slip through
    // the joint where slope meets ground.
    e.segments.push(new StaticSegment(40, g + 20, 260, g - 70, 0.05, 0.05, true));
    e.segments.push(new StaticSegment(260, g - 70, 320, g - 70, 0.05, 0.05, true));
    // High shelf on the right bank for the bucket challenge.
    e.segments.push(new StaticSegment(980, 560, 1180, 560, 0.3, 0.05, true));
    e.segments.push(new StaticSegment(980, 560, 980, g + 12, 0.1, 0.05, true));
    e.segments.push(new StaticSegment(1180, 560, 1180, g + 12, 0.1, 0.05, true));
  }

  // ---- undo ----

  pushUndo() {
    this.undoStack.push(this.serialize());
    if (this.undoStack.length > 20) this.undoStack.shift();
  }

  undo() {
    const snap = this.undoStack.pop();
    if (!snap) return false;
    this.deserialize(snap);
    return true;
  }

  serialize() {
    const bodies = this.engine.bodies.map((b) => ({
      kind: b.kind,
      data: b.data,
      points: b.particles.map((p) => ({ x: p.x, y: p.y, r: p.radius, m: p.invMass })),
    }));
    const springs = this.springs.map((s) => ({
      aBody: this.engine.bodies.indexOf(s.aBody),
      aPart: s.aBody.particles.indexOf(s.a),
      bBody: this.engine.bodies.indexOf(s.bBody),
      bPart: s.bBody.particles.indexOf(s.b),
      rest: s.rest,
    }));
    const pads = this.pads.map((p) => ({ x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2 }));
    return JSON.stringify({ bodies, springs, pads });
  }

  deserialize(json) {
    let saved;
    try {
      saved = JSON.parse(json);
    } catch {
      return;
    }
    this.engine.clearBodies();
    this.springs = [];
    for (const seg of this.pads) {
      this.engine.segments = this.engine.segments.filter((s) => s !== seg);
    }
    this.pads = [];
    this.knockdownHomes.clear();
    this.egg = null;
    this.cart = null;
    for (const entry of saved.bodies) {
      const body = rebuildBody(entry);
      if (body) this.engine.addBody(body);
    }
    for (const s of saved.springs || []) {
      const aBody = this.engine.bodies[s.aBody];
      const bBody = this.engine.bodies[s.bBody];
      if (!aBody || !bBody) continue;
      this.addSpring(aBody, bBody, aBody.particles[s.aPart], bBody.particles[s.bPart], s.rest);
    }
    for (const p of saved.pads || []) this.addPad(p.x1, p.y1, p.x2, p.y2, true);
  }

  clearBuild() {
    this.pushUndo();
    this.engine.clearBodies();
    for (const seg of this.pads) {
      this.engine.segments = this.engine.segments.filter((s) => s !== seg);
    }
    this.pads = [];
    this.springs = [];
    this.sand = [];
    this.water = [];
    this.debris = [];
    this.magnets = [];
    this.fans = [];
    this.score = 0;
    this.won = false;
    this.winText = '';
    this.egg = null;
    this.eggBroken = false;
    this.eggDropped = false;
    this.cart = null;
    this.knockdownHomes.clear();
  }

  // ---- factories ----

  makeBall(x, y, radius = 20, opts = {}) {
    const r = clamp(radius, 10, 42);
    const p = new Particle(x, y, r, 1);
    p.restitution = opts.bouncy ? 0.75 : 0.25;
    p.friction = 0.25;
    const hue = Math.floor(randRange(makeRng((x | 0) + (y | 0) * 7 + 13), 0, 360));
    return new Body('ball', [p], [], { radius: r, hue, metal: !!opts.metal });
  }

  makeCrate(x, y, size = 44, material = 'wood') {
    const s = clamp(size, 22, 90) / 2;
    // Corner radius 3 (not 5): the contact skin is thin, so a crate that
    // lands on another settles instead of getting a sideways kick.
    const pts = [
      new Particle(x - s, y - s, 3, 1),
      new Particle(x + s, y - s, 3, 1),
      new Particle(x + s, y + s, 3, 1),
      new Particle(x - s, y + s, 3, 1),
    ];
    for (const p of pts) {
      p.friction = material === 'metal' ? 0.15 : 0.4;
      p.restitution = 0.05;
    }
    const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
    // Stiffness 1: a crate must behave like a rigid box. At 0.85 it
    // deforms under load, its edges tilt, and the tilt walks a stack apart.
    const cons = edges.map(
      ([a, b], i) =>
        new Constraint(pts[a], pts[b], Math.hypot(pts[b].x - pts[a].x, pts[b].y - pts[a].y), 1, i < 4),
    );
    return new Body('crate', pts, cons, { size: s * 2, material });
  }

  makePlank(x1, y1, x2, y2) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 40 || len > 360) return null;
    const n = Math.max(2, Math.round(len / 45));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push(new Particle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 5, 1));
    }
    const cons = [];
    for (let i = 0; i < n; i++) {
      cons.push(new Constraint(pts[i], pts[i + 1], len / n, 0.9, true));
    }
    for (let i = 0; i + 2 <= n; i++) {
      cons.push(new Constraint(pts[i], pts[i + 2], (len / n) * 2, 0.7));
    }
    return new Body('plank', pts, cons, { length: len });
  }

  makeWheel(x, y, radius = 22) {
    const r = clamp(radius, 12, 34);
    const c = new Particle(x, y, 6, 1);
    const rim = [];
    const N = 8;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      rim.push(new Particle(x + Math.cos(a) * r, y + Math.sin(a) * r, 5, 1));
    }
    const cons = [];
    for (let i = 0; i < N; i++) {
      cons.push(new Constraint(c, rim[i], r, 0.9));
      cons.push(new Constraint(rim[i], rim[(i + 1) % N], 2 * r * Math.sin(Math.PI / N), 0.9, true));
      cons.push(new Constraint(rim[i], rim[(i + 4) % N], 2 * r, 0.7));
    }
    for (const p of [c, ...rim]) {
      p.friction = 0.2;
      p.restitution = 0.2;
    }
    return new Body('wheel', [c, ...rim], cons, { radius: r });
  }

  makeRope(x1, y1, x2, y2, pinned = false) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 20 || len > 340) return null;
    const links = Math.max(3, Math.min(12, Math.round(len / 16)));
    const pts = [];
    for (let i = 0; i <= links; i++) {
      const t = i / links;
      pts.push(new Particle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 3, i === 0 && pinned ? 0 : 1));
    }
    const cons = [];
    for (let i = 0; i < links; i++) {
      cons.push(new Constraint(pts[i], pts[i + 1], len / links, 1, true));
    }
    return new Body('rope', pts, cons, { length: len });
  }

  makePin(x, y) {
    return new Body('pin', [new Particle(x, y, 6, 0)], [], {});
  }

  makeDomino(x, y) {
    const w = 9;
    const h = 34;
    const pts = [
      new Particle(x - w, y - h, 4, 1),
      new Particle(x + w, y - h, 4, 1),
      new Particle(x + w, y + h, 4, 1),
      new Particle(x - w, y + h, 4, 1),
    ];
    const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
    const cons = edges.map(([a, b], i) => new Constraint(pts[a], pts[b], Math.hypot(pts[b].x - pts[a].x, pts[b].y - pts[a].y), 0.9, i < 4));
    return new Body('domino', pts, cons, { w: w * 2, h: h * 2 });
  }

  makeTnt(x, y) {
    const body = this.makeCrate(x, y, 40, 'wood');
    body.kind = 'tnt';
    body.data = { size: 40, material: 'tnt', fuse: -1 };
    return body;
  }

  makeEgg(x, y) {
    const p = new Particle(x, y, 16, 1);
    p.restitution = 0.05;
    p.friction = 0.5;
    const body = new Body('egg', [p], [], { radius: 16 });
    this.egg = body;
    return body;
  }

  makeMagnet(x, y) {
    const body = new Body('magnet', [new Particle(x, y, 14, 0)], [], { radius: 14 });
    this.magnets.push({ x, y, body });
    return body;
  }

  makeFan(x, y, angle = 0) {
    const body = new Body('fan', [new Particle(x, y, 12, 0)], [], { radius: 12, angle });
    this.fans.push({ x, y, angle, body });
    return body;
  }

  makeWreckingBall(x, y) {
    const anchorY = Math.max(60, y - 220);
    const rope = this.makeRope(x, anchorY, x, anchorY + 190, true);
    const ball = this.makeBall(x, anchorY + 210, 26, { metal: true });
    ball.particles[0].invMass = 0.45;
    const link = new Constraint(rope.particles[rope.particles.length - 1], ball.particles[0], 22, 1, true);
    rope.constraints.push(link);
    rope.particles.push(ball.particles[0]);
    ball.particles[0].body = rope;
    rope.data.wrecking = true;
    return rope;
  }

  makeCart(x, y) {
    const chassis = this.makePlank(x - 45, y, x + 45, y);
    const w1 = this.makeWheel(x - 30, y + 18, 16);
    const w2 = this.makeWheel(x + 30, y + 18, 16);
    const ax1 = new Constraint(chassis.particles[0], w1.particles[0], 26, 0.9);
    const ax2 = new Constraint(chassis.particles[chassis.particles.length - 1], w2.particles[0], 26, 0.9);
    // The wheels are part of the cart body: their shape constraints must be
    // solved with it, and their particles must point back at the cart so
    // removal and wake-ups work.
    chassis.constraints.push(...w1.constraints, ...w2.constraints, ax1, ax2);
    chassis.particles.push(...w1.particles, ...w2.particles);
    for (const p of chassis.particles) p.body = chassis;
    chassis.data.cart = true;
    chassis.data.wheelR = 16;
    chassis.kind = 'cart';
    this.cart = chassis;
    return chassis;
  }

  addSpring(aBody, bBody, aPart, bPart, rest = null) {
    const r = rest ?? Math.hypot(bPart.x - aPart.x, bPart.y - aPart.y);
    const c = new Constraint(aPart, bPart, Math.max(30, r), 0.22);
    this.engine.constraints.push(c);
    this.springs.push({ aBody, a: aPart, aPart, bBody, b: bPart, rest: c.rest, constraint: c });
    return c;
  }

  addPad(x1, y1, x2, y2, silent = false) {
    const seg = new StaticSegment(x1, y1, x2, y2, 0.1, 0.92, true);
    this.engine.segments.push(seg);
    this.pads.push(seg);
    if (!silent) this.pushUndo();
    return seg;
  }

  bomb(x, y) {
    const hit = this.engine.explode(x, y, 200, 2800);
    for (const body of hit) {
      if (body.kind === 'tnt' && body.data.fuse < 0) body.data.fuse = 6;
    }
    return { x, y, radius: 200, hit: hit.length };
  }

  // ---- loose materials ----

  pourSand(x, y, n = 6) {
    const rng = makeRng((Math.random() * 1e9) | 0);
    for (let i = 0; i < n; i++) {
      if (this.sand.length >= SAND_CAP) this.sand.shift();
      this.sand.push({
        x: x + randRange(rng, -8, 8),
        y: y + randRange(rng, -6, 6),
        px: x, py: y, r: 3,
        shade: randRange(rng, 0.75, 1.05),
      });
    }
  }

  pourWater(x, y, n = 6) {
    const rng = makeRng((Math.random() * 1e9) | 0);
    for (let i = 0; i < n; i++) {
      if (this.water.length >= WATER_CAP) this.water.shift();
      this.water.push({
        x: x + randRange(rng, -8, 8),
        y: y + randRange(rng, -6, 6),
        px: x, py: y, r: 3.2,
        shade: randRange(rng, 0.8, 1.1),
      });
    }
  }

  spawnDebris(x, y, color, n = 10, speed = 260) {
    const rng = makeRng((Math.random() * 1e9) | 0);
    for (let i = 0; i < n; i++) {
      if (this.debris.length >= DEBRIS_CAP) this.debris.shift();
      const a = randRange(rng, 0, Math.PI * 2);
      const v = randRange(rng, speed * 0.3, speed);
      this.debris.push({
        x, y,
        px: x - Math.cos(a) * v * STEP,
        py: y - Math.sin(a) * v * STEP,
        r: randRange(rng, 2, 5),
        rot: randRange(rng, 0, Math.PI),
        vr: randRange(rng, -0.3, 0.3),
        life: 1,
        color,
      });
    }
  }

  // ---- challenges ----

  setChallenge(id, seed = 7) {
    this.challenge = id;
    this.seed = seed;
    this.score = 0;
    this.won = false;
    this.winText = '';
    this.egg = null;
    this.eggBroken = false;
    this.eggDropped = false;
    this.cart = null;
    const g = FIELD.groundY;
    if (id === 'tower') {
      this.engine.addBody(this.makeCrate(300, g - 22, 44, 'wood'));
      this.engine.addBody(this.makeBall(150, g - 200, 20));
    } else if (id === 'bridge') {
      this.engine.addBody(this.makeCart(420, g - 46));
      const plank = this.makePlank(760, g - 8, 880, g - 8);
      if (plank) this.engine.addBody(plank);
    } else if (id === 'knockdown') {
      const homes = new Map();
      const baseY = g - 22;
      const cols = [980, 1032, 1084];
      for (let row = 0; row < 3; row++) {
        for (let c = 0; c < cols.length - row; c++) {
          const x = cols[c] + row * 26;
          const box = this.makeCrate(x, baseY - row * 46, 44, row === 0 ? 'wood' : 'metal');
          this.engine.addBody(box);
          homes.set(box.id, { x, y: box.y });
        }
      }
      this.knockdownHomes = homes;
      this.engine.addBody(this.makeBall(300, g - 200, 22));
    } else if (id === 'egg') {
      // No egg yet: the player builds a cushion first, then presses
      // "Drop egg". The nest walls mark where it must land.
      this.engine.addBody(this.makeCrate(NEST.x0 - 10, g - 20, 36, 'wood'));
      this.engine.addBody(this.makeCrate(NEST.x1 + 10, g - 20, 36, 'wood'));
    } else if (id === 'bucket') {
      this.engine.addBody(this.makeBall(220, g - 200, 20));
      const plank = this.makePlank(700, 470, 900, 470);
      if (plank) this.engine.addBody(plank);
    }
  }

  /** Drop the egg (egg challenge): removes any previous egg and lets a fresh one fall. */
  dropEgg() {
    if (this.challenge !== 'egg') return;
    if (this.egg) this.engine.removeBody(this.egg);
    this.egg = this.makeEgg(640, 90);
    this.engine.addBody(this.egg);
    this.eggBroken = false;
    this.eggDropped = true;
  }

  driveCart(dir) {
    if (!this.cart) return;
    for (const p of this.cart.particles) {
      if (p.invMass === 0) continue;
      p.px -= dir * 0.9;
    }
  }

  // ---- per-frame update ----

  update() {
    this.updatePinLinks();
    this.applyFields();
    this.engine.step();
    this.updateLoose();
    this.updateFuses();
    this.updateGlassAndEgg();
    this.updateChallenges();
  }

  /**
   * Pins nail things down: a pin within 30px of a plank, rope or cart
   * particle links to it with a rigid constraint, so a plank end dropped
   * on a pin stays put and a bridge does not slide into the pit. Balls and
   * crates are never nailed — only the things you build with.
   */
  updatePinLinks() {
    for (const b of this.engine.bodies) {
      if (b.kind !== 'pin' || b._linked) continue;
      const pinP = b.particles[0];
      let best = null;
      let bestD = 30;
      for (const p of this.engine.particles) {
        if (p === pinP || p.invMass === 0) continue;
        if (!p.body || !['plank', 'rope', 'cart'].includes(p.body.kind)) continue;
        const d = Math.hypot(p.x - pinP.x, p.y - pinP.y);
        if (d < bestD) {
          best = p;
          bestD = d;
        }
      }
      if (best) {
        const c = new Constraint(pinP, best, bestD, 1);
        this.engine.constraints.push(c);
        b._linked = true;
        b._link = c;
      }
    }
  }

  applyFields() {
    for (const m of this.magnets) {
      for (const p of this.engine.particles) {
        if (p.invMass === 0) continue;
        const dx = m.x - p.x;
        const dy = m.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 280 || d < 12) continue;
        const f = 900 * (1 - d / 280) * STEP * STEP;
        p.wake();
        p.x += (dx / d) * f * 60;
        p.y += (dy / d) * f * 60;
      }
    }
    for (const f of this.fans) {
      const fx = Math.cos(f.angle);
      const fy = Math.sin(f.angle);
      const push = (obj, scale) => {
        const dx = obj.x - f.x;
        const dy = obj.y - f.y;
        const along = dx * fx + dy * fy;
        const side = Math.abs(dx * -fy + dy * fx);
        if (along < 0 || along > 260 || side > 70) return;
        if (obj.wake) obj.wake();
        obj.px -= fx * scale;
        obj.py -= fy * scale;
      };
      for (const p of this.engine.particles) {
        if (p.invMass === 0) continue;
        push(p, 1.6);
      }
      for (const w of this.water) push(w, 1.4);
    }
  }

  updateLoose() {
    const dt2 = STEP * STEP;
    const stepOne = (arr, friction) => {
      for (const g of arr) {
        const vx = (g.x - g.px) * 0.995;
        const vy = (g.y - g.py) * 0.995;
        g.px = g.x;
        g.py = g.y;
        g.x += vx + this.engine.wind * dt2 * 0.4;
        g.y += vy + this.engine.gravity * dt2;
      }
      for (const g of arr) {
        for (const s of this.engine.segments) {
          const dx = s.x2 - s.x1;
          const dy = s.y2 - s.y1;
          const len2 = dx * dx + dy * dy;
          let t = len2 === 0 ? 0 : ((g.x - s.x1) * dx + (g.y - s.y1) * dy) / len2;
          t = clamp(t, 0, 1);
          const cx = s.x1 + dx * t;
          const cy = s.y1 + dy * t;
          const ex = g.x - cx;
          const ey = g.y - cy;
          const d = Math.hypot(ex, ey);
          if (d >= g.r || d < 0.0001) continue;
          const nx = ex / d;
          const ny = ey / d;
          g.x = cx + nx * g.r;
          g.y = cy + ny * g.r;
          const vx = g.x - g.px;
          const vy = g.y - g.py;
          const vn = vx * nx + vy * ny;
          if (vn < 0) {
            g.px = g.x - (vx - vn * nx) * friction;
            g.py = g.y - (vy - vn * ny) * friction;
          }
        }
        for (const p of this.engine.particles) {
          const dx = g.x - p.x;
          const dy = g.y - p.y;
          const min = g.r + p.radius;
          const d2 = dx * dx + dy * dy;
          if (d2 >= min * min || d2 < 0.0001) continue;
          const d = Math.sqrt(d2);
          g.x = p.x + (dx / d) * min;
          g.y = p.y + (dy / d) * min;
        }
      }
    };
    stepOne(this.sand, 0.25);
    stepOne(this.water, 0.9);
    for (const d of this.debris) {
      const vx = (d.x - d.px) * 0.99;
      const vy = (d.y - d.py) * 0.99;
      d.px = d.x;
      d.py = d.y;
      d.x += vx;
      d.y += vy + 980 * dt2;
      d.rot += d.vr;
      d.life -= 0.008;
    }
    this.debris = this.debris.filter((d) => d.life > 0 && d.y < 760);
  }

  updateFuses() {
    for (const body of this.engine.bodies) {
      if (body.kind !== 'tnt' || body.data.fuse < 0) continue;
      body.data.fuse -= 1;
      if (body.data.fuse === 0) this.detonateTnt(body);
    }
    for (const body of this.engine.bodies) {
      if (body.kind !== 'tnt' || body.data.fuse >= 0) continue;
      if (body.particles.some((p) => p.speed > 13)) body.data.fuse = 8;
    }
  }

  detonateTnt(body) {
    const x = body.x;
    const y = body.y;
    this.engine.removeBody(body);
    this.engine.explode(x, y, 240, 3200);
    this.spawnDebris(x, y, '#ff7a3d', 16, 420);
    this.spawnDebris(x, y, '#3a3a44', 10, 300);
    for (const other of this.engine.bodies) {
      if (other.kind === 'tnt' && other.data.fuse < 0) {
        if (Math.hypot(other.x - x, other.y - y) < 300) other.data.fuse = 10;
      }
    }
    if (this.cb.onExplode) this.cb.onExplode(x, y, 240);
  }

  updateGlassAndEgg() {
    for (const body of [...this.engine.bodies]) {
      if (body.kind === 'crate' && body.data.material === 'glass') {
        if (body.particles.some((p) => p.speed > 11)) {
          const { x, y } = body;
          this.engine.removeBody(body);
          this.spawnDebris(x, y, '#bfe8ff', 12, 320);
          if (this.cb.onShatter) this.cb.onShatter(x, y);
        }
      }
    }
    if (this.egg && !this.eggBroken) {
      const p = this.egg.particles[0];
      const speed = p.speed;
      if (this.egg._prevSpeed !== undefined && this.egg._prevSpeed > 8.5 && speed < 3.5) {
        if (!this.cushionBelow(p.x, p.y)) {
          this.eggBroken = true;
          this.spawnDebris(p.x, p.y, '#fff8e0', 10, 200);
          if (this.cb.onShatter) this.cb.onShatter(p.x, p.y);
        }
      }
      this.egg._prevSpeed = speed;
    }
  }

  cushionBelow(x, y) {
    let count = 0;
    for (const g of this.sand) {
      if (Math.abs(g.x - x) < 50 && g.y > y && g.y < y + 60) count++;
    }
    for (const g of this.water) {
      if (Math.abs(g.x - x) < 50 && g.y > y && g.y < y + 60) count++;
    }
    return count >= 6;
  }

  updateChallenges() {
    if (this.won) return;
    if (this.challenge === 'tower') {
      let top = FIELD.groundY;
      for (const p of this.engine.particles) {
        if (p.y < top) top = p.y;
      }
      const height = Math.max(0, Math.round(FIELD.groundY - top));
      if (height > this.score) {
        this.score = height;
        if (this.cb.onScore) this.cb.onScore(this.score);
      }
      if (top < SKY_LINE_Y) this.win('Tower touches the sky line!');
    } else if (this.challenge === 'bridge') {
      if (this.cart && this.cart.x > FAR_BANK_X) this.win('The cart crossed the gap!');
    } else if (this.challenge === 'knockdown') {
      let toppled = 0;
      for (const [id, home] of this.knockdownHomes) {
        const body = this.engine.bodies.find((b) => b.id === id);
        if (!body) continue;
        if (Math.hypot(body.x - home.x, body.y - home.y) > TOPPLE_DIST) toppled++;
      }
      if (toppled !== this.score) {
        this.score = toppled;
        if (this.cb.onScore) this.cb.onScore(this.score);
      }
      if (this.knockdownHomes.size > 0 && toppled === this.knockdownHomes.size) {
        this.win('Every block toppled!');
      }
    } else if (this.challenge === 'egg') {
      if (this.eggBroken) {
        this.winText = 'The egg broke… build a softer landing and try again.';
      } else if (this.egg) {
        const p = this.egg.particles[0];
        if (p.speed < 0.8 && p.x > NEST.x0 && p.x < NEST.x1 && p.y > NEST.y - 30) {
          this.win('The egg landed safe in the nest!');
        }
      }
    } else if (this.challenge === 'bucket') {
      for (const body of this.engine.bodies) {
        if (body.kind !== 'ball') continue;
        const p = body.particles[0];
        if (p.x > BUCKET.x0 && p.x < BUCKET.x1 && p.y > BUCKET.yTop && p.y < BUCKET.yBottom && p.speed < 2) {
          this.win('Splash! Ball in the bucket!');
          break;
        }
      }
    }
  }

  win(text) {
    this.won = true;
    this.winText = text;
    if (this.cb.onWin) this.cb.onWin(text);
  }
}

/** Rebuild a body from an undo snapshot: shape comes from the saved points. */
export function rebuildBody(entry) {
  const pts = entry.points.map((pt) => new Particle(pt.x, pt.y, pt.r, pt.m));
  const cons = [];
  const edge = (a, b, stiff = 0.85) => {
    cons.push(new Constraint(pts[a], pts[b], Math.hypot(pts[b].x - pts[a].x, pts[b].y - pts[a].y), stiff, true));
  };
  if (entry.kind === 'ball' || entry.kind === 'egg') {
    pts[0].restitution = entry.kind === 'egg' ? 0.05 : 0.25;
    return new Body(entry.kind, pts, [], entry.data);
  }
  if (entry.kind === 'crate' || entry.kind === 'tnt') {
    for (let i = 0; i < 4; i++) edge(i, (i + 1) % 4, 1);
    cons.push(new Constraint(pts[0], pts[2], Math.hypot(pts[2].x - pts[0].x, pts[2].y - pts[0].y), 1));
    cons.push(new Constraint(pts[1], pts[3], Math.hypot(pts[3].x - pts[1].x, pts[3].y - pts[1].y), 1));
    return new Body(entry.kind, pts, cons, entry.data);
  }
  if (entry.kind === 'plank' || entry.kind === 'cart') {
    for (let i = 0; i + 1 < pts.length; i++) {
      cons.push(new Constraint(pts[i], pts[i + 1], Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y), 0.9, true));
    }
    return new Body(entry.kind, pts, cons, entry.data);
  }
  if (entry.kind === 'wheel') {
    return new Body('wheel', pts, cons, entry.data);
  }
  if (entry.kind === 'rope') {
    for (let i = 0; i + 1 < pts.length; i++) {
      cons.push(new Constraint(pts[i], pts[i + 1], Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y), 1, true));
    }
    return new Body('rope', pts, cons, entry.data);
  }
  if (entry.kind === 'domino') {
    for (let i = 0; i < 4; i++) edge(i, (i + 1) % 4, 0.9);
    cons.push(new Constraint(pts[0], pts[2], Math.hypot(pts[2].x - pts[0].x, pts[2].y - pts[0].y), 0.9));
    cons.push(new Constraint(pts[1], pts[3], Math.hypot(pts[3].x - pts[1].x, pts[3].y - pts[1].y), 0.9));
    return new Body('domino', pts, cons, entry.data);
  }
  if (entry.kind === 'pin' || entry.kind === 'magnet' || entry.kind === 'fan') {
    return new Body(entry.kind, pts, [], entry.data);
  }
  return null;
}
