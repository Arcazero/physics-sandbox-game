// Crashyard — the toolbar and the mouse: every tool's press, drag and
// release, plus the grab constraint that lets the player pick parts up.

import { Particle, Constraint } from './engine.js';

export const TOOLS = [
  { id: 'grab', label: '✋ Grab', hint: 'Drag parts around' },
  { id: 'ball', label: '⚽ Ball', hint: 'Click to drop a ball — drag for a bigger one' },
  { id: 'crate', label: '📦 Crate', hint: 'Click to drop a wooden crate' },
  { id: 'glass', label: '🪟 Glass', hint: 'Click to drop a glass crate — it shatters on hard hits' },
  { id: 'metal', label: '🔩 Metal', hint: 'Click to drop a heavy steel crate' },
  { id: 'plank', label: '🪵 Plank', hint: 'Drag from A to B to lay a plank' },
  { id: 'wheel', label: '🛞 Wheel', hint: 'Click to drop a rolling wheel' },
  { id: 'rope', label: '🪢 Rope', hint: 'Drag to string a rope; start on a pin to hang it' },
  { id: 'spring', label: '〰️ Spring', hint: 'Click two parts to link them with a spring' },
  { id: 'pin', label: '📌 Pin', hint: 'Click to anchor a fixed point' },
  { id: 'domino', label: '🎲 Domino', hint: 'Click for one domino — drag to lay a whole row' },
  { id: 'sand', label: '⏳ Sand', hint: 'Drag to pour sand — it piles up and cushions falls' },
  { id: 'water', label: '💧 Water', hint: 'Drag to pour water — it flows and splashes' },
  { id: 'tnt', label: '🧨 TNT', hint: 'Click to place a TNT crate — hit it hard or bomb it' },
  { id: 'magnet', label: '🧲 Magnet', hint: 'Click to place a magnet — it pulls everything nearby' },
  { id: 'fan', label: '🌀 Fan', hint: 'Click to place a fan — drag to aim the wind' },
  { id: 'wrecking', label: '🏗️ Wrecker', hint: 'Click to hang a wrecking ball from the sky' },
  { id: 'pad', label: '🎾 Bounce', hint: 'Click to place a bouncy pad' },
  { id: 'bomb', label: '💣 Bomb', hint: 'Click to detonate' },
  { id: 'erase', label: '🧹 Erase', hint: 'Click a part to remove it' },
];

function nearestParticle(engine, x, y, maxDist = 46) {
  let best = null;
  let bestDist = maxDist;
  for (const p of engine.particles) {
    if (p.invMass === 0) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      best = p;
      bestDist = d;
    }
  }
  return best;
}

