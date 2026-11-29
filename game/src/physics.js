// Tumbleworks — the physics engine. Verlet particles joined by distance
// constraints; boxes and planks are rigid clusters of particles, ropes and
// springs are soft ones. No library: the whole simulation is this file.
//
// A body is a bag of particles plus constraints. Collisions are resolved
// particle-first: particle vs particle (circles), particle vs static segment
// (ground, ramps, cliffs, box edges). Box-vs-box contact falls out of the
// particles on one box hitting the edges of the other.

import { STEP, SOLVER_ITERATIONS, LIMITS } from './config.js';

let nextParticleId = 1;
let nextBodyId = 1;
let nextConstraintId = 1;

/** One simulated point. `invMass` 0 pins it in place forever. */
export class Particle {
  constructor(x, y, radius, invMass) {
    this.id = nextParticleId++;
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.radius = radius;
    this.invMass = invMass;
    this.resting = false;
    this.body = null;
  }
}

/** A distance rule between two particles. stiffness 1 is rigid, lower is springy. */
export class Constraint {
  constructor(a, b, rest, stiffness) {
    this.id = nextConstraintId++;
    this.a = a;
    this.b = b;
    this.rest = rest;
    this.stiffness = stiffness;
  }
}

/** A visible thing: balls, boxes, planks, wheels, ropes, springs, pins. */
export class Body {
  constructor(kind, particles, constraints, data = {}) {
    this.id = nextBodyId++;
    this.kind = kind;
    this.particles = particles;
    this.constraints = constraints;
    this.data = data;
    this.bornAt = 0;
    this.dead = false;
    for (const p of particles) p.body = this;
  }

  get x() {
    return this.particles.reduce((s, p) => s + p.x, 0) / this.particles.length;
  }

  get y() {
    return this.particles.reduce((s, p) => s + p.y, 0) / this.particles.length;
  }

  /** How far the body's centre has moved from where it was born. */
  driftFrom(homeX, homeY) {
    return Math.hypot(this.x - homeX, this.y - homeY);
  }
}

/** A static line the world collides with: ground, ramp, cliff edge, wall.
 * `solid` marks a surface with solid matter on one side (ground, a hill):
 * a particle found under it is pushed back up out of the solid, never
 * deeper in. A thin barrier (a wall, the pit sides) keeps the old rule and
 * pushes the particle back to the side it came from. */
export class StaticSegment {
  constructor(x1, y1, x2, y2, friction = 0.35, solid = false) {
    this.x1 = x1;
    this.y1 = y1;
    this.x2 = x2;
    this.y2 = y2;
    this.friction = friction;
    this.solid = solid;
  }
}

export class Engine {
  constructor() {
    this.particles = [];
    this.constraints = [];
    this.bodies = [];
    this.segments = [];
    this.boxEdges = [];
    this.gravity = 980;
    this.wind = 0;
    this.time = 0;
    /** Impact events this step, for sound and dust: {x, y, strength}. */
    this.impacts = [];
  }

  addBody(body) {
    if (this.bodies.length >= LIMITS.bodies) return false;
    if (this.particles.length + body.particles.length > LIMITS.particles) return false;
    if (this.constraints.length + body.constraints.length > LIMITS.constraints) return false;
    body.bornAt = this.time;
    this.bodies.push(body);
    this.particles.push(...body.particles);
    this.constraints.push(...body.constraints);
    return true;
  }

  removeBody(body) {
    body.dead = true;
    const deadParticles = new Set(body.particles);
    this.bodies = this.bodies.filter((b) => b !== body);
    this.particles = this.particles.filter((p) => !deadParticles.has(p));
    // Drop every constraint touching a removed particle, including anchors
    // another body holds onto this body's particles (a plank nailed to a pin).
    this.constraints = this.constraints.filter((c) => !deadParticles.has(c.a) && !deadParticles.has(c.b));
    for (const b of this.bodies) {
      b.constraints = b.constraints.filter((c) => !deadParticles.has(c.a) && !deadParticles.has(c.b));
    }
  }

  clearBodies() {
    for (const body of [...this.bodies]) this.removeBody(body);
  }

