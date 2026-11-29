// Crashyard — the physics core. A small Verlet engine: bodies are made of
// particles joined by distance constraints, solved with several relaxation
// passes per step. Sleeping particles let tall stacks stand still instead of
// breathing forever, and an impact hook lets the world play a sound when
// something lands hard.
//
// No libraries: this file only uses Math, so it also runs in Node for the
// deterministic screenshot scenes.

import { clamp } from './util.js';

/**
 * One point mass. `radius` is the contact radius used by collisions;
 * `invMass` is 0 for a pinned point. `friction` and `restitution` are set
 * by the body factory that owns the particle.
 */
export class Particle {
  constructor(x, y, radius, invMass) {
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.radius = radius;
    this.invMass = invMass;
    this.friction = 0.3;
    this.restitution = 0.1;
    this.sleep = 0;
    this.body = null;
  }

  /** Velocity in pixels per step. */
  get speed() {
    return Math.hypot(this.x - this.px, this.y - this.py);
  }

  wake() {
    this.sleep = 0;
  }
}

/**
 * A distance constraint between two particles. `rest` is the target length,
 * `stiffness` 1 is rigid. A `breakable` constraint snaps under extreme
 * strain (glass crates, over-stressed ropes).
 */
export class Constraint {
  constructor(a, b, rest, stiffness = 1, breakable = false) {
    this.a = a;
    this.b = b;
    this.rest = rest;
    this.stiffness = stiffness;
    this.breakable = breakable;
    this.broken = false;
  }

  solve() {
    if (this.broken) return;
    const dx = this.b.x - this.a.x;
    const dy = this.b.y - this.a.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    if (this.breakable && Math.abs(dist - this.rest) > Math.max(18, this.rest * 0.5)) {
      this.broken = true;
      return;
    }
    const diff = (dist - this.rest) / dist;
    // A frozen (sleeping) particle counts as pinned: the stack it belongs
    // to stays put instead of being jittered awake by its own constraints.
    // Grabbing wakes a particle first (tools.js), so the player can still
    // pick a sleeping part up.
    const aEff = this.a.sleep > 30 ? 0 : this.a.invMass;
    const bEff = this.b.sleep > 30 ? 0 : this.b.invMass;
    const wSum = aEff + bEff;
    if (wSum === 0) return;
    const ka = (aEff / wSum) * this.stiffness;
    const kb = (bEff / wSum) * this.stiffness;
    this.a.x += dx * diff * ka;
    this.a.y += dy * diff * ka;
    this.b.x -= dx * diff * kb;
    this.b.y -= dy * diff * kb;
  }
}

/** A static line the world collides with: ground, walls, ramps, the pit. */
export class StaticSegment {
  constructor(x1, y1, x2, y2, friction = 0.35, restitution = 0.05, solid = true) {
    this.x1 = x1;
    this.y1 = y1;
    this.x2 = x2;
    this.y2 = y2;
    this.friction = friction;
    this.restitution = restitution;
    this.solid = solid;
  }
}

let nextBodyId = 1;

/**
 * A rigid shape built from particles and constraints. `data` is the
 * shape-specific bag the world and the renderer read (radius, hue, material,
 * size, length, fuse, cart, wrecking, angle).
 */
export class Body {
  constructor(kind, particles, constraints, data = {}) {
    this.id = nextBodyId++;
    this.kind = kind;
    this.particles = particles;
    this.constraints = constraints;
    this.data = data;
    this.dead = false;
    this.broken = false;
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    for (const p of particles) p.body = this;
    this.updateCenter();
  }

  updateCenter() {
    let sx = 0;
    let sy = 0;
    for (const p of this.particles) {
      sx += p.x;
      sy += p.y;
    }
    this.x = sx / this.particles.length;
    this.y = sy / this.particles.length;
    if (this.particles.length > 1) {
      const p0 = this.particles[0];
      const p1 = this.particles[1];
      this.angle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    }
  }

  get speed() {
    let v = 0;
    for (const p of this.particles) v = Math.max(v, p.speed);
    return v;
  }

  wakeAll() {
    for (const p of this.particles) p.wake();
  }
}

export class Engine {
  constructor() {
    this.bodies = [];
    this.segments = [];
    // Global constraints: the grab constraint and springs live here, while
    // each body's own constraints live on the body and are solved per body.
    this.constraints = [];
    // Flat list of every particle in every body, for field effects and
    // loose-material collisions.
    this.particles = [];
    this.gravity = 980;
    this.wind = 0;
    this.dt = 1 / 60;
    this.passes = 20;
    this.onImpact = null;
  }

