# Crashyard — a physics sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Arcazero/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Arcazero/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Crashyard — a 2D physics sandbox game, rebuilt from scratch for the
[Make the best physics sandbox game](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
bounty. Build with balls, crates (wood, steel, shattering glass), planks,
wheels, ropes, springs, pins, dominoes, sand, water, TNT with chain
reactions, magnets, fans, a wrecking ball, bouncy pads and bombs on a custom
Verlet physics engine — then watch it crash. Six challenges with real win
states, gravity and wind sliders, slow-mo, undo, and synthesized sound.
No libraries, no network: plain static files under `game/`.

## Run it

```sh
node serve.ts
# open http://localhost:8080/game/
```

## Play

- **Tools (toolbar or keys 1–0 / Q–P):** Grab, Ball (drag for a bigger one),
  Crate, Glass (shatters on hard hits), Metal, Plank (drag A→B), Wheel,
  Rope (drag; start on a pin to hang it), Spring (click two parts), Pin,
  Domino (drag to lay a row), Sand (pour), Water (pour), TNT (hit it hard
  or bomb it — it chains), Magnet, Fan (drag to aim the wind), Wrecker
  (hangs a wrecking ball), Bounce pad, Bomb, Erase.
- **Challenges:** Free Play; Tower Up! (stack to the sky line); Bridge the
  Gap (span the pit, then drive the cart across with ← → or A / D);
  Knockdown (topple all six blocks); Save the Egg (build a soft landing in
  the nest, then press 🥚 Drop egg — sand and water cushion the fall);
  Bucket Shot (get a ball to rest inside the bucket on the high shelf).
- **Extras:** gravity and wind sliders, pause (Space), slow-mo (S), undo (Z),
  clear (C), restart (R), sound toggle. Best scores are kept in your browser.

## How it works

- `game/src/engine.js` — the Verlet engine: particles, distance constraints,
  segment / circle / body-edge collisions, sleeping particles so tall stacks
  stand still instead of breathing forever.
- `game/src/world.js` — terrain, body factories, sand/water/debris, magnets,
  fans, TNT fuses, glass and egg breakage, challenges, undo.
- `game/src/tools.js` — the toolbar and mouse: drag-to-build, grab, erase.
- `game/src/render.js` — canvas drawing: sky, clouds, hills, terrain,
  materials, effects, drag previews.
- `game/src/effects.js` — burst particles, explosion rings, floating text,
  synthesized WebAudio sounds (zero audio files).
- `game/src/shots.js` — deterministic screenshot scenes
  (`?shot=yard|tower|blast|bridge&seed=7`).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=ackjrmv3&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