  /** Radial blast: throws every free particle away from (x, y). */
  explode(x, y, radius, power) {
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius || d < 0.001) continue;
      const falloff = 1 - d / radius;
      const kick = (power * falloff) / Math.max(d, 24);
      p.px -= dx * kick * STEP;
      p.py -= dy * kick * STEP - 6 * falloff;
      if (d < radius * 0.45) this.impacts.push({ x: p.x, y: p.y, strength: 0.9 });
    }
  }

  step(dt = STEP) {
    this.impacts.length = 0;
    this.buildBoxEdges();
    const g = this.gravity * dt * dt;
    const w = this.wind * dt * dt;
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      const vx = (p.x - p.px) * 0.995;
      const vy = (p.y - p.py) * 0.995;
      p.px = p.x;
      p.py = p.y;
      p.x += vx + w * p.invMass;
      p.y += vy + g * p.invMass;
      p.resting = false;
    }
    for (let i = 0; i < SOLVER_ITERATIONS; i++) {
      this.satisfyConstraints();
      this.collideSegments();
      this.collideParticles();
    }
    this.sleepRestingBodies();
    this.time += dt;
  }

  /** Put slow bodies to sleep: a body whose particles all crawl slower than
   * 0.8 px a step for 8 steps running has its velocity zeroed, so a stack's
   * tiny wobble cannot feed on itself and walk the stack sideways. The
   * 8-step run matters: a body at the top of a bounce is slow for a step or
   * two, and must not freeze in mid-air. A push, a grab or a bomb moves the
   * particles faster than that, so the body wakes on its own. */
  sleepRestingBodies() {
    for (const body of this.bodies) {
      let maxSpeed = 0;
      for (const p of body.particles) {
        if (p.invMass === 0) continue;
        maxSpeed = Math.max(maxSpeed, Math.hypot(p.x - p.px, p.y - p.py));
      }
      if (maxSpeed < 0.8) {
        body._slowFrames = (body._slowFrames ?? 0) + 1;
        if (body._slowFrames >= 8) {
          for (const p of body.particles) {
            p.px = p.x;
            p.py = p.y;
          }
        }
      } else {
        body._slowFrames = 0;
      }
    }
  }

  /** Rebuild the solid faces of every box, cart and plank for this step:
   * four edges each for a box or cart, one edge for a plank, each with a
   * bounding box so the collision pass can skip distant pairs. Without the
   * plank's edge a ball would fall straight through its middle, meeting
   * only the two end spheres. */
  buildBoxEdges() {
    this.boxEdges = [];
    for (const body of this.bodies) {
      if (body.kind === 'plank') {
        const [a, b] = body.particles;
        if (!a || !b) continue;
        this.boxEdges.push({
          x1: a.x, y1: a.y, x2: b.x, y2: b.y,
          friction: 0.35,
          solid: true,
          body,
          minX: Math.min(a.x, b.x),
          maxX: Math.max(a.x, b.x),
          minY: Math.min(a.y, b.y),
          maxY: Math.max(a.y, b.y),
        });
        continue;
      }
      if (body.kind !== 'box' && body.kind !== 'cart') continue;
      const pts = body.particles.slice(0, 4);
      if (pts.length < 4) continue;
      for (let i = 0; i < 4; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % 4];
        this.boxEdges.push({
          x1: a.x, y1: a.y, x2: b.x, y2: b.y,
          friction: 0.35,
          solid: true,
          body,
          minX: Math.min(a.x, b.x),
          maxX: Math.max(a.x, b.x),
          minY: Math.min(a.y, b.y),
          maxY: Math.max(a.y, b.y),
        });
      }
    }
  }

  satisfyConstraints() {
    for (const c of this.constraints) {
      const a = c.a;
      const b = c.b;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let dist = Math.hypot(dx, dy);
      if (dist < 0.0001) continue;
      const diff = ((dist - c.rest) / dist) * c.stiffness;
      const totalInv = a.invMass + b.invMass;
      if (totalInv === 0) continue;
      const aShare = a.invMass / totalInv;
      const bShare = b.invMass / totalInv;
      dx *= diff;
      dy *= diff;
      a.x += dx * aShare;
      a.y += dy * aShare;
      b.x -= dx * bShare;
      b.y -= dy * bShare;
    }
  }

  collideSegments() {
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      for (const s of this.segments) {
        const hit = collideParticleSegment(p, s);
        if (hit > 0.6) this.impacts.push({ x: p.x, y: p.y, strength: Math.min(1, hit) });
      }
      // Solid box edges: a particle from another body lands on the box's
      // faces, not just its corner points, so stacks stand instead of
      // rolling off ball-bearing point contacts.
      for (const edge of this.boxEdges) {
        if (p.body === edge.body) continue;
        if (p.x < edge.minX - p.radius || p.x > edge.maxX + p.radius) continue;
        if (p.y < edge.minY - p.radius || p.y > edge.maxY + p.radius) continue;
        const hit = collideParticleSegment(p, edge);
        if (hit > 0.6) this.impacts.push({ x: p.x, y: p.y, strength: Math.min(1, hit) });
      }
    }
  }

  collideParticles() {
    const ps = this.particles;
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i];
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j];
        if (a.body === b.body && a.body !== null) continue;
        // Two box corners never push each other: their solid edges carry
        // box-on-box contact, and sphere-vs-sphere kicks a stack sideways.
        if (isBoxCorner(a) && isBoxCorner(b)) continue;
        const minDist = a.radius + b.radius;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distSq = dx * dx + dy * dy;
        if (distSq >= minDist * minDist || distSq < 0.0001) continue;
        const dist = Math.sqrt(distSq);
        const push = (minDist - dist) / dist;
        const totalInv = a.invMass + b.invMass;
        if (totalInv === 0) continue;
        const aShare = a.invMass / totalInv;
        const bShare = b.invMass / totalInv;
        a.x -= dx * push * aShare;
        a.y -= dy * push * aShare;
        b.x += dx * push * bShare;
        b.y += dy * push * bShare;
      }
    }
  }
}