  addBody(body) {
    this.bodies.push(body);
    for (const p of body.particles) this.particles.push(p);
  }

  removeBody(body) {
    body.dead = true;
    this.bodies = this.bodies.filter((b) => b !== body);
    this.particles = this.particles.filter((p) => p.body !== body);
    this.constraints = this.constraints.filter(
      (c) => c.a.body !== body && c.b.body !== body,
    );
  }

  clearBodies() {
    this.bodies = [];
    this.particles = [];
    this.constraints = [];
  }

  step() {
    const dt = this.dt;
    const dt2 = dt * dt;
    // Damping 0.99 (not 0.999): a stack's jiggle dies out in a few frames
    // instead of walking the stack apart. The game still feels lively —
    // a dropped ball keeps most of its bounce.
    const damp = 0.99;
    for (const p of this.particles) {
      if (p.invMass === 0 || p.sleep > 30) continue;
      const vx = (p.x - p.px) * damp;
      const vy = (p.y - p.py) * damp;
      p.px = p.x;
      p.py = p.y;
      p.x += vx + this.wind * p.invMass * dt2;
      p.y += vy + this.gravity * p.invMass * dt2;
    }
    // Classic order: solve all constraints first, then resolve collisions
    // once. Colliding inside every pass re-pushes the same particle twenty
    // times a step; each push-out uses the geometry the constraints just
    // changed, and the disagreement pumps sideways motion into a stack.
    for (let i = 0; i < this.passes; i++) {
      for (const body of this.bodies) {
        for (const c of body.constraints) c.solve();
      }
      for (const c of this.constraints) c.solve();
    }
    // Bodies first, static segments last: the floor gets the final word,
    // so a resting stack is never left pushed into it.
    this.collideBodies();
    this.collideSegments();
    this.applySleep();
    for (const body of this.bodies) body.updateCenter();
    this.reportImpacts();
  }

