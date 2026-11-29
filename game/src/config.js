// Tumbleworks — tuning, palette and field layout. Every number the game
// balances on lives here so the rest of the code reads as behaviour, not magic.
export const FIELD = { width: 1280, height: 720, groundY: 640 };

/** Fixed simulation step, seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** Solver passes per step: more passes, stiffer stacks. */
export const SOLVER_ITERATIONS = 9;

export const GRAVITY = { min: 0, max: 2400, default: 980 };
export const WIND = { min: -260, max: 260, default: 0 };

/** Hard caps so a wild session cannot grow the world without bound. */
export const LIMITS = {
  particles: 700,
  bodies: 120,
  constraints: 1400,
  undoDepth: 20,
  trailLength: 26,
};

export const BALL = { minRadius: 10, maxRadius: 42, defaultRadius: 20 };
export const BOX = { minSize: 22, maxSize: 90, defaultSize: 44 };
export const PLANK = { minLength: 40, maxLength: 340, thickness: 10 };
export const WHEEL = { minRadius: 12, maxRadius: 34, defaultRadius: 22 };
export const ROPE = { links: 10, linkLength: 16, maxLength: 320 };
export const SPRING = { restMin: 30, stiffness: 0.22 };
export const BOMB = { radius: 190, power: 2600 };

/** The three challenges and free play. */
export const CHALLENGES = {
  free: { name: 'Free Play', blurb: 'Build anything. No goal, no timer — just physics.' },
  tower: { name: 'Tower Up!', blurb: 'Stack parts until something touches the sky line.' },
  bridge: { name: 'Bridge the Gap', blurb: 'Span the pit, then drive the cart across with ← → (or A / D).' },
  knockdown: { name: 'Knockdown', blurb: 'Topple the block tower. Bombs and balls count.' },
};

/** Tower challenge: any live particle above this y wins. */
export const SKY_LINE_Y = 150;
/** Bridge challenge: the cart counts as across when its centre passes this x. */
export const FAR_BANK_X = 1010;
/** Knockdown challenge: a block counts as toppled when its centre moves this far. */
export const TOPPLE_DIST = 70;

export const PALETTE = {
  skyTop: '#7ec8f7',
  skyMid: '#bfe6fb',
  skyBottom: '#f6e3b8',
  sun: '#ffd94d',
  hillFar: '#9db98a',
  hillNear: '#7ba468',
  ground: '#8a6b4a',
  groundTop: '#69a84f',
  cliff: '#6e5640',
  wood: '#b07a3e',
  woodDark: '#8a5c28',
  woodLight: '#d29a55',
  metal: '#7d8aa0',
  metalDark: '#5a6779',
  metalLight: '#a7b4c6',
  rubber: '#e5534b',
  rubberDark: '#b03a34',
  rubberLight: '#ff8a80',
  rope: '#d8c49a',
  spring: '#f2c94c',
  pin: '#3b4252',
  bomb: '#2b2b33',
  panel: '#20242e',
  panelEdge: '#3a4152',
  text: '#f2f4f7',
  muted: '#a9b0bf',
  accent: '#ffd94d',
  danger: '#ff6b5e',
  good: '#7ddb8a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** localStorage key for the best score per challenge. */
export const BEST_KEY = 'tumbleworks.best.v1';