/** Push particle `p` out of segment `s`; returns impact speed (0 = no hit).
 * One-sided: the particle is pushed back to the side it came from (judged by
 * its previous position), so a fast particle that crosses the line is never
 * shoved through to the far side and stuck there. */
export function collideParticleSegment(p, s) {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) return 0;
  const len = Math.sqrt(lenSq);
  // Unit normal: for a left-to-right segment this points "up" off the line.
  const nx = dy / len;
  const ny = -dx / len;
  let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = s.x1 + dx * t;
  const cy = s.y1 + dy * t;
  const ox = p.x - cx;
  const oy = p.y - cy;
  const dist = Math.hypot(ox, oy);
  if (dist >= p.radius) return 0;
  const impact = Math.hypot(p.x - p.px, p.y - p.py);
  // Which side did the particle come from? The sign of its previous position
  // against the segment's normal decides the push direction — except for a
  // solid surface, whose outward normal always wins: a particle under a hill
  // is pushed back up out of it, never squeezed deeper inside.
  const prevSide = (p.px - cx) * nx + (p.py - cy) * ny;
  const side = s.solid ? 1 : prevSide >= 0 ? 1 : -1;
  const push = p.radius - dist;
  const pushX = nx * push * side;
  const pushY = ny * push * side;
  p.x += pushX;
  p.y += pushY;
  // Friction along the segment: drag the previous position toward the contact.
  const relVx = p.x - p.px;
  const relVy = p.y - p.py;
  const normalSpeed = relVx * nx * side + relVy * ny * side;
  const tx = relVx - normalSpeed * nx * side;
  const ty = relVy - normalSpeed * ny * side;
  p.px += tx * s.friction;
  p.py += ty * s.friction;
  p.resting = true;
  return impact;
}

/** Distance between two particles, used by springs and the grab tool. */
export function particleDistance(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** True when `p` is one of the four corner particles of a box or cart body. */
function isBoxCorner(p) {
  const body = p.body;
  if (!body || (body.kind !== 'box' && body.kind !== 'cart')) return false;
  return body.particles.indexOf(p) < 4;
}
