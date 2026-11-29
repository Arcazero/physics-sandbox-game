// Tumbleworks — the entry point: game loop, toolbar wiring, keyboard
// shortcuts and the HUD. The physics lives in physics.js, the world in
// world.js, the tools in tools.js, the drawing in render.js.

import { FIELD, STEP, CHALLENGES, BEST_KEY, GRAVITY, WIND } from './config.js';
import { World } from './world.js';
import { Renderer } from './render.js';
import { ToolController, TOOLS } from './tools.js';
import { Effects } from './effects.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const toolbarEl = document.getElementById('toolbar');
const challengeEl = document.getElementById('challenge');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const gravityEl = document.getElementById('gravity');
const windEl = document.getElementById('wind');
const gravityValEl = document.getElementById('gravity-val');
const windValEl = document.getElementById('wind-val');
const hintEl = document.getElementById('hint');

const world = new World();
const renderer = new Renderer(canvas);
const effects = new Effects();
const tools = new ToolController(world, effects, {
  onSpawn: () => {},
  onBomb: () => {},
  onErase: () => {},
});

let paused = false;
let slowmo = false;
let showWin = false;
let bestScores = loadBest();
/** Held movement keys, for driving the cart. */
const heldKeys = new Set();

const params = new URLSearchParams(location.search);
const isShot = applyShot(world, effects, params);
if (!isShot) {
  world.setChallenge('free', 7);
  showWin = false;
}

buildToolbar();
buildChallengeSelect();
updateHud();

function loadBest() {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}');
  } catch {
    return {};
  }
}

function saveBest() {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(bestScores));
  } catch {
    // Private mode or no storage: best scores just do not persist.
  }
}

function buildToolbar() {
  for (const tool of TOOLS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tool';
    button.textContent = tool.label;
    button.title = tool.hint;
    button.dataset.tool = tool.id;
    button.addEventListener('click', () => {
      tools.setTool(tool.id);
      hintEl.textContent = tool.hint;
      for (const el of toolbarEl.querySelectorAll('.tool')) {
        el.classList.toggle('active', el.dataset.tool === tool.id);
      }
    });
    toolbarEl.appendChild(button);
  }
  toolbarEl.querySelector('[data-tool="grab"]').classList.add('active');
  wireButton('pause-btn', () => {
    paused = !paused;
    document.getElementById('pause-btn').textContent = paused ? '▶ Resume' : '⏸ Pause';
  });
  wireButton('slow-btn', () => {
    slowmo = !slowmo;
    document.getElementById('slow-btn').classList.toggle('active', slowmo);
  });
  wireButton('undo-btn', () => tools.world.undo());
  wireButton('clear-btn', () => {
    world.clearBuild();
    if (world.challenge !== 'free') world.setChallenge(world.challenge, world.seed);
  });
  wireButton('sound-btn', () => {
    effects.muted = !effects.muted;
    document.getElementById('sound-btn').textContent = effects.muted ? '🔇 Muted' : '🔊 Sound';
  });
  gravityEl.addEventListener('input', () => {
    world.engine.gravity = Number(gravityEl.value);
    gravityValEl.textContent = `${Math.round((Number(gravityEl.value) / GRAVITY.default) * 100)}%`;
  });
  windEl.addEventListener('input', () => {
    world.engine.wind = Number(windEl.value);
    windValEl.textContent = `${Number(windEl.value) > 0 ? '+' : ''}${windEl.value}`;
  });
}

function wireButton(id, fn) {
  document.getElementById(id).addEventListener('click', fn);
}

function buildChallengeSelect() {
  for (const [id, challenge] of Object.entries(CHALLENGES)) {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = challenge.name;
    challengeEl.appendChild(option);
  }
  challengeEl.value = world.challenge;
  challengeEl.addEventListener('change', () => {
    world.setChallenge(challengeEl.value, 7);
    paused = false;
    showWin = false;
    document.getElementById('pause-btn').textContent = '⏸ Pause';
    hintEl.textContent = CHALLENGES[challengeEl.value].blurb;
    updateHud();
  });
  hintEl.textContent = CHALLENGES[world.challenge].blurb;
}

