// Tumbleworks — screenshot scenes. `?shot=start|build|collapse|bridge&seed=N`
// builds a fixed scene from a seed, steps the simulation a fixed number of
// frames, and sets window.__shotReady so a screenshot tool knows when to
// capture. The same URL always renders the same picture.

import { FIELD } from './config.js';
import { makeRng, randRange, randPick } from './random.js';

const STEPS = { start: 30, build: 150, collapse: 95, bridge: 130 };

export function applyShot(world, effects, query) {
  const shot = query.get('shot');
  if (!shot) return false;
  const seed = Number(query.get('seed') ?? '7') || 7;
  const rng = makeRng(seed * 101 + 5);
  const g = FIELD.groundY;

  if (shot === 'start') {
    world.setChallenge('tower', seed);
    // A tidy three-box starter stack, a ball mid-roll down the ramp, and a
    // spare plank lying flat as the next piece to place.
    const plank = world.makePlank(470, g - 8, 610, g - 8);
    if (plank) world.engine.addBody(plank);
    const ball = world.makeBall(150, g - 210, 20);
    if (ball) world.engine.addBody(ball);
    stepFixed(world, STEPS.start);
  } else if (shot === 'build') {
    world.setChallenge('free', seed);
    // A busy yard: plank bridge across the pit, ropes hanging, balls and
    // crates mid-flight, a wheel rolling down the ramp.
    const plank1 = world.makePlank(660, g - 30, 980, g - 30);
    if (plank1) world.engine.addBody(plank1);
    const rope = world.makeRope(880, 120, 880, 320, true);
    if (rope) world.engine.addBody(rope);
    const pin = world.makePin(880, 120);
    if (pin) world.engine.addBody(pin);
    for (let i = 0; i < 4; i++) {
      // A small pyramid: three on the ground, one on top, rows 48 apart so
      // the corner spheres rest exactly on the row below (see world.js).
      const row = i < 3 ? 0 : 1;
      const col = i < 3 ? i : 1;
      const box = world.makeBox(240 + col * 52, g - 26 - row * 48, 44);
      if (box) world.engine.addBody(box);
    }
    for (let i = 0; i < 3; i++) {
      const ball = world.makeBall(randRange(rng, 500, 620), randRange(rng, 120, 260), randRange(rng, 14, 26));
      if (ball) world.engine.addBody(ball);
    }
    const wheel = world.makeWheel(200, g - 120, 26);
    if (wheel) world.engine.addBody(wheel);
    stepFixed(world, STEPS.build);
  } else if (shot === 'collapse') {
    world.setChallenge('knockdown', seed);
    // The block pyramid, settled, then a bomb goes off inside it: crates
    // mid-flight, the tower coming apart, the topple count climbing.
    stepFixed(world, 40);
    const blast = world.bomb(1060, g - 140);
    effects.explosion(blast.x, blast.y, blast.radius);
    stepFixed(world, STEPS.collapse - 40);
  } else if (shot === 'bridge') {
    world.setChallenge('bridge', seed);
    // One long plank spans the pit, both ends resting on the banks and nailed
    // down with pins sunk just under the ground at the plank ends (so the
    // pins never block the cart's wheels); a rope hangs from a pin above it;
    // the cart rolls across mid-span.
    const pinLeft = world.makePin(688, g + 12);
    if (pinLeft) world.engine.addBody(pinLeft);
    const pinRight = world.makePin(952, g + 12);
    if (pinRight) world.engine.addBody(pinRight);
    const plank = world.makePlank(688, g - 10, 952, g - 10);
    if (plank) world.engine.addBody(plank);
    const rope = world.makeRope(820, 120, 820, 300, true);
    if (rope) world.engine.addBody(rope);
    const pin = world.makePin(820, 120);
    if (pin) world.engine.addBody(pin);
    const ball = world.makeBall(560, 200, 22);
    if (ball) world.engine.addBody(ball);
    // Roll the cart onto the bridge so the shot catches it mid-crossing:
    // wheels rest on the plank (wheel centres at plank top minus radius).
    const cart = world.engine.bodies.find((b) => b.kind === 'cart');
    if (cart) {
      for (const p of cart.particles) {
        p.x += 440;
        p.y -= 17;
        p.px = p.x - 3;
        p.py = p.y;
      }
    }
    stepFixed(world, 32);
  } else {
    return false;
  }

  world.updateChallenge();
  effects.update(0.016);
  window.__shotReady = true;
  document.title = `Tumbleworks — ${shot}`;
  return true;
}

function stepFixed(world, count) {
  for (let i = 0; i < count; i++) {
    world.engine.step();
  }
}

/** The four shots and their file names, for the screenshot script. */
export const SHOT_LIST = [
  { name: '1-start.jpg', query: '?shot=start&seed=7' },
  { name: '2-build.jpg', query: '?shot=build&seed=7' },
  { name: '3-collapse.jpg', query: '?shot=collapse&seed=7' },
  { name: '4-bridge.jpg', query: '?shot=bridge&seed=7' },
];
