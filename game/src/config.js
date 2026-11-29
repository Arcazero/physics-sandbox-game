// Crashyard — tuning, palette and field layout. Every number the game
// balances on lives here so the rest of the code reads as behaviour, not magic.

export const FIELD = { width: 1280, height: 720, groundY: 640 };
export const STEP = 1 / 60;

export const GRAVITY = { min: 0, max: 2400, default: 980 };
export const WIND = { min: -260, max: 260, default: 0 };

/** Hard caps so a wild session cannot grow the world without bound. */
export const LIMITS = {
  particles: 800,
  bodies: 140,
  undoDepth: 20,
  trailLength: 26,
};

/** The six challenges and free play. */
export const CHALLENGES = {
  free: { name: 'Free Play', blurb: 'Build anything. No goal, no timer — just physics.' },
  tower: { name: 'Tower Up!', blurb: 'Stack parts until something touches the sky line.' },
  bridge: { name: 'Bridge the Gap', blurb: 'Span the pit, then drive the cart across with ← → (or A / D).' },
  knockdown: { name: 'Knockdown', blurb: 'Topple all six blocks. Bombs, balls and TNT count.' },
  egg: { name: 'Save the Egg', blurb: 'Build a soft landing in the nest, then press 🥚 Drop egg. Sand and water are soft!' },
  bucket: { name: 'Bucket Shot', blurb: 'Get a ball to rest inside the bucket on the high shelf.' },
};

/** Tower challenge: any live particle above this y wins. */
export const SKY_LINE_Y = 150;
/** Bridge challenge: the cart counts as across when its centre passes this x. */
export const FAR_BANK_X = 1010;
/** Knockdown challenge: a block counts as toppled when its centre moves this far. */
export const TOPPLE_DIST = 70;

export const PALETTE = {
  skyTop: '#5fb2f0',
  skyMid: '#a8dcf8',
  skyBottom: '#ffe9b0',
  sun: '#ffd94d',
  cloud: '#ffffff',
  hillFar: '#8fb573',
  hillNear: '#6f9e57',
  ground: '#8a6b4a',
  groundTop: '#69a84f',
  cliff: '#6e5640',
  wood: '#b07a3e',
  woodDark: '#8a5c28',
  woodLight: '#d29a55',
  metal: '#7d8aa0',
  metalDark: '#5a6779',
  metalLight: '#a7b4c6',
  glass: 'rgba(191,232,255,0.55)',
  glassEdge: '#7fb8d8',
  rubber: '#e5534b',
  rope: '#d8c49a',
  spring: '#f2c94c',
  pin: '#3b4252',
  bomb: '#2b2b33',
  tnt: '#d23b2e',
  tntDark: '#8f2318',
  sand: '#e2c078',
  water: '#3fa7e0',
  magnet: '#e5534b',
  fan: '#5a6779',
  egg: '#fff8e0',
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
export const BEST_KEY = 'crashyard.best.v1';
