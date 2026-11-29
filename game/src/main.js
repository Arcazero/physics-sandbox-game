// Crashyard — the entry point: game loop, toolbar wiring, keyboard
// shortcuts and the HUD. The physics lives in engine.js, the world in
// world.js, the tools in tools.js, the drawing in render.js.

import { FIELD, STEP, CHALLENGES, BEST_KEY, GRAVITY, WIND } from './config.js';
import { World } from './world.js';
import { Renderer } from './render.js';
import { ToolController, TOOLS } from './tools.js';
import { Effects } from './effects.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const toolbarEl = document.getElementById('toolbar');
const challengeEl = document.getElementById('challenge');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const gravityEl = document.getElementById('gravity');
const windEl = document.getElementById('wind');
const gravityValEl = document.getElementById('gravity-val');
const windValEl = document.getElementById('wind-val');
const hintEl = document.getElementById('hint');
const blurbEl = document.getElementById('blurb');
const statusEl = document.getElementById('status');

const effects = new Effects();
const world = new World({
  onWin: (text) => {
    effects.win();
    effects.celebrate(FIELD.width, FIELD.height);
    saveBest();
    updateHud();
    statusEl.textContent = text;
  },
  onScore: () => updateHud(),
  onExplode: (x, y, radius) => {
    effects.explosion();
    effects.burst(x, y, '#ff7a3d', 22, 380);
    effects.burst(x, y, '#3a3a44', 12, 240);
    effects.ring(x, y, '#ffd94d');
    renderer.addShake(12);
  },
  onShatter: (x, y) => {
    effects.shatter();
    effects.burst(x, y, '#bfe8ff', 10, 260);
  },
});
const renderer = new Renderer(canvas);
const tools = new ToolController(world, {
  onSpawn: () => effects.pop(),
  onBomb: (x, y, radius) => {
    effects.explosion();
    effects.burst(x, y, '#ff7a3d', 22, 380);
    effects.ring(x, y, '#ffd94d');
    renderer.addShake(12);
  },
  onErase: () => effects.pop(),
  onSpring: () => effects.boing(),
});

// Throttled impact sounds: at most one thud every 70 ms.
let lastThud = 0;
world.engine.onImpact = (x, y, speed) => {
  const now = performance.now();
  if (now - lastThud > 70) {
    lastThud = now;
    effects.thud(speed);
  }
  if (speed > 14) effects.burst(x, y, '#ffffff', 4, 120);
};

let paused = false;
let slowmo = false;
let bestScores = loadBest();
const heldKeys = new Set();

const params = new URLSearchParams(location.search);
const isShot = applyShot(world, effects, params);
if (!isShot) {
  world.setChallenge('free', 7);
}

buildToolbar();
buildChallengeSelect();
updateHud();
resize();
window.addEventListener('resize', resize);

function loadBest() {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}');
  } catch {
    return {};
  }
}

function saveBest() {
  try {
    const cur = bestScores[world.challenge] ?? 0;
    if (world.score > cur) bestScores[world.challenge] = world.score;
    if (world.won) bestScores[world.challenge + ':win'] = 1;
    localStorage.setItem(BEST_KEY, JSON.stringify(bestScores));
  } catch {
    // Private mode: best scores just do not persist.
  }
}