function nearestBody(engine, x, y, maxDist = 70) {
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
  constructor(world, callbacks) {
    this.world = world;
    this.cb = callbacks; // { onSpawn, onBomb, onErase, onSpring }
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

  releaseGrab() {
    if (this.grabConstraint) {
      const idx = this.world.engine.constraints.indexOf(this.grabConstraint);
      if (idx >= 0) this.world.engine.constraints.splice(idx, 1);
      this.grabConstraint = null;
    }
    this.grabbed = null;
  }

  pointerDown(x, y) {
    this.down = true;
    this.startX = x;
    this.startY = y;
    this.x = x;
    this.y = y;
    const world = this.world;
    const engine = world.engine;
    switch (this.tool) {
      case 'grab': {
        const p = nearestParticle(engine, x, y);
        if (p) {
          p.wake();
          if (p.body) p.body.wakeAll();
          this.mouseParticle.x = x;
          this.mouseParticle.y = y;
          this.mouseParticle.px = x;
          this.mouseParticle.py = y;
          this.grabbed = p;
          this.grabConstraint = new Constraint(this.mouseParticle, p, 0, 0.45);
          engine.constraints.push(this.grabConstraint);
        }
        break;
      }
      case 'ball':
      case 'crate':
      case 'glass':
      case 'metal':
      case 'wheel':
      case 'tnt':
      case 'pin':
      case 'magnet':
      case 'wrecking':
      case 'pad':
        // Spawned on pointerUp so drag can size/aim them.
        break;
      case 'spring': {
        const body = nearestBody(engine, x, y);
        if (!body) break;
        const p = nearestParticle(engine, x, y, 80) || body.particles[0];
        if (!this.springFirst) {
          this.springFirst = { body, particle: p };
        } else {
          const first = this.springFirst;
          this.springFirst = null;
          if (first.body !== body) {
            world.pushUndo();
            world.addSpring(first.body, body, first.particle, p);
            if (this.cb.onSpring) this.cb.onSpring();
          }
        }
        break;
      }
      case 'bomb': {
        world.pushUndo();
        const blast = world.bomb(x, y);
        if (this.cb.onBomb) this.cb.onBomb(blast.x, blast.y, blast.radius);
        break;
      }
      case 'erase': {
        const body = nearestBody(engine, x, y);
        if (body) {
          world.pushUndo();
          this.removeBodyEverywhere(body);
          if (this.cb.onErase) this.cb.onErase(body.x, body.y);
        }
        break;
      }
      case 'sand':
      case 'water':
        break;
      default:
        break;
    }
  }

  pointerMove(x, y) {
    this.x = x;
    this.y = y;
    const world = this.world;
    if (this.grabbed) {
      this.mouseParticle.x = x;
      this.mouseParticle.y = y;
    }
    if (!this.down) return;
    if (this.tool === 'sand') {
      world.pourSand(x, y, 7);
    } else if (this.tool === 'water') {
      world.pourWater(x, y, 7);
    } else if (this.tool === 'domino') {
      const last = this._lastDomino;
      if (!last || Math.hypot(x - last.x, y - last.y) > 34) {
        const d = world.makeDomino(x, y);
        if (d) {
          world.engine.addBody(d);
          this._lastDomino = { x, y };
          if (this.cb.onSpawn) this.cb.onSpawn(x, y);
        }
      }
    }
  }

  pointerUp(x, y) {
    this.down = false;
    this._lastDomino = null;
    const world = this.world;
    const engine = world.engine;
    if (this.tool === 'grab') {
      this.releaseGrab();
      return;
    }
    const drag = Math.hypot(x - this.startX, y - this.startY);
    const spawn = (body) => {
      if (!body) return;
      world.pushUndo();
      engine.addBody(body);
      if (this.cb.onSpawn) this.cb.onSpawn(body.x, body.y);
    };
    switch (this.tool) {
      case 'ball': {
        const r = 10 + Math.min(32, drag * 0.25);
        spawn(world.makeBall(x, y, r));
        break;
      }
      case 'crate':
        spawn(world.makeCrate(x, y, 44, 'wood'));
        break;
      case 'glass':
        spawn(world.makeCrate(x, y, 44, 'glass'));
        break;
      case 'metal':
        spawn(world.makeCrate(x, y, 44, 'metal'));
        break;
      case 'wheel':
        spawn(world.makeWheel(x, y, 12 + Math.min(22, drag * 0.2)));
        break;
      case 'tnt':
        spawn(world.makeTnt(x, y));
        break;
      case 'pin':
        spawn(world.makePin(x, y));
        break;
      case 'magnet':
        spawn(world.makeMagnet(x, y));
        break;
      case 'wrecking':
        spawn(world.makeWreckingBall(x, y));
        break;
      case 'pad': {
        world.pushUndo();
        world.addPad(x - 55, y, x + 55, y);
        if (this.cb.onSpawn) this.cb.onSpawn(x, y);
        break;
      }
      case 'plank': {
        const body = world.makePlank(this.startX, this.startY, x, y);
        spawn(body);
        break;
      }
      case 'rope': {
        const nearPin = engine.bodies.find(
          (b) => b.kind === 'pin' && Math.hypot(b.x - this.startX, b.y - this.startY) < 30,
        );
        const body = world.makeRope(this.startX, this.startY, x, y, !!nearPin);
        spawn(body);
        break;
      }
      case 'fan': {
        const angle = drag > 10 ? Math.atan2(y - this.startY, x - this.startX) : 0;
        spawn(world.makeFan(this.startX, this.startY, angle));
        break;
      }
      case 'domino': {
        if (drag < 8) spawn(world.makeDomino(x, y));
        break;
      }
      default:
        break;
    }
  }

  removeBodyEverywhere(body) {
    const world = this.world;
    world.springs = world.springs.filter((s) => s.aBody !== body && s.bBody !== body);
    world.magnets = world.magnets.filter((m) => m.body !== body);
    world.fans = world.fans.filter((f) => f.body !== body);
    if (world.egg === body) world.egg = null;
    if (world.cart === body) world.cart = null;
    world.engine.removeBody(body);
  }
}
