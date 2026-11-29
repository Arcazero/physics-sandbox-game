# physics-sandbox-game

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Arcazero/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Arcazero/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Tumbleworks — a 2D physics sandbox game. Build with balls, boxes, planks, wheels, ropes, springs, pins and bombs on a custom verlet physics engine, then watch it tumble. Three challenges (Tower Up!, Bridge the Gap — drive the cart across with ← →, and Knockdown) plus free play, with gravity and wind sliders, slow-mo, undo, and synthesized sound. No libraries, no network: plain static files under `game/`.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

## Play

- **Tools (toolbar or keys 1–9):** Grab, Ball, Box, Plank (drag A→B), Wheel, Rope (drag; start on a pin to hang it), Spring (click two parts), Pin (anchor a point — drop it on a plank end to nail the plank down), Bomb, Erase.
- **Challenges:** Free Play, Tower Up! (stack to the sky line), Bridge the Gap (span the pit, then drive the cart across with ← → or A / D), Knockdown (topple the block tower).
- **Extras:** gravity and wind sliders, pause (Space), slow-mo, undo (Ctrl+Z), clear, R to restart the challenge, sound toggle. Best scores are kept in your browser.

## How it works

- `game/src/physics.js` — the verlet engine: particles, distance constraints, segment and circle collisions, resting-body sleep.
- `game/src/world.js` — terrain, body factories (ball, box, plank, wheel, rope, spring, pin, cart), challenges, undo.
- `game/src/tools.js` — the toolbar and mouse: drag-to-build, grab, erase.
- `game/src/render.js` — canvas drawing: sky, terrain, materials, effects.
- `game/src/effects.js` — dust, explosion rings, floating text, synthesized WebAudio sounds.
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=start|build|collapse|bridge&seed=7`).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=ackjrmv3&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
