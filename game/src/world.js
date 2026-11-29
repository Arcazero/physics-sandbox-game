// Tumbleworks — the world: terrain, body factories, challenges and undo.
// Everything the player builds is a Body from a factory here; the factories
// are the only place that knows what a ball, a plank or a cart is made of.

import { FIELD, SKY_LINE_Y, FAR_BANK_X, TOPPLE_DIST, BALL, BOX, PLANK, WHEEL, ROPE, SPRING } from './config.js';
import { Engine, Particle, Constraint, Body, StaticSegment } from './physics.js';
import { makeRng, randRange } from './random.js';

const GAP = { left: 700, right: 940, floorY: 720 };

export class World {
  constructor() {
    this.engine = new Engine();
    this.challenge = 'free';
    this.score = 0;
    this.best = 0;
    this.won = false;
    this.winText = '';
    this.seed = 1;
    this.undoStack = [];
    this.knockdownHomes = new Map();
    this.buildTerrain();
  }

  buildTerrain() {
    const e = this.engine;
    const g = FIELD.groundY;
    // Left bank, right bank, pit floor, and the walls that keep parts in play.
    // Ground, hill and pit floor are solid: their outward normal points up.
    e.segments.push(new StaticSegment(-40, g, GAP.left, g, 0.35, true));
    e.segments.push(new StaticSegment(GAP.right, g, 1320, g, 0.35, true));
    e.segments.push(new StaticSegment(GAP.left, g, GAP.left, GAP.floorY, 0.1));
    e.segments.push(new StaticSegment(GAP.right, g, GAP.right, GAP.floorY, 0.1));
    e.segments.push(new StaticSegment(GAP.left, GAP.floorY, GAP.right, GAP.floorY, 0.35, true));
    e.segments.push(new StaticSegment(-40, -40, -40, 760, 0.1));
    e.segments.push(new StaticSegment(1320, -40, 1320, 760, 0.1));
    e.segments.push(new StaticSegment(-40, -40, 1320, -40, 0.1));
    // A gentle ramp on the left bank for balls to roll down.
    e.segments.push(new StaticSegment(60, g, 260, g - 70, 0.05, true));
    e.segments.push(new StaticSegment(260, g - 70, 300, g - 70, 0.05, true));
  }

  /** Remember the current build so Undo can bring it back. */
  pushUndo() {
    this.undoStack.push(this.serialize());
    if (this.undoStack.length > 20) this.undoStack.shift();
  }

  undo() {
    const snapshot = this.undoStack.pop();
    if (!snapshot) return false;
    this.deserialize(snapshot);
    return true;
  }

  serialize() {
    return JSON.stringify(
      this.engine.bodies.map((b) => ({
        kind: b.kind,
        data: b.data,
        points: b.particles.map((p) => ({ x: p.x, y: p.y, r: p.radius, m: p.invMass })),
      })),
    );
  }

  deserialize(json) {
    this.engine.clearBodies();
    this.knockdownHomes.clear();
    let saved;
    try {
      saved = JSON.parse(json);
    } catch {
      return;
    }
    for (const entry of saved) {
      const body = rebuildBody(entry);
      if (body) this.engine.addBody(body);
    }
  }

  clearBuild() {
    this.pushUndo();
    this.engine.clearBodies();
    this.score = 0;
    this.won = false;
    this.winText = '';
    this.knockdownHomes.clear();
  }

  // ---- factories: one per tool ----

  makeBall(x, y, radius = BALL.defaultRadius) {
    const r = Math.max(BALL.minRadius, Math.min(BALL.maxRadius, radius));
    const p = new Particle(x, y, r, 1);
    return new Body('ball', [p], [], { radius: r, hue: Math.floor(randRange(makeRng((x | 0) + (y | 0) * 7 + 13), 0, 360)) });
  }

