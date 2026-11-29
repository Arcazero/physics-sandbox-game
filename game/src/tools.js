// Tumbleworks — the toolbar and the mouse: every tool's press, drag and
// release, plus the grab constraint that lets the player pick parts up.

import { Particle, Constraint } from './physics.js';
import { PLANK, ROPE } from './config.js';

export const TOOLS = [
  { id: 'grab', label: 'Grab', hint: 'Drag parts around' },
  { id: 'ball', label: 'Ball', hint: 'Click to drop a bouncy ball' },
  { id: 'box', label: 'Box', hint: 'Click to drop a crate' },
  { id: 'plank', label: 'Plank', hint: 'Drag from A to B to lay a plank' },
  { id: 'wheel', label: 'Wheel', hint: 'Click to drop a rolling wheel' },
  { id: 'rope', label: 'Rope', hint: 'Drag to string a rope; start on a pin to hang it' },
  { id: 'spring', label: 'Spring', hint: 'Click two parts to link them with a spring' },
  { id: 'pin', label: 'Pin', hint: 'Click to anchor a fixed point — drop it on a plank end to nail the plank down' },
  { id: 'bomb', label: 'Bomb', hint: 'Click to detonate' },
  { id: 'erase', label: 'Erase', hint: 'Click a part to remove it' },
];

/** Nearest particle to (x, y) within `maxDist`, or null. */
export function nearestParticle(engine, x, y, maxDist = 46) {
  let best = null;
  let bestDist = maxDist;
  for (const p of engine.particles) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      best = p;
      bestDist = d;
    }
  }
  return best;
}

/** Nearest body whose centre is within `maxDist` of (x, y), or null. */
export function nearestBody(engine, x, y, maxDist = 60) {
  let best = null;
  let bestDist = maxDist;
  for (const b of engine.bodies) {
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < bestDist) {
      best = b;
      bestDist = d;
    }
  }
  return best;
}

export class ToolController {
  constructor(world, effects, callbacks) {
    this.world = world;
    this.effects = effects;
    this.callbacks = callbacks; // { onSpawn, onBomb, onErase }
    this.tool = 'grab';
    this.down = false;
    this.startX = 0;
    this.startY = 0;
    this.x = 0;
    this.y = 0;
    this.grabbed = null;
    this.grabConstraint = null;
    this.springFirst = null;
    this.mouseParticle = new Particle(0, 0, 1, 0);
  }

  setTool(id) {
    this.tool = id;
    this.springFirst = null;
    this.releaseGrab();
  }

  pointerDown(x, y) {
    this.down = true;
    this.startX = x;
    this.startY = y;
    this.x = x;
    this.y = y;
    const engine = this.world.engine;
    if (this.tool === 'grab') {
      const p = nearestParticle(engine, x, y, 60);
      if (p && p.invMass > 0) {
        this.grabbed = p;
        this.mouseParticle.x = x;
        this.mouseParticle.y = y;
        this.grabConstraint = new Constraint(this.mouseParticle, p, 0, 0.55);
        engine.constraints.push(this.grabConstraint);
      }
    } else if (this.tool === 'ball' || this.tool === 'box' || this.tool === 'wheel' || this.tool === 'pin') {
      this.world.pushUndo();
      let body = null;
      if (this.tool === 'ball') body = this.world.makeBall(x, y);
      if (this.tool === 'box') body = this.world.makeBox(x, y);
      if (this.tool === 'wheel') body = this.world.makeWheel(x, y);
      if (this.tool === 'pin') body = this.world.makePin(x, y);
      if (body && engine.addBody(body)) {
        this.effects.pop();
        this.effects.dust(x, y, 6);
        this.callbacks.onSpawn?.(body);
      }
    } else if (this.tool === 'bomb') {
      const blast = this.world.bomb(x, y);
      this.effects.explosion(blast.x, blast.y, blast.radius);
      this.callbacks.onBomb?.(blast);
    } else if (this.tool === 'erase') {
      const body = nearestBody(engine, x, y, 70);
      if (body) {
        this.world.pushUndo();
        engine.removeBody(body);
        this.effects.dust(body.x, body.y, 10, '#a9b0bf');
        this.callbacks.onErase?.(body);
      }
    } else if (this.tool === 'spring') {
      const p = nearestParticle(engine, x, y, 60);
      if (!p) return;
      if (!this.springFirst) {
        this.springFirst = p;
      } else if (this.springFirst !== p) {
        this.world.pushUndo();
        const spring = this.world.makeSpring(this.springFirst, p);
        if (engine.addBody(spring)) this.effects.pop();
        this.springFirst = null;
      }
    }
  }

  pointerMove(x, y) {
    this.x = x;
    this.y = y;
    this.mouseParticle.x = x;
    this.mouseParticle.y = y;
    if (!this.down) return;
    if (this.tool === 'erase') {
      const body = nearestBody(this.world.engine, x, y, 60);
      if (body) {
        this.world.engine.removeBody(body);
        this.effects.dust(body.x, body.y, 8, '#a9b0bf');
      }
    }
  }

  pointerUp(x, y) {
    this.down = false;
    const engine = this.world.engine;
    if (this.tool === 'plank') {
      const len = Math.hypot(x - this.startX, y - this.startY);
      if (len >= PLANK.minLength) {
        this.world.pushUndo();
        const plank = this.world.makePlank(this.startX, this.startY, x, y);
        if (plank && engine.addBody(plank)) this.effects.pop();
      }
    } else if (this.tool === 'rope') {
      const len = Math.hypot(x - this.startX, y - this.startY);
      if (len >= 24 && len <= ROPE.maxLength) {
        this.world.pushUndo();
        const startPin = nearestParticle(engine, this.startX, this.startY, 26);
        const rope = this.world.makeRope(this.startX, this.startY, x, y, startPin?.invMass === 0);
        if (rope && engine.addBody(rope)) this.effects.pop();
      }
    }
    this.releaseGrab();
  }

  releaseGrab() {
    if (!this.grabConstraint) return;
    const engine = this.world.engine;
    engine.constraints = engine.constraints.filter((c) => c !== this.grabConstraint);
    this.grabConstraint = null;
    this.grabbed = null;
  }

  /** The drag preview the renderer draws: line, endpoint, or nothing. */
  dragPreview() {
    if (!this.down) return null;
    if (this.tool === 'plank' || this.tool === 'rope') {
      return { kind: this.tool, x1: this.startX, y1: this.startY, x2: this.x, y2: this.y };
    }
    if (this.tool === 'spring' && this.springFirst) {
      return { kind: 'spring', x1: this.springFirst.x, y1: this.springFirst.y, x2: this.x, y2: this.y };
    }
    return null;
  }
}