function updateHud() {
  const challenge = CHALLENGES[world.challenge];
  const label =
    world.challenge === 'tower'
      ? `Height: ${world.score} px`
      : world.challenge === 'bridge'
        ? `Distance: ${world.score} px`
        : world.challenge === 'knockdown'
          ? `Toppled: ${world.score} / ${world.knockdownHomes.size}`
          : `Parts: ${world.engine.bodies.length}`;
  scoreEl.textContent = label;
  const best = bestScores[world.challenge] ?? 0;
  bestEl.textContent = `Best: ${best}${world.challenge === 'tower' || world.challenge === 'bridge' ? ' px' : ''}`;
  statusEl.textContent = `${challenge.name}. ${challenge.blurb} ${label}.`;
}

function onPointer(clientX, clientY) {
  return renderer.toField(clientX, clientY);
}

canvas.addEventListener('pointerdown', (event) => {
  canvas.setPointerCapture(event.pointerId);
  const p = onPointer(event.clientX, event.clientY);
  tools.pointerDown(p.x, p.y);
});
canvas.addEventListener('pointermove', (event) => {
  const p = onPointer(event.clientX, event.clientY);
  tools.pointerMove(p.x, p.y);
});
canvas.addEventListener('pointerup', (event) => {
  const p = onPointer(event.clientX, event.clientY);
  tools.pointerUp(p.x, p.y);
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

window.addEventListener('keydown', (event) => {
  heldKeys.add(event.key);
  if (event.key === ' ') {
    event.preventDefault();
    paused = !paused;
    document.getElementById('pause-btn').textContent = paused ? '▶ Resume' : '⏸ Pause';
  } else if (event.key === 'r' || event.key === 'R') {
    world.setChallenge(world.challenge, world.seed);
    showWin = false;
  } else if ((event.ctrlKey || event.metaKey) && event.key === 'z') {
    event.preventDefault();
    world.undo();
  } else if (event.key >= '1' && event.key <= '9') {
    const tool = TOOLS[Number(event.key) - 1];
    if (tool) {
      tools.setTool(tool.id);
      for (const el of toolbarEl.querySelectorAll('.tool')) {
        el.classList.toggle('active', el.dataset.tool === tool.id);
      }
    }
  }
});

window.addEventListener('keyup', (event) => {
  heldKeys.delete(event.key);
});

/** Drive the bridge cart: a steady nudge on the WHEEL particles only, while
 * a movement key is held, so the player can actually cross their bridge.
 * Only a wheel touching something drives: a wheel spinning in mid-air gives
 * no thrust, so the cart cannot fly across the pit without a bridge. The
 * box is dragged along by its axles, and the push is too weak to climb the
 * pit wall — without a bridge the cart stays in the pit. */
function driveCart(dt) {
  const left = heldKeys.has('ArrowLeft') || heldKeys.has('a') || heldKeys.has('A');
  const right = heldKeys.has('ArrowRight') || heldKeys.has('d') || heldKeys.has('D');
  if (!left && !right) return;
  const cart = world.engine.bodies.find((b) => b.kind === 'cart');
  if (!cart) return;
  const speed = 140 * dt;
  for (const p of cart.data.wheelParticles ?? []) {
    if (!p.resting) continue;
    p.px += right ? -speed : speed;
  }
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  renderer.resize(window.innerWidth, window.innerHeight, dpr);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
let accumulator = 0;
let fanfarePlayed = false;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!isShot) {
    if (!paused) {
      driveCart(dt);
      accumulator += slowmo ? dt * 0.35 : dt;
      while (accumulator >= STEP) {
        world.engine.step();
        accumulator -= STEP;
      }
    }
    effects.update(dt);
    // Impact sounds and dust from the engine's own report.
    for (const impact of world.engine.impacts) {
      effects.thud(impact.strength);
      if (impact.strength > 0.55) effects.dust(impact.x, impact.y, 3);
    }
    world.engine.impacts.length = 0;
    world.updateChallenge();
    const best = bestScores[world.challenge] ?? 0;
    if (world.score > best) {
      bestScores[world.challenge] = world.score;
      saveBest();
    }
    if (world.won && !fanfarePlayed) {
      fanfarePlayed = true;
      showWin = true;
      effects.fanfare();
      effects.floater(FIELD.width / 2, 240, world.winText);
    }
    if (!world.won) fanfarePlayed = false;
    updateHud();
  }
  renderer.draw(world, tools, effects, { showWin });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