  collideSegments() {
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      for (const seg of this.segments) {
        if (!seg.solid) continue;
        this.resolvePointSegment(p, seg.x1, seg.y1, seg.x2, seg.y2, p.radius, seg.friction, seg.restitution);
      }
    }
  }

  /**
   * Push a particle out of a line segment. The side it is pushed to comes
   * from where it was BEFORE this step, not from where it ended up: a
   * plain nearest-side test pushes a particle that just crossed the line
   * onto the far side, and then it falls straight through the floor.
   * Returns the impact velocity into the surface (negative), or 0 when
   * there was no contact.
   */
  resolvePointSegment(p, x1, y1, x2, y2, r, friction, restitution) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq === 0 ? 0 : ((p.x - x1) * dx + (p.y - y1) * dy) / lenSq;
    t = clamp(t, 0, 1);
    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    const px = p.x - cx;
    const py = p.y - cy;
    const dist = Math.hypot(px, py);
    const ptx = p.px - cx;
    const pty = p.py - cy;
    const pdist = Math.hypot(ptx, pty);
    const crossed = pdist > 0.001 && dist > 0.001 && px * ptx + py * pty < 0;
    if (dist >= r && !crossed) return 0;
    let nx;
    let ny;
    if (crossed) {
      // Came from the other side: keep the side it came from.
      nx = ptx / pdist;
      ny = pty / pdist;
    } else if (pdist <= 0.001) {
      // Its previous position sat exactly on the line (a part spawned
      // resting on the floor, for instance): the side it came from is the
      // side opposite its motion. A part falling onto the floor was above
      // it, so it stays above it instead of being shoved through to the
      // far side.
      const vx = p.x - p.px;
      const vy = p.y - p.py;
      const tl = Math.hypot(dx, dy) || 1;
      const tx = dx / tl;
      const ty = dy / tl;
      // Motion across the segment (perpendicular component only).
      const along = vx * tx + vy * ty;
      let cxv = vx - along * tx;
      let cyv = vy - along * ty;
      const cl = Math.hypot(cxv, cyv);
      if (cl > 0.001) {
        nx = -cxv / cl;
        ny = -cyv / cl;
      } else {
        nx = 0;
        ny = -1;
      }
    } else if (dist <= 0.001) {
      nx = 0;
      ny = -1;
    } else {
      nx = px / dist;
      ny = py / dist;
    }
    // The velocity is the one from BEFORE the position correction below:
    // the correction itself is not motion, and counting it as velocity
    // makes every resting contact inject a fake bounce that rocks a stack
    // apart.
    const vx = p.x - p.px;
    const vy = p.y - p.py;
    p.x = cx + nx * r;
    p.y = cy + ny * r;
    const vn = vx * nx + vy * ny;
    if (vn < 0) {
      const tx = -ny;
      const ty = nx;
      const vt = vx * tx + vy * ty;
      const bounce = -vn * restitution;
      const slide = vt * (1 - friction);
      p.px = p.x - (nx * bounce + tx * slide);
      p.py = p.y - (ny * bounce + ty * slide);
      // A hard hit wakes a sleeping body; a resting contact does not.
      if (vn < -3 && p.body) p.body.wakeAll();
    }
    return vn;
  }

  collideBodies() {
    const bodies = this.bodies;
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        this.collidePair(bodies[i], bodies[j]);
      }
    }
  }

  collidePair(a, b) {
    // Cheap centre-distance test first, then the real edge tests.
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const ra = a.kind === 'ball' ? a.particles[0].radius : 40;
    const rb = b.kind === 'ball' ? b.particles[0].radius : 40;
    const minDist = ra + rb + 30;
    if (dx * dx + dy * dy > minDist * minDist) return;
    if (a.kind === 'ball' && b.kind === 'ball') {
      this.pushCircles(a.particles[0], b.particles[0]);
      return;
    }
    this.particlesVsBody(a, b);
    this.particlesVsBody(b, a);
  }

  pushCircles(pa, pb) {
    const minDist = pa.radius + pb.radius;
    const dx = pb.x - pa.x;
    const dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    if (dist >= minDist) return;
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = (minDist - dist) / 2;
    const wSum = pa.invMass + pb.invMass;
    if (wSum === 0) return;
    pa.x -= nx * overlap * 2 * (pa.invMass / wSum);
    pa.y -= ny * overlap * 2 * (pa.invMass / wSum);
    pb.x += nx * overlap * 2 * (pb.invMass / wSum);
    pb.y += ny * overlap * 2 * (pb.invMass / wSum);
  }

  particlesVsBody(moving, solid) {
    if (solid.particles.length < 2) return;
    const edges = bodyEdges(solid);
    for (const p of moving.particles) {
      if (p.invMass === 0) continue;
      for (const [p1, p2] of edges) {
        // Crates grip each other hard: friction 0.9 kills 90% of the
        // sliding velocity, so a stack stays where it was put.
        const vn = this.resolvePointSegment(p, p1.x, p1.y, p2.x, p2.y, p.radius, 0.9, 0.05);
        if (vn < -3) solid.wakeAll();
      }
    }
  }

  applySleep() {
    // A particle slower than 0.35 px/step for 30 frames freezes. The
    // threshold is lenient on purpose: a stack's contact jiggle is around
    // 0.1-0.3 px/step and never dies out on its own, so without sleep a
    // tower walks apart over a few seconds. A frozen particle still wakes
    // on a hard hit, a tool grab, or an explosion.
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      if (p.speed < 0.35) {
        p.sleep++;
        if (p.sleep > 30) {
          p.px = p.x;
          p.py = p.y;
        }
      } else {
        p.sleep = 0;
      }
    }
  }

  reportImpacts() {
    if (!this.onImpact) return;
    for (const p of this.particles) {
      const impact = Math.abs(p.y - p.py);
      if (impact > 9) this.onImpact(p.x, p.y, impact);
    }
  }

  /**
   * Radial blast: push every particle away from (x, y). `power` is a
   * velocity in px/s at the centre, falling to zero at the edge.
   * Returns the bodies that were hit.
   */
  explode(x, y, radius, power) {
    const hit = new Set();
    const r2 = radius * radius;
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2 || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const f = (1 - d / radius) * power * this.dt;
      p.px -= (dx / d) * f;
      p.py -= (dy / d) * f - f * 0.2;
      p.sleep = 0;
      if (p.body) hit.add(p.body);
    }
    return [...hit];
  }
}

/** The outline of a body as particle pairs, in creation order. */
export function bodyEdges(body) {
  const pts = body.particles;
  const edges = [];
  if (pts.length < 2) return edges;
  for (let i = 0; i < pts.length; i++) {
    edges.push([pts[i], pts[(i + 1) % pts.length]]);
  }
  return edges;
}