function resize() {
  const stage = document.getElementById('stage');
  const rect = stage.getBoundingClientRect();
  renderer.resize(rect.width, rect.height, Math.min(2, window.devicePixelRatio || 1));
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
      effects.ensureAudio();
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
  wireButton('undo-btn', () => world.undo());
  wireButton('clear-btn', () => {
    world.clearBuild();
    world.setChallenge(world.challenge, world.seed);
    updateHud();
  });
  wireButton('sound-btn', () => {
    effects.ensureAudio();
    effects.muted = !effects.muted;
    document.getElementById('sound-btn').textContent = effects.muted ? '🔇 Muted' : '🔊 Sound';
  });
  wireButton('egg-btn', () => {
    world.dropEgg();
    updateHud();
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
  challengeEl.addEventListener('change', () => {
    world.clearBuild();
    world.setChallenge(challengeEl.value, 7);
    updateHud();
  });
}

function updateHud() {
  const challenge = CHALLENGES[world.challenge];
  blurbEl.textContent = challenge.blurb;
  // Keep the dropdown in sync when the challenge changes programmatically
  // (a screenshot scene or a reset), not just when the player picks one.
  if (challengeEl.value !== world.challenge) challengeEl.value = world.challenge;
  const scoreLabel =
    world.challenge === 'tower'
      ? `Height: ${world.score}px`
      : world.challenge === 'knockdown'
        ? `Toppled: ${world.score}/${world.knockdownHomes.size}`
        : world.challenge === 'free'
          ? `Parts: ${world.engine.bodies.length}`
          : `Score: ${world.score}`;
  scoreEl.textContent = world.won ? `🏆 ${world.winText}` : scoreLabel;
  const best = bestScores[world.challenge] ?? 0;
  const wonBefore = bestScores[world.challenge + ':win'] ? ' • 🏆 won before' : '';
  bestEl.textContent = `Best: ${best}${wonBefore}`;
  hintEl.textContent = hintEl.textContent || 'Pick a tool, then click or drag on the field.';
}

// ---- pointer input: screen pixels become field coordinates ----

function toField(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const sx = (clientX - rect.left - renderer.ox) / renderer.scale;
  const sy = (clientY - rect.top - renderer.oy) / renderer.scale;
  return { x: sx, y: sy };
}

canvas.addEventListener('pointerdown', (e) => {
  effects.ensureAudio();
  canvas.setPointerCapture(e.pointerId);
  const { x, y } = toField(e.clientX, e.clientY);
  tools.pointerDown(x, y);
});
canvas.addEventListener('pointermove', (e) => {
  const { x, y } = toField(e.clientX, e.clientY);
  tools.pointerMove(x, y);
});
canvas.addEventListener('pointerup', (e) => {
  const { x, y } = toField(e.clientX, e.clientY);
  tools.pointerUp(x, y);
});
canvas.addEventListener('pointercancel', () => {
  tools.down = false;
  tools.releaseGrab();
});

// ---- keyboard ----

const TOOL_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'];
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
  heldKeys.add(e.key.toLowerCase());
  const idx = TOOL_KEYS.indexOf(e.key.toLowerCase());
  if (idx >= 0 && idx < TOOLS.length) {
    const tool = TOOLS[idx];
    tools.setTool(tool.id);
    hintEl.textContent = tool.hint;
    for (const el of toolbarEl.querySelectorAll('.tool')) {
      el.classList.toggle('active', el.dataset.tool === tool.id);
    }
  } else if (e.key === ' ') {
    e.preventDefault();
    paused = !paused;
    document.getElementById('pause-btn').textContent = paused ? '▶ Resume' : '⏸ Pause';
  } else if (e.key.toLowerCase() === 's') {
    slowmo = !slowmo;
    document.getElementById('slow-btn').classList.toggle('active', slowmo);
  } else if (e.key.toLowerCase() === 'z') {
    world.undo();
  } else if (e.key.toLowerCase() === 'c') {
    world.clearBuild();
    world.setChallenge(world.challenge, world.seed);
    updateHud();
  } else if (e.key.toLowerCase() === 'r') {
    world.clearBuild();
    world.setChallenge(world.challenge, world.seed);
    updateHud();
  }
});
window.addEventListener('keyup', (e) => heldKeys.delete(e.key.toLowerCase()));

// ---- main loop: fixed steps, decoupled from the display rate ----

let last = performance.now();
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  if (!paused) {
    if (heldKeys.has('arrowleft') || heldKeys.has('a')) world.driveCart(-1);
    if (heldKeys.has('arrowright') || heldKeys.has('d')) world.driveCart(1);
    acc += dt * (slowmo ? 0.35 : 1);
    let steps = 0;
    while (acc >= STEP && steps < 5) {
      world.update();
      acc -= STEP;
      steps++;
    }
    if (steps === 5) acc = 0;
    effects.update();
  }
  renderer.draw(world, effects, tools, now / 1000);
}

requestAnimationFrame(frame);