  makeBox(x, y, size = BOX.defaultSize) {
    const s = Math.max(BOX.minSize, Math.min(BOX.maxSize, size)) / 2;
    const m = 1;
    // Small corner spheres (radius 4): the solid edge collision, not the
    // spheres, carries box-on-box contact, so stacks stand without the
    // sideways kick two overlapping spheres give each other.
    const pts = [
      new Particle(x - s, y - s, 4, m),
      new Particle(x + s, y - s, 4, m),
      new Particle(x + s, y + s, 4, m),
      new Particle(x - s, y + s, 4, m),
    ];
    const edges = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [0, 2], [1, 3],
    ];
    // Stiffness 0.6, not 1: a fully rigid frame and a hard ground push
    // alternate corrections of equal size and breathe forever, rocking any
    // stack sideways; nine solver passes still leave the frame ~99% rigid.
    const cons = edges.map(([a, b]) => new Constraint(pts[a], pts[b], Math.hypot(pts[b].x - pts[a].x, pts[b].y - pts[a].y), 0.6));
    return new Body('box', pts, cons, { size: s * 2 });
  }

  makePlank(x1, y1, x2, y2) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < PLANK.minLength) return null;
    const clamped = Math.min(len, PLANK.maxLength);
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
    const ax = x1;
    const ay = y1;
    const bx = x1 + ux * clamped;
    const by = y1 + uy * clamped;
    const a = new Particle(ax, ay, PLANK.thickness / 2 + 2, 1);
    const b = new Particle(bx, by, PLANK.thickness / 2 + 2, 1);
    const cons = [new Constraint(a, b, clamped, 1)];
    const plank = new Body('plank', [a, b], cons, { length: clamped });
    // Nail the ends down: an end dragged onto a pin is anchored to it, so a
    // plank can be a bridge deck instead of a seesaw.
    this.anchorToNearbyPins(plank);
    return plank;
  }

  makeWheel(x, y, radius = WHEEL.defaultRadius) {
    const r = Math.max(WHEEL.minRadius, Math.min(WHEEL.maxRadius, radius));
    const p = new Particle(x, y, r, 1);
    return new Body('wheel', [p], [], { radius: r, angle: 0 });
  }

  makePin(x, y) {
    const p = new Particle(x, y, 6, 0);
    const pin = new Body('pin', [p], [], {});
    // A pin dropped onto a part anchors that part to it.
    this.anchorParticleToPin(p);
    return pin;
  }

  /** Anchor a body's particles to any pin within reach, with a rigid link
   * owned by the body (so erasing the body removes the link too). */
  anchorToNearbyPins(body) {
    for (const particle of body.particles) {
      const pin = this.engine.particles.find(
        (p) => p.invMass === 0 && p.body?.kind === 'pin' && Math.hypot(p.x - particle.x, p.y - particle.y) < 30,
      );
      if (pin) this.anchorParticleToPin(pin, particle);
    }
  }

  /** Link `particle` to pin particle `pin` (or, with one argument, link every
   * nearby particle to the pin that was just placed). */
  anchorParticleToPin(pin, particle = null) {
    const targets = particle ? [particle] : this.engine.particles.filter((p) => p !== pin && p.invMass > 0 && Math.hypot(p.x - pin.x, p.y - pin.y) < 30);
    for (const target of targets) {
      const owner = target.body;
      if (!owner) continue;
      const rest = Math.max(4, Math.hypot(target.x - pin.x, target.y - pin.y));
      const link = new Constraint(target, pin, rest, 1);
      owner.constraints.push(link);
      // If the owner is already in the engine (a pin anchoring an existing
      // part), the link joins the engine now; if the owner is still being
      // built (a plank nailed to an old pin), addBody pushes it with the rest.
      if (this.engine.bodies.includes(owner)) this.engine.constraints.push(link);
    }
  }

  /** A rope from (x1, y1) to (x2, y2); the first link is pinned only when asked. */
  makeRope(x1, y1, x2, y2, pinnedStart = false) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 24) return null;
    const count = Math.max(3, Math.min(ROPE.links, Math.round(len / ROPE.linkLength)));
    const pts = [];
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const invMass = i === 0 && pinnedStart ? 0 : 1;
      pts.push(new Particle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 4, invMass));
    }
    const cons = [];
    for (let i = 0; i < count; i++) {
      cons.push(new Constraint(pts[i], pts[i + 1], ROPE.linkLength, 0.9));
    }
    return new Body('rope', pts, cons, { links: count });
  }

  /** A springy link between two particles that already exist. */
  makeSpring(a, b) {
    const rest = Math.max(SPRING.restMin, Math.hypot(b.x - a.x, b.y - a.y));
    const c = new Constraint(a, b, rest, SPRING.stiffness);
    // The body holds no particles of its own; addBody still registers the
    // constraint with the engine, which is what solves it.
    return new Body('spring', [], [c], { rest });
  }

  /** The bridge cart: a box body with two wheels joined by axles. `y` is the
   * ground line the wheels rest on; every axle's rest length is measured
   * from the spawn geometry, so nothing is pre-stressed. */
  makeCart(x, y) {
    const box = this.makeBox(x, y - 58, 56);
    const w1 = new Particle(x - 24, y - 22, WHEEL.defaultRadius, 1);
    const w2 = new Particle(x + 24, y - 22, WHEEL.defaultRadius, 1);
    const pts = [...box.particles, w1, w2];
    const bl = box.particles[3];
    const br = box.particles[2];
    const axle = (a, b, stiffness) => new Constraint(a, b, Math.hypot(b.x - a.x, b.y - a.y), stiffness);
    const cons = [
      ...box.constraints,
      axle(bl, w1, 0.9),
      axle(br, w2, 0.9),
      axle(bl, w2, 0.6),
      axle(br, w1, 0.6),
    ];
    const cart = new Body('cart', pts, cons, { wheels: [w1.id, w2.id] });
    cart.data.wheelParticles = [w1, w2];
    return cart;
  }

  // ---- challenges ----

  setChallenge(kind, seed = 1) {
    this.challenge = kind;
    this.seed = seed;
    this.engine.clearBodies();
    this.undoStack.length = 0;
    this.score = 0;
    this.won = false;
    this.winText = '';
    this.knockdownHomes.clear();
    if (kind === 'bridge') {
      // Clear of the ramp (which ends at x=300): the cart must spawn on flat ground.
      this.engine.addBody(this.makeCart(420, FIELD.groundY));
    } else if (kind === 'knockdown') {
      this.buildKnockdownTower(seed);
    } else if (kind === 'tower') {
      // A few starter blocks so the first stack is already half begun.
      for (let i = 0; i < 3; i++) {
        // 48 apart: a box is 44 tall and its corner spheres are 4 in radius,
        // so the upper box's bottom spheres rest exactly on the lower box's
        // top edge — touching, not overlapped, so the stack is born settled.
        // The bottom box's centre is 26 above the ground for the same reason.
        // Exact x (no jitter): an off-centre landing tips the stack, and the
        // stack stands on flat ground clear of the ramp (which ends at x=300).
        const box = this.makeBox(400, FIELD.groundY - 26 - i * 48, 44);
        this.engine.addBody(box);
      }
    }
  }

  buildKnockdownTower(seed) {
    const rng = makeRng(seed * 17 + 3);
    const baseX = 1060;
    const rows = 5;
    for (let row = 0; row < rows; row++) {
      const count = rows - row;
      for (let i = 0; i < count; i++) {
        const x = baseX + (i - (count - 1) / 2) * 48 + randRange(rng, -3, 3);
        // Rows 48 apart (see the tower stack): corner spheres rest exactly
        // on the row below instead of spawning overlapped.
        const y = FIELD.groundY - 26 - row * 48;
        const box = this.makeBox(x, y, 44);
        if (this.engine.addBody(box)) {
          this.knockdownHomes.set(box.id, { x, y });
        }
      }
    }
  }

  /** Called every frame: scores the active challenge and spots a win. */
  updateChallenge() {
    if (this.challenge === 'tower') {
      let highest = FIELD.groundY;
      for (const p of this.engine.particles) {
        if (p.invMass === 0) continue;
        highest = Math.min(highest, p.y - p.radius);
      }
      const height = Math.max(0, Math.round(FIELD.groundY - highest));
      this.score = height;
      if (!this.won && highest <= SKY_LINE_Y) {
        this.won = true;
        this.winText = 'Sky line reached — tower complete!';
      }
    } else if (this.challenge === 'bridge') {
      const cart = this.engine.bodies.find((b) => b.kind === 'cart');
      if (cart) {
        this.score = Math.max(0, Math.round(cart.x - 420));
        if (!this.won && cart.x > FAR_BANK_X) {
          this.won = true;
          this.winText = 'The cart crossed the gap — bridge complete!';
        }
      }
    } else if (this.challenge === 'knockdown') {
      let toppled = 0;
      for (const body of this.engine.bodies) {
        if (body.kind !== 'box') continue;
        const home = this.knockdownHomes.get(body.id);
        if (!home) continue;
        if (body.driftFrom(home.x, home.y) > TOPPLE_DIST) toppled++;
      }
      this.score = toppled;
      const total = this.knockdownHomes.size;
      if (!this.won && total > 0 && toppled >= total) {
        this.won = true;
        this.winText = 'Every block toppled — tower demolished!';
      }
    }
  }

  /** Explode at (x, y) and return the blast for the effects layer. */
  bomb(x, y) {
    this.engine.explode(x, y, 190, 2600);
    return { x, y, radius: 190 };
  }
}

/** Rebuild a body from a serialized snapshot (undo / replay). */
function rebuildBody(entry) {
  const pts = entry.points.map((pt) => new Particle(pt.x, pt.y, pt.r, pt.m));
  const cons = [];
  const restFor = (a, b) => Math.hypot(pts[b].x - pts[a].x, pts[b].y - pts[a].y);
  if (entry.kind === 'box') {
    const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
    for (const [a, b] of edges) cons.push(new Constraint(pts[a], pts[b], restFor(a, b), 1));
  } else if (entry.kind === 'plank' && pts.length === 2) {
    cons.push(new Constraint(pts[0], pts[1], restFor(0, 1), 1));
  } else if (entry.kind === 'rope') {
    for (let i = 0; i < pts.length - 1; i++) {
      cons.push(new Constraint(pts[i], pts[i + 1], restFor(i, i + 1), 0.9));
    }
  }
  return new Body(entry.kind, pts, cons, entry.data ?? {});
}
