// Crashyard — screenshot scenes. `?shot=yard|tower|blast|bridge&seed=N`
// builds a fixed scene from a seed, steps the simulation a fixed number of
// frames, and sets window.__shotReady so a screenshot tool knows when to
// capture. The same URL always renders the same picture.

import { FIELD } from './config.js';
import { makeRng, randRange } from './util.js';

const STEPS = { yard: 150, tower: 40, blast: 52, bridge: 130 };

export function applyShot(world, effects, query) {
  const shot = query.get('shot');
  if (!shot || !STEPS[shot]) return false;
  const seed = Number(query.get('seed') ?? '7') || 7;
  const rng = makeRng(seed * 101 + 5);
  const g = FIELD.groundY;

  if (shot === 'yard') {
    world.setChallenge('free', seed);
    // A busy yard: plank bridge resting on both banks of the pit, a hanging
    // rope, a crate pyramid, balls mid-flight, a wheel rolling down the
    // ramp, dominoes, a TNT crate and a magnet pulling a ball.
    const plank = world.makePlank(660, g - 2, 980, g - 2);
    if (plank) world.engine.addBody(plank);
    const rope = world.makeRope(880, 120, 880, 320, true);
    if (rope) world.engine.addBody(rope);
    world.engine.addBody(world.makePin(880, 120));
    for (let i = 0; i < 4; i++) {
      const row = i < 3 ? 0 : 1;
      const col = i < 3 ? i : 1;
      world.engine.addBody(world.makeCrate(240 + col * 52, g - 26 - row * 48, 44, 'wood'));
    }
    world.engine.addBody(world.makeCrate(420, g - 22, 44, 'metal'));
    world.engine.addBody(world.makeCrate(480, g - 22, 44, 'glass'));
    for (let i = 0; i < 3; i++) {
      world.engine.addBody(world.makeBall(randRange(rng, 500, 620), randRange(rng, 120, 260), randRange(rng, 14, 26)));
    }
    world.engine.addBody(world.makeWheel(200, g - 120, 26));
    for (let i = 0; i < 5; i++) {
      world.engine.addBody(world.makeDomino(1020 + i * 34, g - 34));
    }
    world.engine.addBody(world.makeTnt(1180, g - 20));
    world.engine.addBody(world.makeMagnet(560, 200));
    world.pourSand(360, 120, 60);
    world.pourWater(1080, 140, 40);
    stepFixed(world, STEPS.yard);
  } else if (shot === 'tower') {
    world.setChallenge('tower', seed);
    // A tall stack mid-build: four more crates on top of the starter crate,
    // a plank across the top, reaching for the sky line. (The challenge
    // already placed the base crate at g-22, so the stack starts one crate
    // up — never two crates in one spot. Crates are spaced 2px apart so
    // their corners never spawn exactly on top of each other.)
    const ys = [g - 68, g - 114, g - 160, g - 206];
    for (let i = 0; i < 4; i++) {
      world.engine.addBody(world.makeCrate(300, ys[i], 44, i % 2 ? 'metal' : 'wood'));
    }
    const plank = world.makePlank(240, g - 240, 360, g - 240);
    if (plank) world.engine.addBody(plank);
    stepFixed(world, STEPS.tower);
  } else if (shot === 'blast') {
    world.setChallenge('knockdown', seed);
    // The block pyramid, settled, then a bomb goes off inside it: crates
    // mid-flight, the tower coming apart, the topple count climbing. The
    // bomb sits inside the pyramid so the blast throws crates outward in
    // every direction instead of pressing them into the ground.
    stepFixed(world, 40);
    const blast = world.bomb(1030, g - 70);
    effects.explosion(blast.x, blast.y, blast.radius);
    stepFixed(world, STEPS.blast - 40);
  } else if (shot === 'bridge') {
    world.setChallenge('bridge', seed);
    // The challenge already placed a cart and a short plank; replace them
    // with one long plank resting on both banks and the cart sitting
    // mid-span on it, a rope hanging from a pin above, and a TNT crate.
    for (const b of [...world.engine.bodies]) {
      if (b.kind === 'plank') world.engine.removeBody(b);
    }
    if (world.cart) world.engine.removeBody(world.cart);
    world.engine.addBody(world.makePin(660, g - 2));
    world.engine.addBody(world.makePin(980, g - 2));
    const plank = world.makePlank(660, g - 2, 980, g - 2);
    if (plank) world.engine.addBody(plank);
    const rope = world.makeRope(820, 120, 820, 300, true);
    if (rope) world.engine.addBody(rope);
    world.engine.addBody(world.makePin(820, 120));
    world.engine.addBody(world.makeBall(560, 200, 22));
    world.engine.addBody(world.makeTnt(1150, g - 20));
    world.engine.addBody(world.makeCart(820, g - 60));
    stepFixed(world, STEPS.bridge);
  }
  window.__shotReady = true;
  return true;
}

function stepFixed(world, n) {
  for (let i = 0; i < n; i++) world.update();
}
